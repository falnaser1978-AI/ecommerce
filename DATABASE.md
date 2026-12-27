# RepForge database

RepForge keeps its data in Supabase (Postgres) in two linked tables:

- **`workout_sets`**: the main thing it remembers, **one set at the gym**. One row per set
  you log; rows that share a `workout_id` make up one workout.
- **`personal_records`**: your **best set on each exercise**. The database keeps it up to
  date by itself.

Every set points to the record for its exercise, and every record points back to the set
that holds it.

## The main table: `workout_sets`

| Column | Type | What it holds |
|---|---|---|
| `id` | uuid | This row's own id (made automatically) |
| `created_at` | timestamptz | When the row was added |
| `updated_at` | timestamptz | When the row last changed |
| `user_id` | uuid | Whose set it is (filled in from the signed-in user) |
| `workout_id` | uuid | Groups sets into one workout |
| `workout_date` | date | The day you trained, **filter by this** |
| `workout_name` | text | e.g. "Push day" |
| `workout_notes` | text | Free-text notes on the workout |
| `exercise` | text | e.g. "Bench press", **filter by this** |
| `exercise_position` | integer | Order of the exercise inside the workout |
| `set_number` | integer | 1, 2, 3… within the exercise |
| `reps` | integer | Reps done (0 or more) |
| `weight` | numeric, 3 decimals | Weight lifted (0 or more), **always in kg**. 0 = bodyweight |
| `done` | boolean | Ticked off or not |
| `rpe` | smallint (whole number), 1–10 | **How it felt**: rate of perceived exertion, 1 = easy, 10 = nothing left |
| `record_id` | uuid → `personal_records.id`, required | **The link**: the personal record for this set's exercise |
| `form_video_path` | text, optional | **Planned file**: a form-check video for this set (see below). Empty for now |
| `progress_photo_url` | text, optional | Link to this set's **progress photo** in the public `progress-photos` bucket. Most sets have none (null); when set it must be an `https://` link |

Indexes on `(user_id, workout_date)` and `(user_id, lower(exercise))` keep filtering by
date and exercise fast. A small extra table, `profiles`, stores each user's chosen unit.

### Units: kg and lb, the user chooses

- **Stored in kg.** Every weight in the database is kilograms, whoever logged it.
- **Each user picks kg or lb** with the kg / lb switch in the app (saved in `profiles.unit`).
  That only changes what they see first and what they type in; it never changes the data.
- **Both are always shown**, the chosen unit first: "225 kg · 496 lb" for a kg user,
  "496 lb · 225 kg" for an lb user, for the same set.
- **Typing in lb** converts to kg before saving (135 lb → 61.235 kg). `weight` keeps 3
  decimals so it converts back to exactly 135 lb.
- 1 kg = 2.20462 lb. Converted numbers are rounded for display: one decimal below 100, whole
  numbers from 100 up.
- This document and `questions.sql` list kg first, then lb.

## The second table: `personal_records`

