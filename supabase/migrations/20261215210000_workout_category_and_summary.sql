-- RepForge: a category and a short session summary for each workout.
-- Like workout_name and workout_notes, they are repeated on every set row of the workout.
-- Both are optional: the AI (Edge Function workout-summary) can fill them, or the user picks
-- the category and writes the summary by hand. Nothing is deleted.

alter table public.workout_sets
  add column workout_category text
    constraint workout_sets_workout_category_check
      check (workout_category in ('Strength', 'Hypertrophy', 'Power', 'Endurance', 'Mixed')),
  add column workout_summary text not null default ''
    constraint workout_sets_workout_summary_length check (char_length(workout_summary) <= 1000);

comment on column public.workout_sets.workout_category is
  'Optional workout category: Strength, Hypertrophy, Power, Endurance or Mixed. Null = not picked.';
comment on column public.workout_sets.workout_summary is
  'Short motivational summary of the session, written by the AI or by the user. Empty = none.';
