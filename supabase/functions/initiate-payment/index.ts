// RepForge: open the payment page for one of the caller's bookings.
// - Input: { bookingId }. Anything else in the body is ignored: the price comes from the database.
// - Tapping twice is safe: one tap creates the invoice, the others get the same payment page.
// - This never marks a booking paid. Only payment-webhook does (or expire-bookings, if a webhook got lost).
// - Output: { paymentUrl } or { error } with a 4xx/5xx status.
import { gateway, hasKey, preflight, reply, serviceDb } from "../_shared/payments.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// MyFatoorah refuses localhost, so payments from a local copy also return to the live site.
const SITE = "https://ecommerce-two-phi-25.vercel.app";
const INVOICE_MINUTES = 15; // the hold is 20, see pt_payment_ready

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight();
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const db = serviceDb();
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = token ? await db.auth.getUser(token) : { data: { user: null } };
  if (!who.user) return reply({ error: "Please sign in." }, 401);
  const userId = who.user.id;

  const bookingId = (await req.json().catch(() => null))?.bookingId;
  if (typeof bookingId !== "string" || !UUID.test(bookingId)) return reply({ error: "Pick a booking." }, 400);
  if (!hasKey) return reply({ error: "Online payment isn't set up yet." }, 503);

  try {
    // A second tap waits here until the first one has the payment page.
    for (let i = 0; i < 18; i++) {
      const { data: claim, error } = await db.rpc("pt_claim_payment", { p_booking: bookingId, p_user: userId });
      if (error) throw error;
      if (claim.state === "ready") return reply({ paymentUrl: claim.url });
      if (claim.state === "missing") return reply({ error: "No such booking." }, 404);
      if (claim.state === "lapsed") return reply({ error: "The time to pay ran out. Pick a time again." }, 409);
      if (claim.state === "closed") {
        return reply({ error: claim.status === "paid" ? "This session is already paid." : "This booking is closed. Pick a time again." }, 409);
      }
      if (claim.state === "busy") {
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }

      try {
        const inv = await gateway("/v3/payments", {
          Order: { Amount: Number(claim.price), Currency: "KWD", ExternalIdentifier: bookingId },
          Customer: { Reference: bookingId },
          PaymentExpiry: new Date(Date.now() + INVOICE_MINUTES * 60_000).toISOString(),
          Language: "EN",
          IntegrationUrls: {
            Redirection: `${SITE}/?pt_booking=${bookingId}`,
            Webhook: `${Deno.env.get("SUPABASE_URL")}/functions/v1/payment-webhook`,
          },
        });
        if (!inv?.InvoiceId || !inv?.PaymentURL) throw new Error("gateway");
        const { data: status, error: readyError } = await db.rpc("pt_payment_ready", {
          p_booking: bookingId, p_user: userId, p_invoice: String(inv.InvoiceId), p_url: inv.PaymentURL,
        });
        if (readyError) throw readyError;
        if (status !== "awaiting_payment") return reply({ error: "This booking is closed. Pick a time again." }, 409);
        return reply({ paymentUrl: inv.PaymentURL });
      } catch (e) {
        // Let the customer try again straight away.
        await db.from("pt_bookings").update({ payment_claimed_at: null }).eq("id", bookingId);
        throw e;
      }
    }
    return reply({ error: "The payment page is still opening. Try again in a moment." }, 503);
  } catch (e) {
    console.error("initiate-payment", bookingId, (e as Error).message);
    return reply({ error: "The payment service didn't answer. Try again in a moment." }, 502);
  }
});
