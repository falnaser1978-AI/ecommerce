-- RepForge: a second table for personal records, and an RPE ("how it felt") column on sets.

-- 1. How hard each set felt: RPE, rate of perceived exertion, 1 (easy) to 10 (max effort).
--    Optional, so sets logged without it stay valid.
alter table public.workout_sets
  add column rpe smallint check (rpe between 1 and 10);

-- 2. Personal records: your best set on each exercise.
--    Connects to workout_sets two ways:
--      * user_id + exercise: one record per exercise per user (case-insensitive name)
--      * set_id: the exact set row that holds the record (cleared if that set is deleted)
create table public.personal_records (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise text not null check (length(trim(exercise)) > 0),
  best_weight numeric(6, 2) not null check (best_weight >= 0),
  best_reps integer not null check (best_reps >= 0),
  achieved_on date not null,
  set_id uuid references public.workout_sets (id) on delete set null
);

create unique index personal_records_user_exercise_key
  on public.personal_records (user_id, lower(exercise));
create index personal_records_set_id_idx on public.personal_records (set_id);

create trigger personal_records_set_updated_at
before update on public.personal_records
for each row execute function public.set_updated_at();

alter table public.personal_records enable row level security;

create policy "Users can read their own records"
  on public.personal_records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can add their own records"
  on public.personal_records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own records"
  on public.personal_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own records"
  on public.personal_records for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.personal_records from anon;
grant select, insert, update, delete on public.personal_records to authenticated;

-- 3. Keep records in step with sets automatically.
--    Best set = heaviest weight; ties go to more reps, then the earliest date.
--    Runs as the signed-in user, so row-level security still applies.
create or replace function public.refresh_personal_record(p_user uuid, p_exercise text)
returns void
language plpgsql
set search_path = ''
as $$
declare
  best record;
begin
  select s.id, s.exercise, s.weight, s.reps, s.workout_date
    into best
    from public.workout_sets s
   where s.user_id = p_user and lower(s.exercise) = lower(p_exercise)
   order by s.weight desc, s.reps desc, s.workout_date, s.created_at
   limit 1;

  if not found then
    delete from public.personal_records
     where user_id = p_user and lower(exercise) = lower(p_exercise);
    return;
  end if;

  insert into public.personal_records (user_id, exercise, best_weight, best_reps, achieved_on, set_id)
  values (p_user, best.exercise, best.weight, best.reps, best.workout_date, best.id)
  on conflict (user_id, lower(exercise)) do update
    set exercise = excluded.exercise,
        best_weight = excluded.best_weight,
        best_reps = excluded.best_reps,
        achieved_on = excluded.achieved_on,
        set_id = excluded.set_id
  where (personal_records.best_weight, personal_records.best_reps, personal_records.achieved_on,
         personal_records.set_id, personal_records.exercise)
     is distinct from
        (excluded.best_weight, excluded.best_reps, excluded.achieved_on,
         excluded.set_id, excluded.exercise);
end;
$$;

create or replace function public.workout_sets_refresh_records()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.refresh_personal_record(old.user_id, old.exercise);
  end if;
  if tg_op in ('INSERT', 'UPDATE')
     and (tg_op = 'INSERT' or lower(new.exercise) <> lower(old.exercise) or new.user_id <> old.user_id) then
    perform public.refresh_personal_record(new.user_id, new.exercise);
  end if;
  return null;
end;
$$;

revoke execute on function public.refresh_personal_record(uuid, text) from public, anon;
revoke execute on function public.workout_sets_refresh_records() from public, anon, authenticated;

create trigger workout_sets_refresh_records
after insert or update of exercise, weight, reps, workout_date, user_id or delete
on public.workout_sets
for each row execute function public.workout_sets_refresh_records();

-- 4. Fill records from the sets already logged.
select public.refresh_personal_record(user_id, exercise)
from (select distinct on (user_id, lower(exercise)) user_id, exercise from public.workout_sets) s;
