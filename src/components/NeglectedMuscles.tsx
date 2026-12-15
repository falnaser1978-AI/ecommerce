"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { today } from "@/lib/gym";

type GroupCount = { group: string; sets: number; exercises: string[] };
type Result = {
  from: string;
  to: string;
  totalSets: number;
  workouts: number;
  groups: GroupCount[];
  neglected: string[];
  unmatched: string[];
  tip: string;
  tipSource: "ai" | "built-in";
};

/** "Dec 9" from "2026-12-09". */
function short(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * "Which muscle group have you neglected?": asks our Supabase Edge Function
 * `neglected-muscles` (never OpenRouter directly). The function reads the user's own sets
 * from the last 7 days, counts sets per muscle group and adds a short tip.
 */
export default function NeglectedMuscles() {
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function check() {
    setError("");
    setThinking(true);
    try {
      const { data, error } = await createClient().functions.invoke("neglected-muscles", {
        body: { today: today() },
      });
      if (error || !Array.isArray(data?.groups)) {
        let reason = "";
        try {
          const ctx = (error as { context?: Response } | null)?.context;
          reason = ctx ? ((await ctx.json()) as { error?: string }).error ?? "" : "";
        } catch {
          // ignore: generic message below
        }
        throw new Error(reason || "Couldn't check your week.");
      }
      setResult(data as Result);
    } catch (e) {
      setError(`${(e as Error).message} Try again in a moment.`);
    } finally {
      setThinking(false);
    }
  }

  const most = result ? Math.max(1, ...result.groups.map((g) => g.sets)) : 1;

  return (
    <section
      aria-labelledby="neglected-heading"
      className="space-y-2 rounded-lg border border-line bg-surface p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="neglected-heading" className="font-display text-lg uppercase tracking-wide">
          Your week
        </h2>
        <button
          type="button"
          onClick={check}
          disabled={thinking}
          className="rounded-md border border-ink px-2.5 py-1 text-xs font-medium hover:bg-ink hover:text-on-ink disabled:opacity-40"
        >
          {thinking ? "Checking…" : result ? "↻ Check again" : "💪 What did I skip?"}
        </button>
      </div>

      {thinking && (
        <p role="status" className="flex items-center gap-2 text-sm text-zinc-500">
          <span className="inline-block animate-bounce text-2xl" aria-hidden="true">
            🤔
          </span>
          Looking at your last 7 days…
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

      {!thinking && !result && !error && (
        <p className="text-xs text-zinc-500">
          Find the muscle group you&apos;ve neglected in the last 7 days.
        </p>
      )}

      {result && !thinking && (
        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wide text-zinc-500">
            {short(result.from)} – {short(result.to)} · {result.workouts}{" "}
            {result.workouts === 1 ? "workout" : "workouts"} · {result.totalSets} sets
          </p>
          {result.totalSets > 0 && (
            <p className="text-sm">
              Neglected:{" "}
              <strong className="font-display text-base uppercase tracking-wide text-red-600 dark:text-red-400">
                {result.neglected.join(" & ")}
              </strong>
            </p>
          )}
          <ul className="space-y-1" aria-label="Sets per muscle group">
            {result.groups.map((g) => {
              const low = result.neglected.includes(g.group);
              return (
                <li
                  key={g.group}
                  className="grid grid-cols-[72px_1fr_24px] items-center gap-2 text-xs"
                  title={g.exercises.join(", ") || "No sets"}
                >
                  <span className={low ? "font-semibold text-red-600 dark:text-red-400" : ""}>
                    {g.group}
                  </span>
                  <span className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                    <span
                      className={`block h-full rounded-full ${low ? "bg-red-500" : "bg-ink"}`}
                      style={{ width: `${(g.sets / most) * 100}%` }}
                    />
                  </span>
                  <span className="text-right tabular-nums text-zinc-500">{g.sets}</span>
                </li>
              );
            })}
          </ul>
          <p className="rounded-md bg-zinc-100 px-2 py-1.5 text-xs dark:bg-zinc-900">
            <span className="font-medium">{result.tipSource === "ai" ? "✨ AI tip: " : "Tip: "}</span>
            {result.tip}
          </p>
          {result.unmatched.length > 0 && (
            <p className="text-[11px] text-zinc-500">
              Not counted (unknown muscle group): {result.unmatched.join(", ")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
