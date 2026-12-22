"use client";

import { useMemo, useRef, useState } from "react";
import { SaveStatus, useGymStore } from "@/hooks/useGymStore";
import { useSession } from "@/hooks/useSession";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { createClient } from "@/lib/supabase/client";
import {
  allExerciseNames,
  daysAgo,
  formatBoth,
  formatDate,
  newWorkout,
  parseData,
  setCount,
  today,
  uid,
  Workout,
  workoutsToKg,
  workoutVolume,
} from "@/lib/gym";
import { returnedBookingId } from "@/lib/ptApi";
import { withUuids } from "@/lib/rows";
import AdminBookings from "./AdminBookings";
import AdminUsers from "./AdminUsers";
import AllSets from "./AllSets";
import AuthScreen from "./AuthScreen";
import Logo from "./Logo";
import TodaySuggestion from "./TodaySuggestion";
import NeglectedMuscles from "./NeglectedMuscles";
import PtSessions from "./PtSessions";
import WorkoutEditor from "./WorkoutEditor";

/** Shows the sign-in screen until there is a session, then the tracker. */
export default function GymTracker() {
  const session = useSession();
  if (session === undefined) {
    return <p className="p-6 text-sm text-zinc-500">Loading…</p>;
  }
  if (!session) return <AuthScreen />;
  return (
    <Tracker
      key={session.user.id}
      userId={session.user.id}
      email={session.user.email ?? ""}
    />
  );
}

