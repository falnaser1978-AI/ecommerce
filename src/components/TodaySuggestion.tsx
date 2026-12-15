"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  formatBoth,
  isWorkoutCategory,
  WORKOUT_CATEGORIES,
  today,
  uid,
  Unit,
  Workout,
  WorkoutCategory,
} from "@/lib/gym";

type Suggestion = {
  name: string;
  category: WorkoutCategory | null;
  summary: string;
  exercises: { name: string; sets: { reps: number; weight: number }[] }[];
};

const field =
  "w-full rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 dark:border-zinc-700 dark:bg-zinc-900";

type Props = {
  /** The user's workouts, newest first. */
  workouts: Workout[];
  unit: Unit;
  /** Adds the suggested workout to the user's log and opens it. */
  onStart: (w: Workout) => void;
};

/**
 * "Suggest today's workout": asks our Supabase Edge Function (never OpenRouter directly)
 * for a workout based on the user's recent sessions, with a short motivational summary.
 * Nothing is saved until the user presses "Start this workout". The person decides, not
 * the AI: they can change the suggested name, category and description first.
 */
export default function TodaySuggestion({ workouts, unit, onStart }: Props) {
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);

  async function suggest() {
    setError("");
    setThinking(true);
    try {
      const { data, error } = await createClient().functions.invoke("workout-summary", {
        body: {
          mode: "suggest",
          unit,
          today: today(),
          history: workouts.slice(0, 6).map((w) => ({
            name: w.name,
            date: w.date,
            exercises: w.exercises.map((ex) => ({
              name: ex.name,
              sets: ex.sets.map((s) => ({ reps: s.reps, weight: s.weight })),
            })),
          })),
        },
      });
      if (error || !Array.isArray(data?.exercises) || !data.exercises.length) {
        let reason = "";
        try {
          const ctx = (error as { context?: Response } | null)?.context;
          reason = ctx ? ((await ctx.json()) as { error?: string }).error ?? "" : "";
        } catch {
          // ignore: generic message below
        }
        throw new Error(reason || "The AI didn't answer.");
      }
      setSuggestion({
        name: String(data.name || "Today's workout"),
        category: isWorkoutCategory(data.category) ? data.category : null,
        summary: String(data.summary ?? ""),
        exercises: data.exercises,
      });
    } catch (e) {
      setError(`${(e as Error).message} You can still start a new workout yourself.`);
    } finally {
      setThinking(false);
    }
  }

  function start() {
    if (!suggestion) return;
    onStart({
      id: uid(),
      name: suggestion.name.trim() || "Today's workout",
      date: today(),
      notes: "",
      category: suggestion.category,
      summary: suggestion.summary,
      exercises: suggestion.exercises.map((ex) => ({
        id: uid(),
        name: ex.name,
        sets: ex.sets.map((s) => ({ id: uid(), reps: s.reps, weight: s.weight, done: false })),
      })),
    });
    setSuggestion(null);
  }

  return (
    <section
      aria-labelledby="today-suggestion-heading"
      className="space-y-2 rounded-lg border border-line bg-surface p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="today-suggestion-heading" className="font-display text-lg uppercase tracking-wide">
          Today
        </h2>
        <button
          type="button"
          onClick={suggest}
          disabled={thinking}
          className="rounded-md border border-ink px-2.5 py-1 text-xs font-medium hover:bg-ink hover:text-on-ink disabled:opacity-40"
        >
          {thinking ? "Thinking…" : suggestion ? "↻ Another idea" : "✨ Suggest with AI"}
        </button>
      </div>

      {thinking && (
        <p role="status" className="flex items-center gap-2 text-sm text-zinc-500">
          <span className="inline-block animate-bounce text-2xl" aria-hidden="true">
            🤔
          </span>
          Planning today&apos;s workout…
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md border border-red-300 bg-red-50 px-2 py-1.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </p>
      )}

      {!thinking && !suggestion && !error && (
        <p className="text-xs text-zinc-500">
          Not sure what to train? Let the AI plan today from your recent workouts.
        </p>
      )}

      {suggestion && !thinking && (
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wide text-zinc-500">
            Change anything before you start
          </p>
          <label className="block space-y-0.5">
            <span className="text-xs font-medium text-zinc-500">Name</span>
            <input
              className={`${field} font-display text-base uppercase tracking-wide`}
              value={suggestion.name}
              maxLength={60}
              onChange={(e) => setSuggestion({ ...suggestion, name: e.target.value })}
            />
          </label>
          <label className="block space-y-0.5">
            <span className="text-xs font-medium text-zinc-500">Category</span>
            <select
              className={field}
              value={suggestion.category ?? ""}
              onChange={(e) =>
                setSuggestion({
                  ...suggestion,
                  category: isWorkoutCategory(e.target.value) ? e.target.value : null,
                })
              }
            >
              <option value="">Not set</option>
              {WORKOUT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-0.5">
            <span className="text-xs font-medium text-zinc-500">Description</span>
            <textarea
              className={`${field} min-h-[84px]`}
              value={suggestion.summary}
              maxLength={1000}
              onChange={(e) => setSuggestion({ ...suggestion, summary: e.target.value })}
            />
          </label>
          <ul className="space-y-1 text-xs text-zinc-500">
            {suggestion.exercises.map((ex, i) => (
              <li key={i}>
                <span className="font-medium text-zinc-900 dark:text-zinc-100">{ex.name}</span>{" "}
                {describeSets(ex.sets, unit)}
              </li>
            ))}
          </ul>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={start}
              className="flex-1 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80"
            >
              Start this workout
            </button>
            <button
              type="button"
              onClick={() => setSuggestion(null)}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/** "3 × 8 @ 135 lb · 61.2 kg", or each set when they differ. */
function describeSets(sets: { reps: number; weight: number }[], unit: Unit): string {
  const one = (s: { reps: number; weight: number }) =>
    s.weight > 0 ? `${s.reps} @ ${formatBoth(s.weight, unit)}` : `${s.reps} reps, bodyweight`;
  const same = sets.every((s) => s.reps === sets[0].reps && s.weight === sets[0].weight);
  return same ? `${sets.length} × ${one(sets[0])}` : sets.map(one).join(", ");
}
