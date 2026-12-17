"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { callAdmin, photoPathFromUrl } from "@/lib/adminApi";
import { formatBoth, formatDate } from "@/lib/gym";
import { MAX_MB, rejectReason } from "@/lib/progressMedia";
import { FilePreview, MediaPlaceholder, SafeImg, fileLabel } from "./MediaBits";

type SetRow = {
  id: string;
  exercise: string;
  set_number: number;
  reps: number;
  weight: number;
  rpe: number | null;
  done: boolean;
  progress_photo_url: string | null;
};
type Photo = { path: string; url: string };
type Workout = { id: string; date: string; name: string; sets: SetRow[]; photos: Photo[] };

const smallBtn =
  "rounded-md border border-zinc-300 px-2.5 py-1 text-xs hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:hover:bg-zinc-800";
const dangerBtn =
  "rounded-md border border-red-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-40 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40";

/**
 * Admin view of one user's workouts: every set, the workout photos and set photos.
 * The admin can add a photo (to the workout or to one set) and delete photos.
 * Workouts and sets themselves are read-only here and are never deleted.
 */
export default function AdminUserWorkouts({
  userId,
  email,
  onClose,
}: {
  userId: string;
  email: string;
  onClose: () => void;
}) {
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError("");
    try {
      const data = await callAdmin<{ workouts: Workout[] }>({ action: "workouts", userId });
      setWorkouts(data.workouts);
    } catch (e) {
      setLoadError((e as Error).message);
    }
  }, [userId]);

  useEffect(() => {
    // Fetching on open is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const totalSets = workouts?.reduce((n, w) => n + w.sets.length, 0) ?? 0;

  return (
    <section aria-labelledby="user-workouts-heading" className="space-y-3 rounded-lg border border-ink/40 bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="user-workouts-heading" className="font-display text-xl uppercase tracking-wide">
          Workouts of {email}
        </h2>
        <div className="flex gap-2">
          <button type="button" onClick={load} className={smallBtn}>
            ↻ Refresh
          </button>
          <button type="button" onClick={onClose} className={smallBtn}>
            Close
          </button>
        </div>
      </div>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={
            message.ok
              ? "rounded-md border border-line px-3 py-2 text-sm"
              : "rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
          }
        >
          {message.text}
        </p>
      )}
      {loadError && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">
          Couldn&apos;t load workouts: {loadError}
        </p>
      )}
      {!workouts && !loadError && <p className="text-sm text-zinc-500">Loading workouts…</p>}
      {workouts && (
        <p className="text-xs text-zinc-500">
          {workouts.length} {workouts.length === 1 ? "workout" : "workouts"} · {totalSets} sets
        </p>
      )}
      {workouts?.length === 0 && (
        <p className="rounded-lg border border-dashed border-zinc-300 p-4 text-sm text-zinc-500 dark:border-zinc-700">
          This user hasn&apos;t logged any workouts yet.
        </p>
      )}

      <ul className="space-y-4">
        {workouts?.map((w) => (
          <li key={w.id}>
            <WorkoutCard userId={userId} workout={w} onChanged={load} onMessage={setMessage} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function WorkoutCard({
  userId,
  workout: w,
  onChanged,
  onMessage,
}: {
  userId: string;
  workout: Workout;
  onChanged: () => Promise<void>;
  onMessage: (m: { ok: boolean; text: string } | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [target, setTarget] = useState<string>(""); // "" = whole workout, else a set id
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null); // path waiting for "Yes, delete"

  // Every photo in this workout: the workout's own, then the ones linked to sets.
  const photos: (Photo & { label: string })[] = [
    ...w.photos.map((p) => ({ ...p, label: "Workout photo" })),
    ...w.sets.flatMap((s) => {
      const path = s.progress_photo_url ? photoPathFromUrl(s.progress_photo_url) : null;
      return path && s.progress_photo_url
        ? [{ path, url: s.progress_photo_url, label: `${s.exercise} · set ${s.set_number}` }]
        : [];
    }),
  ];

  function pick(f: File | undefined) {
    onMessage(null);
    if (!f) return;
    const reason = rejectReason(f, "photo");
    if (reason) {
      onMessage({ ok: false, text: reason });
      return;
    }
    setFile(f);
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    onMessage(null);
    try {
      const ext = (file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ?? file.type.split("/")[1] ?? "").toLowerCase();
      const setId = target || undefined;
      const { path, token } = await callAdmin<{ path: string; token: string }>({
        action: "upload-url",
        userId,
        workoutId: w.id,
        setId,
        ext,
      });
      const { error } = await createClient()
        .storage.from("progress-photos")
        .uploadToSignedUrl(path, token, file, { contentType: file.type });
      if (error) throw error;
      if (setId) await callAdmin({ action: "link-photo", userId, setId, path });
      setFile(null);
      onMessage({ ok: true, text: `Uploaded ${file.name} to ${w.name || "the workout"}.` });
      await onChanged();
    } catch (e) {
      onMessage({ ok: false, text: `Upload failed: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function remove(path: string) {
    setBusy(true);
    onMessage(null);
    try {
      await callAdmin({ action: "delete-photo", userId, path });
      setConfirming(null);
      onMessage({ ok: true, text: "Photo deleted." });
      await onChanged();
    } catch (e) {
      onMessage({ ok: false, text: `Delete failed: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="space-y-3 rounded-lg border border-line p-3">
      <header>
        <h3 className="font-display text-lg uppercase tracking-wide">{w.name || "Untitled workout"}</h3>
        <p className="text-xs text-zinc-500">
          {formatDate(w.date)} · {w.sets.length} sets
        </p>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-left uppercase tracking-wide text-zinc-500">
            <tr className="border-b border-line">
              <th className="py-1 pr-3 font-medium">Exercise</th>
              <th className="py-1 pr-3 font-medium">Set</th>
              <th className="py-1 pr-3 font-medium">Reps</th>
              <th className="py-1 pr-3 font-medium">Weight</th>
              <th className="py-1 pr-3 font-medium">RPE</th>
              <th className="py-1 font-medium">Done</th>
            </tr>
          </thead>
          <tbody>
            {w.sets.map((s) => (
              <tr key={s.id} className="border-b border-line last:border-0">
                <td className="py-1 pr-3">{s.exercise}</td>
                <td className="py-1 pr-3 tabular-nums">{s.set_number}</td>
                <td className="py-1 pr-3 tabular-nums">{s.reps}</td>
                <td className="py-1 pr-3 tabular-nums">{formatBoth(s.weight, "kg")}</td>
                <td className="py-1 pr-3 tabular-nums">{s.rpe ?? "–"}</td>
                <td className="py-1">{s.done ? "✓" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-medium uppercase tracking-wide text-zinc-500">
          Photos ({photos.length})
        </h4>
        {photos.length === 0 && (
          <MediaPlaceholder label="No photos for this workout" className="h-20 w-full" />
        )}
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <li key={p.path} className="space-y-1">
              <a href={p.url} target="_blank" rel="noreferrer">
                <SafeImg src={p.url} alt={p.label} className="h-28 w-full rounded-md object-cover" />
              </a>
              <p className="truncate text-[11px] text-zinc-500" title={p.path}>
                {p.label}
              </p>
              {confirming === p.path ? (
                <div className="flex gap-1">
                  <button type="button" disabled={busy} onClick={() => remove(p.path)} className={dangerBtn}>
                    {busy ? "Deleting…" : "Yes, delete"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setConfirming(null)} className={smallBtn}>
                    Keep
                  </button>
                </div>
              ) : (
                <button type="button" disabled={busy} onClick={() => setConfirming(p.path)} className={dangerBtn}>
                  Delete photo
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2 rounded-md border border-dashed border-zinc-300 p-2 dark:border-zinc-700">
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-xs">
            <span className="mr-1 text-zinc-500">Add to</span>
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            >
              <option value="">Whole workout</option>
              {w.sets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.exercise} · set {s.set_number}
                  {s.progress_photo_url ? " (replaces its link)" : ""}
                </option>
              ))}
            </select>
          </label>
          <label className={`${smallBtn} cursor-pointer`}>
            {file ? "Pick another" : "Choose photo"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <span className="text-[11px] text-zinc-500">Images up to {MAX_MB.photo} MB</span>
        </div>
        {file && (
          <div className="flex flex-wrap items-center gap-3">
            <FilePreview file={file} kind="photo" className="h-24 w-24 rounded-md ring-2 ring-ink" />
            <div className="space-y-1">
              <p className="text-xs">{fileLabel(file)} · not uploaded yet</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={upload}
                  className="rounded-md bg-ink px-2.5 py-1 text-xs font-medium text-on-ink hover:bg-ink/80 disabled:opacity-40"
                >
                  {busy ? "Uploading…" : "Upload photo"}
                </button>
                <button type="button" disabled={busy} onClick={() => setFile(null)} className={smallBtn}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