function Tracker({ userId, email }: { userId: string; email: string }) {
  const {
    data,
    loaded,
    loadError,
    status,
    saveError,
    update,
    retry,
    localWorkouts,
    importLocal,
    dismissLocal,
  } = useGymStore(userId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"workouts" | "sets" | "pt" | "bookings" | "users">(() =>
    // Coming back from the payment page. Tracker only ever renders in the browser.
    returnedBookingId() ? "pt" : "workouts",
  );
  const isAdmin = useIsAdmin(userId);
  const fileRef = useRef<HTMLInputElement>(null);

  const workouts = useMemo(
    () =>
      [...data.workouts].sort(
        (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id),
      ),
    [data.workouts],
  );
  const selected = workouts.find((w) => w.id === selectedId) ?? null;
  const exerciseNames = useMemo(() => allExerciseNames(data.workouts), [data.workouts]);

  const totals = useMemo(() => {
    // Only read the clock once data is loaded on the client (never during prerender).
    const weekAgo = loaded ? daysAgo(7) : null;
    return {
      workouts: data.workouts.length,
      thisWeek: weekAgo ? data.workouts.filter((w) => w.date > weekAgo).length : 0,
      volume: data.workouts.reduce((s, w) => s + workoutVolume(w), 0),
    };
  }, [data.workouts, loaded]);

  const addWorkout = (w: Workout) => {
    update((d) => ({ ...d, workouts: [...d.workouts, w] }));
    setSelectedId(w.id);
    setView("workouts");
  };

  const repeatWorkout = (w: Workout) =>
    addWorkout({
      id: uid(),
      name: w.name,
      date: today(),
      notes: "",
      exercises: w.exercises.map((ex) => ({
        id: uid(),
        name: ex.name,
        sets: ex.sets.map((s) => ({ ...s, id: uid(), done: false })),
      })),
    });

  const saveWorkout = (w: Workout) =>
    update((d) => ({ ...d, workouts: d.workouts.map((x) => (x.id === w.id ? w : x)) }));

  const deleteWorkout = (id: string) => {
    update((d) => ({ ...d, workouts: d.workouts.filter((x) => x.id !== id) }));
    setSelectedId(null);
  };

  const exportData = () => {
    // Weights are stored in kg, so the file says kg whatever unit is chosen for display.
    const blob = new Blob([JSON.stringify({ ...data, unit: "kg" }, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `repforge-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (file: File) => {
    const parsed = parseData(await file.text());
    if (!parsed.workouts.length) {
      alert("That file has no workouts in it.");
      return;
    }
    if (
      confirm(
        `Replace all workouts in your account with the ${parsed.workouts.length} in this file?`,
      )
    ) {
      update((d) => ({
        ...d,
        workouts: workoutsToKg(parsed.workouts, parsed.unit).map(withUuids),
      }));
      setSelectedId(null);
    }
  };

  const btn =
    "rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Logo />
        <div className="flex flex-wrap items-center gap-2">
          <SaveIndicator status={status} error={saveError} onRetry={retry} />
          <div
            role="group"
            aria-label="Show weights first in"
            title="Your weights always show in both units. Pick which one comes first and which one you type in."
            className="flex overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700"
          >
            {(["kg", "lb"] as const).map((u) => (
              <button
                key={u}
                aria-pressed={data.unit === u}
                onClick={() => update((d) => ({ ...d, unit: u }))}
                className={`px-3 py-1.5 ${
                  data.unit === u
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {u}
              </button>
            ))}
          </div>
          <button className={btn} onClick={exportData}>
            Export
          </button>
          <button className={btn} onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importData(f);
              e.target.value = "";
            }}
          />
          <div className="flex items-center gap-2 border-l border-zinc-300 pl-2 dark:border-zinc-700">
            <span className="hidden max-w-[180px] truncate text-sm text-zinc-500 sm:inline" title={email}>
              {email}
            </span>
            {isAdmin && (
              <span className="rounded bg-ink px-1.5 py-0.5 text-xs font-medium text-on-ink">Admin</span>
            )}
            <button className={btn} onClick={() => createClient().auth.signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </header>

      {localWorkouts.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border border-ink/30 bg-surface px-4 py-3 text-sm">
          <span>
            {localWorkouts.length === 1
              ? "1 workout is"
              : `${localWorkouts.length} workouts are`}{" "}
            saved only in this browser. Add {localWorkouts.length === 1 ? "it" : "them"} to your
            account?
          </span>
          <div className="flex gap-2">
            <button
              onClick={importLocal}
              className="rounded-md bg-ink px-3 py-1.5 font-medium text-on-ink hover:bg-ink/80"
            >
              Add to my account
            </button>
            <button onClick={dismissLocal} className={btn}>
              Not now
            </button>
          </div>
        </div>
      )}

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Workouts" value={totals.workouts.toString()} />
        <Stat label="Last 7 days" value={totals.thisWeek.toString()} />
        <Stat label="Total volume" value={formatBoth(totals.volume, data.unit)} />
      </div>

      <div
        role="tablist"
        aria-label="View"
        className="mb-4 inline-flex max-w-full overflow-x-auto rounded-md border border-zinc-300 text-sm dark:border-zinc-700"
      >
        {(
          [
            ["workouts", "Workouts"],
            ["sets", "All sets"],
            ["pt", "PT sessions"],
            ...(isAdmin ? ([["bookings", "Bookings"], ["users", "Users"]] as const) : []),
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => setView(v)}
            className={`shrink-0 px-4 py-1.5 ${
              view === v
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {view === "users" && isAdmin ? (
        <AdminUsers myId={userId} />
      ) : view === "bookings" && isAdmin ? (
        <AdminBookings />
      ) : view === "pt" ? (
        <PtSessions userId={userId} />
      ) : loadError ? (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          Couldn&apos;t load your workouts: {loadError}
        </p>
      ) : !loaded ? (
        <p className="text-sm text-zinc-500">Loading your workouts…</p>
      ) : view === "sets" ? (
        <AllSets userId={userId} unit={data.unit} status={status} />
      ) : (
        <div className="grid gap-6 md:grid-cols-[280px_1fr]">
          <aside className={`space-y-3 ${selected ? "hidden md:block" : ""}`}>
            <button
              onClick={() => addWorkout(newWorkout())}
              className="w-full rounded-md bg-ink px-4 py-2 text-sm font-medium text-on-ink hover:bg-ink/80"
            >
              + New workout
            </button>
            <TodaySuggestion workouts={workouts} unit={data.unit} onStart={addWorkout} />
            <NeglectedMuscles />
            {workouts.length === 0 && (
              <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
                No workouts yet. Start one, add exercises, then log your sets.
              </p>
            )}
            <ul className="space-y-2">
              {workouts.map((w) => (
                <li key={w.id}>
                  <div
                    className={`group rounded-lg border p-3 ${
                      w.id === selectedId
                        ? "border-ink bg-surface ring-1 ring-ink"
                        : "border-line bg-surface hover:border-zinc-400 dark:hover:border-zinc-600"
                    }`}
                  >
                    <button className="w-full text-left" onClick={() => setSelectedId(w.id)}>
                      <div className="font-display text-xl uppercase tracking-wide">
                        {w.name || "Untitled workout"}
                      </div>
                      <div className="text-xs text-zinc-500">{formatDate(w.date)}</div>
                      <div className="mt-1 text-xs text-zinc-500">
                        {w.exercises.length} exercises · {setCount(w)} sets ·{" "}
                        {formatBoth(workoutVolume(w), data.unit)}
                      </div>
                    </button>
                    <button
                      onClick={() => repeatWorkout(w)}
                      className="mt-2 text-xs font-medium text-ink underline-offset-4 hover:underline"
                    >
                      Repeat today
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </aside>

          <main className={selected ? "" : "hidden md:block"}>
            {selected ? (
              <WorkoutEditor
                key={selected.id}
                userId={userId}
                workout={selected}
                workouts={data.workouts}
                exerciseNames={exerciseNames}
                unit={data.unit}
                onChange={saveWorkout}
                onDelete={() => deleteWorkout(selected.id)}
                onBack={() => setSelectedId(null)}
              />
            ) : (
              <div className="flex h-full min-h-[200px] items-center justify-center rounded-md border border-dashed border-zinc-300 text-sm text-zinc-500 dark:border-zinc-700">
                Pick a workout or start a new one.
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line bg-surface p-3">
      <div className="text-xs font-medium uppercase tracking-wider text-zinc-500">{label}</div>
      <div className="mt-1 font-display text-xl tabular-nums tracking-wide lg:text-2xl">{value}</div>
    </div>
  );
}

function SaveIndicator({
  status,
  error,
  onRetry,
}: {
  status: SaveStatus;
  error: string | null;
  onRetry: () => void;
}) {
  if (status === "error") {
    return (
      <span className="flex items-center gap-2 text-sm text-red-600" title={error ?? undefined}>
        Not saved
        <button onClick={onRetry} className="font-medium underline">
          Retry
        </button>
      </span>
    );
  }
  if (status === "idle") return null;
  return (
    <span className="text-sm text-zinc-500" aria-live="polite">
      {status === "saving" ? "Saving…" : "Saved"}
    </span>
  );
}
