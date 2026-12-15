"use client";

import { useState } from "react";
import {
  Exercise,
  exerciseVolume,
  formatBoth,
  formatOther,
  newExercise,
  newSet,
  previousBest,
  toKg,
  Unit,
  weightForInput,
  Workout,
  WorkoutSet,
  workoutVolume,
} from "@/lib/gym";
import TrainingMedia from "./TrainingMedia";
import WorkoutSummary from "./WorkoutSummary";

type Props = {
  userId: string;
  workout: Workout;
  workouts: Workout[];
  exerciseNames: string[];
  unit: Unit;
  onChange: (w: Workout) => void;
  onDelete: () => void;
  onBack: () => void;
};

const input =
  "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 dark:border-zinc-700 dark:bg-zinc-900";

export default function WorkoutEditor({
  userId,
  workout,
  workouts,
  exerciseNames,
  unit,
  onChange,
  onDelete,
  onBack,
}: Props) {
  const [exerciseName, setExerciseName] = useState("");

  const set = (patch: Partial<Workout>) => onChange({ ...workout, ...patch });

  const updateExercise = (id: string, fn: (ex: Exercise) => Exercise) =>
    set({ exercises: workout.exercises.map((ex) => (ex.id === id ? fn(ex) : ex)) });

  const addExercise = (e: React.FormEvent) => {
    e.preventDefault();
    const name = exerciseName.trim();
    if (!name) return;
    set({ exercises: [...workout.exercises, newExercise(name)] });
    setExerciseName("");
  };

  const moveExercise = (index: number, dir: -1 | 1) => {
    const next = [...workout.exercises];
    const j = index + dir;
    if (j < 0 || j >= next.length) return;
    [next[index], next[j]] = [next[j], next[index]];
    set({ exercises: next });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 md:hidden">
        <button onClick={onBack} className="text-sm text-zinc-500">
          ← All workouts
        </button>
      </div>

      <section className="space-y-3 rounded-md border border-line bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="flex flex-1 flex-col gap-1">
            <span className="text-xs font-medium text-zinc-500">Workout name</span>
            <input
              className={`${input} text-base font-semibold`}
              value={workout.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="e.g. Push day"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-zinc-500">Date</span>
            <input
              type="date"
              className={input}
              value={workout.date}
              onChange={(e) => set({ date: e.target.value })}
            />
          </label>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs font-medium text-zinc-500">Notes</span>
          <textarea
            className={`${input} min-h-[60px]`}
            value={workout.notes}
            onChange={(e) => set({ notes: e.target.value })}
            placeholder="How did it feel?"
          />
        </label>
        <div className="flex items-center justify-between text-sm text-zinc-500">
          <span>
            {workout.exercises.length} exercises · total volume{" "}
            <strong className="text-zinc-900 dark:text-zinc-100">
              {formatBoth(workoutVolume(workout), unit)}
            </strong>
          </span>
          <button
            onClick={() => {
              if (confirm(`Delete "${workout.name || "this workout"}"?`)) onDelete();
            }}
            className="text-red-600 hover:underline"
          >
            Delete workout
          </button>
        </div>
      </section>

      {workout.exercises.map((ex, i) => (
        <ExerciseCard
          key={ex.id}
          exercise={ex}
          unit={unit}
          best={previousBest(workouts, ex.name, workout.id)}
          isFirst={i === 0}
          isLast={i === workout.exercises.length - 1}
          onChange={(fn) => updateExercise(ex.id, fn)}
          onMove={(dir) => moveExercise(i, dir)}
          onRemove={() =>
            set({ exercises: workout.exercises.filter((x) => x.id !== ex.id) })
          }
        />
      ))}

      {workout.exercises.length === 0 && (
        <p className="text-sm text-zinc-500">
          Add an exercise to save this workout. Workouts are stored once they have at least one set.
        </p>
      )}

      <form onSubmit={addExercise} className="flex gap-2">
        <input
          list="exercise-names"
          className={`${input} flex-1`}
          value={exerciseName}
          onChange={(e) => setExerciseName(e.target.value)}
          placeholder="Add exercise (e.g. Bench press)"
          aria-label="Exercise name"
        />
        <datalist id="exercise-names">
          {exerciseNames.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <button
          type="submit"
          disabled={!exerciseName.trim()}
          className="rounded-md bg-ink px-4 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-40"
        >
          Add exercise
        </button>
      </form>

      <WorkoutSummary workout={workout} unit={unit} onChange={set} />

      <TrainingMedia userId={userId} workoutId={workout.id} />
    </div>
  );
}

function ExerciseCard({
  exercise,
  unit,
  best,
  isFirst,
  isLast,
  onChange,
  onMove,
  onRemove,
}: {
  exercise: Exercise;
  unit: Unit;
  best: { weight: number; reps: number; date: string } | null;
  isFirst: boolean;
  isLast: boolean;
  onChange: (fn: (ex: Exercise) => Exercise) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}) {
  const updateSet = (id: string, patch: Partial<WorkoutSet>) =>
    onChange((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));

  const iconBtn =
    "rounded px-1.5 py-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-200";

  return (
    <section className="rounded-md border border-line bg-surface">
      <header className="flex items-center gap-2 border-b border-zinc-200 px-4 py-2">
        <input
          className="min-w-0 flex-1 bg-transparent font-display text-lg uppercase tracking-wide outline-none"
          value={exercise.name}
          onChange={(e) => onChange((ex) => ({ ...ex, name: e.target.value }))}
          aria-label="Exercise name"
        />
        <button className={iconBtn} disabled={isFirst} onClick={() => onMove(-1)} aria-label="Move up">
          ↑
        </button>
        <button className={iconBtn} disabled={isLast} onClick={() => onMove(1)} aria-label="Move down">
          ↓
        </button>
        <button
          className={`${iconBtn} hover:text-red-600`}
          onClick={() => {
            if (confirm(`Remove ${exercise.name}?`)) onRemove();
          }}
          aria-label="Remove exercise"
        >
          ✕
        </button>
      </header>

      <div className="px-4 py-2 text-xs text-zinc-500">
        {best
          ? `Previous best: ${formatBoth(best.weight, unit)} × ${best.reps}`
          : "First time logging this exercise"}
      </div>

      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-zinc-500">
            <th className="w-12 px-4 py-1 font-medium">Set</th>
            <th className="px-2 py-1 font-medium">Weight ({unit})</th>
            <th className="px-2 py-1 font-medium">Reps</th>
            <th className="w-12 px-2 py-1 text-center font-medium">Done</th>
            <th className="w-10" />
          </tr>
        </thead>
        <tbody>
          {exercise.sets.map((s, i) => (
            <tr
              key={s.id}
              className={s.done ? "bg-ink/5" : undefined}
            >
              <td className="px-4 py-1 font-mono text-zinc-500">{i + 1}</td>
              <td className="px-2 py-1">
                <div className="flex items-center gap-2">
                  <NumberInput
                    value={weightForInput(s.weight, unit)}
                    step={2.5}
                    onChange={(typed) => updateSet(s.id, { weight: toKg(unit, typed) })}
                    label={`Set ${i + 1} weight`}
                  />
                  <span className="whitespace-nowrap text-xs text-zinc-500 tabular-nums">
                    {formatOther(s.weight, unit)}
                  </span>
                </div>
              </td>
              <td className="px-2 py-1">
                <NumberInput
                  value={s.reps}
                  step={1}
                  onChange={(reps) => updateSet(s.id, { reps: Math.round(reps) })}
                  label={`Set ${i + 1} reps`}
                />
              </td>
              <td className="px-2 py-1 text-center">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-ink"
                  checked={s.done}
                  onChange={(e) => updateSet(s.id, { done: e.target.checked })}
                  aria-label={`Set ${i + 1} done`}
                />
              </td>
              <td className="px-2 py-1 text-right">
                <button
                  className={`${iconBtn} hover:text-red-600`}
                  onClick={() =>
                    onChange((ex) => ({ ...ex, sets: ex.sets.filter((x) => x.id !== s.id) }))
                  }
                  aria-label={`Delete set ${i + 1}`}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="flex items-center justify-between px-4 py-2">
        <button
          onClick={() =>
            onChange((ex) => ({ ...ex, sets: [...ex.sets, newSet(ex.sets.at(-1))] }))
          }
          className="text-sm font-medium text-ink underline-offset-4 hover:underline"
        >
          + Add set
        </button>
        <span className="text-xs text-zinc-500">
          Volume {formatBoth(exerciseVolume(exercise), unit)}
        </span>
      </footer>
    </section>
  );
}

function NumberInput({
  value,
  step,
  onChange,
  label,
}: {
  value: number;
  step: number;
  onChange: (n: number) => void;
  label: string;
}) {
  return (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={step}
      className={`${input} w-20 sm:w-24`}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => {
        const n = parseFloat(e.target.value);
        onChange(Number.isFinite(n) && n >= 0 ? n : 0);
      }}
      onFocus={(e) => e.target.select()}
      aria-label={label}
    />
  );
}
