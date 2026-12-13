-- Backup of public.workout_sets taken 2026-12-13, before the table was emptied and rebuilt.
-- 8 rows, 4 workouts, all on the test account repforge-test@example.com.
-- To restore: run this in the Supabase SQL editor. Personal records update by themselves.
-- (If the restored rows clash with rows that exist now, remove `on conflict (id) do nothing`
-- only after checking what is already there.)

insert into public.workout_sets
  (id, created_at, user_id, workout_id, workout_date, workout_name, workout_notes,
   exercise, exercise_position, set_number, reps, weight, done, rpe)
select v.id::uuid, v.created_at::timestamptz, u.id, v.workout_id::uuid, v.workout_date::date,
       v.workout_name, v.workout_notes, v.exercise, v.exercise_position, v.set_number,
       v.reps, v.weight, v.done, v.rpe
from (select id from auth.users where email = 'repforge-test@example.com') u,
(values
  ('4046767e-0754-424a-8a86-d07020d92f89', '2026-12-09 18:41:00+00', 'c30b8a1f-2aa0-4bd8-b4c2-fe74fa8c2b0c', '2026-12-09', 'Upper body', 'Felt strong on bench; rows a bit tired.', 'Bench press', 0, 1, 8, 135.00, true, 7),
  ('0975f99d-7f6e-411e-8ede-7d8a3130187d', '2026-12-09 18:42:00+00', 'c30b8a1f-2aa0-4bd8-b4c2-fe74fa8c2b0c', '2026-12-09', 'Upper body', 'Felt strong on bench; rows a bit tired.', 'Bench press', 0, 2, 6, 145.00, true, 9),
  ('2ddc2896-ab8e-439a-b890-5147d8fa36d9', '2026-12-09 18:51:00+00', 'c30b8a1f-2aa0-4bd8-b4c2-fe74fa8c2b0c', '2026-12-09', 'Upper body', 'Felt strong on bench; rows a bit tired.', 'Barbell row', 1, 1, 12, 115.00, true, 8),
  ('a4c08b96-d877-48c0-a11e-18667861e074', '2026-12-13 16:53:05.301159+00', '3b8036e6-d527-4ecf-ba6a-d5e0d4c56ce7', '2026-12-10', 'Leg day (from browser)', '', 'Squat', 0, 1, 5, 100.00, true, 7),
  ('8e899771-f1a6-44e6-acdd-edbc9778136f', '2026-12-13 16:53:05.301159+00', '3b8036e6-d527-4ecf-ba6a-d5e0d4c56ce7', '2026-12-10', 'Leg day (from browser)', '', 'Squat', 0, 2, 5, 100.00, true, 8),
  ('fb65a95f-5b61-4e82-bc57-03a0e80a6533', '2026-12-13 16:53:05.301159+00', '279d5508-46d7-4ce4-b70e-cab674af181b', '2026-12-11', 'Pull day (old id)', '', 'Deadlift', 0, 1, 3, 140.00, true, 8),
  ('e972080a-1d9d-43bd-94a8-f87de331f724', '2026-12-13 16:53:05.301159+00', '8fe8470b-e163-41a6-82df-27f413dba495', '2026-12-13', 'Cloud test push', '', 'Bench press', 0, 1, 6, 70.00, false, 5),
  ('648b25ea-5812-492b-961f-bb49506de72d', '2026-12-13 16:53:05.301159+00', '8fe8470b-e163-41a6-82df-27f413dba495', '2026-12-13', 'Cloud test push', '', 'Bench press', 0, 2, 6, 70.00, false, 5)
) as v(id, created_at, workout_id, workout_date, workout_name, workout_notes,
       exercise, exercise_position, set_number, reps, weight, done, rpe)
on conflict (id) do nothing;
