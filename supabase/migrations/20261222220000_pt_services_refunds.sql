-- Services set the price of a PT session, admins can refund, and the audit log is payment_events.

create table public.services (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  name text not null unique check (length(trim(name)) > 0),
  description text not null default '',
  price numeric(8, 3) not null check (price > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0
);
comment on table public.services is
  'What a customer books. price is in KWD and is what they are charged. Every service is 60 minutes.';
create trigger services_set_updated_at before update on public.services
for each row execute function public.set_updated_at();
alter table public.services enable row level security;
revoke all on public.services from anon, authenticated;
grant select on public.services to authenticated;
create policy "Signed-in users can see services"
  on public.services for select to authenticated using (true);

-- Sample services: change names and prices with an update.
insert into public.services (name, description, price, sort_order) values
  ('Personal training', 'A one-to-one session built around your goal.', 15, 1),
  ('Fitness assessment', 'Strength, mobility and posture checks with a written plan.', 10, 2),
  ('Injury recovery', 'Careful rebuilding after an injury, at your pace.', 20, 3),
  ('Partner training', 'One trainer for you and a friend.', 25, 4);

alter table public.pt_bookings
  add column service_id uuid references public.services (id) on delete restrict,
  add column refund_claimed_at timestamptz,
  add column refund_id text,
  add column refunded_at timestamptz;
update public.pt_bookings
set service_id = (select id from public.services where name = 'Personal training');
alter table public.pt_bookings alter column service_id set not null;
create index pt_bookings_service_idx on public.pt_bookings (service_id);
comment on column public.pt_bookings.price_kwd is
  'Copied from services.price when the slot is held, so a later price change never alters what this customer agreed to.';
comment on column public.pt_bookings.refund_claimed_at is
  'Set while refund-payment talks to the gateway, so a double click makes one refund.';
comment on column public.trainers.price_kwd is 'No longer used: services.price sets the price.';

alter table public.pt_bookings drop constraint pt_bookings_payment_status_check;
alter table public.pt_bookings add constraint pt_bookings_payment_status_check check (payment_status in
  ('pending', 'awaiting_payment', 'paid', 'failed', 'expired', 'cancelled', 'refund_due', 'refunded'));
comment on column public.pt_bookings.payment_status is
  'pending: slot held, not at the payment page yet. awaiting_payment: payment page open. paid. failed: card declined. expired: not paid in time. cancelled: by the customer. refund_due: money taken but owed back (paid too late, or MyFatoorah cancelled the refund). refunded: MyFatoorah accepted the refund.';

-- Audit log: pt_payment_events becomes payment_events, and actor becomes source.
alter table public.pt_payment_events rename to payment_events;
alter table public.payment_events rename column actor to source;
alter index public.pt_payment_events_booking_idx rename to payment_events_booking_idx;
update public.payment_events set source = 'cron' where source = 'expiry-job';
comment on table public.payment_events is
  'One row per payment_status change: when, old and new status, source and user. source: webhook, cron, refund, customer, initiate-payment, migration, or sql:<role> for a change made by hand. Append-only.';

create or replace function public.pt_log_payment_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.payment_status is not distinct from new.payment_status then
    return null;
  end if;
  insert into public.payment_events (booking_id, old_status, new_status, source, actor_user_id, note)
  values (new.id, case when tg_op = 'UPDATE' then old.payment_status end, new.payment_status,
    coalesce(nullif(current_setting('app.pt_actor', true), ''), 'sql:' || session_user),
    nullif(current_setting('app.pt_user', true), '')::uuid,
    nullif(current_setting('app.pt_note', true), ''));
  return null;
end;
$$;

create or replace function public.pt_check_transition()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not (case old.payment_status
    when 'pending' then new.payment_status in ('awaiting_payment', 'expired', 'cancelled')
    when 'awaiting_payment' then new.payment_status in ('paid', 'failed', 'expired', 'cancelled', 'refund_due')
    when 'failed' then new.payment_status in ('paid', 'refund_due')
    when 'expired' then new.payment_status in ('paid', 'refund_due')
    when 'cancelled' then new.payment_status in ('paid', 'refund_due')
    when 'paid' then new.payment_status = 'refunded'
    when 'refund_due' then new.payment_status = 'refunded'
    when 'refunded' then new.payment_status = 'refund_due'
    else false end) then
    raise exception 'payment_status cannot go from % to %', old.payment_status, new.payment_status;
  end if;
  return new;
end;
$$;

-- p_service is optional only for pages opened before services existed: they book the first one.
drop function public.pt_hold_slot(uuid, uuid, timestamptz, text);
create function public.pt_hold_slot(
  p_user uuid, p_trainer uuid, p_starts_at timestamptz, p_mode text, p_service uuid default null)
returns public.pt_bookings
language plpgsql
set search_path = ''
as $$
declare
  v_booking public.pt_bookings;
  v_service public.services;
  v_constraint text;
begin
  -- One hold at a time per user, so the limit below can't be raced.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select * into v_service from public.services s
  where s.is_active and (p_service is null or s.id = p_service)
  order by s.sort_order limit 1;
  if not found then
    raise exception 'service_unavailable';
  end if;
  if not exists (select 1 from public.pt_slots(p_trainer) s where s.starts_at = p_starts_at) then
    raise exception 'slot_unavailable';
  end if;

  perform public.pt_as('cron', null, 'Hold ran out');
  update public.pt_bookings b set payment_status = 'expired'
  where b.payment_status = 'pending' and b.hold_expires_at <= now()
    and ((b.trainer_id = p_trainer and b.starts_at = p_starts_at) or b.user_id = p_user);

  if (select count(*) from public.pt_bookings b
      where b.user_id = p_user and b.payment_status in ('pending', 'awaiting_payment')) >= 3 then
    raise exception 'too_many_holds';
  end if;

  perform public.pt_as('customer', p_user, 'Slot held');
  insert into public.pt_bookings
    (user_id, trainer_id, service_id, starts_at, ends_at, price_kwd, hold_expires_at, gateway_mode)
  values (p_user, p_trainer, v_service.id, p_starts_at, p_starts_at + interval '1 hour',
    v_service.price, now() + interval '20 minutes', p_mode)
  returning * into v_booking;
  return v_booking;
exception when unique_violation then
  get stacked diagnostics v_constraint = constraint_name;
  if v_constraint = 'pt_bookings_user_slot_key' then
    raise exception 'user_busy';
  end if;
  raise exception 'slot_taken';
end;
$$;

-- As before, but refunded is final too: a late "paid" webhook can't undo a refund.
create or replace function public.pt_set_payment_status(
  p_booking uuid, p_status text, p_actor text, p_user uuid, p_note text, p_payment_id text)
returns text language plpgsql set search_path = '' as $$
declare
  b public.pt_bookings;
begin
  if p_status not in ('paid', 'failed', 'expired', 'cancelled') then
    raise exception 'bad status';
  end if;
  select * into b from public.pt_bookings where id = p_booking for update;
  if not found then return null; end if;
  if b.payment_status in (p_status, 'paid', 'refund_due', 'refunded') then return b.payment_status; end if;
  if p_status = 'failed' and b.payment_status <> 'awaiting_payment' then return b.payment_status; end if;
  if p_status in ('expired', 'cancelled') and b.payment_status not in ('pending', 'awaiting_payment') then
    return b.payment_status;
  end if;

  perform public.pt_as(p_actor, p_user, p_note);
  if p_status <> 'paid' then
    update public.pt_bookings set payment_status = p_status where id = p_booking;
    return p_status;
  end if;
  begin
    update public.pt_bookings
    set payment_status = 'paid', payment_id = p_payment_id, paid_at = now() where id = p_booking;
    return 'paid';
  exception when unique_violation then
    update public.pt_bookings
    set payment_status = 'refund_due', payment_id = p_payment_id, paid_at = now() where id = p_booking;
    return 'refund_due';
  end;
end;
$$;

-- Who may call the gateway's refund? Of several clicks, exactly one gets 'claimed'.
create function public.pt_claim_refund(p_booking uuid, p_mode text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  b public.pt_bookings;
begin
  select * into b from public.pt_bookings where id = p_booking for update;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if b.payment_status = 'refunded' then return jsonb_build_object('state', 'done'); end if;
  if b.payment_status not in ('paid', 'refund_due') or b.invoice_id is null then
    return jsonb_build_object('state', 'not_paid');
  end if;
  if b.gateway_mode <> p_mode then return jsonb_build_object('state', 'other_mode'); end if;
  if b.refund_claimed_at > now() - interval '1 minute' then
    return jsonb_build_object('state', 'busy');
  end if;
  update public.pt_bookings set refund_claimed_at = now() where id = p_booking;
  return jsonb_build_object('state', 'claimed', 'invoice', b.invoice_id, 'price', b.price_kwd);
end;
$$;

-- refunded: the gateway accepted the refund. refund_due: the gateway cancelled it later.
create function public.pt_set_refund(
  p_booking uuid, p_status text, p_source text, p_user uuid, p_note text, p_refund_id text)
returns text language plpgsql set search_path = '' as $$
declare
  b public.pt_bookings;
begin
  if p_status not in ('refunded', 'refund_due') then raise exception 'bad status'; end if;
  select * into b from public.pt_bookings where id = p_booking for update;
  if not found then return null; end if;
  if b.payment_status = p_status
    or (p_status = 'refunded' and b.payment_status not in ('paid', 'refund_due'))
    or (p_status = 'refund_due' and b.payment_status <> 'refunded') then
    return b.payment_status;
  end if;
  perform public.pt_as(p_source, p_user, p_note);
  update public.pt_bookings
  set payment_status = p_status, refund_claimed_at = null,
    refund_id = coalesce(p_refund_id, refund_id),
    refunded_at = case when p_status = 'refunded' then now() end
  where id = p_booking;
  return p_status;
end;
$$;

revoke execute on function public.pt_hold_slot(uuid, uuid, timestamptz, text, uuid),
  public.pt_claim_refund(uuid, text),
  public.pt_set_refund(uuid, text, text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.pt_hold_slot(uuid, uuid, timestamptz, text, uuid),
  public.pt_claim_refund(uuid, text),
  public.pt_set_refund(uuid, text, text, uuid, text, text) to service_role;
