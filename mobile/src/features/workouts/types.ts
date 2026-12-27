import type { Database } from "@/lib/database.types";

export type SetRow = Database["public"]["Tables"]["workout_sets"]["Row"];
export type SetInsert = Database["public"]["Tables"]["workout_sets"]["Insert"];

/** Columns the app reads back. */
export const SET_COLUMNS =
  "id, workout_id, workout_date, workout_name, exercise, exercise_position, set_number, reps, weight, rpe, done, created_at" as const;

export type LoggedSet = Pick<
  SetRow,
  | "id"
  | "workout_id"
  | "workout_date"
  | "workout_name"
  | "exercise"
  | "exercise_position"
  | "set_number"
  | "reps"
  | "weight"
  | "rpe"
  | "done"
  | "created_at"
>;

export type ExerciseGroup = { key: string; name: string; sets: LoggedSet[] };

export type WorkoutGroup = {
  id: string;
  name: string;
  date: string;
  exercises: ExerciseGroup[];
  setCount: number;
  /** Sum of reps × weight, in kg. */
  volumeKg: number;
};
