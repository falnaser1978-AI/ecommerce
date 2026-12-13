"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { GymData, parseData, STORAGE_KEY, Unit, Workout, workoutsToKg } from "@/lib/gym";
import { rowsToWorkouts, SET_COLUMNS, withUuids, workoutToRows } from "@/lib/rows";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

const SAVE_DELAY_MS = 700;
const IMPORTED_KEY = `${STORAGE_KEY}:imported-backup`;

type Synced = { unit: Unit; workouts: Map<string, Workout> };

/**
 * Workouts for the signed-in user, stored in Supabase as one row per set
 * (table workout_sets). Edits update local state at once and are saved after a
 * short pause; each save sends only workouts whose object changed since the
 * last successful save.
 */
export function useGymStore(userId: string) {
  const [data, setData] = useState<GymData>({ version: 1, unit: "kg", workouts: [] });
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [localWorkouts, setLocalWorkouts] = useState<Workout[]>([]);

  const latest = useRef(data);
  const synced = useRef<Synced>({ unit: "kg", workouts: new Map() });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saving = useRef(false);
  const again = useRef(false);

  // Load from Supabase, and find any workouts still saved in this browser.
  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();
    Promise.all([
      supabase.from("workout_sets").select(SET_COLUMNS),
      supabase.from("profiles").select("unit").eq("user_id", userId).maybeSingle(),
    ]).then(([w, p]) => {
      if (cancelled) return;
      const error = w.error ?? p.error;
      if (error) {
        setLoadError(error.message);
        return;
      }
      const workouts = rowsToWorkouts(w.data ?? []);
      const unit: Unit = p.data?.unit === "lb" ? "lb" : "kg";
      synced.current = { unit, workouts: new Map(workouts.map((x) => [x.id, x])) };
      setData({ version: 1, unit, workouts });

      const cloudIds = new Set(workouts.map((x) => x.id));
      // Browser-saved data used its own unit for weights; convert to kg (how weights are stored).
      const saved = parseData(localStorage.getItem(STORAGE_KEY));
      const local = workoutsToKg(saved.workouts, saved.unit).filter((x) => !cloudIds.has(x.id));
      setLocalWorkouts(local);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const flush = useCallback(async () => {
    if (saving.current) {
      again.current = true;
      return;
    }
    saving.current = true;
    const supabase = createClient();
    try {
      do {
        again.current = false;
        const snapshot = latest.current;
        const prev = synced.current;
        const changed = snapshot.workouts.filter((w) => prev.workouts.get(w.id) !== w);
        const ids = new Set(snapshot.workouts.map((w) => w.id));
        const removed = [...prev.workouts.keys()].filter((id) => !ids.has(id));
        const unitChanged = snapshot.unit !== prev.unit;
        if (!changed.length && !removed.length && !unitChanged) break;

        setStatus("saving");
        // Changed workouts: write their sets, then remove rows for sets that were deleted.
        const rows = changed.flatMap((w) => workoutToRows(w, userId));
        if (rows.length) {
          const { error } = await supabase.from("workout_sets").upsert(rows);
          if (error) throw error;
        }
        for (const w of changed) {
          const keep = w.exercises.flatMap((ex) => ex.sets.map((s) => s.id));
          let q = supabase.from("workout_sets").delete().eq("workout_id", w.id);
          if (keep.length) q = q.not("id", "in", `(${keep.join(",")})`);
          const { error } = await q;
          if (error) throw error;
        }
        if (removed.length) {
          const { error } = await supabase.from("workout_sets").delete().in("workout_id", removed);
          if (error) throw error;
        }
        if (unitChanged) {
          const { error } = await supabase
            .from("profiles")
            .upsert({ user_id: userId, unit: snapshot.unit });
          if (error) throw error;
        }

        const next = new Map(prev.workouts);
        for (const id of removed) next.delete(id);
        for (const w of changed) next.set(w.id, w);
        synced.current = { unit: snapshot.unit, workouts: next };
        setSaveError(null);
        setStatus("saved");
        // Edits made while this save was in flight set `again`; loop to send them.
      } while (again.current);
    } catch (e) {
      setSaveError((e as { message?: string })?.message ?? String(e));
      setStatus("error");
    } finally {
      saving.current = false;
    }
  }, [userId]);

  // Save shortly after each change.
  useEffect(() => {
    latest.current = data;
    if (!loaded) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [data, loaded, flush]);

  // Try to save right away when the tab is hidden or closed.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [flush]);

  const update = useCallback((fn: (d: GymData) => GymData) => setData(fn), []);

  /** Copy workouts saved in this browser into the account, keeping a local backup. */
  const importLocal = useCallback(() => {
    const incoming = localWorkouts.map(withUuids);
    setData((d) => ({ ...d, workouts: [...d.workouts, ...incoming] }));
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) localStorage.setItem(IMPORTED_KEY, raw);
    localStorage.removeItem(STORAGE_KEY);
    setLocalWorkouts([]);
  }, [localWorkouts]);

  const dismissLocal = useCallback(() => setLocalWorkouts([]), []);

  return {
    data,
    loaded,
    loadError,
    status,
    saveError,
    update,
    retry: flush,
    localWorkouts,
    importLocal,
    dismissLocal,
  };
}
