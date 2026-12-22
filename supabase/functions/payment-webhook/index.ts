// RepForge: MyFatoorah calls this when a payment changes.
// - No sign-in (verify_jwt is off), so the message is only a hint: we look up the invoice in our
//   bookings and ask MyFatoorah itself what happened. A forged call can't mark anything paid.
//   That is also why there is no signature check: nothing in the message is believed.
// - Repeated or late calls change nothing: paid is final (pt_set_payment_status).
import { askGateway, type Booking, reply, serviceDb, setStatus } from "../_shared/payments.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const body = await req.json().catch(() => null);
  const data = body?.Data;
  const invoiceId = String(data?.Invoice?.Id ?? data?.InvoiceId ?? ""); // webhook V2, V1
  console.log("payment-webhook received", JSON.stringify({
    event: body?.Event?.Name ?? body?.Event ?? null, invoiceId, signed: req.headers.has("myfatoorah-signature"),
  }));
  if (!/^\d{1,20}$/.test(invoiceId)) return reply({ error: "No invoice." }, 400);

  const db = serviceDb();
  try {
    const { data: b, error } = await db.from("pt_bookings")
      .select("id, invoice_id, price_kwd, payment_status").eq("invoice_id", invoiceId).maybeSingle();
    if (error) throw error;
    if (!b) return reply({ ok: true, ignored: "unknown invoice" });
    if (b.payment_status === "paid" || b.payment_status === "refund_due") {
      console.log("payment-webhook duplicate", invoiceId, b.payment_status);
      return reply({ ok: true, status: b.payment_status });
    }
    const now = await askGateway(b as Booking);
    const status = now.status === "open"
      ? b.payment_status
      : await setStatus(db, b.id, now.status, "webhook", { note: `Invoice ${invoiceId}`, paymentId: now.paymentId });
    console.log("payment-webhook done", invoiceId, b.payment_status, "->", status);
    return reply({ ok: true, status });
  } catch (e) {
    console.error("payment-webhook", invoiceId, (e as Error).message);
    return reply({ error: "Try again." }, 500); // MyFatoorah retries
  }
});