| Column | Type | What it holds |
|---|---|---|
| `id` | uuid | This record's own id |
| `created_at` / `updated_at` | timestamptz | When the record was first made / last changed |
| `user_id` | uuid | Whose record it is |
| `exercise` | text | One record per exercise (case doesn't matter: "Squat" = "squat") |
| `best_weight` | numeric | Heaviest weight lifted |
| `best_reps` | integer | Reps at that weight |
| `achieved_on` | date | The day you set it |
| `set_id` | uuid → `workout_sets.id` | The exact set that holds the record |

## How the two tables are linked

```
workout_sets (many)                          personal_records (one per exercise)
┌─────────────────────────────┐              ┌────────────────────────────┐
│ record_id ──────────────────┼─────────────►│ id                         │
│ id  ◄───────────────────────┼──────────────┤ set_id                     │
│ exercise, weight, reps      │              │ best_weight, best_reps,    │
└─────────────────────────────┘              │ achieved_on                │
                                             └────────────────────────────┘
```

- **Every set → its record (`record_id`)**: a required foreign key. Each row in
  `workout_sets` points to one row in `personal_records`: all three Bench press sets point to
  the one Bench press record. That's *many-to-one*.
- **Each record → its best set (`set_id`)**: the single set that holds the record, so you can
  see the date and RPE of your best lift.
- **Filled in automatically:** the app never sends `record_id`. Before a set is saved, a trigger
  finds the record for that exercise (creating it for a brand-new exercise) and fills it in.
  If you rename the exercise, the link moves to the new exercise's record. A value sent by
  the app is ignored, so a set can't be linked to someone else's record.
- **Records stay current:** after every insert, change or delete of a set, another trigger
  recalculates that exercise's record (heaviest weight; ties go to more reps). An exercise
  with no sets left loses its record.

**Security:** row-level security is on for both tables. Signed-in users can only read, add,
change or delete their own rows; signed-out visitors can't read anything.

## The rows: this week (Mon 7 – Sun 13 Dec 2026)

The main table was emptied on 13 Dec and rebuilt with 10 realistic sets: a push / legs /
pull week. The 8 rows it held before are saved in
[`supabase/backup/2026-12-13_workout_sets_before_rebuild.sql`](supabase/backup/2026-12-13_workout_sets_before_rebuild.sql)
and can be restored by running that file.

| day | workout | exercise | set | reps | weight (kg · lb) | RPE | linked record |
|---|---|---|---|---|---|---|---|
| Mon 7 | Push day | Bench press | 1 | 8 | 135 kg · 298 lb | 7 | Bench press |
| Mon 7 | Push day | Bench press | 2 | 6 | 145 kg · 320 lb | 8 | Bench press |
| Mon 7 | Push day | Bench press | 3 | 4 | 150 kg · 331 lb | 9 | Bench press ⭐ |
| Mon 7 | Push day | Overhead press | 1 | 8 | 85 kg · 187 lb | 8 | Overhead press ⭐ |
| Wed 9 | Leg day | Squat | 1 | 5 | 185 kg · 408 lb | 7 | Squat |
| Wed 9 | Leg day | Squat | 2 | 5 | 195 kg · 430 lb | 8 | Squat |
| Wed 9 | Leg day | Squat | 3 | 3 | 205 kg · 452 lb | 9 | Squat ⭐ |
| Fri 11 | Pull day | Deadlift | 1 | 5 | 225 kg · 496 lb | 8 | Deadlift ⭐ |
| Fri 11 | Pull day | Barbell row | 1 | 10 | 115 kg · 254 lb | 7 | Barbell row ⭐ |
| Fri 11 | Pull day | Pull-up | 1 | 8 | 0 (bodyweight) | 8 | Pull-up ⭐ |

⭐ = this set is the personal record. Every row has an RPE, every row is linked to a record,
and `form_video_path` is empty on every row.

## Planned file: a form-check video per set

The file this project would keep with each row is a **short form-check video** of the set
(phone filmed from the side), to compare technique on heavy sets.

- The video itself would live in **Supabase Storage**, not in the table: databases are bad at
  holding large files.
- `form_video_path` would hold its path in a storage bucket, e.g.
  `<user id>/<set id>.mp4`. It is **optional** (most sets won't be filmed) and **empty for now**.
  A blank string isn't allowed, only "no video" (null) or a real path.
- Still to build: linking one video to one set through `form_video_path`. The buckets and
  upload button below now exist per workout.

## Progress photos and videos (Supabase Storage)

Users can add **progress photos** and **progress videos**. They are kept in **two public
buckets**: anyone who has a file's link can view it.

| bucket | holds | max size | file types | who can add |
|---|---|---|---|---|
| `progress-photos` | images | 5 MB | JPEG, PNG, WebP, HEIC/HEIF, GIF | **anyone** (signed in or not) |
| `progress-videos` | videos | 50 MB | MP4, MOV (QuickTime), WebM | signed-in users, own folder only |

- **Nobody can delete or replace files from the website:** there is no delete or update rule.
- **File names:** every upload is renamed to `progress-photo-<upload time>.<ext>` or
  `progress-video-<upload time>.<ext>`, e.g. `progress-photo-1797346946853.jpg`.
- **Two places in the app use them:**
  1. **All sets tab:** each set has a **+ Photo** button. The picked image goes to
     `progress-photos` at `<user id>/sets/<set id>/progress-photo-….jpg`, its public link is
     saved in that set's `progress_photo_url`, and the picture shows in the table.
  2. **Each workout:** a **Progress photos & videos** section with **Progress photo** and
     **Progress video** buttons, files at `<user id>/<workout id>/progress-….`.
- **Images only, up to 5 MB**, for photos: anything else gets a polite message, e.g.
  *Sorry, "notes.pdf" isn't an image. Progress photos can be JPEG, PNG, WebP, HEIC or GIF.*
  The bucket enforces the same limits, so a file that skips the app's check is still refused.
- **Listing:** signed-in users can list only their own folder (the workout gallery needs it).
- Created by `supabase/migrations/20261215190000_public_progress_buckets_and_photo_link.sql`.
- **Checked (15 Dec 2026):** a signed-out visitor could add a photo but not a video, and
  couldn't delete; a signed-in user could add a video to their own folder but not another
  user's, and couldn't rename or delete files; a non-`https` link in `progress_photo_url` was
  rejected. The test was rolled back, so nothing was left.

**Checklist on the live website (15 Dec 2026):**

| check | result |
|---|---|
| Upload an image through the website (All sets → Squat, set 3 → + Photo) | ✅ "Progress photo added to Squat, set 3." |
| Storage → `progress-photos`: is the file inside? | ✅ `…/sets/<set id>/progress-photo-1797350946514.png`, image/png, 1,337 bytes |
| Table → that row: link in `progress_photo_url`? Is it the picture? | ✅ public `https://…/progress-photos/…png` link; opened in a new tab it shows the same picture, byte for byte |
| Does the picture show in the website? | ✅ thumbnail in the Progress photo column |
| A row without a file | ✅ saves fine with `progress_photo_url` = null (tested as the test user in a rolled-back transaction, so the 10 sets stayed 10); 8 of the 10 sets have no photo |
| A big video (8.3 MB .mov) in the photo field | ✅ refused politely: *Sorry, "big-workout-video.mov" isn't an image. Progress photos can be JPEG, PNG, WebP, HEIC or GIF.* Nothing was uploaded |

**No file, no problem, and a preview first (15 Dec 2026):**

- A set or workout with no photo shows a dashed placeholder tile (camera or video icon)
  instead of empty space; a photo that fails to load shows a *Photo unavailable* tile instead
  of a broken picture.
- Picking a photo (All sets → + Photo) or photos/videos (Progress photos & videos) shows a
  **preview first**, with the file name and size and "not uploaded yet". **Upload**,
  **Pick another** (swaps the file) or **Cancel**; with several files, ✕ leaves one out.
  Wrong type or too big is still refused politely before the preview.
- Checked on localhost: placeholders in the All sets table and an empty workout; a preview
  for Squat set 2, *Pick another* swapped it, *Cancel* uploaded nothing (still 2 photo
  files); a broken image link (set in the browser only) showed *Photo unavailable*.
- **Check 1, a row with no file (15 Dec 2026):** All sets has 19 sets: the 17 with no file
  each show the dashed camera tile and *+ Photo*; the 2 with photos (Deadlift set 1, Squat
  set 3) load (200 px and 320 px wide); no broken pictures.
- **Check 3, preview and swap (15 Dec 2026, localhost):** picking checklist-photo.png
  (1 KB) for Leg day, Squat set 1 showed it in the preview and as a ringed thumbnail;
  nothing reached the bucket. *Pick another* swapped it for second-photo.png (45 KB), and
  **Upload photo** stored only that one: 1 new file, 46,321 bytes, and its link in that
  set's `progress_photo_url`. The bucket now has 4 files (3 on sets, 1 on a workout).

**Older private buckets removed (15 Dec 2026):** `training-photos` and `training-videos`
(from the first version) held only 2 test files and were no longer used. At the user's
request the files and then both buckets were deleted in the Supabase dashboard, and their
two storage policies were dropped
(`supabase/migrations/20261215200000_drop_training_media_policies.sql`).

## Edge Function: AI session summary

- **Columns** (on every set row of a workout, like `workout_name`): `workout_category`
  (Strength, Hypertrophy, Power, Endurance or Mixed; null = not picked) and
  `workout_summary` (text, up to 1,000 characters; empty = none). Both are optional.
- **Function `workout-summary`** (`supabase/functions/workout-summary/index.ts`): gets one
  workout (exercises, sets, reps, weight in kg, and the user's unit) and asks a **free**
  OpenRouter model (`google/gemma-4-31b-it:free`, falling back to `z-ai/glm-5.3:free` and
  `nvidia/nemotron-3.5-lightning:free`) for a category and a 2–3 sentence motivational
  summary. It reads the key from the `OPENROUTER_API_KEY` secret.
- **Signed-in users only:** besides Supabase's token check, the function asks Supabase Auth
  who is calling; the app's public key alone gets 401 "Please sign in to get a summary."
- **In the app:** each workout has a *Session summary* box with a category menu, a summary
  box and **✨ Summarize with AI**. While waiting it shows 🤔 "Thinking about your
  session…". If the AI fails, a polite message says so and the user can still pick the
  category and write the summary by hand. The browser calls only the Edge Function, never
  OpenRouter, so the key never reaches the browser.
- **Checked (15 Dec 2026, localhost):** first try → "The AI sent an empty answer…" with the
  form still usable; after giving the model more room to answer → summary + "Strength"
  filled in and saved on Leg day; browser requests went only to `functions/v1/workout-summary`;
  without sign-in → 401.

### Your call, not the AI's

- **Session summary:** the AI's category and summary arrive as a draft (*✨ AI suggestion ·
  change anything, then save*). Nothing is saved until **Save**; **Discard** drops it.
- **Today card:** the suggested name, category and description are editable fields; they
  are saved only when the person presses **Start this workout**.
- **Checked (15 Dec 2026, localhost):** an AI draft for Push day was edited (category →
  Hypertrophy) and discarded; the database still had no category or summary for it. The
  Today card's name, category and description took edits ("My Leg Day", Power, "Heavy
  squats, my way."), tested with a canned answer in that browser tab because the free
  OpenRouter limit had been reached; it was dismissed, so nothing was added.

- **Check 2, change the AI's suggestion and save (15 Dec 2026, localhost):** the real AI
  suggested *Strength* and "Crushed push day with bench press…" for Push day. The category
  was changed to *Hypertrophy* and the summary to "My version: bench hit 4 reps at 330.7 lb
  and overhead press felt smooth. Edited before saving.", then **Save**. All 4 Push day
  rows in `workout_sets` hold the edited version, not the AI's.

### Today's suggestion (same function, `mode: "suggest"`)

- The **Today** card under *+ New workout* has **✨ Suggest with AI**. The app sends the
  user's last 6 workouts (exercises, sets, reps, weight), today's date and their unit; the AI
  plans one workout for today (3–5 exercises, 2–4 sets each, a small progression on recent
  lifts) with a category and a 2-sentence motivational summary.
- Nothing is saved until the user presses **Start this workout**: that adds it as today's
  workout with the category and summary already filled in. **↻ Another idea** asks again,
  **Dismiss** hides it.
- While waiting: 🤔 "Planning today's workout…". If the AI fails: a polite message and
  "You can still start a new workout yourself."
- **Checked live (15 Dec 2026):** on the live site the AI suggested "Push Day Return"
  (bench press 8/6/4 reps at 305/328/339 lb, overhead press 3 × 8 at 192 lb, dips 3 × 10),
  Strength. *Start this workout* added it for 15 Dec (9 sets, category and summary filled
  in), and *Summarize with AI* then replaced the plan text with a recap of the session.
  The test account now has 4 workouts and 19 sets; nothing was deleted.
- **Free models are busy:** the function tries `gemma-4-31b`, `gemma-4-26b`, `glm-5.3`,
  `muse-ember-1.1` and `nemotron-3.5-lightning` (all `:free`) in turn, 15 s each, about 50 s
  at most, and caps the model's thinking so it leaves room for the answer. Seen on
  15 Dec 2026: 429 "too many requests" from some models, one timeout, and one empty answer
  when a model spent all its tokens thinking.

## Edge Function: neglected muscle groups

`supabase/functions/neglected-muscles/index.ts`, deployed with `verify_jwt` on. Card
**Your week → 💪 What did I skip?** under *Today* in the Workouts list.

- **Input:** `{ today: "YYYY-MM-DD" }` only. The function reads the caller's own sets
  for the 7 days ending on `today` from `workout_sets`, with the caller's token, so
  row-level security returns only their rows. The browser calls only this function.
- **Counting:** each exercise is sorted into Chest, Back, Shoulders, Arms, Legs or Core
  by fixed name rules (deadlift counts for Back and Legs). The group(s) with the fewest
  sets are *neglected*. Exercises no rule knows are listed as "not counted".
- **Tip:** a free OpenRouter model (same list as the summary function, ~25 s at most)
  writes 2 sentences with 2 exercises. If it fails, a built-in tip is used
  (`tipSource: "built-in"`), so the card always answers.
- **Output:** `{ from, to, totalSets, workouts, groups: [{group, sets, exercises}],
  neglected, unmatched, tip, tipSource, model }`.
- **Checked (15 Dec 2026):** no token and the anon key alone → 401. As the test user,
  9–15 Dec: 15 sets in 3 workouts; Chest 6, Back 3, Shoulders 3, Legs 4, Arms 0, Core 0
  (matches a SQL count by exercise) → neglected **Arms & Core**, with an AI tip. The card
  showed the same on localhost.

## Edge Function: OpenRouter key check

- **Secret:** the OpenRouter API key is stored as the Edge Function secret
  `OPENROUTER_API_KEY` (Supabase → Edge Functions → Secrets). It is never in the code, in git
  or in the browser; functions read it with `Deno.env.get("OPENROUTER_API_KEY")`.
- **Function `openrouter-key-check`** (`supabase/functions/openrouter-key-check/index.ts`):
  asks OpenRouter about the key (`GET /api/v1/key`). No AI model runs, so it uses no credit.
  It replies only whether the key was accepted (and free-tier/usage facts), never the key.
- **Who can call it:** Supabase checks for a valid token first (`verify_jwt`); a request
  without one gets 401.
- **Checked (15 Dec 2026):** without a token → 401 "Missing authorization header"; with the
  app's public key → 200 "OpenRouter accepted the key." (free tier, usage 0).

## Sign-up, log in, log out (checked 17 Dec 2026)

Users sign up with an email and password, log in to see only their own data, and log out
(`src/components/AuthScreen.tsx`, `src/hooks/useSession.ts`, "Sign out" in the header).

- **Email confirmation is off** in this Supabase project: "Create an account" signs the user
  straight in.
- **Sign up** (browser, localhost): `repforge-signup@example.com` → straight into an empty
  tracker (0 workouts, no Users tab). In `auth.users`: confirmed, not an admin, 0 sets.
  Its login is in `.env.test.local`.
- **Log out** → back to the sign-in screen. **Log in** again with the same account → the tracker.
- **Check by the owner (17 Dec 2026):** the owner signed up as `test_user3@example.com` on the
  sign-up screen (15:08:53). It showed in Supabase → Authentication → Users (confirmed, not an
  admin, 0 sets). Logged out (15:09:27), then logged back in (15:11:18) and landed on the main
  view: stats, Workouts / All sets tabs, "+ New workout", Today and Your week cards.
- **Same email again** → "User already registered". **Password under 6 characters** →
  "Password should be at least 6 characters." (no account made).
- **Log in** as `repforge-test@example.com` → sees its 19 sets, all its own; wrong password →
  "Invalid login credentials". After **log out**, reading `workout_sets` is refused.

## Admins and managing users

- **Roles (17 Dec 2026, migration `20261217140000_user_roles.sql`):** `public.admins` was
  renamed to **`public.user_roles`** with a `role` column (`admin` or `user`) and `updated_at`.
  An account with no row is a User. Changing a role updates (or adds) that row; nothing is
  deleted. In the Users tab each account has a **Role** dropdown (Admin / User); your own is
  locked ("(you)") so there is always at least one admin. Function action:
  `set-role { userId, role }`.
  - Checks: as a User, user2's `set-role` → 403. The admin made user2 an Admin → user2 could
    list users. (Any admin can change other admins' roles: user2 then demoted the original
    admin in the test, and the roles were put back right away.) Back to User → user2 gets
    403 again. Changing your own role → 400; role "owner" → 400; unknown user → 404; user2
    writing its own `user_roles` row directly → blocked (42501). Final roles:
    repforge-test = Admin, everyone else = User.
- **Pausing users (17 Dec 2026):** admins have a **Pause** / **Resume** button on each User row,
  and the Status column shows **Paused**. Function action `set-paused { userId, paused }`. It
  uses a Supabase ban (`ban_duration` "876000h" to pause, "none" to resume): a paused account
  can't sign in or renew its session; its data is untouched. A login it already had keeps
  working until that token expires (up to 1 hour). You can't pause yourself or an admin.
  - Checks (`admin-users` version 5): non-admin → 403; pausing yourself → 400; a bad value →
    400. Paused user2 → its sign-in was refused ("User is banned") and renewing its old session
    was refused; the list showed it as paused. Resumed → user2 signed in again; 0 paused.
- **Deleting users (17 Dec 2026):** admins have a **Delete** button (→ "Yes, delete user") on
  each User row; function action `delete-user { userId }`. Deleting an account cascades in
  the database to its `workout_sets`, `personal_records`, `profiles` and `user_roles` rows, so
  to keep the "never delete exercise data" rule it only deletes accounts with **0 sets and 0
  records**; otherwise it refuses (409) and says how many sets and records the account has.
  You can't delete yourself or another admin (change them to User first). Photo files in
  storage are left as they are.
  - Checks (17 Dec 2026, with the owner's OK; `admin-users` version 4): the admin made two
    throwaway accounts. `repforge-keep-data@example.com` logged 1 Squat set. Non-admin delete
    → 403; deleting yourself → 400; unknown user → 404; deleting keep-data → 409 "has 1 sets
    and 1 records"; deleting `repforge-delete-me@example.com` (no data) → deleted, and it can no
    longer sign in. Afterwards: repforge-test still 19 sets / 7 records; keep-data kept as a
    test account (its login is in `.env.test.local`).
- **Resetting passwords (22 Dec 2026):** admins have a **Reset password** button on each User row;
  function action `reset-password { userId, password }`. The old password stops working and the
  account is signed out everywhere. You can't reset your own password here, or another admin's.
  The same change made Delete refuse (409) accounts with PT bookings, to keep payment history.
  - Checks (`admin-users` version 8) on a new account, `repforge-reset@example.com`: non-admin →
    403; own account → 400; too short → 400; unknown user → 404; after the reset the old password
    and the old session were refused and the new password worked.
- *Below: the first version, when the table was still called `admins`.*

- **Table `public.admins`** (`user_id`, `created_at`): who is an admin. It's a separate table,
  not a column on `profiles`, because users may edit their own profile row. Row-level
  security lets a user read only their own row, and there are no insert, update or delete
  policies, so admins are added only with SQL by the project owner:
  `insert into public.admins (user_id) select id from auth.users where email = '…';`
- **First admin:** `repforge-test@example.com` (17 Dec 2026, migration
  `20261217120000_admins.sql`).
- **Edge Function `admin-users`:** signed-in admins only (401 when signed out, 403 for
  non-admins). It uses the service-role key, which Supabase gives every function; the key never
  reaches the browser. Actions: `list` (every account, with role, status, joined and last
  sign-in), `create` (email and password, ready at once) and `invite` (Supabase emails a
  sign-up link). It never deletes users.
- **In the app:** admins see an "Admin" badge by their email and a **Users** tab with the
  user list and an "Add a user" form.
- **Admin: other users' workouts and photos (17 Dec 2026).** On the Users tab, "Workouts" opens
  that user's workouts: every set (exercise, set, reps, weight, RPE, done) and every photo
  (workout photos in `progress-photos/<user>/<workout>/`, set photos linked in
  `progress_photo_url`). The admin can upload a photo to the whole workout or to one set
  (picked photo shown first, then "Upload photo"), and delete a photo ("Delete photo" →
  "Yes, delete"). Function actions: `workouts`, `upload-url` (one-time signed upload link into
  that user's folder; the workout or set must be theirs), `link-photo`, `delete-photo`.
  - Deleting a photo removes the file and clears any set's `progress_photo_url` that pointed to
    it (an update). Workouts and sets are never deleted. There is still **no storage delete
    policy**: ordinary users can't delete files; only this admin-only function can.
  - Checks: the admin saw the test account's 4 workouts / 19 sets and user2's 0. Uploaded a new
    test PNG to Pull day, saw it listed, deleted it (gone; deleting again → 404). Uploaded and
    linked a new test PNG on a set without a photo, deleted it → link back to null. Wrong
    user's workout, a path outside the user's folder, or a non-image → 400. As user2 (not admin):
    `workouts`, `upload-url`, `delete-photo` → 403. Afterwards: still 19 sets, 3 set photos and
    the same 4 files; no existing photo was touched.
- **Checks (17 Dec 2026):** no token → 401; anon key → 401; as admin, `list` returned the
  1 account; a bad email or a short password → 400; a signed-in user inserting into
  `admins` → blocked (42501).
- **Second test user (17 Dec 2026):** the admin added `repforge-user2@example.com` (not an
  admin, no workouts) with `create`; its login is in `.env.test.local`. It signed in, then:
  saw 0 `admins` rows, couldn't add itself (42501), got 403 "Admins only." for `list` and
  `create`, and saw 0 sets (not the admin's). Adding the same email again → 400.

## The SQL, in simple words

- **CREATE TABLE**: builds an empty table and says what each column holds and its type.
  See [`supabase/migrations/`](supabase/migrations/).
- **INSERT**: adds rows. The 10 sets above went in with one `insert`; the app does the same
  (as an *upsert*) every time you save.
- **SELECT**: asks a question and reads rows back. The questions below are SELECTs.
- **UPDATE**: changes values in rows that already exist (e.g. correcting reps).
- **DELETE**: removes rows. Used once, with permission, to empty the main table before the
  rebuild. Exercise data is otherwise never deleted (see `CLAUDE.md`).
- **ALTER TABLE**: changes a table's shape, e.g. adding `rpe`, `record_id` and
  `form_video_path`.
- **JOIN**: combines two tables in one question, matching `workout_sets.record_id` to
  `personal_records.id` (question 3).

## Questions I ask my data

The full queries and answers are in [`supabase/questions.sql`](supabase/questions.sql).

**1. What's my heaviest set of each exercise this week?**

| exercise | heaviest (kg · lb) | reps | day |
|---|---|---|---|
| Barbell row | 115 kg · 254 lb | 10 | Fri 11 |
| Bench press | 150 kg · 331 lb | 4 | Mon 7 |
| Deadlift | 225 kg · 496 lb | 5 | Fri 11 |
| Overhead press | 85 kg · 187 lb | 8 | Mon 7 |
| Pull-up | bodyweight | 8 | Fri 11 |
| Squat | 205 kg · 452 lb | 3 | Wed 9 |

**2. How much did I lift in total each day this week?** (weight × reps)

| day | sets | reps | total volume |
|---|---|---|---|
| Mon 7 | 4 | 26 | 3,230 kg · 7,121 lb |
| Wed 9 | 3 | 13 | 2,515 kg · 5,545 lb |
| Fri 11 | 3 | 23 | 2,275 kg · 5,016 lb |

Week total: 8,020 kg · 17,681 lb. Check Monday by hand (kg): 135×8 + 145×6 + 150×4 + 85×8 =
1,080 + 870 + 600 + 680 = **3,230 kg**, and 3,230 × 2.20462 = **7,121 lb**.

**3. (Needs both tables) How close was each set to my personal record, and how hard did it
feel?** Each set is joined to its record through `record_id`.

| set | RPE | record | % of record |
|---|---|---|---|
| Bench 135 kg (298 lb) × 8 | 7 | 150 kg (331 lb) × 4 | 90% |
| Bench 145 kg (320 lb) × 6 | 8 | 150 kg (331 lb) × 4 | 97% |
| Bench 150 kg (331 lb) × 4 | 9 | 150 kg (331 lb) × 4 | 100% ⭐ |
| Squat 185 kg (408 lb) × 5 | 7 | 205 kg (452 lb) × 3 | 90% |
| Squat 195 kg (430 lb) × 5 | 8 | 205 kg (452 lb) × 3 | 95% |
| Squat 205 kg (452 lb) × 3 | 9 | 205 kg (452 lb) × 3 | 100% ⭐ |

The percentage is the same in kg or lb. The other loaded sets (Overhead press, Deadlift,
Barbell row) are each the record, at 100%.
**What it tells me:** at about 90% of my best a set feels like RPE 7, and at my best it's RPE
8–9. That's a useful guide for picking warm-up and working weights.

## Security check (Supabase security advisor, 13 Dec 2026)

> **Added 15 Dec 2026, chosen on purpose for now:** the `progress-photos` bucket lets
> **anyone, even signed-out visitors, add images**, and both progress buckets are public, so
> anyone with a link can view a file. Someone could fill the bucket with unwanted images (up to
> 5 MB each); nobody can delete them from the website. Tighten this to signed-in users before
> real people use the app.

Supabase's security advisor gave 3 warnings (checked twice on 13 Dec, same result both times).
In my own words:

1. **A built-in helper function can be run by anyone, even without signing in.**
   `rls_auto_enable()` is a Supabase helper that turns on row-level security for new tables.
   It runs with admin rights, and right now anyone who has the app's public key can call it
   through the API. It only switches security *on*, so it can't leak data, but nobody outside
   the database needs to call it. Fix: remove the right for signed-out visitors (`anon`) to
   run it. [Advisor note](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable)
2. **Signed-in users can run that same helper.** Same function and same risk, but for
   signed-in users (`authenticated`). Fix: remove their right to run it too.
   [Advisor note](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable)
3. **Leaked-password protection is off.** When someone signs up or changes their password,
   Supabase can check it against a list of passwords already leaked in data breaches
   (HaveIBeenPwned) and refuse it. That check is turned off, so a user could pick a password
   that attackers already have. Fix: turn on "Leaked password protection" under
   Authentication → Settings in the Supabase dashboard (it may need a paid plan).
   [Advisor note](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection)

None of the warnings are about RepForge's own tables: both have row-level security, and the
tests showed users can't see or change each other's sets or records. The performance
advisor only notes that the new `record_id` index hasn't been used yet, which is expected on
a 10-row table.

## Rebuilding it

Run the files in `supabase/migrations/` in order (in the Supabase SQL editor, or with
`supabase db push`):
1. creates `profiles` and an older `workouts` table,
2. replaces `workouts` with `workout_sets`,
3. adds the `rpe` column and the `personal_records` table with its trigger,
4. links every set to its record (`record_id`) and adds `form_video_path`.

The app's **All sets** tab lists every row of `workout_sets` with its RPE, and marks the set
that holds each personal record with ⭐ (it joins each set to its record through `record_id`).
Editing RPE and uploading videos aren't in the app yet. Saving from the app leaves RPE and
video values untouched and fills `record_id` automatically.

## PT sessions: `services`, `trainers`, `trainer_hours`, `pt_bookings`, `payment_events`

- **`services`**: what a customer books: name, description, `price` (KWD), `is_active`. The price
  charged comes from here. To change one, update the row; bookings already made keep their price.
  Every service is 60 minutes and every trainer offers all of them.
- **`trainers`**: name, gender, specialty, bio, `is_active` (set to false to hide one).
  `price_kwd` is no longer used.
- **`trainer_hours`**: weekly hours per trainer in Kuwait time (`weekday` 0 = Sunday). The
  database cuts them into 60-minute slots for the next 14 days (`pt_slots`).
- **`pt_bookings`**: one row per booking, with its `service_id`, the price at the time of booking, the MyFatoorah
  `invoice_id` and a `payment_status`:

| `payment_status` | Badge | Meaning |
|---|---|---|
| `pending` | grey | Slot held for 20 minutes, payment page not opened yet |
| `awaiting_payment` | amber | Payment page opened, no result yet |
| `paid` | green | MyFatoorah confirmed the payment |
| `failed` | red | Card declined; the slot is free again |
| `expired` | outline | Not paid in time; the slot is free again |
| `cancelled` | outline | Cancelled by the customer before paying |
| `refund_due` | purple | Money owed back: paid too late and the slot was gone, or MyFatoorah cancelled a refund |
| `refunded` | blue | MyFatoorah accepted the full refund. Its team pays it out, so the money can take days |

- **`payment_events`**: the audit log. A trigger adds one row for every `payment_status` change:
  when, old and new status, `source` (`webhook`, `cron`, `refund`, `customer`, `initiate-payment`,
  `migration`, or `sql:<role>` for a change by hand), the user if there is one, and a note. App users
  can't read or write it directly; admins see it as "Payment history" in the Bookings tab.

Who may change `payment_status` (a trigger refuses any other step):

| Edge Function | Sign-in | Does |
|---|---|---|
| `pt-sessions` | user | Holds a slot (`pending`), cancels, lists bookings for admins |
| `initiate-payment` | user | Takes only `{ bookingId }`, reads the price from the database, opens the payment page (`awaiting_payment`). A double tap gets the same page |
| `payment-webhook` | none | Called by MyFatoorah. Believes nothing in the message: asks MyFatoorah, then sets `paid` or `failed`. Repeats change nothing. If MyFatoorah cancels a refund, sets `refund_due` |
| `expire-bookings` | cron secret in Vault | Every minute (pg_cron job `pt-expire-bookings`). Asks MyFatoorah first, so a payment whose webhook got lost still becomes `paid`; otherwise `expired` |
| `refund-payment` | admin | Takes only `{ bookingId }`. Asks MyFatoorah for a full refund, then sets `refunded`. Repeated clicks make one refund; a refused refund changes nothing |

When a member deletes their account (Edge Function `delete-account`), their unpaid bookings are
cancelled and all their bookings stay with `user_id` null. Their id is also cleared from
`payment_events`. Paid sessions are not refunded automatically.

Two unique indexes stop double-booking: one live booking per trainer and time, and per user and
time. Users can read services, trainers and their own bookings, admins can read all bookings, and neither can
write. Both screens update live through Supabase Realtime, which follows the same read rules.
