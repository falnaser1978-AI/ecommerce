"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Training photos and videos for one workout. Photos go to the `training-photos` bucket and
 * videos to `training-videos`, both private, at <user id>/<workout id>/<time>-<file name>.
 * Storage policies only let a user upload and see files in their own user id folder.
 */
export const PHOTO_BUCKET = "training-photos";
export const VIDEO_BUCKET = "training-videos";
const PHOTO_MAX_MB = 10;
const VIDEO_MAX_MB = 50;
/** How long a link to a private file works before the page asks for a new one. */
const LINK_SECONDS = 60 * 60;

type Kind = "photo" | "video";
type MediaItem = { kind: Kind; path: string; name: string; url: string };

function kindOf(file: File): Kind | null {
  if (file.type.startsWith("image/")) return "photo";
  if (file.type.startsWith("video/")) return "video";
  return null;
}

/** A storage-safe file name: letters, digits, dot, dash and underscore only. */
function safeName(name: string): string {
  const cleaned = name.normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-");
  return cleaned.slice(-80) || "file";
}

/** "1734271234567-front-squat.mp4" → "front-squat.mp4" */
function displayName(file: string): string {
  return file.replace(/^\d+-/, "");
}

async function listBucket(bucket: string, folder: string, kind: Kind): Promise<MediaItem[]> {
  const supabase = createClient();
  const { data, error } = await supabase.storage
    .from(bucket)
    .list(folder, { sortBy: { column: "created_at", order: "asc" } });
  if (error) throw error;
  const files = (data ?? []).filter((f) => f.id); // folders have no id
  if (files.length === 0) return [];
  const paths = files.map((f) => `${folder}/${f.name}`);
  const signed = await supabase.storage.from(bucket).createSignedUrls(paths, LINK_SECONDS);
  if (signed.error) throw signed.error;
  return signed.data.flatMap((s, i) =>
    s.signedUrl ? [{ kind, path: paths[i], name: displayName(files[i].name), url: s.signedUrl }] : [],
  );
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
        listBucket(PHOTO_BUCKET, folder, "photo"),
        listBucket(VIDEO_BUCKET, folder, "video"),
      ]);
      setItems([...photos, ...videos]);
    } catch (e) {
      setErrors([`Couldn't load photos and videos: ${(e as Error).message}`]);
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
  async function upload(input: HTMLInputElement, expected: Kind) {
    const files = Array.from(input.files ?? []);
    input.value = ""; // lets the same file be picked again
    if (files.length === 0) return;
    const supabase = createClient();
    const problems: string[] = [];
    for (const file of files) {
      const kind = kindOf(file);
      if (kind !== expected) {
        problems.push(
          expected === "photo"
            ? `${file.name}: not a photo. Use the video button for videos.`
            : `${file.name}: not a video. Use the photo button for photos.`,
        );
        continue;
      }
      const maxMb = kind === "photo" ? PHOTO_MAX_MB : VIDEO_MAX_MB;
      if (file.size > maxMb * 1024 * 1024) {
        problems.push(`${file.name}: ${kind}s can be up to ${maxMb} MB.`);
        continue;
      }
      setUploading(file.name);
      const bucket = kind === "photo" ? PHOTO_BUCKET : VIDEO_BUCKET;
      const path = `${folder}/${Date.now()}-${safeName(file.name)}`;
      const { error } = await supabase.storage
        .from(bucket)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) problems.push(`${file.name}: ${error.message}`);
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
          <h3 className="font-display text-xl uppercase tracking-wide">Photos &amp; videos</h3>
          <p className="text-xs text-zinc-500">
            Private to you. Photos up to {PHOTO_MAX_MB} MB, videos up to {VIDEO_MAX_MB} MB.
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
        <ul className="mt-2 space-y-1 text-sm text-red-600 dark:text-red-400" role="alert">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {loading ? (
        <p className="mt-3 text-sm text-zinc-500">Loading…</p>
      ) : items.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">No photos or videos for this workout yet.</p>
      ) : (
        <div className="mt-3 space-y-3">
          {photos.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {photos.map((p) => (
                <a key={p.path} href={p.url} target="_blank" rel="noreferrer" title={p.name}>
                  {/* Signed links to private files change every hour, so next/image can't cache them. */}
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
              <video src={v.url} controls preload="metadata" className="max-h-[60vh] w-full rounded-md bg-black object-contain" />
              <figcaption className="mt-1 text-xs text-zinc-500">{v.name}</figcaption>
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
  kind: Kind;
  disabled: boolean;
  onPick: (input: HTMLInputElement) => void;
}) {
  const label = kind === "photo" ? "Upload photos" : "Upload videos";
  return (
    <label
      title={label}
      className={`flex cursor-pointer items-center gap-1.5 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-on-ink hover:bg-ink/80 focus-within:ring-2 focus-within:ring-ink/40 ${
        disabled ? "pointer-events-none opacity-50" : ""
      }`}
    >
      {kind === "photo" ? <CameraIcon /> : <VideoIcon />}
      <span>{kind === "photo" ? "Photo" : "Video"}</span>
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
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function VideoIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="M16 10l6-3v10l-6-3z" />
    </svg>
  );
}
