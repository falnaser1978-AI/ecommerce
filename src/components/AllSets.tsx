"use client";

import { useEffect, useState } from "react";
import type { SaveStatus } from "@/hooks/useGymStore";
import { formatBoth, formatDate, Unit } from "@/lib/gym";
import { MAX_MB, rejectReason, uploadProgressFile } from "@/lib/progressMedia";
import { createClient } from "@/lib/supabase/client";
import { FilePreview, fileLabel, MediaPlaceholder, SafeImg } from "./MediaBits";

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
  progress_photo_url: string | null;
  isRecord: boolean;
};

/**
 * Every set the user has logged, one row each, straight from workout_sets.
 * Each set is joined to its exercise's personal record (via record_id) to mark the
 * set that holds the record. Reloads after each save so edits show up here too.
 * Each set can have one progress photo: it is uploaded to the public `progress-photos`
 * bucket and its link saved in workout_sets.progress_photo_url. A picked photo is shown
 * first (Upload / Pick another / Cancel); nothing is uploaded until the person says so.
 * A set without a photo shows a neat placeholder, and so does a photo that fails to load.
 */
export default function AllSets({
  userId,
  unit,
  status,
}: {
  userId: string;
  unit: Unit;
  status: SaveStatus;
}) {
  const [lines, setLines] = useState<SetLine[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [photoMessage, setPhotoMessage] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  /** The photo picked for one set, shown as a preview until the person uploads it. */
  const [pending, setPending] = useState<{ line: SetLine; file: File } | null>(null);

  /** Checks a picked photo and shows it as a preview (nothing is uploaded yet). */
  function pickPhoto(line: SetLine, input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = ""; // lets the same file be picked again
    if (!file) return;
    const reason = rejectReason(file, "photo");
    if (reason) {
      setPhotoMessage({ ok: false, text: reason });
      return;
    }
    setPhotoMessage(null);
    setPending({ line, file });
  }

  /** Uploads the previewed photo for its set and saves its link in that set's row. */
  async function uploadPending() {
    if (!pending) return;
    const { line, file } = pending;
    setUploadingId(line.id);
    setPhotoMessage(null);
    const supabase = createClient();
    try {
      const url = await uploadProgressFile(
        supabase,
        `${userId}/sets/${line.id}`,
        file,
        "photo",
      );
      const { error } = await supabase
        .from("workout_sets")
        .update({ progress_photo_url: url })
        .eq("id", line.id);
      if (error) throw error;
      setLines(
        (ls) =>
          ls?.map((l) =>
            l.id === line.id ? { ...l, progress_photo_url: url } : l,
          ) ?? ls,
      );
      setPending(null);
      setPhotoMessage({
        ok: true,
        text: `Progress photo added to ${line.exercise}, set ${line.set_number}.`,
      });
    } catch (e) {
      setPhotoMessage({
        ok: false,
        text: `Sorry, that photo couldn't be saved: ${(e as Error).message}`,
      });
    } finally {
      setUploadingId(null);
    }
  }

  useEffect(() => {
    if (status === "saving") return;
    let cancelled = false;
    createClient()
      .from("workout_sets")
      .select(
        "id, workout_id, workout_date, workout_name, exercise, exercise_position, set_number, reps, weight, rpe, done, progress_photo_url, record:personal_records!workout_sets_record_id_fkey(set_id)",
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
              isRecord:
                (record as { set_id: string | null } | null)?.set_id === r.id,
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
      <p
        role="alert"
        className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
      >
        Couldn&apos;t load your sets: {error}
      </p>
    );
  }
  if (!lines)
    return <p className="text-sm text-zinc-500">Loading your sets…</p>;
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
        {lines.length} {lines.length === 1 ? "set" : "sets"} · {records}{" "}
        personal {records === 1 ? "record" : "records"} (⭐) · Add a progress
        photo to any set (images only, up to {MAX_MB.photo} MB).
      </p>
      {photoMessage && (
        <p
          role={photoMessage.ok ? "status" : "alert"}
          className={`mb-3 rounded-md border px-3 py-2 text-sm ${
            photoMessage.ok
              ? "border-line bg-surface"
              : "border-red-300 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          }`}
        >
          {photoMessage.text}
        </p>
      )}
      {pending && (
        <div
          role="region"
          aria-label="Photo preview"
          className="mb-3 flex flex-col gap-3 rounded-md border border-ink bg-surface p-3 sm:flex-row sm:items-center"
        >
          <FilePreview
            file={pending.file}
            kind="photo"
            className="h-40 w-full rounded-md bg-zinc-100 sm:w-40 dark:bg-zinc-900"
          />
          <div className="flex-1 space-y-2">
            <p className="text-sm">
              Preview for <strong>{pending.line.exercise}, set {pending.line.set_number}</strong>
              <span className="block text-xs text-zinc-500">
                {fileLabel(pending.file)} · not uploaded yet
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={uploadPending}
                disabled={!!uploadingId}
                className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-50"
              >
                {uploadingId ? "Uploading…" : "Upload photo"}
              </button>
              <label
                className={`cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus-within:ring-2 focus-within:ring-ink/40 dark:border-zinc-700 dark:hover:bg-zinc-800 ${
                  uploadingId ? "pointer-events-none opacity-50" : ""
                }`}
              >
                Pick another
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={!!uploadingId}
                  onChange={(e) => pickPhoto(pending.line, e.currentTarget)}
                  aria-label={`Pick another progress photo for ${pending.line.exercise}, set ${pending.line.set_number}`}
                />
              </label>
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={!!uploadingId}
                className="rounded-md px-3 py-1.5 text-sm text-zinc-500 hover:underline disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="overflow-x-auto rounded-md border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="bg-zinc-50 text-xs text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className={th}>Date</th>
              <th className={th}>Workout</th>
              <th className={th}>Exercise</th>
              <th className={`${th} text-right`}>Set</th>
              <th className={`${th} text-right`}>Weight</th>
              <th className={`${th} text-right`}>Reps</th>
              <th
                className={`${th} text-right`}
                title="How hard it felt, 1 (easy) to 10 (max)"
              >
                RPE
              </th>
              <th className={`${th} text-center`}>Done</th>
              <th className={`${th} text-center`}>Record</th>
              <th className={`${th} text-center`}>Progress photo</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {lines.map((l) => (
              <tr
                key={l.id}
                className={
                  l.isRecord ? "bg-amber-50/60 dark:bg-amber-950/20" : ""
                }
              >
                <td className={`${td} whitespace-nowrap text-zinc-500`}>
                  {formatDate(l.workout_date)}
                </td>
                <td className={td}>{l.workout_name || "Untitled workout"}</td>
                <td className={`${td} font-medium`}>{l.exercise}</td>
                <td className={`${td} text-right tabular-nums`}>
                  {l.set_number}
                </td>
                <td
                  className={`${td} whitespace-nowrap text-right tabular-nums`}
                >
                  {l.weight > 0 ? formatBoth(l.weight, unit) : "Bodyweight"}
                </td>
                <td className={`${td} text-right tabular-nums`}>{l.reps}</td>
                <td className={`${td} text-right tabular-nums`}>
                  {l.rpe ?? "–"}
                </td>
                <td className={`${td} text-center`}>{l.done ? "✓" : ""}</td>
                <td className={`${td} text-center`}>
                  {l.isRecord ? (
                    <span aria-label="Personal record">⭐</span>
                  ) : (
                    ""
                  )}
                </td>
                <td className={`${td} text-center`}>
                  {l.progress_photo_url ? (
                    <a
                      href={l.progress_photo_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-block"
                    >
                      <SafeImg
                        src={l.progress_photo_url}
                        alt={`Progress photo: ${l.exercise}, set ${l.set_number}`}
                        className="h-10 w-10 rounded object-cover"
                        compact
                      />
                    </a>
                  ) : pending?.line.id === l.id ? (
                    <FilePreview
                      file={pending.file}
                      kind="photo"
                      className="mx-auto h-10 w-10 rounded ring-2 ring-ink"
                    />
                  ) : (
                    <label
                      title="Add a progress photo (images only, up to 5 MB)"
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-md hover:text-ink focus-within:ring-2 focus-within:ring-ink/40 ${
                        uploadingId ? "pointer-events-none opacity-50" : ""
                      }`}
                    >
                      <MediaPlaceholder label="No photo yet" className="h-10 w-10" compact />
                      <span className="text-xs font-medium">+ Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        disabled={!!uploadingId}
                        onChange={(e) => pickPhoto(l, e.currentTarget)}
                        aria-label={`Add a progress photo to ${l.exercise}, set ${l.set_number}`}
                      />
                    </label>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
