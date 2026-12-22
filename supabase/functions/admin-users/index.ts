// RepForge: admin-only user management.
//
// - Callers must be signed in AND have role 'admin' in public.user_roles; everyone else
//   gets 401/403.
// - Uses the project's service-role key (SUPABASE_SERVICE_ROLE_KEY, set by Supabase for
//   every Edge Function). It never leaves the server; the browser only calls this function.
// - Never deletes workouts, sets or records. It deletes a photo file on "delete-photo" (a
//   set that linked to it gets its progress_photo_url cleared, an update), and a user on
//   "delete-user", but ONLY a user with no sets and no records: deleting a user cascades to
//   workout_sets and personal_records, and exercise data must never be removed.
// - Input (POST JSON):
//     { action: "list" }
//     { action: "create", email, password }   account is ready to use (email confirmed)
//     { action: "invite", email }             Supabase emails a sign-up link
//     { action: "set-role", userId, role }    role "admin" or "user" (an update/insert of
//                                             that user's user_roles row; never your own)
//     { action: "set-paused", userId, paused } pause (can't sign in; Supabase ban) or resume
//                                             an account (not yourself, not an admin)
//     { action: "reset-password", userId, password }  set a new password and sign the account
//                                             out everywhere (not yourself, not an admin)
//     { action: "delete-user", userId }       delete an account with no workout data and no
//                                             PT bookings (not yourself, not an admin)
//     { action: "workouts", userId }          that user's workouts, sets and photos
//     { action: "upload-url", userId, workoutId, setId?, ext }
//                                             a one-time link to upload one photo into
//                                             progress-photos/<userId>/<workoutId> (or
//                                             <userId>/sets/<setId> for a set photo)
//     { action: "link-photo", userId, setId, path }   set that set's progress_photo_url
//     { action: "delete-photo", userId, path }        delete one photo under <userId>/
// - Output: { users } | { user } (create/invite/set-role/set-paused/reset-password) | { deletedUser } | { workouts } | { path, token } | { url } | { deleted }
//           or { error } with a 4xx/5xx status.

