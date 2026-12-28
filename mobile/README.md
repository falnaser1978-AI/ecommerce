# RepForge mobile (Expo)

The phone app for RepForge. Same Supabase project, tables and rules as the Next.js web app
in `../src`. Weights are always stored in kg; the user's unit only changes what is typed and
shown first.

## Run

```bash
npm install
npx expo start          # press i (iOS), a (Android) or w (web)
```

Needs `mobile/.env.local` with `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the same public values as the web app). Not in git.

Before you finish a change: `npm run typecheck` and `npm run lint`.

## Layout

```
src/
  app/                 routes only (Expo Router)
    _layout.tsx        providers + sign-in guard (Stack.Protected)
    (auth)/sign-in.tsx
    (tabs)/            Log, History, Account
  components/ui/       reusable building blocks: AppText, Button, Card, TextField, Screen, …
  components/account/  DeleteAccount
  components/workouts/ SetForm, ExerciseList, WorkoutCard
  features/            data per feature: Supabase calls + React Query hooks
    workouts/          useSets, useWorkouts, useAddSet (optimistic), grouping
    profile/           useUnit, useSetUnit (profiles.unit), deleteAccount
    session/           the workout being logged (id/name/date, kept on the device)
  providers/           AuthProvider, AppProviders (React Query, safe area)
  hooks/useResponsive  phone / tablet / desktop sizes, columns, max width
  theme/               colour, spacing and type tokens; useTheme (follows light/dark)
  lib/                 supabase client, units, dates, uuid, query keys, DB types
```

## Design system (shared with the web app)

Colours, font sizes, radii, spacing and the grid size live in `../design/tokens.json`, the one
source for both apps:

- **Web:** `npm run tokens` (repo root) writes `src/app/tokens.css`; Tailwind reads those
  variables (`bg-ink`, `text-muted`, `bg-danger-bg` …).
- **Mobile:** `src/theme/tokens.ts` imports the JSON directly (Metro watches `../design`).

Same fonts as the web (Anton for uppercase headings, Geist, Geist Mono), same dumbbell logo,
same faint 40px grid. The UI kit in `src/components/ui/` mirrors the web's styles: primary
ink button, outlined secondary button, zinc inputs, grey cards, red alerts, dashed empty
boxes, joined kg / lb switch. Change a colour in `tokens.json`, run `npm run tokens`, and both
apps follow.

## State

- **Server data** (sets, unit): React Query. Keys in `src/lib/queryKeys.ts`, scoped by user;
  the cache is cleared on sign-out.
- **Auth**: `AuthProvider` (Supabase session in AsyncStorage).
- **Workout in progress**: `ActiveWorkoutProvider` holds only its id, name and date; its sets
  come from the server cache, so there is one source of truth.

The app only adds rows, with one exception: "Delete account" (Account tab) deletes the signed-in
member's whole account through the `delete-account` Edge Function, after asking for the password.

## App Store

- App ID `com.fahadalnaser.repforge` (iOS and Android). It can't change after the first upload.
- Icons and splash images are drawn by `node scripts/app-icons.mjs` (repo root).
- `eas.json` has one `production` profile. Cloud builds can't read `.env.local`, so both
  `EXPO_PUBLIC_…` values must be set in EAS for the `production` environment (`eas env:set`).
- Privacy and support pages live on the website (`/privacy`, `/support`); the owner name and
  contact email are in `src/lib/legal.ts`.
