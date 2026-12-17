"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Whether the signed-in user has role 'admin' in public.user_roles. Row-level security
 * lets users read only their own row. UI only: the admin-users Edge
 * Function checks again on the server.
 */
export function useIsAdmin(userId: string) {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setIsAdmin(data?.role === "admin");
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return isAdmin;
}
