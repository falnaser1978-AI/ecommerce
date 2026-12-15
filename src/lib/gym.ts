export type WorkoutSet = {
  id: string;
  reps: number;
  weight: number;
  done: boolean;
};

export type Exercise = {
  id: string;
  name: string;
  sets: WorkoutSet[];
};

export type Workout = {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  notes: string;
  /** Optional: picked by hand or suggested by the AI. */
  category?: WorkoutCategory | null;
  /** Optional short motivational summary (AI or hand-written). */
  summary?: string;
  exercises: Exercise[];
};

export const WORKOUT_CATEGORIES = ["Strength", "Hypertrophy", "Power", "Endurance", "Mixed"] as const;
export type WorkoutCategory = (typeof WORKOUT_CATEGORIES)[number];

export function isWorkoutCategory(v: unknown): v is WorkoutCategory {
  return typeof v === "string" && (WORKOUT_CATEGORIES as readonly string[]).includes(v);
}

export type Unit = "kg" | "lb";

export type GymData = {
  version: 1;
  unit: Unit;
  workouts: Workout[];
};

export const STORAGE_KEY = "gym-tracker:v1";

export const emptyData: GymData = { version: 1, unit: "kg", workouts: [] };

/** A v4 UUID (workout ids are stored in a uuid column). */
export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(s: unknown): s is string {
  return typeof s === "string" && UUID_RE.test(s);
}

/** Local date as YYYY-MM-DD, `n` days before today. */
export function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 10);
}

export function today(): string {
  return daysAgo(0);
}

export function newSet(prev?: WorkoutSet): WorkoutSet {
  return { id: uid(), reps: prev?.reps ?? 10, weight: prev?.weight ?? 0, done: false };
}

export function newExercise(name: string): Exercise {
  return { id: uid(), name, sets: [newSet()] };
}

export function newWorkout(): Workout {
  return { id: uid(), name: "Workout", date: today(), notes: "", exercises: [] };
}

export function exerciseVolume(ex: Exercise): number {
  return ex.sets.reduce((sum, s) => sum + s.reps * s.weight, 0);
}

export function workoutVolume(w: Workout): number {
  return w.exercises.reduce((sum, ex) => sum + exerciseVolume(ex), 0);
}

export function setCount(w: Workout): number {
  return w.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
}

/** Best (heaviest) set for an exercise name in workouts other than `excludeId`, most recent first. */
export function previousBest(
  workouts: Workout[],
  name: string,
  excludeId: string,
): { weight: number; reps: number; date: string } | null {
  const key = name.trim().toLowerCase();
  let best: { weight: number; reps: number; date: string } | null = null;
  for (const w of workouts) {
    if (w.id === excludeId) continue;
    for (const ex of w.exercises) {
      if (ex.name.trim().toLowerCase() !== key) continue;
      for (const s of ex.sets) {
        if (
          !best ||
          s.weight > best.weight ||
          (s.weight === best.weight && s.reps > best.reps)
        ) {
          best = { weight: s.weight, reps: s.reps, date: w.date };
        }
      }
    }
  }
  return best;
}

export function allExerciseNames(workouts: Workout[]): string[] {
  const seen = new Map<string, string>();
  for (const w of workouts)
    for (const ex of w.exercises) {
      const k = ex.name.trim().toLowerCase();
      if (k && !seen.has(k)) seen.set(k, ex.name.trim());
    }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

export function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return date;
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function parseData(raw: string | null): GymData {
  if (!raw) return emptyData;
  try {
    const data = JSON.parse(raw);
    if (data && Array.isArray(data.workouts)) {
      return {
        version: 1,
        unit: data.unit === "lb" ? "lb" : "kg",
        workouts: data.workouts,
      };
    }
  } catch {
    // fall through to empty
  }
  return emptyData;
}

/*
 * Units: every weight is stored in kilograms. The user's unit (kg or lb) only decides how
 * weights are shown and typed; the app always shows both, the chosen unit first.
 */

/** Pounds in one kilogram. */
export const LB_PER_KG = 2.20462;

export function otherUnit(unit: Unit): Unit {
  return unit === "kg" ? "lb" : "kg";
}

/** A stored weight (kg) in the given unit. */
export function kgTo(unit: Unit, kg: number): number {
  return unit === "kg" ? kg : kg * LB_PER_KG;
}

/** A weight typed in `unit`, converted to kg for storing (3 decimals, enough to round-trip). */
export function toKg(unit: Unit, value: number): number {
  return unit === "kg" ? value : Math.round((value / LB_PER_KG) * 1000) / 1000;
}

/** A stored weight (kg) for an input box in the chosen unit, to 0.1: 61.235 kg → 135 lb, 225 kg → 496 lb. */
export function weightForInput(kg: number, unit: Unit): number {
  return Math.round(kgTo(unit, kg) * 10) / 10;
}

/** Up to 1 decimal below 100, whole numbers from 100 up (e.g. 5.5, 187, 8,020). */
function formatAmount(n: number): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: Math.abs(n) < 100 ? 1 : 0 });
}

/** A stored weight (kg) in both units, the chosen one first: "225 kg · 496 lb" or "496 lb · 225 kg". */
export function formatBoth(kg: number, unit: Unit): string {
  return `${formatAmount(kgTo(unit, kg))} ${unit} · ${formatOther(kg, unit)}`;
}

/** A stored weight (kg) in the unit that wasn't chosen, e.g. "225 kg" when lb is chosen. */
export function formatOther(kg: number, unit: Unit): string {
  const other = otherUnit(unit);
  return `${formatAmount(kgTo(other, kg))} ${other}`;
}

/** Workouts whose weights were written in `unit` (older files, browser data), converted to kg. */
export function workoutsToKg(workouts: Workout[], unit: Unit): Workout[] {
  if (unit === "kg") return workouts;
  return workouts.map((w) => ({
    ...w,
    exercises: w.exercises.map((ex) => ({
      ...ex,
      sets: ex.sets.map((st) => ({ ...st, weight: toKg("lb", st.weight) })),
    })),
  }));
}
