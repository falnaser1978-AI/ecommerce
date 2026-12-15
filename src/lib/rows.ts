import type { Database } from "@/lib/supabase/database.types";
import { Exercise, isUuid, isWorkoutCategory, uid, Workout } from "@/lib/gym";

export type SetRow = Database["public"]["Tables"]["workout_sets"]["Row"];
export type SetInsert = Database["public"]["Tables"]["workout_sets"]["Insert"];

/** Columns the app reads back. */
export const SET_COLUMNS =
  "id, workout_id, workout_date, workout_name, workout_notes, workout_category, workout_summary, exercise, exercise_position, set_number, reps, weight, done";

/**
 * One row per set. A workout with no sets (or an exercise with no sets) has no
 * rows, so it is not stored until it has at least one set.
 */
export function workoutToRows(w: Workout, userId: string): SetInsert[] {
  const rows: SetInsert[] = [];
  w.exercises.forEach((ex, position) => {
    const exercise = ex.name.trim() || "Exercise";
    ex.sets.forEach((s, i) => {
      rows.push({
        id: s.id,
        user_id: userId,
        workout_id: w.id,
        workout_date: w.date,
        workout_name: w.name,
        workout_notes: w.notes,
        workout_category: w.category ?? null,
        workout_summary: (w.summary ?? "").slice(0, 1000),
        exercise,
        exercise_position: position,
        set_number: i + 1,
        reps: Math.max(0, Math.round(s.reps) || 0),
        weight: Math.max(0, Number(s.weight) || 0),
        done: s.done,
      });
    });
  });
  return rows;
}

/** Group set rows back into workouts → exercises → sets, in their saved order. */
export function rowsToWorkouts(
  rows: Omit<
    SetRow,
    "created_at" | "updated_at" | "user_id" | "rpe" | "record_id" | "form_video_path" | "progress_photo_url"
  >[],
): Workout[] {
  const sorted = [...rows].sort(
    (a, b) =>
      a.workout_id.localeCompare(b.workout_id) ||
      a.exercise_position - b.exercise_position ||
      a.set_number - b.set_number,
  );
  const workouts = new Map<string, Workout>();
  const exercises = new Map<string, Exercise>();
  for (const r of sorted) {
    let w = workouts.get(r.workout_id);
    if (!w) {
      w = {
        id: r.workout_id,
        name: r.workout_name,
        date: r.workout_date,
        notes: r.workout_notes,
        category: isWorkoutCategory(r.workout_category) ? r.workout_category : null,
        summary: r.workout_summary ?? "",
        exercises: [],
      };
      workouts.set(r.workout_id, w);
    }
    const exKey = `${r.workout_id}:${r.exercise_position}`;
    let ex = exercises.get(exKey);
    if (!ex) {
      ex = { id: exKey, name: r.exercise, sets: [] };
      exercises.set(exKey, ex);
      w.exercises.push(ex);
    }
    ex.sets.push({
      id: r.id,
      reps: Number(r.reps),
      weight: Number(r.weight),
      done: r.done,
    });
  }
  return [...workouts.values()];
}

/** Give a workout (and its sets) valid UUIDs, e.g. data imported from older versions. */
export function withUuids(w: Workout): Workout {
  return {
    ...w,
    id: isUuid(w.id) ? w.id : uid(),
    exercises: w.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map((s) => (isUuid(s.id) ? s : { ...s, id: uid() })),
    })),
  };
}
