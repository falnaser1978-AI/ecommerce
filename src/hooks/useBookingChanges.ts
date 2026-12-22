"use client";

import { useEffect, useEffectEvent } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Calls onChange when a PT booking changes, and once when the live connection (re)opens so
 * nothing is missed in between. Row-level security decides whose bookings arrive: customers
 * hear about their own, admins about everyone's.
 */
export function useBookingChanges(onChange: () => void, userId?: string) {
  const changed = useEffectEvent(onChange);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`pt-bookings-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "pt_bookings",
          ...(userId ? { filter: `user_id=eq.${userId}` } : {}),
        },
        () => changed(),
      )
      .subscribe((state) => {
        if (state === "SUBSCRIBED") changed();
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);
}
