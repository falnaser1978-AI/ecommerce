"use client";

import { useEffect, useMemo, useState } from "react";
import { useBookingChanges } from "@/hooks/useBookingChanges";
import { AdminBooking, callPt, kwd, slotDay, slotTime } from "@/lib/ptApi";
import PaymentBadge, { paymentLabel } from "./PaymentBadge";

type Result = { bookings: AdminBooking[]; mode: string; limited: boolean };

const ACTORS: Record<string, string> = {
  customer: "Customer",
  "initiate-payment": "Payment page opened",
  webhook: "MyFatoorah webhook",
  "expiry-job": "Expiry job",
  migration: "Before the log",
};

const FILTERS = [
  ["paid", "Paid"],
  ["open", "Not paid yet"],
  ["refund_due", "Refund due"],
  ["other", "Not completed"],
  ["all", "All"],
] as const;
type Filter = (typeof FILTERS)[number][0];

const matches = (b: AdminBooking, f: Filter) =>
  f === "all" ||
  (f === "other"
    ? ["cancelled", "expired", "failed"].includes(b.payment_status)
    : f === "open"
      ? ["pending", "awaiting_payment"].includes(b.payment_status)
      : b.payment_status === f);

const chip = (on: boolean) =>
  `rounded-md border px-3 py-1.5 text-sm ${
    on ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-ink"
  }`;

/**
 * Admin-only "Bookings" view: who booked which trainer, when, and whether they paid. Read-only,
 * and it updates by itself when a payment comes in.
 * The pt-sessions Edge Function checks the admin role; hiding the tab is not the protection.
 */
export default function AdminBookings() {
  const [result, setResult] = useState<Result | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [when, setWhen] = useState<"upcoming" | "past">("upcoming");
  const [filter, setFilter] = useState<Filter>("all");
  const [trainer, setTrainer] = useState("");

  useEffect(() => {
    let cancelled = false;
    callPt<Result>({ action: "admin-list" })
      .then((r) => {
        if (cancelled) return;
        setResult(r);
        setLoadedAt(Date.now());
        setError("");
      })
      .catch((e: Error) => {
        if (!cancelled) setError(`Couldn't load the bookings: ${e.message}`);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  useBookingChanges(() => setReload((n) => n + 1));

  const { inPeriod, stats, trainers } = useMemo(() => {
    const all = result?.bookings ?? [];
    const isUpcoming = (b: AdminBooking) => new Date(b.ends_at).getTime() > loadedAt;
    // Test and real money are never added together: count only the mode in use now.
    const paid = all.filter((b) => b.payment_status === "paid" && b.gateway_mode === result?.mode);
    return {
      inPeriod: all
        .filter((b) => isUpcoming(b) === (when === "upcoming"))
        .filter((b) => !trainer || b.trainer === trainer)
        // The server sends the latest first; upcoming reads better soonest first.
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at) * (when === "upcoming" ? 1 : -1)),
      stats: {
        upcoming: paid.filter(isUpcoming).length,
        total: paid.reduce((sum, b) => sum + Number(b.price_kwd), 0),
        refunds: all.filter((b) => b.payment_status === "refund_due").length,
      },
      trainers: [...new Set(all.map((b) => b.trainer))].sort(),
    };
  }, [result, loadedAt, when, trainer]);

  const days = useMemo(() => {
    const groups = new Map<string, AdminBooking[]>();
    for (const b of inPeriod.filter((x) => matches(x, filter))) {
      const day = slotDay(b.starts_at);
      groups.set(day, [...(groups.get(day) ?? []), b]);
    }
    return [...groups];
  }, [inPeriod, filter]);

  const suffix = result?.mode === "test" ? " (test)" : "";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl uppercase tracking-wide">PT bookings</h2>
        <button
          onClick={() => {
            setBusy(true);
            setReload((n) => n + 1);
          }}
          disabled={busy}
          className={`${chip(false)} disabled:opacity-40`}
        >
          {busy ? "Loading…" : "Refresh"}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-text">
          {error}
        </p>
      )}

      {result && (
        <>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              [`Upcoming paid sessions${suffix}`, String(stats.upcoming)],
              [`Total paid${suffix}`, kwd(stats.total)],
              ["Refunds due", String(stats.refunds)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md border border-line bg-surface p-3">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted">{label}</dt>
                <dd className="mt-1 font-display text-xl tabular-nums tracking-wide">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div role="group" aria-label="Period" className="flex gap-2">
              {(["upcoming", "past"] as const).map((w) => (
                <button key={w} aria-pressed={when === w} onClick={() => setWhen(w)} className={chip(when === w)}>
                  {w === "upcoming" ? "Upcoming" : "Past"}
                </button>
              ))}
            </div>
            <div role="group" aria-label="Status" className="flex flex-wrap gap-2">
              {FILTERS.map(([f, label]) => (
                <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={chip(filter === f)}>
                  {label} {inPeriod.filter((b) => matches(b, f)).length}
                </button>
              ))}
            </div>
            <select
              aria-label="Trainer"
              value={trainer}
              onChange={(e) => setTrainer(e.target.value)}
              className="rounded-md border border-field-border bg-field px-3 py-1.5 text-sm"
            >
              <option value="">All trainers</option>
              {trainers.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </div>

          {days.length === 0 ? (
            <p className="rounded-md border border-dashed border-line p-4 text-sm text-muted">
              No bookings match these filters.
            </p>
          ) : (
            days.map(([day, list]) => (
              <section key={day} aria-label={day} className="space-y-2">
                <h3 className="text-sm font-medium">{day}</h3>
                <ul className="divide-y divide-line rounded-md border border-line bg-surface">
                  {list.map((b) => (
                    <li
                      key={b.id}
                      className="grid gap-x-4 gap-y-1 p-3 text-sm sm:grid-cols-[160px_1fr_1.5fr_auto] sm:items-center"
                    >
                      <span className="tabular-nums">
                        {slotTime(b.starts_at)} – {slotTime(b.ends_at)}
                      </span>
                      <span className="font-medium">{b.trainer}</span>
                      <span className="min-w-0 break-words">{b.customer}</span>
                      <span className="sm:text-right">
                        <PaymentBadge status={b.payment_status} />
                        <span className="mt-1 block text-xs text-muted">
                          {kwd(b.price_kwd)}
                          {b.invoice_id && ` · Invoice ${b.invoice_id}`}
                          {b.gateway_mode === "test" && " · test"}
                        </span>
                      </span>
                      <details className="text-xs text-muted sm:col-span-4">
                        <summary className="cursor-pointer">History</summary>
                        <ol className="mt-2 space-y-1">
                          {b.history.map((h) => (
                            <li key={h.id}>
                              {slotDay(h.created_at)}, {slotTime(h.created_at)}:{" "}
                              {h.old_status ? `${paymentLabel(h.old_status)} → ` : ""}
                              {paymentLabel(h.new_status)}. {ACTORS[h.actor] ?? h.actor}
                              {h.who && ` (${h.who})`}
                              {h.note && `. ${h.note}`}
                            </li>
                          ))}
                        </ol>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          <p className="text-xs text-muted">
            Times are in Kuwait time. Refund in MyFatoorah, using the invoice number.
            {result.limited && " Showing the latest 500 bookings."}
          </p>
        </>
      )}
    </div>
  );
}
