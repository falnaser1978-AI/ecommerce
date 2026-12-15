"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { isWorkoutCategory, Unit, Workout, WorkoutCategory, WORKOUT_CATEGORIES } from "@/lib/gym";

type Props = {
  workout: Workout;
  unit: Unit;
  onChange: (patch: Partial<Workout>) => void;
};

const input =
  "rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-ink/15 dark:border-zinc-700 dark:bg-zinc-900";

/**
 * Category + short session summary. "Summarize with AI" calls our Supabase Edge Function
 * `workout-summary` (never OpenRouter directly), so the OpenRouter key stays on the server.
 * If the AI fails, nothing is lost: the category and summary are ordinary fields the user
 * can fill in by hand.
 * The person decides, not the AI: the AI's category and summary arrive as a draft the
 * person can change, and are saved only when they press "Save" ("Discard" drops them).
 */
export default function WorkoutSummary({ workout, unit, onChange }: Props) {
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  /** The AI's answer, waiting for the person to edit and save (or discard) it. */
  const [draft, setDraft] = useState<{ category: WorkoutCategory | null; summary: string } | null>(null);

  const sets = workout.exercises.reduce((n, ex) => n + ex.sets.length, 0);

  async function summarize() {
    setError("");
    setThinking(true);
    try {
      const { data, error } = await createClient().functions.invoke("workout-summary", {
        body: {
          unit,
          workout: {
            name: workout.name,
            date: workout.date,
            exercises: workout.exercises.map((ex) => ({
              name: ex.name,
              sets: ex.sets.map((s) => ({ reps: s.reps, weight: s.weight })),
            })),
          },
        },
      });
      if (error || !data?.summary) {
        let reason = "";
        try {
          // FunctionsHttpError carries the function's JSON reply in `context`.
          const ctx = (error as { context?: Response } | null)?.context;
          reason = ctx ? ((await ctx.json()) as { error?: string }).error ?? "" : "";
        } catch {
          // ignore: we fall back to the generic message
        }
        throw new Error(reason || "The AI didn't answer.");
      }
      setDraft({
        summary: String(data.summary),
        category: isWorkoutCategory(data.category) ? data.category : (workout.category ?? null),
      });
    } catch (e) {
      setError(
        `${(e as Error).message} You can still pick the category and write the summary yourself.`,
      );
    } finally {
      setThinking(false);
    }
  }

  return (
    <section
      className="space-y-3 rounded-md border border-line bg-surface p-4"
      aria-labelledby="session-summary-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="session-summary-heading" className="font-display text-lg uppercase tracking-wide">
          Session summary
        </h2>
        <button
          type="button"
          onClick={summarize}
          disabled={thinking || sets === 0}
          className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-40"
        >
          {thinking ? "Thinking…" : "✨ Summarize with AI"}
        </button>
      </div>

      {thinking && (
        <p role="status" className="flex items-center gap-2 text-sm text-zinc-500">
          <span className="inline-block animate-bounce text-2xl" aria-hidden="true">
            🤔
          </span>
          Thinking about your session…
        </p>
      )}

      {draft && (
        <div
          role="region"
          aria-label="AI suggestion, not saved yet"
          className="space-y-3 rounded-md border border-ink p-3"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
            ✨ AI suggestion · change anything, then save
          </p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex flex-col gap-1 sm:w-48">
              <span className="text-xs font-medium text-zinc-500">Suggested category</span>
              <select
                className={input}
                value={draft.category ?? ""}
                onChange={(e) =>
                  setDraft({ ...draft, category: isWorkoutCategory(e.target.value) ? e.target.value : null })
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
            <label className="flex flex-1 flex-col gap-1">
              <span className="text-xs font-medium text-zinc-500">Suggested summary</span>
              <textarea
                className={`${input} min-h-[72px]`}
                value={draft.summary}
                maxLength={1000}
                onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              />
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onChange({ category: draft.category, summary: draft.summary });
                setDraft(null);
              }}
              className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setDraft(null)}
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="flex flex-col gap-1 sm:w-48">
          <span className="text-xs font-medium text-zinc-500">Category</span>
          <select
            className={input}
            value={workout.category ?? ""}
            onChange={(e) =>
              onChange({ category: isWorkoutCategory(e.target.value) ? e.target.value : null })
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
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-xs font-medium text-zinc-500">Summary</span>
          <textarea
            className={`${input} min-h-[72px]`}
            value={workout.summary ?? ""}
            maxLength={1000}
            onChange={(e) => onChange({ summary: e.target.value })}
            placeholder={
              sets === 0
                ? "Add a set first, or write your own summary."
                : "Write your own, or let the AI write one."
            }
          />
        </label>
      </div>
    </section>
  );
}
