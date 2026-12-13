-- Questions I actually ask my workout data.
-- Tables: public.workout_sets (one row per set) and public.personal_records (best per exercise).
-- Run in the Supabase SQL editor. "This week" = Monday to today.
-- Weights are always stored in kg; each query also shows lb (x 2.20462).
-- Remove the user_id filter line to run across every account; in the app, RLS limits rows
-- to the signed-in user.

-- Q1. What's my heaviest set of each exercise this week?
select distinct on (lower(exercise))
  exercise, weight as heaviest_kg, round(weight * 2.20462) as heaviest_lb, reps, workout_date
from public.workout_sets
where user_id = (select id from auth.users where email = 'repforge-test@example.com')
  and workout_date >= date_trunc('week', current_date)::date
order by lower(exercise), weight desc, reps desc;

-- Answer (run 2026-12-13, week of Mon 7 Dec):
--   exercise       | heaviest_kg | heaviest_lb | reps | workout_date
--   Barbell row    |      115.00 |         254 |   10 | 2026-12-11
--   Bench press    |      150.00 |         331 |    4 | 2026-12-07
--   Deadlift       |      225.00 |         496 |    5 | 2026-12-11
--   Overhead press |       85.00 |         187 |    8 | 2026-12-07
--   Pull-up        |        0.00 |           0 |    8 | 2026-12-11   (bodyweight)
--   Squat          |      205.00 |         452 |    3 | 2026-12-09

-- Q2. How much did I lift in total (weight x reps) each day this week?
select workout_date, to_char(workout_date, 'Dy') as day,
  count(*) as sets, sum(reps) as total_reps,
  sum(weight * reps) as volume_kg, round(sum(weight * reps) * 2.20462) as volume_lb
from public.workout_sets
where user_id = (select id from auth.users where email = 'repforge-test@example.com')
  and workout_date >= date_trunc('week', current_date)::date
group by workout_date
order by workout_date;

-- Answer (run 2026-12-13):
--   workout_date | day | sets | total_reps | volume_kg | volume_lb
--   2026-12-07   | Mon |    4 |         26 |   3230.00 |      7121
--   2026-12-09   | Wed |    3 |         13 |   2515.00 |      5545
--   2026-12-11   | Fri |    3 |         23 |   2275.00 |      5016
-- Push day on Monday was the biggest day. Week total: 8,020 kg (17,681 lb).

-- Q3 (needs both tables). How close was each set to my personal record, and how hard did
-- it feel? Joins each set to its record through workout_sets.record_id.
select s.workout_date, s.exercise, s.set_number,
       s.weight || ' x ' || s.reps as set_done, s.rpe,
       pr.best_weight || ' x ' || pr.best_reps as personal_record,
       round(100 * s.weight / nullif(pr.best_weight, 0)) as pct_of_record,
       s.id = pr.set_id as is_the_record
from public.workout_sets s
join public.personal_records pr on pr.id = s.record_id
where s.weight > 0
order by s.workout_date, s.exercise_position, s.set_number;

-- Answer (run 2026-12-13; Pull-up left out because it has no weight):
--   date       | exercise       | set | set_done | rpe | record   | % of record | the record?
--   2026-12-07 | Bench press    |   1 | 135 x 8  |   7 | 150 x 4  |  90 | no
--   2026-12-07 | Bench press    |   2 | 145 x 6  |   8 | 150 x 4  |  97 | no
--   2026-12-07 | Bench press    |   3 | 150 x 4  |   9 | 150 x 4  | 100 | yes
--   2026-12-07 | Overhead press |   1 |  85 x 8  |   8 |  85 x 8  | 100 | yes
--   2026-12-09 | Squat          |   1 | 185 x 5  |   7 | 205 x 3  |  90 | no
--   2026-12-09 | Squat          |   2 | 195 x 5  |   8 | 205 x 3  |  95 | no
--   2026-12-09 | Squat          |   3 | 205 x 3  |   9 | 205 x 3  | 100 | yes
--   2026-12-11 | Deadlift       |   1 | 225 x 5  |   8 | 225 x 5  | 100 | yes
--   2026-12-11 | Barbell row    |   1 | 115 x 10 |   7 | 115 x 10 | 100 | yes
-- Weights above are kg; the percentage is the same in lb.
-- Pattern: at 90% of my record a set feels like RPE 7; at 100% it's RPE 8-9.
