# RepForge database

RepForge keeps its data in Supabase (Postgres). The main thing it remembers is **one set at
the gym**: one row in `public.workout_sets` per set you log. Rows that share a `workout_id`
make up one workout.

## The table: `workout_sets`

| Column | Type | What it holds |
|---|---|---|
| `id` | uuid | This row's own id (made automatically) |
| `created_at` | timestamptz | When the row was added |
| `updated_at` | timestamptz | When the row last changed |
| `user_id` | uuid | Whose set it is (filled in from the signed-in user) |
| `workout_id` | uuid | Groups sets into one workout |
| `workout_date` | date | The day you trained, **filter by this** |
| `workout_name` | text | e.g. "Upper body" |
| `workout_notes` | text | How it felt |
| `exercise` | text | e.g. "Bench press", **filter by this** |
| `exercise_position` | integer | Order of the exercise inside the workout |
| `set_number` | integer | 1, 2, 3… within the exercise |
| `reps` | integer | Reps done (0 or more) |
| `weight` | numeric | Weight lifted (0 or more), in the account's unit |
| `done` | boolean | Ticked off or not |

Indexes on `(user_id, workout_date)` and `(user_id, lower(exercise))` keep filtering by
date and exercise fast. A second small table, `profiles`, stores each user's unit (kg or lb).

**Security:** row-level security is on. Signed-in users can only read, add, change or delete
their own rows; signed-out visitors can't read anything.

## The 3 rows: this week (Wed 9 Dec 2026, "Upper body", in lb)

| exercise | set | reps | weight | done |
|---|---|---|---|---|
| Bench press | 1 | 8 | 135 | ✅ |
| Bench press | 2 | 6 | 145 | ✅ |
| Barbell row | 1 | 10 | 115 | ✅ |

## The SQL, in simple words

- **CREATE TABLE**: builds the empty table and says what each column holds and its type.
  See [`supabase/migrations/20261213170000_one_row_per_set.sql`](supabase/migrations/20261213170000_one_row_per_set.sql).
  ```sql
  create table public.workout_sets (
    id uuid primary key default gen_random_uuid(),
    created_at timestamptz not null default now(),
    workout_date date not null default current_date,
    exercise text not null,
    reps integer not null check (reps >= 0),
    weight numeric(6,2) not null check (weight >= 0),
    done boolean not null default false,
    ...
  );
  ```
- **INSERT**: adds rows. This is how the 3 sets above went in:
  ```sql
  insert into public.workout_sets (workout_date, workout_name, exercise, set_number, reps, weight, done, ...)
  values ('2026-12-09', 'Upper body', 'Bench press', 1, 8, 135, true), ...;
  ```
  The app does the same thing (as an *upsert*) every time you save.
- **SELECT**: asks a question and reads rows back. The two questions below are SELECTs.

## Two questions I ask my data

The full queries are in [`supabase/questions.sql`](supabase/questions.sql).

**1. What's my heaviest set of each exercise this week?**

| exercise | heaviest | reps | day |
|---|---|---|---|
| Barbell row | 115 | 10 | Wed 9 Dec |
| Bench press | 145 | 6 | Wed 9 Dec |

**2. How much did I lift in total each day this week?** (weight × reps)

| day | sets | reps | total volume |
|---|---|---|---|
| Wed 9 Dec | 3 | 24 | 3,100 lb |

Check it by hand from the 3 rows: 135×8 + 145×6 + 115×10 = 1,080 + 870 + 1,150 = **3,100**.

## Rebuilding it

Run the files in `supabase/migrations/` in order (in the Supabase SQL editor, or with
`supabase db push`). The first creates `profiles` and an older `workouts` table; the second
replaces `workouts` with `workout_sets`.