import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function reply(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

const MIN_PASSWORD = 6;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTOS = "progress-photos";
const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp", "heic", "heif", "gif"];

type SetRow = {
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
};

type AuthUser = {
  id: string;
  email?: string;
  created_at: string;
  last_sign_in_at?: string | null;
  email_confirmed_at?: string | null;
  banned_until?: string | null;
};

function shape(u: AuthUser, admins: Set<string>) {
  return {
    id: u.id,
    email: u.email ?? "",
    createdAt: u.created_at,
    lastSignInAt: u.last_sign_in_at ?? null,
    confirmed: Boolean(u.email_confirmed_at),
    isAdmin: admins.has(u.id),
    paused: Boolean(u.banned_until && new Date(u.banned_until) > new Date()),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Who is calling?
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who, error: whoError } = token
    ? await admin.auth.getUser(token)
    : { data: { user: null }, error: null };
  if (whoError || !who.user) return reply({ error: "Please sign in." }, 401);

  // 2. Are they an admin?
  const { data: adminRows, error: adminError } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("role", "admin");
  if (adminError) return reply({ error: "Could not check admin rights." }, 500);
  const admins = new Set((adminRows ?? []).map((r) => r.user_id as string));
  if (!admins.has(who.user.id)) return reply({ error: "Admins only." }, 403);

  // 3. Do the action.
  let body: {
    action?: string;
    email?: string;
    password?: string;
    userId?: string;
    workoutId?: string;
    setId?: string;
    ext?: string;
    path?: string;
    role?: string;
    paused?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return reply({ error: "Send a JSON body." }, 400);
  }

  if (body.action === "list") {
    const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (error) return reply({ error: error.message }, 500);
    const users = (data.users as AuthUser[])
      .map((u) => shape(u, admins))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return reply({ users });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  if (body.action === "create" || body.action === "invite") {
    if (!EMAIL.test(email)) return reply({ error: "Enter a valid email address." }, 400);
  }

  if (body.action === "create") {
    const password = body.password ?? "";
    if (password.length < MIN_PASSWORD) {
      return reply({ error: `Password must be at least ${MIN_PASSWORD} characters.` }, 400);
    }
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) return reply({ error: error.message }, 400);
    return reply({ user: shape(data.user as AuthUser, admins) });
  }

  if (body.action === "invite") {
    const origin = req.headers.get("Origin") ?? undefined;
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: origin,
    });
    if (error) return reply({ error: error.message }, 400);
    return reply({ user: shape(data.user as AuthUser, admins) });
  }

  // Everything below works on one user's workouts and photos.
  const userId = body.userId ?? "";
  if (!UUID.test(userId)) return reply({ error: "Pick a user." }, 400);
  const publicUrl = (path: string) => admin.storage.from(PHOTOS).getPublicUrl(path).data.publicUrl;

  if (body.action === "set-role") {
    const role = body.role;
    if (role !== "admin" && role !== "user") return reply({ error: 'Role must be "admin" or "user".' }, 400);
    if (userId === who.user.id) {
      return reply({ error: "You can't change your own role, so there is always an admin." }, 400);
    }
    const { data: target, error: targetError } = await admin.auth.admin.getUserById(userId);
    if (targetError || !target.user) return reply({ error: "No such user." }, 404);
    const { error } = await admin
      .from("user_roles")
      .upsert({ user_id: userId, role }, { onConflict: "user_id" });
    if (error) return reply({ error: error.message }, 500);
    if (role === "admin") admins.add(userId);
    else admins.delete(userId); // the in-memory set only; no database row is deleted
    return reply({ user: shape(target.user as AuthUser, admins) });
  }

  if (body.action === "set-paused") {
    if (typeof body.paused !== "boolean") return reply({ error: "Say paused: true or false." }, 400);
    if (userId === who.user.id) return reply({ error: "You can't pause your own account." }, 400);
    if (body.paused && admins.has(userId)) {
      return reply({ error: "Admins can't be paused. Change their role to User first." }, 400);
    }
    // A Supabase ban: the account can't sign in or renew its session until resumed.
    // Its data stays as it is. ~100 years = "until resumed".
    const { data, error } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: body.paused ? "876000h" : "none",
    });
    if (error) return reply({ error: error.message }, error.status === 404 ? 404 : 400);
    return reply({ user: shape(data.user as AuthUser, admins) });
  }

  if (body.action === "reset-password") {
    const password = body.password ?? "";
    if (typeof password !== "string" || password.length < MIN_PASSWORD) {
      return reply({ error: `Password must be at least ${MIN_PASSWORD} characters.` }, 400);
    }
    if (userId === who.user.id) return reply({ error: "You can't reset your own password here." }, 400);
    // Otherwise one admin could take over another admin's account.
    if (admins.has(userId)) {
      return reply({ error: "An admin's password can't be reset. Change their role to User first." }, 400);
    }
    const { data: target, error: targetError } = await admin.auth.admin.getUserById(userId);
    if (targetError || !target.user) return reply({ error: "No such user." }, 404);
    // Supabase signs the account out everywhere when its password changes. An invited account
    // is confirmed too, or the new password wouldn't work.
    const { data, error } = await admin.auth.admin.updateUserById(userId, {
      password,
      ...(target.user.email_confirmed_at ? {} : { email_confirm: true }),
    });
    if (error) return reply({ error: error.message }, 400);
    return reply({ user: shape(data.user as AuthUser, admins) });
  }

  if (body.action === "delete-user") {
    if (userId === who.user.id) return reply({ error: "You can't delete your own account." }, 400);
    if (admins.has(userId)) {
      return reply({ error: "Admins can't be deleted. Change their role to User first." }, 400);
    }
    const { data: target, error: targetError } = await admin.auth.admin.getUserById(userId);
    if (targetError || !target.user) return reply({ error: "No such user." }, 404);
    // Deleting a user cascades to their sets and records; exercise data is never removed.
    // PT bookings are payment history, so they are kept too.
    const [sets, records, bookings] = await Promise.all([
      admin.from("workout_sets").select("id", { count: "exact", head: true }).eq("user_id", userId),
      admin.from("personal_records").select("id", { count: "exact", head: true }).eq("user_id", userId),
      admin.from("pt_bookings").select("id", { count: "exact", head: true }).eq("user_id", userId),
    ]);
    if (sets.error || records.error || bookings.error) {
      return reply({ error: "Could not check the user's data." }, 500);
    }
    if ((sets.count ?? 0) > 0 || (records.count ?? 0) > 0) {
      return reply({
        error: `${target.user.email} has ${sets.count} sets and ${records.count} records. ` +
          "Accounts with workout data can't be deleted, so no exercise data is lost.",
      }, 409);
    }
    if ((bookings.count ?? 0) > 0) {
      return reply({
        error: `${target.user.email} has ${bookings.count} PT bookings. ` +
          "Accounts with bookings can't be deleted, so no payment history is lost. Pause them instead.",
      }, 409);
    }
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) return reply({ error: error.message }, 500);
    return reply({ deletedUser: target.user.email ?? userId });
  }

  if (body.action === "workouts") {
    const { data: sets, error } = await admin
      .from("workout_sets")
      .select(
        "id, workout_id, workout_date, workout_name, exercise, exercise_position, set_number, reps, weight, rpe, done, progress_photo_url",
      )
      .eq("user_id", userId)
      .order("workout_date", { ascending: false })
      .order("exercise_position")
      .order("set_number")
      .limit(2000);
    if (error) return reply({ error: error.message }, 500);

    const byWorkout = new Map<string, { id: string; date: string; name: string; sets: SetRow[] }>();
    for (const r of (sets ?? []) as SetRow[]) {
      const w = byWorkout.get(r.workout_id) ??
        { id: r.workout_id, date: r.workout_date, name: r.workout_name, sets: [] };
      w.sets.push(r);
      byWorkout.set(r.workout_id, w);
    }
    const workouts = await Promise.all(
      [...byWorkout.values()].map(async (w) => {
        const folder = `${userId}/${w.id}`;
        const { data: files } = await admin.storage.from(PHOTOS).list(folder, {
          limit: 100,
          sortBy: { column: "created_at", order: "desc" },
        });
        const photos = (files ?? [])
          .filter((f) => f.id) // folders have no id
          .map((f) => ({ path: `${folder}/${f.name}`, url: publicUrl(`${folder}/${f.name}`) }));
        return { ...w, photos };
      }),
    );
    return reply({ workouts });
  }

  // Checks that a workout or set belongs to this user, so files land in the right folder.
  async function owns(column: "workout_id" | "id", value: string) {
    if (!UUID.test(value)) return false;
    const { count } = await admin
      .from("workout_sets")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq(column, value);
    return (count ?? 0) > 0;
  }

  if (body.action === "upload-url") {
    const ext = (body.ext ?? "").toLowerCase();
    if (!PHOTO_EXTS.includes(ext)) return reply({ error: "Photos can be JPEG, PNG, WebP, HEIC or GIF." }, 400);
    let folder: string;
    if (body.setId) {
      if (!(await owns("id", body.setId))) return reply({ error: "That set isn't this user's." }, 400);
      folder = `${userId}/sets/${body.setId}`;
    } else {
      if (!(await owns("workout_id", body.workoutId ?? ""))) {
        return reply({ error: "That workout isn't this user's." }, 400);
      }
      folder = `${userId}/${body.workoutId}`;
    }
    const path = `${folder}/progress-photo-${Date.now()}.${ext}`;
    const { data, error } = await admin.storage.from(PHOTOS).createSignedUploadUrl(path);
    if (error) return reply({ error: error.message }, 500);
    return reply({ path: data.path, token: data.token });
  }

  if (body.action === "link-photo") {
    const setId = body.setId ?? "";
    const path = body.path ?? "";
    if (!(await owns("id", setId))) return reply({ error: "That set isn't this user's." }, 400);
    if (!path.startsWith(`${userId}/sets/${setId}/`)) return reply({ error: "That photo isn't for this set." }, 400);
    const url = publicUrl(path);
    const { error } = await admin
      .from("workout_sets")
      .update({ progress_photo_url: url })
      .eq("id", setId)
      .eq("user_id", userId);
    if (error) return reply({ error: error.message }, 500);
    return reply({ url });
  }

  if (body.action === "delete-photo") {
    const path = body.path ?? "";
    if (!path.startsWith(`${userId}/`) || path.includes("..") || !/\/progress-photo-[^/]+$/.test(path)) {
      return reply({ error: "That isn't one of this user's photos." }, 400);
    }
    const url = publicUrl(path);
    // Unlink first (an update, never a delete), so no set points at a missing file.
    const { error: unlinkError } = await admin
      .from("workout_sets")
      .update({ progress_photo_url: null })
      .eq("user_id", userId)
      .eq("progress_photo_url", url);
    if (unlinkError) return reply({ error: unlinkError.message }, 500);
    const { data, error } = await admin.storage.from(PHOTOS).remove([path]);
    if (error) return reply({ error: error.message }, 500);
    if (!data?.length) return reply({ error: "That photo was already gone." }, 404);
    return reply({ deleted: path });
  }

  return reply({ error: "Unknown action." }, 400);
});
