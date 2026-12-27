import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { today } from "@/lib/dates";
import { uid } from "@/lib/uuid";
import { useAuth } from "@/providers/AuthProvider";

/**
 * The workout being logged right now. Only its id, name and date live here (saved on the
 * device so it survives an app restart); its sets live in the database and the React Query cache.
 */
export type ActiveWorkout = { id: string; name: string; date: string };

type ActiveWorkoutState = {
  active: ActiveWorkout | null;
  start: (name: string) => void;
  /** Stop logging to this workout. Its sets are already saved; nothing is deleted. */
  finish: () => void;
};

const Ctx = createContext<ActiveWorkoutState | null>(null);
const storageKey = (userId: string) => `repforge:active-workout:${userId}`;

export function ActiveWorkoutProvider({ children }: { children: ReactNode }) {
  const { userId } = useAuth();
  // Tagged with its owner, so a previous account's workout is never shown to the next one.
  const [state, setState] = useState<{ userId: string; workout: ActiveWorkout | null } | null>(null);
  const active = userId && state?.userId === userId ? state.workout : null;

  // Load this user's saved workout from the device.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    AsyncStorage.getItem(storageKey(userId)).then((raw) => {
      if (cancelled) return;
      let workout: ActiveWorkout | null = null;
      try {
        workout = raw ? (JSON.parse(raw) as ActiveWorkout) : null;
      } catch {
        // ignore a damaged value
      }
      setState({ userId, workout });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const persist = useCallback(
    (next: ActiveWorkout | null) => {
      if (!userId) return;
      setState({ userId, workout: next });
      if (next) AsyncStorage.setItem(storageKey(userId), JSON.stringify(next));
      else AsyncStorage.removeItem(storageKey(userId));
    },
    [userId],
  );

  const start = useCallback(
    (name: string) => persist({ id: uid(), name: name.trim() || "Workout", date: today() }),
    [persist],
  );
  const finish = useCallback(() => persist(null), [persist]);

  const value = useMemo(() => ({ active, start, finish }), [active, start, finish]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useActiveWorkout(): ActiveWorkoutState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useActiveWorkout must be used inside <ActiveWorkoutProvider>");
  return ctx;
}
