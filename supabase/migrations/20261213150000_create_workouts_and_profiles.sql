-- RepForge: first schema (applied 2026-12-13). public.workouts was later replaced by
-- public.workout_sets in 20261213170000_one_row_per_set.sql; profiles and set_updated_at remain.

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.workouts (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  date date not null default current_date,
  notes text not null default '',
  exercises jsonb not null default '[]'::jsonb
    check (jsonb_typeof(exercises) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index workouts_user_date_idx on public.workouts (user_id, date desc);

create trigger workouts_set_updated_at
before update on public.workouts
for each row execute function public.set_updated_at();

alter table public.workouts enable row level security;

create policy "Users can read their own workouts"
  on public.workouts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can add their own workouts"
  on public.workouts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own workouts"
  on public.workouts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own workouts"
  on public.workouts for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  unit text not null default 'kg' check (unit in ('kg', 'lb')),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can add their own profile"
  on public.profiles for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.workouts, public.profiles from anon;
grant select, insert, update, delete on public.workouts to authenticated;
grant select, insert, update on public.profiles to authenticated;
