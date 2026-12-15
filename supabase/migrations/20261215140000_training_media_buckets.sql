-- RepForge: users' training photos and videos, in two private Storage buckets.
--   training-photos: images, up to 10 MB each
--   training-videos: videos, up to 50 MB each (the Free plan's per-file limit)
-- Files live at <user id>/<workout id>/<time>-<file name>. Each user can upload and see
-- only files under their own user id folder. There is no delete or update policy yet, so
-- nothing uploaded can be removed or overwritten through the API.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('training-photos', 'training-photos', false, 10 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']),
  ('training-videos', 'training-videos', false, 50 * 1024 * 1024,
   array['video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

create policy "Users upload their own training media"
on storage.objects for insert to authenticated
with check (
  bucket_id in ('training-photos', 'training-videos')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users see their own training media"
on storage.objects for select to authenticated
using (
  bucket_id in ('training-photos', 'training-videos')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
