"use client";

import { useEffect, useState } from "react";
import type { MediaKind } from "@/lib/progressMedia";

/**
 * Small shared pieces for progress photos and videos: icons, a neat placeholder for
 * "no file" or "file couldn't load", an <img> that falls back to that placeholder, and a
 * preview of a picked file before it is uploaded.
 */

export function CameraIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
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

export function VideoIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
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

/** A dashed tile with an icon, used where a photo or video would be. */
export function MediaPlaceholder({
  kind = "photo",
  label,
  className = "",
  compact = false,
}: {
  kind?: MediaKind;
  label: string;
  className?: string;
  compact?: boolean;
}) {
  const Icon = kind === "photo" ? CameraIcon : VideoIcon;
  return (
    <span
      className={`flex flex-col items-center justify-center gap-1 rounded-md border border-dashed border-zinc-300 bg-zinc-50 text-zinc-400 dark:border-zinc-700 dark:bg-zinc-900/60 dark:text-zinc-500 ${className}`}
      title={label}
    >
      <Icon className={compact ? "h-4 w-4" : "h-6 w-6"} />
      {compact ? <span className="sr-only">{label}</span> : <span className="px-2 text-center text-xs">{label}</span>}
    </span>
  );
}

/** An <img> that shows a "Photo unavailable" placeholder instead of a broken picture. */
export function SafeImg({
  src,
  alt,
  className,
  compact = false,
}: {
  src: string;
  alt: string;
  className: string;
  compact?: boolean;
}) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return <MediaPlaceholder label="Photo unavailable" className={className} compact={compact} />;
  }
  return (
    // Storage links aren't set up as next/image domains; a plain img is enough here.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} loading="lazy" onError={() => setBroken(true)} />
  );
}

/** A temporary browser link to a picked file, revoked when the file changes or goes away. */
export function useObjectUrl(file: File | null): string | null {
  // Kept with the file it belongs to, so a link for an older file is never shown.
  const [link, setLink] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // Creating the link is the external resource this effect manages.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLink({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return file && link?.file === file ? link.url : null;
}

/** Shows a picked photo or video in the browser, before anything is uploaded. */
export function FilePreview({
  file,
  kind,
  className = "",
}: {
  file: File;
  kind: MediaKind;
  className?: string;
}) {
  const url = useObjectUrl(file);
  if (!url) return <MediaPlaceholder kind={kind} label="Preparing preview…" className={className} />;
  return kind === "photo" ? (
    // A local blob: preview, not a remote image.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`Preview of ${file.name}`} className={`${className} object-contain`} />
  ) : (
    <video src={url} controls preload="metadata" className={`${className} bg-black object-contain`} aria-label={`Preview of ${file.name}`} />
  );
}

/** "IMG_0042.JPG · 2.4 MB" */
export function fileLabel(file: File): string {
  const mb = file.size / 1024 / 1024;
  return `${file.name} · ${mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`}`;
}
