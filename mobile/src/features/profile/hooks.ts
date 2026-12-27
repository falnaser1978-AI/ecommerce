import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { supabase } from "@/lib/supabase";
import { isUnit, type Unit } from "@/lib/units";
import { useAuth } from "@/providers/AuthProvider";

/** The user's chosen unit (profiles.unit), kg until they pick. Shared with the web app. */
export function useUnit(): Unit {
  const { userId } = useAuth();
  const { data } = useQuery({
    queryKey: queryKeys.profile(userId ?? "none"),
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("unit")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) throw error;
      return isUnit(data?.unit) ? data.unit : "kg";
    },
  });
  return data ?? "kg";
}

/** Change the user's unit. Only changes what is shown and typed; stored weights stay in kg. */
export function useSetUnit() {
  const { userId } = useAuth();
  const qc = useQueryClient();
  const key = queryKeys.profile(userId ?? "none");
  return useMutation({
    mutationFn: async (unit: Unit) => {
      const { error } = await supabase.from("profiles").upsert({ user_id: userId!, unit });
      if (error) throw error;
    },
    onMutate: async (unit) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Unit>(key);
      qc.setQueryData(key, unit);
      return { previous };
    },
    onError: (_e, _u, ctx) => qc.setQueryData(key, ctx?.previous ?? "kg"),
  });
}
