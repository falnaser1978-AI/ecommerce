// Shared by the PT payment functions: MyFatoorah calls, and turning its answer into a status.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const key = Deno.env.get("MYFATOORAH_API_KEY") ?? "";
export const hasKey = key !== "";
export const mode = Deno.env.get("MYFATOORAH_MODE") === "live" ? "live" : "test";
const base = mode === "live" ? "https://api.myfatoorah.com" : "https://apitest.myfatoorah.com";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
export const preflight = () => new Response("ok", { headers: cors });
export const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const serviceDb = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export async function gateway(path: string, body: unknown, timeoutMs = 15_000) {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.IsSuccess) {
    console.error("MyFatoorah", path, res.status, json?.Message, JSON.stringify(json?.ValidationErrors ?? null));
    const why = json?.ValidationErrors?.[0]?.Error ?? json?.Message ?? "";
    throw new Error("gateway", { cause: why });
  }
  return json.Data;
}

export type Booking = { id: string; invoice_id: string; price_kwd: number };

/** Ask MyFatoorah what happened to a booking's invoice. Never trusts anything a caller sent. */
export async function askGateway(b: Booking): Promise<{ status: "paid" | "failed" | "open"; paymentId: string | null }> {
  const inv = await gateway("/v2/GetPaymentStatus", { Key: b.invoice_id, KeyType: "InvoiceId" });
  const tries = (inv.InvoiceTransactions ?? []) as { TransactionStatus?: string; PaymentId?: string }[];
  if (inv.InvoiceStatus === "Paid") {
    if (inv.CustomerReference !== b.id || Number(inv.InvoiceValue) !== Number(b.price_kwd)) {
      console.error("Invoice does not match booking", b.id, b.invoice_id);
      throw new Error("mismatch");
    }
    // "Succss" is MyFatoorah's own spelling.
    return { status: "paid", paymentId: tries.find((t) => /^succ/i.test(t.TransactionStatus ?? ""))?.PaymentId ?? null };
  }
  const declined = tries.some((t) => /^(failed|cancell?ed)$/i.test(t.TransactionStatus ?? ""));
  const running = tries.some((t) => /^(inprogress|authorize)$/i.test(t.TransactionStatus ?? ""));
  return { status: declined && !running ? "failed" : "open", paymentId: null };
}

/** Is there a refund for this invoice? canceled: only ones MyFatoorah turned down. */
export async function askRefund(invoiceId: string): Promise<{ state: "none" | "active" | "canceled"; id: string | null }> {
  const data = await gateway("/v2/GetRefundStatus", { Key: invoiceId, KeyType: "InvoiceId" });
  const all = (data?.RefundStatusResult ?? []) as { RefundId?: number; RefundStatus?: string }[];
  const active = all.find((r) => !/^cancell?ed$/i.test(r.RefundStatus ?? ""));
  if (active) return { state: "active", id: String(active.RefundId) };
  return { state: all.length ? "canceled" : "none", id: null };
}

export async function setStatus(
  db: SupabaseClient, bookingId: string, status: string, actor: string,
  opts: { user?: string; note?: string; paymentId?: string | null } = {},
): Promise<string> {
  const { data, error } = await db.rpc("pt_set_payment_status", {
    p_booking: bookingId, p_status: status, p_actor: actor, p_user: opts.user ?? null,
    p_note: opts.note ?? null, p_payment_id: opts.paymentId ?? null,
  });
  if (error) throw error;
  return data as string;
}
