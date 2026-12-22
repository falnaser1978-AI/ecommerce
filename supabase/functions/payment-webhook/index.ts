// RepForge: MyFatoorah calls this when a payment or a refund changes.
// - No sign-in (verify_jwt is off), so the message is only a hint: we look up the invoice in our
//   bookings and ask MyFatoorah itself what happened. A forged call can't mark anything paid.
//   That is also why there is no signature check: nothing in the message is believed.
// - A refund that MyFatoorah turns down later goes back to refund_due, so an admin sees it.
// - Repeated or late calls change nothing: paid is only undone by a refund.
import { askGateway, askRefund, type Booking, reply, serviceDb, setStatus } from "../_shared/payments.ts";

Deno.serve(async (req) => {
  if (req.method !== "POST") return reply({ error: "Use POST." }, 405);
  const body = await req.json().catch(() => null);
  const data = body?.Data;
  const invoiceId = String(data?.Invoice?.Id ?? data?.Refund?.InvoiceId ?? data?.InvoiceId ?? ""); // webhook V2, V2 refund, V1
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
    if (b.payment_status === "refunded") {
      let status = "refunded";
      if ((await askRefund(invoiceId)).state === "canceled") {
        const { data: s, error: e } = await db.rpc("pt_set_refund", {
          p_booking: b.id, p_status: "refund_due", p_source: "webhook", p_user: null,
          p_note: "MyFatoorah cancelled the refund", p_refund_id: null,
        });
        if (e) throw e;
        status = s;
      }
      console.log("payment-webhook refund", invoiceId, status);
      return reply({ ok: true, status });
    }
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
