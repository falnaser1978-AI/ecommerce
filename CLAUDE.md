@AGENTS.md

# RepForge: project instructions

## Rules

- **Do not delete any exercise.** Never remove exercise data: no `DELETE` on
  `public.workout_sets` or `public.personal_records`, no dropping or truncating those
  tables, no removing exercises or sets through the app or the browser. This covers test
  and sample data too. If a task seems to need a deletion, stop and ask first, and say
  exactly which rows would go.
  One exception, agreed 27 Dec 2026: a member may delete their own account, with its sets and
  records, through "Delete account" in the phone app. Don't use it on any account yourself, test
  accounts included, without asking first.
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
  - **Roles:** `public.user_roles` holds each account's role (`admin` / `user`, no row = user;
    changes are updates, never deletes). `repforge-test@example.com` is admin; admins pick roles
    in the Users tab (not their own). Edge Function `admin-users` (admins only, service-role key on the server) lists,
    creates and invites users for the "Users" tab, and lets the admin view any user's workouts
    and upload or delete their workout/set photos. It can delete a user only if that account
    has no sets, no records (deleting a user cascades to them) and no PT bookings; never
    yourself or an admin. It can set a new password for a user (`reset-password`; signs them out
    everywhere); never your own or an admin's.
    It can pause/resume a user (Supabase ban: no sign-in, data kept); never yourself or an admin.
    It never deletes workouts or sets; photo deletes happen only there (no storage delete
    policy for users).
  - **PT sessions:** `services` (4 samples; `price` in KWD is what gets charged), `trainers`
    (6 made-up samples, 3 male and 3 female), `trainer_hours`
    (weekly hours, Kuwait time) and `pt_bookings` ("PT sessions" tab, website only). Users can only
    read. Edge Functions: `pt-sessions` holds a slot, `initiate-payment` (input: only a booking id)
    opens the MyFatoorah page, `payment-webhook` sets paid/failed after asking MyFatoorah, and
    `expire-bookings` (pg_cron, every minute) expires the rest. `refund-payment` (admins only) refunds
    in full. They share `_shared/payments.ts`: redeploy all five when it changes, `payment-webhook`
    and `expire-bookings` with verify_jwt off. Every `payment_status`
    change is logged in `payment_events` with its `source`. Secrets `MYFATOORAH_API_KEY` and
    `MYFATOORAH_MODE` (`live` = real money, anything else = test). Bookings change status, never
    get deleted; an admin can't delete an account with bookings. `refund_due` = money owed back; `refunded` = MyFatoorah
    accepted the refund (it needs refund balance in the MyFatoorah account).
    Admins see everyone's bookings in the "Bookings" tab (refund button, payment history; `AdminBookings.tsx`, action
    `admin-list`, admin role checked on the server); it and the customer's screen update live.
  - **Delete account:** Edge Function `delete-account` (phone app, Account tab; Apple requires it).
    Only the caller's own account, password asked again, never an admin. Photos, videos, sets and
    records go; bookings and `payment_events` stay without the member's id (`pt_bookings.user_id`
    null, shown to admins as "Unknown account"). It refunds nothing.
  - **Units:** `weight` is always stored in kg. The user's unit only picks which unit is shown
    first and typed in; the app always shows both kg and lb. Convert at the edges
    (`toKg`, `kgTo`, `formatBoth` in `src/lib/gym.ts`), never store lb.
  - Schema changes go in `supabase/migrations/`. See `DATABASE.md` for the tables and
    `supabase/questions.sql` for saved queries.
- **Mobile app:** Expo (SDK 58, Expo Router, React Native) in `mobile/`, same Supabase project.
  Sign-in, log sets, history, unit. Read `mobile/AGENTS.md` and `mobile/README.md` first.
- **Design system:** `design/tokens.json` is the one source for colours, sizes and fonts in both
  apps. After editing it run `npm run tokens` (writes `src/app/tokens.css`; don't edit that by
  hand). The Expo app imports the JSON directly.
- **Hosting:** Vercel. Pushes to `main` on GitHub (`falnaser1978-AI/ecommerce`) deploy to
  https://ecommerce-two-phi-25.vercel.app.
- **Test account:** `repforge-test@example.com`, credentials in `.env.test.local`. Its
  19 sets are kept on purpose: Push day, Leg day, Pull day (week of 7 Dec 2026, 10 sets)
  and the AI-suggested Push Day Return (15 Dec 2026, 9 sets). A backup
  of the earlier 8 rows is in `supabase/backup/`.
- **Second test user:** `repforge-user2@example.com` (not an admin, no sets), added 17 Dec 2026
  through `admin-users`; credentials in `.env.test.local`. Use it to check admins-only rules.
- **Sign-up test user:** `repforge-signup@example.com` (not an admin, no sets), made 17 Dec 2026
  with the "Create an account" form; credentials in `.env.test.local`. Email confirmation is
  off, so sign-up logs straight in.
- **Delete-guard test user:** `repforge-keep-data@example.com` (not an admin, 1 Squat set, 1
  record), added 17 Dec 2026; credentials in `.env.test.local`. It shows that accounts with
  workout data can't be deleted. Keep it.
- **Password-reset test user:** `repforge-reset@example.com` (not an admin, no data), added
  22 Dec 2026; credentials in `.env.test.local`.
- **App Store reviewer account:** `repforge-review@example.com` (not an admin, 10 sample sets in
  Leg day and Push day), added 28 Dec 2026 for Apple's reviewers; credentials in `.env.test.local`
  (`REVIEW_USER_…`). Keep it, and don't change its password while the app is in review.
