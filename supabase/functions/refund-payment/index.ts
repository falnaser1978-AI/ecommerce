// RepForge: refund a paid booking in full. Admins only.
// - Input: { bookingId }. The invoice and amount come from the database.
// - MyFatoorah files a refund request and its team pays it out, so refunded means "accepted".
//   If they cancel it later, payment-webhook sets the booking to refund_due.
// - Clicking twice is safe: one call gets the claim, and an existing refund is never repeated.
// - Output: { status } or { error } with a 4xx/5xx status.
import { askRefund, gateway, hasKey, mode, preflight, reply, serviceDb } from "../_shared/payments.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REFUND_MS = 60_000; // slow at MyFatoorah; pt_claim_refund's 2 minutes must outlast it

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const db = serviceDb();
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = token ? await db.auth.getUser(token) : { data: { user: null } };
  if (!who.user) return reply({ error: "Please sign in." }, 401);
  const { data: role, error: roleError } = await db.from("user_roles").select("role")
    .eq("user_id", who.user.id).maybeSingle();
  if (roleError) return reply({ error: "Could not check admin rights." }, 500);
  if (role?.role !== "admin") return reply({ error: "Admins only." }, 403);

  const bookingId = (await req.json().catch(() => null))?.bookingId;
  if (typeof bookingId !== "string" || !UUID.test(bookingId)) return reply({ error: "Pick a booking." }, 400);
  if (!hasKey) return reply({ error: "Online payment isn't set up yet." }, 503);

  const { data: claim, error } = await db.rpc("pt_claim_refund", { p_booking: bookingId, p_mode: mode });
  if (error) {
    console.error("refund-payment", bookingId, error.message);
    return reply({ error: "Something went wrong." }, 500);
  }
  if (claim.state === "missing") return reply({ error: "No such booking." }, 404);
  if (claim.state === "done") return reply({ status: "refunded" });
  if (claim.state === "not_paid") return reply({ error: "Only a paid booking can be refunded." }, 409);
  if (claim.state === "other_mode") {
    return reply({ error: "This was paid in a different mode (test or live). Refund it in MyFatoorah." }, 409);
  }
  if (claim.state === "busy") return reply({ error: "This refund is already being sent. Check again in 2 minutes." }, 409);

  const find = async () => {
    try {
      const r = await askRefund(claim.invoice);
      return r.state === "active" ? r.id : null;
    } catch {
      return null; // MyFatoorah also answers with an error when there is no refund
    }
  };
  let refundId: string | null;
  try {
    // An earlier try may have reached MyFatoorah without its answer reaching us.
    refundId = await find();
    if (!refundId) {
      const made = await gateway("/v2/MakeRefund", {
        Key: claim.invoice, KeyType: "InvoiceId", Amount: Number(claim.price),
        ServiceChargeOnCustomer: false, Comment: "RepForge PT session", ExternalIdentifier: bookingId,
      }, REFUND_MS);
      refundId = made?.RefundId ? String(made.RefundId) : null;
      if (!refundId) throw new Error("gateway");
    }
  } catch (e) {
    refundId = await find();
    if (!refundId) {
      const why = (e as Error).cause;
      console.error("refund-payment", bookingId, (e as Error).message, why);
      // Refused: free the claim. No clear answer: keep it for 2 minutes, then a retry looks first.
      if (why) await db.from("pt_bookings").update({ refund_claimed_at: null }).eq("id", bookingId);
      return reply({
        error: why ? `MyFatoorah refused the refund: ${why}` : "MyFatoorah didn't answer. Try again in 2 minutes.",
      }, 502);
    }
  }

  const { data: status, error: setError } = await db.rpc("pt_set_refund", {
    p_booking: bookingId, p_status: "refunded", p_source: "refund", p_user: who.user.id,
    p_note: `Refund ${refundId}`, p_refund_id: refundId,
  });
  if (setError) {
    console.error("refund-payment", bookingId, setError.message);
    return reply({ error: "MyFatoorah accepted the refund, but it wasn't saved here. Try again in 2 minutes." }, 500);
  }
  console.log("refund-payment", bookingId, "refund", refundId, "->", status);
  return reply({ status });
});
