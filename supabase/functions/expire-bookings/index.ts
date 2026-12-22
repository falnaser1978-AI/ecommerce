// RepForge: expiry job, called by pg_cron every minute while something has lapsed.
// - A held slot that never reached the payment page, or an abandoned checkout, becomes expired.
// - Before expiring a checkout it asks MyFatoorah, so a payment whose webhook got lost still counts.
// - Only pg_cron knows the x-cron-secret (kept in Vault).
import { askGateway, type Booking, mode, reply, serviceDb, setStatus } from "../_shared/payments.ts";

Deno.serve(async (req) => {
  const db = serviceDb();
  const { data: ok } = await db.rpc("pt_is_cron", { p_secret: req.headers.get("x-cron-secret") ?? "" });
  if (ok !== true) return reply({ error: "Not allowed." }, 401);

  const { data, error } = await db.from("pt_bookings")
    .select("id, invoice_id, price_kwd, payment_status, gateway_mode")
    .in("payment_status", ["pending", "awaiting_payment"])
    .lte("hold_expires_at", new Date().toISOString()).order("hold_expires_at").limit(25);
  if (error) {
    console.error("expire-bookings", error.message);
    return reply({ error: "Could not read bookings." }, 500);
  }
  const results = await Promise.all(data.map(async (b) => {
    try {
      const now = b.invoice_id && b.gateway_mode === mode ? await askGateway(b as Booking) : null;
      if (now?.status === "paid") {
        return await setStatus(db, b.id, "paid", "expiry-job", { note: "Paid, but no webhook came", paymentId: now.paymentId });
      }
      if (now?.status === "failed") return await setStatus(db, b.id, "failed", "expiry-job", { note: "Declined, but no webhook came" });
      return await setStatus(db, b.id, "expired", "expiry-job", {
        note: b.payment_status === "pending" ? "Hold ran out" : "Checkout abandoned",
      });
    } catch (e) {
      console.error("expire-bookings", b.id, (e as Error).message);
      return "retry"; // the next run tries again
    }
  }));
  console.log("expire-bookings", JSON.stringify(results));
  return reply({ results });
});
