-- RepForge: the private training-photos and training-videos buckets were deleted in the
-- Supabase dashboard on 15 Dec 2026 (at the user's request). Their two storage policies
-- matched only those buckets and did nothing any more, so they are removed here.
-- The progress-photos / progress-videos policies are not touched.

drop policy if exists "Users upload their own training media" on storage.objects;
drop policy if exists "Users see their own training media" on storage.objects;
