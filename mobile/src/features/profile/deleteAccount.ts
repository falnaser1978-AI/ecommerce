import { FunctionsHttpError } from "@supabase/supabase-js";
import { useMutation, useQuery } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/providers/AuthProvider";

/** What the account holds, from the delete-account Edge Function. */
export type AccountContents = { sets: number; records: number; upcoming: number };

async function call<T>(body: { action: "check" } | { action: "delete"; password: string }): Promise<T> {
  const { data, error } = await supabase.functions.invoke("delete-account", { body });
  if (error instanceof FunctionsHttpError) {
    const reply = await error.context.json().catch(() => null);
    throw new Error(reply?.error ?? "Something went wrong. Try again.");
  }
  if (error) throw new Error("Couldn't reach RepForge. Check your connection and try again.");
  return data as T;
}

/** Counts what would be deleted. Changes nothing. */
export function useAccountContents(enabled: boolean) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.accountContents(userId ?? "none"),
    enabled: enabled && !!userId,
    staleTime: 0,
    queryFn: () => call<AccountContents>({ action: "check" }),
  });
}

/** Deletes the signed-in account for good, then signs this device out. */
export function useDeleteAccount() {
  return useMutation({
    retry: false,
    mutationFn: async (password: string) => {
      await call({ action: "delete", password });
      // The account is gone, so only this device's saved session is left to clear.
      await supabase.auth.signOut({ scope: "local" });
    },
  });
}
