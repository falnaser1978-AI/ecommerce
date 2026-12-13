# RepForge database

RepForge keeps its data in Supabase (Postgres) in two tables:

- **`workout_sets`**: the main thing it remembers, **one set at the gym**. One row per set
  you log; rows that share a `workout_id` make up one workout.
- **`personal_records`**: your **best set on each exercise**. The database keeps it up to
  date by itself.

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
| `workout_notes` | text | Free-text notes on the workout |
| `exercise` | text | e.g. "Bench press", **filter by this** |
| `exercise_position` | integer | Order of the exercise inside the workout |
| `set_number` | integer | 1, 2, 3… within the exercise |
| `reps` | integer | Reps done (0 or more) |
| `weight` | numeric | Weight lifted (0 or more), in the account's unit |
| `done` | boolean | Ticked off or not |
| `rpe` | smallint (whole number), 1–10 | **How it felt**: rate of perceived exertion, 1 = easy, 10 = nothing left |

Indexes on `(user_id, workout_date)` and `(user_id, lower(exercise))` keep filtering by
date and exercise fast. A second small table, `profiles`, stores each user's unit (kg or lb).

## The second table: `personal_records`

| Column | Type | What it holds |
|---|---|---|
| `id` | uuid | This record's own id |
| `created_at` / `updated_at` | timestamptz | When the record was first made / last beaten |
| `user_id` | uuid | Whose record it is |
| `exercise` | text | One record per exercise (case doesn't matter: "Squat" = "squat") |
| `best_weight` | numeric | Heaviest weight lifted |
| `best_reps` | integer | Reps at that weight |
| `achieved_on` | date | The day you set it |
| `set_id` | uuid → `workout_sets.id` | The exact set that holds the record |

### How the two tables connect

```
workout_sets (many)                          personal_records (one per exercise)
┌─────────────────────────────┐              ┌────────────────────────────┐
│ id  ◄───────────────────────┼──────────────┤ set_id                     │
│ user_id + exercise ─────────┼─────────────►│ user_id + exercise (unique)│
│ weight, reps, workout_date  │   copied to  │ best_weight, best_reps,    │
└─────────────────────────────┘              │ achieved_on                │
                                             └────────────────────────────┘
```

Right now there are 4 records: Barbell row 115 × 12, Bench press 145 × 6, Deadlift 140 × 3,
Squat 100 × 5.

- **By exercise:** every set of "Bench press" belongs to your one "Bench press" record. That's
  a *one-to-many* link: one record, many sets.
- **By `set_id`:** a foreign key pointing at the single set row that holds the record, so you
  can `join` back to see the date, workout and RPE of that set. If that set is deleted,
  `set_id` is cleared rather than the record vanishing, and the record is recalculated.
- **Kept in step automatically:** a trigger on `workout_sets` runs after every insert, change
  or delete and recalculates the record for that exercise (heaviest weight; ties go to more
  reps). The app doesn't have to do anything.

**Security:** row-level security is on for both tables. Signed-in users can only read, add, change or delete
their own rows; signed-out visitors can't read anything.

## The rows: this week (in lb)

The table holds 8 rows in 4 workouts. The main 3 are Wednesday's "Upper body" session:

| exercise | set | reps | weight | done | RPE |
|---|---|---|---|---|---|
| Bench press | 1 | 8 | 135 | ✅ | 7 |
| Bench press | 2 | 6 | 145 | ✅ | 9 |
| Barbell row | 1 | **12** | 115 | ✅ | 8 |

The other 5 rows are earlier test workouts, kept so the app has a fuller week:

| day | workout | exercise | set | reps | weight | RPE |
|---|---|---|---|---|---|---|
| Thu 10 Dec | Leg day | Squat | 1 | 5 | 100 | 7 |
| Thu 10 Dec | Leg day | Squat | 2 | 5 | 100 | 8 |
| Fri 11 Dec | Pull day | Deadlift | 1 | 3 | 140 | 8 |
| Sun 13 Dec | Cloud test push | Bench press | 1 | 6 | 70 | 5 |
| Sun 13 Dec | Cloud test push | Bench press | 2 | 6 | 70 | 5 |

Every row has an RPE value.

**Changed a row:** the Barbell row set was first logged as 10 reps and corrected to 12:
```sql
update public.workout_sets set reps = 12
where workout_name = 'Upper body' and exercise = 'Barbell row' and set_number = 1;
```
In the Table Editor that row now shows `reps` 12, while `created_at` still says 9 Dec. It is
the only row whose lifting data (exercise, weight, reps) changed. The Barbell row personal
record changed to 115 × 12 on its own.

Every row's `updated_at` is newer than its `created_at`, because filling in `rpe` also counts
as a change. The Barbell row's `updated_at` (16:48:26 UTC on 13 Dec) is the reps fix itself.

**Added a column:** `rpe` (how it felt) didn't exist at first:
```sql
alter table public.workout_sets add column rpe smallint check (rpe between 1 and 10);
```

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
- **INSERT**: adds rows. This is how the Wednesday sets went in:
  ```sql
  insert into public.workout_sets (workout_date, workout_name, exercise, set_number, reps, weight, done, ...)
  values ('2026-12-09', 'Upper body', 'Bench press', 1, 8, 135, true), ...;
  ```
  The app does the same thing (as an *upsert*) every time you save.
- **SELECT**: asks a question and reads rows back. The two questions below are SELECTs.
- **UPDATE**: changes values in rows that already exist (the Barbell row fix above).
- **ALTER TABLE**: changes the table's shape, e.g. adding the `rpe` column.

## Two questions I ask my data

The full queries are in [`supabase/questions.sql`](supabase/questions.sql).

**1. What's my heaviest set of each exercise this week?**

| exercise | heaviest | reps | day |
|---|---|---|---|
| Barbell row | 115 | 12 | Wed 9 Dec |
| Bench press | 145 | 6 | Wed 9 Dec |
| Deadlift | 140 | 3 | Fri 11 Dec |
| Squat | 100 | 5 | Thu 10 Dec |

**2. How much did I lift in total each day this week?** (weight × reps)

| day | sets | reps | total volume |
|---|---|---|---|
| Wed 9 Dec | 3 | 26 | 3,330 lb |
| Thu 10 Dec | 2 | 10 | 1,000 lb |
| Fri 11 Dec | 1 | 3 | 420 lb |
| Sun 13 Dec | 2 | 12 | 840 lb |

Week total: 5,590 lb. Check Wednesday by hand from its 3 rows: 135×8 + 145×6 + 115×12 = 1,080 + 870 + 1,380 = **3,330**.
(It was 3,100 before the Barbell row set was corrected from 10 to 12 reps.)

## Rebuilding it

Run the files in `supabase/migrations/` in order (in the Supabase SQL editor, or with
`supabase db push`):
1. creates `profiles` and an older `workouts` table,
2. replaces `workouts` with `workout_sets`,
3. adds the `rpe` column and the `personal_records` table with its trigger.

The app doesn't show RPE or personal records yet; they live in the database. Saving from
the app leaves RPE values untouched.
