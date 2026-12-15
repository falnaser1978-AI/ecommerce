/**
 * Progress photos and videos in Supabase Storage. Both buckets are public: anyone with a
 * file's link can view it. See supabase/migrations/20261215190000_public_progress_buckets_and_photo_link.sql.
 *
 * Stored file names are "progress-photo-<upload time>.<ext>" / "progress-video-<upload time>.<ext>".
 */
import type { SupabaseClient } from "@supabase/supabase-js";

export type MediaKind = "photo" | "video";

export const PROGRESS_BUCKET: Record<MediaKind, string> = {
  photo: "progress-photos",
  video: "progress-videos",
};

/** Largest file each bucket accepts, in MB (the buckets enforce the same limits). */
export const MAX_MB: Record<MediaKind, number> = { photo: 5, video: 50 };

export function kindOf(file: File): MediaKind | null {
  if (file.type.startsWith("image/")) return "photo";
  if (file.type.startsWith("video/")) return "video";
  return null;
}

/** A friendly reason the file can't be used as a progress `expected`, or null if it's fine. */
export function rejectReason(file: File, expected: MediaKind): string | null {
  const kind = kindOf(file);
  if (kind !== expected) {
    return expected === "photo"
      ? `Sorry, "${file.name}" isn't an image. Progress photos can be JPEG, PNG, WebP, HEIC or GIF.`
      : `Sorry, "${file.name}" isn't a video. Progress videos can be MP4, MOV or WebM.`;
  }
  const max = MAX_MB[expected];
  if (file.size > max * 1024 * 1024) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    return `Sorry, "${file.name}" is ${mb} MB. Progress ${expected}s can be up to ${max} MB; try a smaller one.`;
  }
  return null;
}

/** "progress-photo-1734271234567.jpg" for a photo picked as "IMG 0042.JPG". */
export function progressFileName(file: File, kind: MediaKind): string {
  const ext = (
    file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] ??
    file.type.split("/")[1] ??
    "bin"
  )
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  return `progress-${kind}-${Date.now()}.${ext || "bin"}`;
}

/**
 * Uploads a progress file into `folder` (which must start with the user's id) and returns
 * its public link.
 */
export async function uploadProgressFile(
  supabase: SupabaseClient,
  folder: string,
  file: File,
  kind: MediaKind,
): Promise<string> {
  const bucket = PROGRESS_BUCKET[kind];
  const path = `${folder}/${progressFileName(file, kind)}`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw error;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
