/**
 * Browser side of PT sessions. Slots and booking go through the pt-sessions Edge Function and
 * paying through initiate-payment; services, trainers and the user's own bookings are read straight from
 * the tables. Nothing here can mark a booking paid: only the payment webhook does.
 */
import { createClient } from "@/lib/supabase/client";

export type Trainer = {
  id: string;
  full_name: string;
  gender: string;
  specialty: string;
  bio: string;
};
/** What is booked. price is in KWD; the server charges its own copy, never this one. */
export type Service = { id: string; name: string; description: string; price: number };
export type Slot = { starts_at: string; ends_at: string; available: boolean };
export type Booking = {
  id: string;
  created_at: string;
  starts_at: string;
  ends_at: string;
  payment_status: string;
  price_kwd: number;
  hold_expires_at: string;
  gateway_mode: string;
  trainers: { full_name: string } | null;
  services: { name: string } | null;
};

/** One row of the admin Bookings tab (the admin-list action). */
export type AdminBooking = {
  id: string;
  starts_at: string;
  ends_at: string;
  payment_status: string;
  price_kwd: number;
  gateway_mode: string;
  invoice_id: string | null;
  customer: string;
  trainer: string;
  service: string;
  history: {
    id: number;
    created_at: string;
    old_status: string | null;
    new_status: string;
    source: string;
    who: string | null;
    note: string | null;
  }[];
};

async function call<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().functions.invoke(name, { body });
  if (error) {
    let reason = "";
    try {
      const ctx = (error as { context?: Response }).context;
      reason = ctx ? ((await ctx.json()) as { error?: string }).error ?? "" : "";
    } catch {
      // ignore: generic message below
    }
    throw new Error(reason || "Something went wrong.");
  }
  return data as T;
}

export const callPt = <T>(body: Record<string, unknown>) => call<T>("pt-sessions", body);

/** Only the booking id is sent; the server looks up the price. */
export const initiatePayment = (bookingId: string) =>
  call<{ paymentUrl: string }>("initiate-payment", { bookingId });

/** Admins only: refund a paid booking in full. */
export const refundPayment = (bookingId: string) =>
  call<{ status: string }>("refund-payment", { bookingId });

export async function loadServices(): Promise<Service[]> {
  const { data, error } = await createClient()
    .from("services")
    .select("id, name, description, price")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(error.message);
  return data;
}

export async function loadTrainers(): Promise<Trainer[]> {
  const { data, error } = await createClient()
    .from("trainers")
    .select("id, full_name, gender, specialty, bio")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(error.message);
  return data;
}

export async function loadBookings(userId: string): Promise<Booking[]> {
  const { data, error } = await createClient()
    .from("pt_bookings")
    .select(
      "id, created_at, starts_at, ends_at, payment_status, price_kwd, hold_expires_at, gateway_mode, trainers(full_name), services(name)",
    )
    .eq("user_id", userId) // an admin may read everyone's
    .neq("payment_status", "cancelled")
    .order("starts_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return data;
}

/** The gym's clock: slots are shown in Kuwait time wherever the user is. */
const TZ = "Asia/Kuwait";
export const slotDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short" });
export const slotTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
export const kwd = (n: number) => `${Number(n).toFixed(3)} KWD`;

/**
 * The booking id the payment page sent the user back with, if any. It only picks which booking to
 * show; the status always comes from the database, so nothing in the address can change it.
 */
export const returnedBookingId = () => new URLSearchParams(window.location.search).get("pt_booking");
