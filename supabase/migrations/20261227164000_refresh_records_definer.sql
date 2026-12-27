-- Deleting an account removes its sets, and this trigger then runs as Supabase's auth role, which
-- may not use the records table. Run it as its owner. It only ever works on the user of the row
-- that changed, and row-level security has already checked that row.
alter function public.workout_sets_refresh_records() security definer;
