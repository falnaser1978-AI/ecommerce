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

/**
 * Progress photos and videos for one workout, in the public `progress-photos` and
 * `progress-videos` buckets at <user id>/<workout id>/progress-<kind>-<time>.<ext>.
 * Anyone with a file's link can view it; nobody can delete files from the website.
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

  /** Uploads the files picked with the photo or the video button (`expected`). */
  async function upload(input: HTMLInputElement, expected: MediaKind) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // lets the same file be picked again
    if (files.length === 0) return;
    const supabase = createClient();
    const problems: string[] = [];
    for (const file of files) {
      const reason = rejectReason(file, expected);
      if (reason) {
        problems.push(reason);
        continue;
      }
      setUploading(file.name);
      try {
        await uploadProgressFile(supabase, folder, file, expected);
      } catch (e) {
        problems.push(
          `Sorry, "${file.name}" couldn't be uploaded: ${(e as Error).message}`,
        );
      }
    }
    setUploading(null);
    setErrors(problems);
    await load();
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
            onPick={(input) => upload(input, "photo")}
          />
          <UploadButton
            kind="video"
            disabled={!!uploading}
            onPick={(input) => upload(input, "video")}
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

      {loading ? (
        <p className="mt-3 text-sm text-zinc-500">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">
          No progress photos or videos for this workout yet.
        </p>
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
                  {/* Storage links aren't set up as next/image domains; a plain img is enough here. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={p.url}
                    alt={p.name}
                    className="aspect-square w-full rounded-md object-cover"
                    loading="lazy"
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

function CameraIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="M16 10l6-3v10l-6-3z" />
    </svg>
  );
}
