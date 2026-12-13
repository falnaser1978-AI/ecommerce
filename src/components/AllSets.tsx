"use client";

import { useEffect, useState } from "react";
import type { SaveStatus } from "@/hooks/useGymStore";
import { formatDate, Unit } from "@/lib/gym";
import { createClient } from "@/lib/supabase/client";

type SetLine = {
  id: string;
  workout_id: string;
  workout_date: string;
  workout_name: string;
  exercise: string;
  exercise_position: number;
  set_number: number;
  reps: number;
  weight: number;
  rpe: number | null;
  done: boolean;
  isRecord: boolean;
};

/**
 * Every set the user has logged, one row each, straight from workout_sets.
 * Each set is joined to its exercise's personal record (via record_id) to mark the
 * set that holds the record. Reloads after each save so edits show up here too.
 */
export default function AllSets({ unit, status }: { unit: Unit; status: SaveStatus }) {
  const [lines, setLines] = useState<SetLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status === "saving") return;
    let cancelled = false;
    createClient()
      .from("workout_sets")
      .select(
        "id, workout_id, workout_date, workout_name, exercise, exercise_position, set_number, reps, weight, rpe, done, record:personal_records!workout_sets_record_id_fkey(set_id)",
      )
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError(error.message);
          return;
        }
        setError(null);
        setLines(
          (data ?? [])
            .map(({ record, ...r }) => ({
              ...r,
              weight: Number(r.weight),
              isRecord: (record as { set_id: string | null } | null)?.set_id === r.id,
            }))
            .sort(
              (a, b) =>
                b.workout_date.localeCompare(a.workout_date) ||
                a.workout_id.localeCompare(b.workout_id) ||
                a.exercise_position - b.exercise_position ||
                a.set_number - b.set_number,
            ),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

  if (error) {
    return (
      <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
        Couldn&apos;t load your sets: {error}
      </p>
    );
  }
  if (!lines) return <p className="text-sm text-zinc-500">Loading your sets…</p>;
  if (!lines.length) {
    return (
      <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
        No sets yet. Add a workout and log a set to see it here.
      </p>
    );
  }

  const records = lines.filter((l) => l.isRecord).length;
  const th = "px-3 py-2 text-left font-medium";
  const td = "px-3 py-2";

  return (
    <section aria-label="All sets">
      <p className="mb-3 text-sm text-zinc-500">
        {lines.length} {lines.length === 1 ? "set" : "sets"} · {records} personal{" "}
        {records === 1 ? "record" : "records"} (⭐)
      </p>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className={th}>Date</th>
              <th className={th}>Workout</th>
              <th className={th}>Exercise</th>
              <th className={`${th} text-right`}>Set</th>
              <th className={`${th} text-right`}>Weight</th>
              <th className={`${th} text-right`}>Reps</th>
              <th className={`${th} text-right`} title="How hard it felt, 1 (easy) to 10 (max)">
                RPE
              </th>
              <th className={`${th} text-center`}>Done</th>
              <th className={`${th} text-center`}>Record</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {lines.map((l) => (
              <tr key={l.id} className={l.isRecord ? "bg-amber-50/60 dark:bg-amber-950/20" : ""}>
                <td className={`${td} whitespace-nowrap text-zinc-500`}>{formatDate(l.workout_date)}</td>
                <td className={td}>{l.workout_name || "Untitled workout"}</td>
                <td className={`${td} font-medium`}>{l.exercise}</td>
                <td className={`${td} text-right tabular-nums`}>{l.set_number}</td>
                <td className={`${td} whitespace-nowrap text-right tabular-nums`}>
                  {l.weight > 0 ? `${l.weight.toLocaleString()} ${unit}` : "Bodyweight"}
                </td>
                <td className={`${td} text-right tabular-nums`}>{l.reps}</td>
                <td className={`${td} text-right tabular-nums`}>{l.rpe ?? "–"}</td>
                <td className={`${td} text-center`}>{l.done ? "✓" : ""}</td>
                <td className={`${td} text-center`}>
                  {l.isRecord ? <span aria-label="Personal record">⭐</span> : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
