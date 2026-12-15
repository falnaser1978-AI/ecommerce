"use client";

import { useCallback, useEffect, useState } from "react";
import {
  MAX_MB,
  MediaKind,
  PROGRESS_BUCKET,
  rejectReason,
  uploadProgressFile,
} from "@/lib/progressMedia";
import { createClient } from "@/lib/supabase/client";
import {
  CameraIcon,
  FilePreview,
  fileLabel,
  MediaPlaceholder,
  SafeImg,
  VideoIcon,
} from "./MediaBits";

/**
 * Progress photos and videos for one workout, in the public `progress-photos` and
 * `progress-videos` buckets at <user id>/<workout id>/progress-<kind>-<time>.<ext>.
 * Anyone with a file's link can view it; nobody can delete files from the website.
 * Picked files are previewed first (Upload / Pick another / Cancel): nothing is uploaded
 * until the person says so. No files, or a file that fails to load, shows a placeholder.
 */
type MediaItem = { kind: MediaKind; path: string; name: string; url: string };

/** "progress-photo-1734271234567.jpg" → "Progress photo · 15 Dec 2026, 14:20" */
function displayName(file: string): string {
  const m = file.match(/^progress-(photo|video)-(\d{13})\./);
  if (!m) return file.replace(/^\d+-/, "");
  const when = new Date(Number(m[2])).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  return `Progress ${m[1]} · ${when}`;
}

async function listBucket(
  folder: string,
  kind: MediaKind,
): Promise<MediaItem[]> {
  const bucket = createClient().storage.from(PROGRESS_BUCKET[kind]);
  const { data, error } = await bucket.list(folder, {
    sortBy: { column: "created_at", order: "asc" },
  });
  if (error) throw error;
  return (data ?? [])
    .filter((f) => f.id) // folders have no id
    .map((f) => {
      const path = `${folder}/${f.name}`;
      return {
        kind,
        path,
        name: displayName(f.name),
        url: bucket.getPublicUrl(path).data.publicUrl,
      };
    });
}

