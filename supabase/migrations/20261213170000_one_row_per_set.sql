-- RepForge: store every logged set as its own typed row in one table.
-- Replaces public.workouts (one row per workout, sets inside a JSON column).

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),   -- when the row was added
  updated_at timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,

  -- The session this set belongs to (sets with the same workout_id were one visit to the gym).
  workout_id uuid not null,
  workout_date date not null default current_date,
  workout_name text not null default '',
  workout_notes text not null default '',

  -- What was lifted.
  exercise text not null check (length(trim(exercise)) > 0),
  exercise_position integer not null default 0 check (exercise_position >= 0),
  set_number integer not null check (set_number >= 1),
  reps integer not null check (reps >= 0),
  weight numeric(6, 2) not null check (weight >= 0),
  done boolean not null default false
);

comment on table public.workout_sets is 'One row per logged set. Rows sharing workout_id form one workout.';
comment on column public.workout_sets.weight is 'Weight lifted for this set, in the user''s chosen unit (profiles.unit).';

-- Filtering by date and by exercise are the common questions.
create index workout_sets_user_date_idx on public.workout_sets (user_id, workout_date desc);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, lower(exercise));
create index workout_sets_workout_idx on public.workout_sets (workout_id);

create trigger workout_sets_set_updated_at
before update on public.workout_sets
for each row execute function public.set_updated_at();

alter table public.workout_sets enable row level security;

create policy "Users can read their own sets"
  on public.workout_sets for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own sets"
  on public.workout_sets for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own sets"
  on public.workout_sets for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own sets"
  on public.workout_sets for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.workout_sets from anon;
grant select, insert, update, delete on public.workout_sets to authenticated;

-- Move existing data: one row per set from the JSON in public.workouts.
insert into public.workout_sets (
  id, created_at, user_id, workout_id, workout_date, workout_name, workout_notes,
  exercise, exercise_position, set_number, reps, weight, done
)
select
  case
    when s.value ->> 'id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then (s.value ->> 'id')::uuid
    else gen_random_uuid()
  end,
  w.created_at,
  w.user_id,
  w.id,
  w.date,
  w.name,
  w.notes,
  coalesce(nullif(trim(e.value ->> 'name'), ''), 'Exercise'),
  (e.ord - 1)::int,
  s.ord::int,
  greatest(coalesce((s.value ->> 'reps')::numeric, 0), 0)::int,
  greatest(coalesce((s.value ->> 'weight')::numeric, 0), 0),
  coalesce((s.value ->> 'done')::boolean, false)
from public.workouts w
cross join lateral jsonb_array_elements(w.exercises) with ordinality as e (value, ord)
cross join lateral jsonb_array_elements(e.value -> 'sets') with ordinality as s (value, ord);

drop table public.workouts;
