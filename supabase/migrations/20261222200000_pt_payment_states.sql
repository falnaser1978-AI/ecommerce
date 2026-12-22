-- RepForge: payment states, audit log, expiry job and live updates for PT bookings.
--
--   pending ----------> awaiting_payment --> paid
--      |                      |---> failed    (card declined)
--      |--> expired           |---> expired   (checkout abandoned)
--      |--> cancelled         |---> cancelled
-- Money that arrives after failed/expired/cancelled makes the booking paid if the slot is still
-- free, otherwise refund_due. paid and refund_due are final.

alter table public.pt_bookings rename column status to payment_status;
alter table public.pt_bookings drop constraint pt_bookings_status_check;
alter table public.pt_bookings
  add constraint pt_bookings_payment_status_check check (payment_status in
    ('pending', 'awaiting_payment', 'paid', 'failed', 'expired', 'cancelled', 'refund_due')),
  add column payment_claimed_at timestamptz;
comment on column public.pt_bookings.payment_status is
  'pending: slot held, not at the payment page yet. awaiting_payment: payment page open. paid. failed: card declined. expired: not paid in time. cancelled: by the customer. refund_due: paid too late and the slot was gone, so refund it.';
comment on column public.pt_bookings.payment_claimed_at is
  'Set while initiate-payment talks to the gateway, so a double tap creates one invoice.';

drop index public.pt_bookings_trainer_slot_key;
drop index public.pt_bookings_user_slot_key;
create unique index pt_bookings_trainer_slot_key on public.pt_bookings (trainer_id, starts_at)
  where payment_status in ('pending', 'awaiting_payment', 'paid');
create unique index pt_bookings_user_slot_key on public.pt_bookings (user_id, starts_at)
  where payment_status in ('pending', 'awaiting_payment', 'paid');
create index pt_bookings_open_idx on public.pt_bookings (hold_expires_at)
  where payment_status in ('pending', 'awaiting_payment');

-- Audit log: one row per payment_status change, written by a trigger so nothing can skip it.
create table public.pt_payment_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.pt_bookings (id) on delete restrict,
  created_at timestamptz not null default now(),
  old_status text,
  new_status text not null,
  actor text not null,
  actor_user_id uuid,
  note text
);
comment on table public.pt_payment_events is
  'Who/what/when for every payment_status change. actor: customer, initiate-payment, webhook, expiry-job, or sql:<role> for a change made by hand. Append-only.';
create index pt_payment_events_booking_idx on public.pt_payment_events (booking_id, id);
alter table public.pt_payment_events enable row level security;
revoke all on public.pt_payment_events from anon, authenticated, service_role;
grant select on public.pt_payment_events to service_role;

insert into public.pt_payment_events (booking_id, new_status, actor, note)
select id, payment_status, 'migration', 'Status when the audit log was added'
from public.pt_bookings order by created_at;

create function public.pt_check_transition()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not (case old.payment_status
    when 'pending' then new.payment_status in ('awaiting_payment', 'expired', 'cancelled')
    when 'awaiting_payment' then new.payment_status in ('paid', 'failed', 'expired', 'cancelled', 'refund_due')
    when 'failed' then new.payment_status in ('paid', 'refund_due')
    when 'expired' then new.payment_status in ('paid', 'refund_due')
    when 'cancelled' then new.payment_status in ('paid', 'refund_due')
    else false end) then
    raise exception 'payment_status cannot go from % to %', old.payment_status, new.payment_status;
  end if;
  return new;
end;
$$;
create trigger pt_bookings_check_transition
before update of payment_status on public.pt_bookings
for each row when (old.payment_status is distinct from new.payment_status)
execute function public.pt_check_transition();

-- security definer: the only writer of the log, whoever makes the change.
create function public.pt_log_payment_status()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.payment_status is not distinct from new.payment_status then
    return null;
  end if;
  insert into public.pt_payment_events (booking_id, old_status, new_status, actor, actor_user_id, note)
  values (new.id, case when tg_op = 'UPDATE' then old.payment_status end, new.payment_status,
    coalesce(nullif(current_setting('app.pt_actor', true), ''), 'sql:' || session_user),
    nullif(current_setting('app.pt_user', true), '')::uuid,
    nullif(current_setting('app.pt_note', true), ''));
  return null;
end;
$$;
create trigger pt_bookings_log_status
after insert or update on public.pt_bookings
for each row execute function public.pt_log_payment_status();

create function public.pt_as(p_actor text, p_user uuid, p_note text)
returns void language sql set search_path = '' as $$
  select set_config('app.pt_actor', p_actor, true),
    set_config('app.pt_user', coalesce(p_user::text, ''), true),
    set_config('app.pt_note', coalesce(p_note, ''), true);
$$;

-- An unpaid hold frees its slot as soon as it lapses. A lapsed checkout keeps it for up to a
-- minute more, until the expiry job has asked the gateway whether it was paid.
create or replace function public.pt_slots(p_trainer uuid)
returns table (starts_at timestamptz, ends_at timestamptz, available boolean)
language sql stable
set search_path = ''
as $$
  select s.at, s.at + interval '1 hour',
    not exists (
      select 1 from public.pt_bookings b
      where b.trainer_id = p_trainer and b.starts_at = s.at
        and (b.payment_status in ('paid', 'awaiting_payment')
          or (b.payment_status = 'pending' and b.hold_expires_at > now()))
    )
  from public.trainers t
  join public.trainer_hours h on h.trainer_id = t.id
  cross join lateral (
    select (now() at time zone 'Asia/Kuwait')::date + n as day
    from generate_series(0, 13) n
  ) d
  cross join lateral (
    select (g at time zone 'Asia/Kuwait') as at
    from generate_series(
      d.day + h.opens, d.day + h.closes - interval '1 hour', interval '1 hour') g
  ) s
  where t.id = p_trainer and t.is_active
    and h.weekday = extract(dow from d.day)
    and s.at > now() + interval '1 hour'
  order by s.at;
