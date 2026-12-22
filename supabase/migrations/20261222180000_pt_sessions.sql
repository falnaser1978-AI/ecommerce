-- RepForge: paid physical training (PT) sessions.
-- trainers + their weekly hours -> free 60-minute slots -> pt_bookings, paid through MyFatoorah.
-- Users can read trainers and their own bookings. Nobody can write through the API: the
-- pt-sessions Edge Function does it with the service role, so price and "paid" can't be faked.
-- Bookings are never deleted; they change status. Slot times are Kuwait time.

create table public.trainers (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  full_name text not null unique check (length(trim(full_name)) > 0),
  gender text not null check (gender in ('male', 'female')),
  specialty text not null,
  bio text not null default '',
  price_kwd numeric(8, 3) not null check (price_kwd > 0),
  is_active boolean not null default true,
  sort_order integer not null default 0
);

create table public.trainer_hours (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.trainers (id) on delete restrict,
  weekday smallint not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null,
  check (closes > opens),
  unique (trainer_id, weekday, opens)
);
comment on table public.trainer_hours is
  'Weekly hours in Kuwait time. weekday: 0 = Sunday. Cut into 60-minute slots by pt_slots().';

create table public.pt_bookings (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- restrict: an account with bookings can't be deleted, so payment history is never lost.
  user_id uuid not null references auth.users (id) on delete restrict,
  trainer_id uuid not null references public.trainers (id) on delete restrict,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'cancelled', 'expired', 'failed', 'refund_due')),
  price_kwd numeric(8, 3) not null check (price_kwd > 0),
  hold_expires_at timestamptz not null,
  gateway_mode text not null check (gateway_mode in ('test', 'live')),
  invoice_id text unique,
  payment_url text,
  payment_id text,
  paid_at timestamptz,
  check (ends_at > starts_at)
);
comment on column public.pt_bookings.status is
  'pending: slot held, waiting for payment. paid: confirmed. cancelled/expired/failed: slot free again. refund_due: paid too late and the slot was already gone, so refund it.';

-- The double-booking guard: one live booking per trainer and time, and per user and time.
create unique index pt_bookings_trainer_slot_key on public.pt_bookings (trainer_id, starts_at)
  where status in ('pending', 'paid');
create unique index pt_bookings_user_slot_key on public.pt_bookings (user_id, starts_at)
  where status in ('pending', 'paid');
create index pt_bookings_user_idx on public.pt_bookings (user_id, starts_at desc);
create index pt_bookings_trainer_idx on public.pt_bookings (trainer_id);

create trigger trainers_set_updated_at before update on public.trainers
for each row execute function public.set_updated_at();
create trigger pt_bookings_set_updated_at before update on public.pt_bookings
for each row execute function public.set_updated_at();

alter table public.trainers enable row level security;
alter table public.trainer_hours enable row level security;
alter table public.pt_bookings enable row level security;

revoke all on public.trainers, public.trainer_hours, public.pt_bookings from anon, authenticated;
grant select on public.trainers, public.pt_bookings to authenticated;

create policy "Signed-in users can see trainers"
  on public.trainers for select to authenticated using (true);
create policy "Users can see their own bookings"
  on public.pt_bookings for select to authenticated
  using ((select auth.uid()) = user_id);

-- Slots for the next 14 days that start more than an hour from now.
create function public.pt_slots(p_trainer uuid)
returns table (starts_at timestamptz, ends_at timestamptz, available boolean)
language sql stable
set search_path = ''
as $$
  select s.at, s.at + interval '1 hour',
    not exists (
      select 1 from public.pt_bookings b
      where b.trainer_id = p_trainer and b.starts_at = s.at
        and (b.status = 'paid' or (b.status = 'pending' and b.hold_expires_at > now()))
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

-- Hold a slot for 20 minutes. The payment page closes after 15, so a hold outlives it.
create function public.pt_hold_slot(p_user uuid, p_trainer uuid, p_starts_at timestamptz, p_mode text)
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

  update public.pt_bookings b set status = 'expired'
  where b.status = 'pending' and b.hold_expires_at <= now()
    and ((b.trainer_id = p_trainer and b.starts_at = p_starts_at) or b.user_id = p_user);

  if (select count(*) from public.pt_bookings b
      where b.user_id = p_user and b.status = 'pending') >= 3 then
    raise exception 'too_many_holds';
  end if;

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

-- Called only after the gateway itself says the invoice is paid. A late payment still gets the
-- slot if it is free; otherwise the booking is marked refund_due.
create function public.pt_mark_paid(p_booking uuid, p_payment_id text)
returns public.pt_bookings
language plpgsql
set search_path = ''
as $$
declare
  v_booking public.pt_bookings;
begin
  select * into v_booking from public.pt_bookings where id = p_booking for update;
  if not found or v_booking.status in ('paid', 'refund_due') then
    return v_booking;
  end if;
  begin
    update public.pt_bookings
    set status = 'paid', payment_id = p_payment_id, paid_at = now()
    where id = p_booking returning * into v_booking;
  exception when unique_violation then
    update public.pt_bookings
    set status = 'refund_due', payment_id = p_payment_id, paid_at = now()
    where id = p_booking returning * into v_booking;
  end;
  return v_booking;
end;
$$;

revoke execute on function public.pt_slots(uuid) from public, anon, authenticated;
revoke execute on function public.pt_hold_slot(uuid, uuid, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.pt_mark_paid(uuid, text) from public, anon, authenticated;
grant execute on function public.pt_slots(uuid) to service_role;
grant execute on function public.pt_hold_slot(uuid, uuid, timestamptz, text) to service_role;
grant execute on function public.pt_mark_paid(uuid, text) to service_role;

-- Sample trainers (made-up people): change names, bios and prices here or with an update.
insert into public.trainers (full_name, gender, specialty, bio, price_kwd, sort_order) values
  ('Yousef Karam', 'male', 'Strength', 'Squat, bench and deadlift technique for steady strength gains.', 15, 1),
  ('Omar Haddad', 'male', 'Fat loss', 'Conditioning circuits and habits that are easy to keep.', 15, 2),
  ('Daniel Reyes', 'male', 'Mobility', 'Better range of motion and control for desk-bound lifters.', 15, 3),
  ('Noura Salem', 'female', 'Strength', 'Barbell basics and progressive plans for every level.', 15, 4),
  ('Sara Mansour', 'female', 'HIIT', 'Short, hard intervals to build fitness and stamina.', 15, 5),
  ('Maya Lind', 'female', 'Core and posture', 'Core strength, posture and pain-free movement.', 15, 6);

-- Sunday to Thursday, 7-11 am and 4-9 pm.
insert into public.trainer_hours (trainer_id, weekday, opens, closes)
select t.id, d, h.opens, h.closes
from public.trainers t
cross join generate_series(0, 4) d
cross join (values (time '07:00', time '11:00'), (time '16:00', time '21:00')) h (opens, closes);
