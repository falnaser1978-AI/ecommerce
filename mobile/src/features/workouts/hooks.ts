import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { queryKeys } from "@/lib/queryKeys";
import { toKg, type Unit } from "@/lib/units";
import { uid } from "@/lib/uuid";
import { useAuth } from "@/providers/AuthProvider";
import { fetchSets, insertSet } from "./api";
import { groupWorkouts, nextSetPlace } from "./group";
import type { LoggedSet } from "./types";

/** The user's sets, cached by React Query. */
export function useSets() {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.sets(userId ?? "none"),
    queryFn: fetchSets,
    enabled: !!userId,
  });
}

/** The user's workouts, grouped from their sets. */
export function useWorkouts() {
  const query = useSets();
  const workouts = useMemo(() => groupWorkouts(query.data ?? []), [query.data]);
  return { ...query, workouts };
}

/** Sets already logged in one workout. */
export function useWorkoutSets(workoutId: string | undefined) {
  const { data } = useSets();
  return useMemo(
    () => (workoutId ? (data ?? []).filter((s) => s.workout_id === workoutId) : []),
    [data, workoutId],
  );
}

export type NewSetInput = {
  workoutId: string;
  workoutName: string;
  workoutDate: string;
  exercise: string;
  reps: number;
  /** Weight as typed, in `unit`. */
  weight: number;
  unit: Unit;
  rpe: number | null;
};

/** Where each set being saved goes, worked out in onMutate before the set itself is in the cache. */
const places = new WeakMap<NewSetInput, ReturnType<typeof nextSetPlace>>();

/** Add a set. Shows it at once (optimistic) and rolls back if saving fails. */
export function useAddSet() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const key = queryKeys.sets(userId ?? "none");

  return useMutation({
    mutationFn: async (input: NewSetInput) => {
      if (!userId) throw new Error("Not signed in");
      // Don't count again here: the cache already holds this set, so its number would be one too high.
      const place = places.get(input);
      if (!place) throw new Error("Couldn't number that set. Try again.");
      const { exercisePosition, setNumber } = place;
      return insertSet({
        id: uid(),
        user_id: userId,
        workout_id: input.workoutId,
        workout_name: input.workoutName,
        workout_date: input.workoutDate,
        exercise: input.exercise.trim(),
        exercise_position: exercisePosition,
        set_number: setNumber,
        reps: Math.max(0, Math.round(input.reps)),
        weight: Math.max(0, toKg(input.unit, input.weight)),
        rpe: input.rpe,
        done: true,
      });
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<LoggedSet[]>(key);
      const current = (previous ?? []).filter((s) => s.workout_id === input.workoutId);
      const place = nextSetPlace(current, input.exercise);
      places.set(input, place);
      const { exercisePosition, setNumber } = place;
      const optimistic: LoggedSet = {
        id: `pending-${uid()}`,
        workout_id: input.workoutId,
        workout_name: input.workoutName,
        workout_date: input.workoutDate,
        exercise: input.exercise.trim(),
        exercise_position: exercisePosition,
        set_number: setNumber,
        reps: input.reps,
        weight: toKg(input.unit, input.weight),
        rpe: input.rpe,
        done: true,
        created_at: new Date().toISOString(),
      };
      qc.setQueryData<LoggedSet[]>(key, [...(previous ?? []), optimistic]);
      return { previous };
    },
    onError: (_err, _input, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
}
