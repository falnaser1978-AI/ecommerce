"use client";

import { useMemo, useRef, useState } from "react";
import { useGymStore } from "@/hooks/useGymStore";
import {
  allExerciseNames,
  daysAgo,
  formatDate,
  newWorkout,
  parseData,
  setCount,
  today,
  uid,
  Workout,
  workoutVolume,
} from "@/lib/gym";
import WorkoutEditor from "./WorkoutEditor";

export default function GymTracker() {
  const { data, loaded, update } = useGymStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `gym-tracker-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (file: File) => {
    const parsed = parseData(await file.text());
    if (!parsed.workouts.length) {
      alert("That file has no workouts in it.");
      return;
    }
    if (confirm(`Replace your current data with ${parsed.workouts.length} imported workouts?`)) {
      update(() => parsed);
      setSelectedId(null);
    }
  };

  const btn =
    "rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Gym Tracker</h1>
          <p className="text-sm text-zinc-500">Saved in this browser only.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700">
            {(["kg", "lb"] as const).map((u) => (
              <button
                key={u}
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
        </div>
      </header>

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Workouts" value={totals.workouts.toString()} />
        <Stat label="Last 7 days" value={totals.thisWeek.toString()} />
        <Stat label="Total volume" value={`${totals.volume.toLocaleString()} ${data.unit}`} />
      </div>

      {!loaded ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-[280px_1fr]">
          <aside className={`space-y-3 ${selected ? "hidden md:block" : ""}`}>
            <button
              onClick={() => addWorkout(newWorkout())}
              className="w-full rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              + New workout
            </button>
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
                        ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                        : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-800 dark:hover:border-zinc-600"
                    }`}
                  >
                    <button className="w-full text-left" onClick={() => setSelectedId(w.id)}>
                      <div className="font-medium">{w.name || "Untitled workout"}</div>
                      <div className="text-xs text-zinc-500">{formatDate(w.date)}</div>
                      <div className="mt-1 text-xs text-zinc-500">
                        {w.exercises.length} exercises · {setCount(w)} sets ·{" "}
                        {workoutVolume(w).toLocaleString()} {data.unit}
                      </div>
                    </button>
                    <button
                      onClick={() => repeatWorkout(w)}
                      className="mt-2 text-xs font-medium text-emerald-600 hover:underline dark:text-emerald-400"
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
                workout={selected}
                workouts={data.workouts}
                exerciseNames={exerciseNames}
                unit={data.unit}
                onChange={saveWorkout}
                onDelete={() => deleteWorkout(selected.id)}
                onBack={() => setSelectedId(null)}
              />
            ) : (
              <div className="flex h-full min-h-[200px] items-center justify-center rounded-xl border border-dashed border-zinc-300 text-sm text-zinc-500 dark:border-zinc-700">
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
    <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
    </div>
  );
}
