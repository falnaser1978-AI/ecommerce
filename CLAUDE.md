@AGENTS.md

# RepForge: project instructions

## Rules

- **Do not delete any exercise.** Never remove exercise data: no `DELETE` on
  `public.workout_sets` or `public.personal_records`, no dropping or truncating those
  tables, no removing exercises or sets through the app or the browser. This covers test
  and sample data too. If a task seems to need a deletion, stop and ask first, and say
  exactly which rows would go.
- Change data by adding or updating rows (or adding columns), not by deleting.
- Commit or push only when asked.
- Keep `.env.local` and `.env.test.local` out of git, and don't repeat the test password.

## Project scope

RepForge is a gym tracker: log workouts, exercises, sets, reps and weight, and see
personal records.

- **App:** Next.js 16 (App Router, TypeScript, Tailwind v4, React 19), code in `src/`.
  Read `node_modules/next/dist/docs/` before changing Next.js code (see AGENTS.md).
- **Data:** Supabase project `dgiyndpxjqhwnhtpvucb` with email/password sign-in and
  row-level security on every table.
  - `workout_sets`: one row per set (the main table), with `rpe`, an optional
    `form_video_path`, and a required `record_id` filled in by a trigger.
  - `personal_records`: best set per exercise, kept up to date by triggers on `workout_sets`.
    Every set points to its exercise's record.
  - `profiles`: each user's chosen unit (kg or lb).
  - **Storage:** public buckets `progress-photos` (images, 5 MB, anyone can add) and
    `progress-videos` (videos, 50 MB, signed-in users, own folder). Files are named
    `progress-photo-<time>.<ext>` / `progress-video-<time>.<ext>`. A set's photo link is in
    `workout_sets.progress_photo_url`. No delete policy: ask before adding one
    (`src/lib/progressMedia.ts`). The old private
    `training-*` buckets were deleted on 15 Dec 2026.
  - **AI summary:** Edge Function `workout-summary` calls free OpenRouter models with the
    `OPENROUTER_API_KEY` secret: it fills `workout_category` / `workout_summary`, and with
    `mode: "suggest"` plans today's workout (Today card, saved only on "Start this workout"). The browser
    calls only the Edge Function. Edge Function `neglected-muscles` reads the user's
    last 7 days and names the muscle group with the fewest sets ("Your week" card).
    Deploy functions with the Supabase connector (no CLI).
  - **Units:** `weight` is always stored in kg. The user's unit only picks which unit is shown
    first and typed in; the app always shows both kg and lb. Convert at the edges
    (`toKg`, `kgTo`, `formatBoth` in `src/lib/gym.ts`), never store lb.
  - Schema changes go in `supabase/migrations/`. See `DATABASE.md` for the tables and
    `supabase/questions.sql` for saved queries.
- **Hosting:** Vercel. Pushes to `main` on GitHub (`falnaser1978-AI/ecommerce`) deploy to
  https://ecommerce-two-phi-25.vercel.app.
- **Test account:** `repforge-test@example.com`, credentials in `.env.test.local`. Its
  19 sets are kept on purpose: Push day, Leg day, Pull day (week of 7 Dec 2026, 10 sets)
  and the AI-suggested Push Day Return (15 Dec 2026, 9 sets). A backup
  of the earlier 8 rows is in `supabase/backup/`.
