import { supabase } from "@/lib/supabase";
import { SET_COLUMNS, type LoggedSet, type SetInsert } from "./types";

/** All of the signed-in user's sets (row-level security limits it to theirs). */
export async function fetchSets(): Promise<LoggedSet[]> {
  const { data, error } = await supabase
    .from("workout_sets")
    .select(SET_COLUMNS)
    .order("workout_date", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

/** Add one set. `record_id` is filled in by a database trigger. Never deletes anything. */
export async function insertSet(row: SetInsert): Promise<LoggedSet> {
  const { data, error } = await supabase.from("workout_sets").insert(row).select(SET_COLUMNS).single();
  if (error) throw error;
  return data;
}
