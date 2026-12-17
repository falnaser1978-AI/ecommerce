/**
 * Browser side of the admin-users Edge Function (admins only; the server checks).
 * Turns the function's { error } reply into a thrown Error with that message.
 */
import { createClient } from "@/lib/supabase/client";

export async function callAdmin<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().functions.invoke("admin-users", { body });
  if (error) {
    let reason = "";
    try {
      const ctx = (error as { context?: Response }).context;
      reason = ctx ? ((await ctx.json()) as { error?: string }).error ?? "" : "";
    } catch {
      // ignore: generic message below
    }
    throw new Error(reason || "Something went wrong.");
  }
  return data as T;
}

/** "abc/def/progress-photo-1.png" from a public progress-photos link, or null. */
export function photoPathFromUrl(url: string): string | null {
  const marker = "/storage/v1/object/public/progress-photos/";
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split("?")[0]);
}