$$;

create or replace function public.pt_hold_slot(p_user uuid, p_trainer uuid, p_starts_at timestamptz, p_mode text)
returns public.pt_bookings
language plpgsql
set search_path = ''
as $$
declare
  v_booking public.pt_bookings;
  v_constraint text;
begin
  -- One hold at a time per user, so the limit below can't be raced.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  if not exists (select 1 from public.pt_slots(p_trainer) s where s.starts_at = p_starts_at) then
    raise exception 'slot_unavailable';
  end if;

  perform public.pt_as('expiry-job', null, 'Hold ran out');
  update public.pt_bookings b set payment_status = 'expired'
  where b.payment_status = 'pending' and b.hold_expires_at <= now()
    and ((b.trainer_id = p_trainer and b.starts_at = p_starts_at) or b.user_id = p_user);

  if (select count(*) from public.pt_bookings b
      where b.user_id = p_user and b.payment_status in ('pending', 'awaiting_payment')) >= 3 then
    raise exception 'too_many_holds';
  end if;

  perform public.pt_as('customer', p_user, 'Slot held');
  insert into public.pt_bookings
    (user_id, trainer_id, starts_at, ends_at, price_kwd, hold_expires_at, gateway_mode)
  select p_user, t.id, p_starts_at, p_starts_at + interval '1 hour', t.price_kwd,
    now() + interval '20 minutes', p_mode
  from public.trainers t where t.id = p_trainer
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

-- Who may create the invoice? Of several taps, exactly one gets 'claimed'.
create function public.pt_claim_payment(p_booking uuid, p_user uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  b public.pt_bookings;
begin
  select * into b from public.pt_bookings where id = p_booking and user_id = p_user for update;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if b.payment_status = 'awaiting_payment' then
    -- The payment page closes 5 minutes before the hold ends.
    if b.hold_expires_at - interval '5 minutes' > now() then
      return jsonb_build_object('state', 'ready', 'url', b.payment_url);
    end if;
    return jsonb_build_object('state', 'lapsed');
  end if;
  if b.payment_status <> 'pending' then
    return jsonb_build_object('state', 'closed', 'status', b.payment_status);
  end if;
  if b.hold_expires_at <= now() then return jsonb_build_object('state', 'lapsed'); end if;
  if b.payment_claimed_at > now() - interval '30 seconds' then
    return jsonb_build_object('state', 'busy');
  end if;
  update public.pt_bookings set payment_claimed_at = now() where id = p_booking;
  return jsonb_build_object('state', 'claimed', 'price', b.price_kwd);
end;
$$;

create function public.pt_payment_ready(p_booking uuid, p_user uuid, p_invoice text, p_url text)
returns text language plpgsql set search_path = '' as $$
declare
  v_status text;
begin
  perform public.pt_as('initiate-payment', p_user, 'Invoice ' || p_invoice);
  update public.pt_bookings
  set payment_status = 'awaiting_payment', invoice_id = p_invoice, payment_url = p_url,
    hold_expires_at = now() + interval '20 minutes'
  where id = p_booking and payment_status = 'pending'
  returning payment_status into v_status;
  return v_status;
end;
$$;

-- The one way to finish a booking. Safe to call twice: a final or repeated status changes nothing.
create function public.pt_set_payment_status(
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
  if b.payment_status in (p_status, 'paid', 'refund_due') then return b.payment_status; end if;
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

drop function public.pt_mark_paid(uuid, text); -- replaced by pt_set_payment_status

-- Expiry job: every minute, call the expire-bookings Edge Function. The shared secret is made
-- here, stays in Vault, and is checked by pt_is_cron().
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'pt_cron_secret',
  'Lets pg_cron call the expire-bookings Edge Function');

create function public.pt_is_cron(p_secret text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets
    where name = 'pt_cron_secret' and decrypted_secret = p_secret);
$$;

select cron.schedule('pt-expire-bookings', '* * * * *', $job$
  select net.http_post(
    url := 'https://dgiyndpxjqhwnhtpvucb.supabase.co/functions/v1/expire-bookings',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'pt_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 30000)
  where exists (select 1 from public.pt_bookings
    where payment_status in ('pending', 'awaiting_payment') and hold_expires_at <= now());
$job$);

revoke execute on function public.pt_check_transition(), public.pt_log_payment_status(),
  public.pt_as(text, uuid, text), public.pt_claim_payment(uuid, uuid),
  public.pt_payment_ready(uuid, uuid, text, text),
  public.pt_set_payment_status(uuid, text, text, uuid, text, text),
  public.pt_is_cron(text) from public, anon, authenticated;
grant execute on function public.pt_as(text, uuid, text), public.pt_claim_payment(uuid, uuid),
  public.pt_payment_ready(uuid, uuid, text, text),
  public.pt_set_payment_status(uuid, text, text, uuid, text, text),
  public.pt_is_cron(text) to service_role;

-- Live updates. Realtime follows row-level security: customers get their own bookings, admins all.
create policy "Admins can see all bookings"
  on public.pt_bookings for select to authenticated
  using (exists (select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin'));
alter publication supabase_realtime add table public.pt_bookings;
