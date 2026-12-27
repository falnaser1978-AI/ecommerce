import type { ExerciseGroup, LoggedSet, WorkoutGroup } from "./types";

/** Group set rows into workouts → exercises → sets, newest workout first. */
export function groupWorkouts(sets: LoggedSet[]): WorkoutGroup[] {
  const sorted = [...sets].sort(
    (a, b) =>
      b.workout_date.localeCompare(a.workout_date) ||
      a.workout_id.localeCompare(b.workout_id) ||
      a.exercise_position - b.exercise_position ||
      a.set_number - b.set_number,
  );
  const workouts = new Map<string, WorkoutGroup>();
  const exercises = new Map<string, ExerciseGroup>();
  for (const s of sorted) {
    let w = workouts.get(s.workout_id);
    if (!w) {
      w = { id: s.workout_id, name: s.workout_name, date: s.workout_date, exercises: [], setCount: 0, volumeKg: 0 };
      workouts.set(s.workout_id, w);
    }
    const key = `${s.workout_id}:${s.exercise_position}`;
    let ex = exercises.get(key);
    if (!ex) {
      ex = { key, name: s.exercise, sets: [] };
      exercises.set(key, ex);
      w.exercises.push(ex);
    }
    ex.sets.push(s);
    w.setCount += 1;
    w.volumeKg += Number(s.reps) * Number(s.weight);
  }
  return [...workouts.values()];
}

/**
 * Where a new set of `exercise` goes in a workout: the exercise keeps its position if it is
 * already there (names compared without case), otherwise it goes last; the set number counts on.
 */
export function nextSetPlace(workoutSets: LoggedSet[], exercise: string) {
  const key = exercise.trim().toLowerCase();
  const same = workoutSets.filter((s) => s.exercise.trim().toLowerCase() === key);
  const exercisePosition = same.length
    ? same[0].exercise_position
    : workoutSets.reduce((max, s) => Math.max(max, s.exercise_position + 1), 0);
  const setNumber = same.reduce((max, s) => Math.max(max, s.set_number), 0) + 1;
  return { exercisePosition, setNumber };
}
