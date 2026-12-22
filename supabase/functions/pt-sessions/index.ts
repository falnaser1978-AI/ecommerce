// RepForge: PT session times, bookings and the admin list. Payment is elsewhere:
// initiate-payment opens the payment page, payment-webhook records the result, and
// expire-bookings closes what was never paid. See supabase/functions/_shared/payments.ts.
//
// - Callers must be signed in. Bookings are never deleted, only given a new payment_status.
// - Input (POST JSON):
//     { action: "slots", trainerId }             next 14 days of slots, with who-booked hidden
//     { action: "book", serviceId, trainerId, startsAt }   hold the slot for 20 minutes; the
//                                                price is the service's, from the database
//     { action: "cancel", bookingId }            let go of an unpaid booking
//     { action: "admin-list" }                   admins only: everyone's bookings and their history
// - Output: { slots } | { bookingId } | { status } | { bookings } or { error } with a 4xx/5xx status.
import { askGateway, type Booking, mode, preflight, reply, serviceDb, setStatus } from "../_shared/payments.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ADMIN_LIMIT = 500; // newest sessions first
const HOLD_ERRORS: Record<string, string> = {
  slot_taken: "Someone just took that time. Pick another one.",
  slot_unavailable: "That time isn't available. Pick another one.",
  user_busy: "You already have a session at that time.",
  service_unavailable: "That service isn't available. Pick another one.",
  too_many_holds: "You have 3 unpaid bookings. Pay or cancel one first.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const db = serviceDb();

  // Who is calling? A paused account can hold a valid token for a while, so check that too.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = token ? await db.auth.getUser(token) : { data: { user: null } };
  if (!who.user) return reply({ error: "Please sign in." }, 401);
  const userId = who.user.id;
  const { data: account, error: accountError } = await db.auth.admin.getUserById(userId);
  if (accountError) return reply({ error: "Could not check your account." }, 500);
  const banned = (account.user as { banned_until?: string }).banned_until;
  if (banned && new Date(banned) > new Date()) return reply({ error: "Your account is paused." }, 403);

  const body = await req.json().catch(() => null) as
    { action?: string; serviceId?: string; trainerId?: string; startsAt?: string; bookingId?: string } | null;
  if (!body) return reply({ error: "Send a JSON body." }, 400);

  try {
    if (body.action === "slots") {
      if (!UUID.test(body.trainerId ?? "")) return reply({ error: "Pick a trainer." }, 400);
      const { data, error } = await db.rpc("pt_slots", { p_trainer: body.trainerId });
      if (error) throw error;
      return reply({ slots: data });
    }

    if (body.action === "book") {
      if (!UUID.test(body.trainerId ?? "")) return reply({ error: "Pick a trainer." }, 400);
      if (body.serviceId !== undefined && !UUID.test(body.serviceId)) return reply({ error: "Pick a service." }, 400);
      const starts = new Date(body.startsAt ?? "");
      if (isNaN(starts.getTime())) return reply({ error: "Pick a time." }, 400);
      const { data, error } = await db.rpc("pt_hold_slot", {
        p_user: userId, p_trainer: body.trainerId, p_starts_at: starts.toISOString(), p_mode: mode, p_service: body.serviceId,
      }).single();
      if (error) {
        if (HOLD_ERRORS[error.message]) return reply({ error: HOLD_ERRORS[error.message] }, 409);
        throw error;
      }
      return reply({ bookingId: (data as { id: string }).id });
    }

    if (body.action === "cancel") {
      if (!UUID.test(body.bookingId ?? "")) return reply({ error: "Pick a booking." }, 400);
      const { data: b, error } = await db.from("pt_bookings")
        .select("id, invoice_id, price_kwd, payment_status, gateway_mode")
        .eq("id", body.bookingId!).eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (!b) return reply({ error: "No such booking." }, 404);
      // Don't cancel a booking that was paid a moment ago; the webhook is on its way.
      if (b.payment_status === "awaiting_payment" && b.gateway_mode === mode) {
        const now = await askGateway(b as Booking);
        if (now.status === "paid") return reply({ error: "Your payment is being confirmed." }, 409);
      }
      const status = await setStatus(db, b.id, "cancelled", "customer", { user: userId });
      if (status === "paid") return reply({ error: "This session is already paid." }, 409);
      return reply({ status });
    }

    if (body.action === "admin-list") {
      const { data: role, error: roleError } = await db.from("user_roles").select("role")
        .eq("user_id", userId).maybeSingle();
      if (roleError) throw roleError;
      if (role?.role !== "admin") return reply({ error: "Admins only." }, 403);

      const [rows, users] = await Promise.all([
        db.from("pt_bookings")
          .select("id, user_id, starts_at, ends_at, payment_status, price_kwd, gateway_mode, invoice_id, trainers(full_name), services(name), payment_events(id, created_at, old_status, new_status, source, actor_user_id, note)")
          .order("starts_at", { ascending: false })
          .order("id", { referencedTable: "payment_events" })
          .limit(ADMIN_LIMIT),
        db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      ]);
      if (rows.error) throw rows.error;
      if (users.error) throw users.error;
      const emails = new Map(users.data.users.map((u) => [u.id, u.email ?? ""]));
      return reply({
        mode,
        limited: rows.data.length === ADMIN_LIMIT,
        bookings: rows.data.map(({ user_id, trainers, services, payment_events, ...b }) => ({
          ...b,
          customer: emails.get(user_id) ?? "Unknown account",
          trainer: (trainers as unknown as { full_name: string } | null)?.full_name ?? "Trainer",
          service: (services as unknown as { name: string } | null)?.name ?? "Session",
          history: payment_events.map(({ actor_user_id, ...e }) => ({
            ...e, who: actor_user_id ? emails.get(actor_user_id) ?? null : null,
          })),
        })),
      });
    }

    return reply({ error: "Unknown action." }, 400);
  } catch (e) {
    console.error("pt-sessions", body.action, (e as Error).message);
    return (e as Error).message === "gateway"
      ? reply({ error: "The payment service didn't answer. Try again in a moment." }, 502)
      : reply({ error: "Something went wrong." }, 500);
  }
});
