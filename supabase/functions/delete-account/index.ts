// RepForge: a member deletes their OWN account, for good. Apple requires this in the phone app.
// - The account always comes from the caller's sign-in, never from the request, so nobody can
//   delete someone else's. Deleting also needs the caller's password.
// - Goes: photos and videos in the member's folders, then the account with its sets, records,
//   unit and role (database cascades).
// - Stays: PT bookings and payment_events, without the member's id (pt_forget_user, and
//   pt_bookings.user_id is set to null). Unpaid bookings are cancelled. Nothing is refunded.
// - Admins can't delete themselves here, so there is always an admin.
// - Input (POST JSON):
//     { action: "check" }              what would go, changes nothing
//     { action: "delete", password }   delete it
// - Output: { sets, records, upcoming } | { deleted: true } or { error } with a 4xx/5xx status.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const BUCKETS = ["progress-photos", "progress-videos"];
const PAGE = 100;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, noSession);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = token ? await db.auth.getUser(token) : { data: { user: null } };
  if (!who.user?.email || !UUID.test(who.user.id)) return reply({ error: "Please sign in." }, 401);
  const userId = who.user.id;

  const body = await req.json().catch(() => null) as { action?: string; password?: string } | null;

  if (body?.action === "check") {
    const count = { count: "exact" as const, head: true };
    const [sets, records, upcoming] = await Promise.all([
      db.from("workout_sets").select("id", count).eq("user_id", userId),
      db.from("personal_records").select("id", count).eq("user_id", userId),
      db.from("pt_bookings").select("id", count).eq("user_id", userId)
        .eq("payment_status", "paid").gt("starts_at", new Date().toISOString()),
    ]);
    if (sets.error || records.error || upcoming.error) {
      return reply({ error: "Couldn't check your account. Try again." }, 500);
    }
    return reply({ sets: sets.count ?? 0, records: records.count ?? 0, upcoming: upcoming.count ?? 0 });
  }
  if (body?.action !== "delete") return reply({ error: "Unknown action." }, 400);

  const { data: role, error: roleError } = await db.from("user_roles").select("role")
    .eq("user_id", userId).maybeSingle();
  if (roleError) return reply({ error: "Couldn't check your account. Try again." }, 500);
  if (role?.role === "admin") {
    return reply({ error: "Admin accounts can't be deleted here. Ask another admin to change your role to User first." }, 403);
  }

  // A phone left unlocked isn't enough: ask for the password again.
  if (typeof body.password !== "string" || !body.password) return reply({ error: "Enter your password." }, 400);
  const { data: check, error: passwordError } = await createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, noSession)
    .auth.signInWithPassword({ email: who.user.email, password: body.password });
  if (passwordError || check.user?.id !== userId) {
    return passwordError && passwordError.code !== "invalid_credentials"
      ? reply({ error: "Couldn't check your password. Try again in a minute." }, 503)
      : reply({ error: "That password isn't right." }, 403);
  }

  // Every file under <userId>/ in a bucket. Folders come back without an id.
  async function filesIn(bucket: string, folder: string): Promise<string[]> {
    const found: string[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await db.storage.from(bucket).list(folder, { limit: PAGE, offset });
      if (error) throw error;
      for (const f of data) {
        const path = `${folder}/${f.name}`;
        if (f.id) found.push(path);
        else found.push(...await filesIn(bucket, path));
      }
      if (data.length < PAGE) return found;
    }
  }

  try {
    // Bookings, then files, then the account. Files go before the account, because once it is
    // gone nobody could ask for them to be removed. If a step fails, the member can try again.
    const { error: forgetError } = await db.rpc("pt_forget_user", { p_user: userId });
    if (forgetError) throw forgetError;
    let files = 0;
    for (const bucket of BUCKETS) {
      const paths = await filesIn(bucket, userId);
      for (let i = 0; i < paths.length; i += PAGE) {
        const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + PAGE));
        if (error) throw error;
      }
      files += paths.length;
    }
    const { error } = await db.auth.admin.deleteUser(userId);
    if (error) throw error;
    console.log("delete-account done", files, "files");
    return reply({ deleted: true });
  } catch (e) {
    console.error("delete-account", userId, (e as Error).message);
    return reply({ error: "Your account wasn't fully deleted. Please try again." }, 500);
  }
});