export default function TrainingMedia({
  userId,
  workoutId,
}: {
  userId: string;
  workoutId: string;
}) {
  const folder = `${userId}/${workoutId}`;
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const [photos, videos] = await Promise.all([
        listBucket(folder, "photo"),
        listBucket(folder, "video"),
      ]);
      setItems([...photos, ...videos]);
    } catch (e) {
      setErrors([
        `Couldn't load progress photos and videos: ${(e as Error).message}`,
      ]);
    } finally {
      setLoading(false);
    }
  }, [folder]);

  useEffect(() => {
    // Loading from Supabase is the external system this effect syncs with.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  /** Files picked with the photo or video button, previewed until the person uploads them. */
  const [pending, setPending] = useState<{ kind: MediaKind; files: File[] } | null>(null);

  /** Checks the picked files and shows the good ones as previews (nothing uploaded yet). */
  function pick(input: HTMLInputElement, expected: MediaKind) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // lets the same file be picked again
    if (files.length === 0) return;
    const problems: string[] = [];
    const ok = files.filter((file) => {
      const reason = rejectReason(file, expected);
      if (reason) problems.push(reason);
      return !reason;
    });
    setErrors(problems);
    setPending(ok.length ? { kind: expected, files: ok } : null);
  }

  /** Uploads the previewed files. */
  async function uploadPending() {
    if (!pending) return;
    const supabase = createClient();
    const problems: string[] = [];
    for (const file of pending.files) {
      setUploading(file.name);
      try {
        await uploadProgressFile(supabase, folder, file, pending.kind);
      } catch (e) {
        problems.push(
          `Sorry, "${file.name}" couldn't be uploaded: ${(e as Error).message}`,
        );
      }
    }
    setUploading(null);
    setErrors(problems);
    setPending(null);
    await load();
  }

  function removePending(file: File) {
    setPending((p) => {
      if (!p) return p;
      const files = p.files.filter((f) => f !== file);
      return files.length ? { ...p, files } : null;
    });
  }

  const photos = items.filter((i) => i.kind === "photo");
  const videos = items.filter((i) => i.kind === "video");

  return (
    <section className="rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-xl uppercase tracking-wide">
            Progress photos &amp; videos
          </h3>
          <p className="text-xs text-zinc-500">
            Public: anyone with a link can view. Photos up to {MAX_MB.photo} MB,
            videos up to {MAX_MB.video} MB.
          </p>
        </div>
        <div className="flex gap-2">
          <UploadButton
            kind="photo"
            disabled={!!uploading}
            onPick={(input) => pick(input, "photo")}
          />
          <UploadButton
            kind="video"
            disabled={!!uploading}
            onPick={(input) => pick(input, "video")}
          />
        </div>
      </div>

      {uploading && (
        <p className="mt-2 text-sm text-zinc-500" role="status">
          Uploading {uploading}…
        </p>
      )}
      {errors.length > 0 && (
        <ul
          className="mt-2 space-y-1 text-sm text-red-600 dark:text-red-400"
          role="alert"
        >
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {pending && (
        <div
          role="region"
          aria-label={`${pending.kind === "photo" ? "Photo" : "Video"} preview`}
          className="mt-3 space-y-3 rounded-md border border-ink p-3"
        >
          <p className="text-sm">
            Preview: {pending.files.length} progress{" "}
            {pending.kind}
            {pending.files.length === 1 ? "" : "s"}, not uploaded yet.
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {pending.files.map((f) => (
              <figure key={`${f.name}-${f.size}-${f.lastModified}`} className="relative">
                <FilePreview
                  file={f}
                  kind={pending.kind}
                  className="aspect-square w-full rounded-md bg-zinc-100 dark:bg-zinc-900"
                />
                <figcaption className="mt-1 truncate text-xs text-zinc-500" title={fileLabel(f)}>
                  {fileLabel(f)}
                </figcaption>
                {pending.files.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removePending(f)}
                    disabled={!!uploading}
                    className="absolute right-1 top-1 rounded bg-black/60 px-1.5 text-xs text-white hover:bg-black/80"
                    aria-label={`Leave out ${f.name}`}
                  >
                    ✕
                  </button>
                )}
              </figure>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={uploadPending}
              disabled={!!uploading}
              className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-50"
            >
              {uploading
                ? `Uploading ${uploading}…`
                : `Upload ${pending.files.length === 1 ? pending.kind : `${pending.files.length} ${pending.kind}s`}`}
            </button>
            <label
              className={`cursor-pointer rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus-within:ring-2 focus-within:ring-ink/40 dark:border-zinc-700 dark:hover:bg-zinc-800 ${
                uploading ? "pointer-events-none opacity-50" : ""
              }`}
            >
              Pick another
              <input
                type="file"
                accept={pending.kind === "photo" ? "image/*" : "video/*"}
                multiple
                className="sr-only"
                disabled={!!uploading}
                onChange={(e) => pick(e.currentTarget, pending.kind)}
                aria-label={`Pick other progress ${pending.kind}s`}
              />
            </label>
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={!!uploading}
              className="rounded-md px-3 py-1.5 text-sm text-zinc-500 hover:underline disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p className="mt-3 text-sm text-zinc-500">Loading…</p>
      ) : items.length === 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <MediaPlaceholder kind="photo" label="No progress photos yet" className="aspect-square w-full" />
          <MediaPlaceholder kind="video" label="No progress videos yet" className="aspect-square w-full" />
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          {photos.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((p) => (
                <a
                  key={p.path}
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  title={p.name}
                >
                  <SafeImg
                    src={p.url}
                    alt={p.name}
                    className="aspect-square w-full rounded-md object-cover"
                  />
                </a>
              ))}
            </div>
          )}
          {videos.map((v) => (
            <figure key={v.path}>
              <video
                src={v.url}
                controls
                preload="metadata"
                className="max-h-[60vh] w-full rounded-md bg-black object-contain"
              />
              <figcaption className="mt-1 text-xs text-zinc-500">
                {v.name}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
    </section>
  );
}

/** An icon button that opens the file picker for photos only or videos only. */
function UploadButton({
  kind,
  disabled,
  onPick,
}: {
  kind: MediaKind;
  disabled: boolean;
  onPick: (input: HTMLInputElement) => void;
}) {
  const label =
    kind === "photo" ? "Upload progress photos" : "Upload progress videos";
  return (
    <label
      title={label}
      className={`flex cursor-pointer items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80 focus-within:ring-2 focus-within:ring-ink/40 ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
    >
      {kind === "photo" ? <CameraIcon /> : <VideoIcon />}
      <span>{kind === "photo" ? "Progress photo" : "Progress video"}</span>
      <input
        type="file"
        accept={kind === "photo" ? "image/*" : "video/*"}
        multiple
        className="sr-only"
        disabled={disabled}
        onChange={(e) => onPick(e.currentTarget)}
        aria-label={label}
      />
    </label>
  );
}
