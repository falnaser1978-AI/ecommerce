-- Two questions I actually ask my workout data.
-- Table: public.workout_sets (one row per logged set). Run in the Supabase SQL editor.
-- "This week" = Monday to today. Weights are in the account's unit (lb for the test account).
-- Remove the user_id filter line to run across every account; in the app, RLS limits rows to the signed-in user.

-- Q1. What's my heaviest set of each exercise this week?
select distinct on (lower(exercise))
  exercise, weight as heaviest_weight, reps, workout_date
from public.workout_sets
where user_id = (select id from auth.users where email = 'repforge-test@example.com')
  and workout_date >= date_trunc('week', current_date)::date
order by lower(exercise), weight desc, reps desc;

-- Answer (run 2026-12-13, week of Mon 7 Dec):
--   exercise     | heaviest_weight | reps | workout_date
--   Barbell row  |          115.00 |   10 | 2026-12-09
--   Bench press  |          145.00 |    6 | 2026-12-09
--   Deadlift     |          140.00 |    3 | 2026-12-11
--   Squat        |          100.00 |    5 | 2026-12-10

-- Q2. How much did I lift in total (weight x reps) each day this week?
select workout_date, to_char(workout_date, 'Dy') as day,
  count(*) as sets, sum(reps) as total_reps, sum(weight * reps) as total_volume
from public.workout_sets
where user_id = (select id from auth.users where email = 'repforge-test@example.com')
  and workout_date >= date_trunc('week', current_date)::date
group by workout_date
order by workout_date;

-- Answer (run 2026-12-13):
--   workout_date | day | sets | total_reps | total_volume
--   2026-12-09   | Wed |    3 |         24 |      3100.00
--   2026-12-10   | Thu |    2 |         10 |      1000.00
--   2026-12-11   | Fri |    1 |          3 |       420.00
--   2026-12-13   | Sun |    2 |         12 |       840.00
-- Wednesday's upper-body session was the biggest day: 3,100 lb moved.
