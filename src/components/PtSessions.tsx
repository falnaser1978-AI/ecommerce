"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useBookingChanges } from "@/hooks/useBookingChanges";
import {
  Booking,
  callPt,
  initiatePayment,
  kwd,
  loadBookings,
  loadServices,
  loadTrainers,
  returnedBookingId,
  Service,
  Slot,
  slotDay,
  slotTime,
  Trainer,
} from "@/lib/ptApi";
import PaymentBadge from "./PaymentBadge";

const chip = (on: boolean) =>
  `rounded-md border px-3 py-1.5 text-sm ${
    on ? "border-ink bg-ink text-on-ink" : "border-line bg-surface hover:border-ink"
  }`;
const primary =
  "rounded-md bg-ink px-4 py-2 text-sm font-medium text-on-ink hover:bg-ink/80 disabled:opacity-40";
const heading = "font-display text-xl uppercase tracking-wide";
const isOpen = (b: Booking) => ["pending", "awaiting_payment"].includes(b.payment_status);

/** Pick a service, a trainer, a day and a time, confirm, then pay on MyFatoorah's page. */
export default function PtSessions({ userId }: { userId: string }) {
  const [trainers, setTrainers] = useState<Trainer[] | null>(null);
  const [services, setServices] = useState<Service[] | null>(null);
  const [service, setService] = useState<Service | null>(null);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [gender, setGender] = useState<"all" | "male" | "female">("all");
  const [trainer, setTrainer] = useState<Trainer | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const [day, setDay] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  // The booking on the confirmation screen. After paying, the payment page comes back to it.
  const [returnedId] = useState(returnedBookingId);
  const [openId, setOpenId] = useState<string | null>(returnedId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const timesRef = useRef<HTMLElement>(null);

  const refresh = () =>
    loadBookings(userId)
      .then(setBookings)
      .catch((e: Error) => setError(`Couldn't load your sessions: ${e.message}`));
  // Also loads the list the first time, when the live connection opens.
  useBookingChanges(refresh, userId);

  useEffect(() => {
    if (returnedId) window.history.replaceState(null, "", window.location.pathname);
    let cancelled = false;
    Promise.all([loadServices(), loadTrainers(), loadBookings(userId)])
      .then(([offered, list, mine]) => {
        if (cancelled) return;
        setServices(offered);
        setTrainers(list);
        setBookings(mine);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(`Couldn't load PT sessions: ${e.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [userId, returnedId]);

  const trainerId = trainer?.id;
  useEffect(() => {
    if (!trainerId) return;
    let cancelled = false;
    callPt<{ slots: Slot[] }>({ action: "slots", trainerId })
      .then((r) => {
        if (cancelled) return;
        setSlots(r.slots);
        const days = r.slots.map((s) => slotDay(s.starts_at));
        setDay((d) => (days.includes(d) ? d : (days[0] ?? "")));
        // On a phone the times sit below all six trainers, so bring them into view once drawn.
        setTimeout(() => timesRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [trainerId, slotsVersion]);

  const days = useMemo(() => [...new Set((slots ?? []).map((s) => slotDay(s.starts_at)))], [slots]);
  const open = bookings?.find((b) => b.id === openId) ?? null;

  const pickTrainer = (t: Trainer) => {
    if (t.id === trainer?.id) return;
    setTrainer(t);
    setSlots(null);
    setSlot(null);
    setError("");
  };

  /** Runs one action at a time and shows its error. */
  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const book = () =>
    run(async () => {
      if (!service || !trainer || !slot) return;
      try {
        const { bookingId } = await callPt<{ bookingId: string }>({
          action: "book",
          serviceId: service.id,
          trainerId: trainer.id,
          startsAt: slot.starts_at,
        });
        await refresh();
        setOpenId(bookingId);
        window.scrollTo({ top: 0 });
      } finally {
        setSlot(null);
        setSlotsVersion((n) => n + 1);
      }
    });

  const pay = (b: Booking) =>
    run(async () => {
      const { paymentUrl } = await initiatePayment(b.id);
      window.location.assign(paymentUrl);
      await new Promise(() => {}); // keep the button busy until the page changes
    });

  const cancel = (b: Booking) =>
    run(async () => {
      await callPt({ action: "cancel", bookingId: b.id });
      setOpenId(null);
      setSlotsVersion((n) => n + 1);
      await refresh();
    });

  const alert = error && (
    <p role="alert" className="rounded-md border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger-text">
      {error}
    </p>
  );

  if (open) {
    const cameBack = open.id === returnedId;
    const message: Record<string, string> = {
      pending: `This time is held for you until ${slotTime(open.hold_expires_at)}.`,
      awaiting_payment: cameBack
        ? "We're confirming your payment. This updates by itself."
        : "Your payment page is open. This updates by itself when the payment arrives.",
      paid: "Payment received. Your session is booked.",
      failed: "Your card was declined and you were not charged. Pick a time to try again.",
      expired: "This wasn't paid in time, so the slot was released. Pick a time to try again.",
      refund_due: "You are owed a refund for this session. The gym is arranging it.",
      refunded: `Your ${kwd(open.price_kwd)} was refunded. MyFatoorah is sending it to your card, which can take a few days.`,
    };
    return (
      <section aria-labelledby="pt-confirm" className="max-w-xl space-y-4">
        <h2 id="pt-confirm" className={heading}>
          {open.payment_status === "pending" ? "Confirm your session" : "Your session"}
        </h2>
        {alert}
        <div className="rounded-md border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-display text-xl uppercase tracking-wide">
              {open.trainers?.full_name ?? "Trainer"}
            </span>
            <PaymentBadge status={open.payment_status} />
          </div>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            <dt className="text-muted">Service</dt>
            <dd>{open.services?.name ?? "Session"}</dd>
            <dt className="text-muted">Day</dt>
            <dd>{slotDay(open.starts_at)}</dd>
            <dt className="text-muted">Time</dt>
            <dd>
              {slotTime(open.starts_at)} – {slotTime(open.ends_at)}, Kuwait time
            </dd>
            <dt className="text-muted">Price</dt>
            <dd>{kwd(open.price_kwd)}</dd>
          </dl>
        </div>
        <p role="status" className="text-sm">
          {message[open.payment_status]}
          {isOpen(open) && open.gateway_mode === "test" && " Test mode: no real money is taken."}
        </p>
        <div className="flex flex-wrap gap-2">
          {isOpen(open) && (
            <>
              <button onClick={() => pay(open)} disabled={busy} className={primary}>
                {busy ? "One moment…" : `Pay ${kwd(open.price_kwd)}`}
              </button>
              <button onClick={() => cancel(open)} disabled={busy} className={`${chip(false)} disabled:opacity-40`}>
                Cancel booking
              </button>
            </>
          )}
          <button onClick={() => setOpenId(null)} disabled={busy} className={`${chip(false)} disabled:opacity-40`}>
            {isOpen(open) ? "Back" : "All sessions"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {alert}

      {bookings && bookings.length > 0 && (
        <section aria-labelledby="pt-mine" className="space-y-2">
          <h2 id="pt-mine" className={heading}>My sessions</h2>
          <ul className="space-y-2">
            {bookings.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface p-3 text-sm"
              >
                <div>
                  <div className="font-medium">{b.trainers?.full_name ?? "Trainer"}</div>
                  <div className="text-muted">
                    {b.services?.name ?? "Session"} · {slotDay(b.starts_at)}, {slotTime(b.starts_at)} · {kwd(b.price_kwd)}
                    {b.gateway_mode === "test" && " · test"}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <PaymentBadge status={b.payment_status} />
                  <button onClick={() => setOpenId(b.id)} className={chip(isOpen(b))}>
                    {isOpen(b) ? "Continue" : "View"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="pt-services" className="space-y-3">
        <h2 id="pt-services" className={heading}>Choose a service</h2>
        {!services && !error && <p className="text-sm text-muted">Loading services…</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(services ?? []).map((s) => (
            <li key={s.id}>
              <button
                aria-pressed={s.id === service?.id}
                onClick={() => setService(s)}
                className={`flex h-full w-full flex-col rounded-md border bg-surface p-4 text-left ${
                  s.id === service?.id ? "border-ink ring-1 ring-ink" : "border-line hover:border-ink"
                }`}
              >
                <span className="block font-medium">{s.name}</span>
                <span className="mt-1 block text-sm text-muted">{s.description}</span>
                <span className="mt-auto block pt-3 text-sm">{kwd(s.price)} for 60 minutes</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="pt-trainers" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="pt-trainers" className={heading}>Choose a trainer</h2>
          <div role="group" aria-label="Show trainers" className="flex gap-2">
            {([["all", "All"], ["female", "Female"], ["male", "Male"]] as const).map(([g, label]) => (
              <button key={g} aria-pressed={gender === g} onClick={() => setGender(g)} className={chip(gender === g)}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {!trainers && !error && <p className="text-sm text-muted">Loading trainers…</p>}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(trainers ?? [])
            .filter((t) => gender === "all" || t.gender === gender)
            .map((t) => (
              <li key={t.id}>
                <button
                  aria-pressed={t.id === trainer?.id}
                  onClick={() => pickTrainer(t)}
                  className={`h-full w-full rounded-md border bg-surface p-4 text-left ${
                    t.id === trainer?.id ? "border-ink ring-1 ring-ink" : "border-line hover:border-ink"
                  }`}
                >
                  <span className="block font-display text-xl uppercase tracking-wide">{t.full_name}</span>
                  <span className="block text-sm font-medium">{t.specialty}</span>
                  <span className="mt-1 block text-sm text-muted">{t.bio}</span>
                </button>
              </li>
            ))}
        </ul>
      </section>

      {trainer && (
        <section ref={timesRef} aria-labelledby="pt-times" className="space-y-3">
          <h2 id="pt-times" className={heading}>Times with {trainer.full_name}</h2>
          {!slots ? (
            !error && <p className="text-sm text-muted">Loading times…</p>
          ) : days.length === 0 ? (
            <p className="text-sm text-muted">No times in the next 14 days.</p>
          ) : (
            <>
              <div role="group" aria-label="Day" className="flex flex-wrap gap-2">
                {days.map((d) => (
                  <button
                    key={d}
                    aria-pressed={d === day}
                    onClick={() => {
                      setDay(d);
                      setSlot(null);
                    }}
                    className={chip(d === day)}
                  >
                    {d}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Time, Kuwait time" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {slots
                  .filter((s) => slotDay(s.starts_at) === day)
                  .map((s) => (
                    <button
                      key={s.starts_at}
                      disabled={!s.available}
                      aria-pressed={s.starts_at === slot?.starts_at}
                      onClick={() => setSlot(s)}
                      className={`${chip(s.starts_at === slot?.starts_at)} tabular-nums disabled:line-through disabled:opacity-40`}
                    >
                      {slotTime(s.starts_at)}
                    </button>
                  ))}
              </div>
              <p className="text-xs text-muted">Times are in Kuwait time. Crossed-out times are taken.</p>
              <button onClick={book} disabled={!service || !slot || busy} className={primary}>
                {busy
                  ? "Holding your time…"
                  : !service
                    ? "Choose a service above"
                    : slot
                      ? `Continue with ${slotTime(slot.starts_at)}, ${kwd(service.price)}`
                      : "Pick a time"}
              </button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
