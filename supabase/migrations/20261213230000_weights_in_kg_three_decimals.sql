-- RepForge: weights are stored in kilograms; each user picks kg or lb for display and typing.
-- Pounds typed in the app are converted to kg, so keep 3 decimals (135 lb = 61.235 kg)
-- to make the conversion round-trip exactly. Existing values keep their numbers; nothing is
-- deleted. Max weight stays far above any lift (99,999.999 kg).

-- The records trigger watches `weight`, and Postgres won't change a watched column's type,
-- so the trigger is removed and re-created unchanged around the change (one transaction).
drop trigger workout_sets_refresh_records on public.workout_sets;

alter table public.workout_sets
  alter column weight type numeric(8, 3);

create trigger workout_sets_refresh_records
after insert or update of exercise, weight, reps, workout_date, user_id or delete
on public.workout_sets
for each row execute function public.workout_sets_refresh_records();

alter table public.personal_records
  alter column best_weight type numeric(8, 3);

comment on column public.workout_sets.weight is
  'Weight lifted in kilograms (0 = bodyweight). The app shows it in kg and lb, the user''s chosen unit first.';
comment on column public.personal_records.best_weight is
  'Heaviest weight for this exercise, in kilograms.';
comment on column public.profiles.unit is
  'Unit the user sees first and types in (kg or lb). Weights are always stored in kg.';
