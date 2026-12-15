-- RepForge: public progress photos and videos, and an optional photo link on each set.
--
-- Two PUBLIC buckets (anyone with a file's link can view it):
--   progress-photos: images only, up to 5 MB each
--   progress-videos: videos only, up to 50 MB each (the Free plan's per-file limit)
-- Access, for now:
--   * anyone (signed in or not) can add images to progress-photos
--   * signed-in users can add videos to progress-videos, in their own user id folder
--   * signed-in users can list their own folder in both (the app's gallery needs it)
--   * nobody can delete or replace files: there is no delete or update policy
-- The earlier private buckets (training-photos, training-videos) are left as they are;
-- nothing is deleted.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('progress-photos', 'progress-photos', true, 5 * 1024 * 1024,
   array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/gif']),
  ('progress-videos', 'progress-videos', true, 50 * 1024 * 1024,
   array['video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do nothing;

create policy "Anyone can add progress photos"
on storage.objects for insert to anon, authenticated
with check (bucket_id = 'progress-photos');

create policy "Users add progress videos to their own folder"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'progress-videos'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users list their own progress files"
on storage.objects for select to authenticated
using (
  bucket_id in ('progress-photos', 'progress-videos')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Optional link to a progress photo for a set. Most sets won't have one (null).
alter table public.workout_sets
  add column progress_photo_url text
  constraint workout_sets_progress_photo_url_is_link
    check (progress_photo_url is null or progress_photo_url ~ '^https://');

comment on column public.workout_sets.progress_photo_url is
  'Optional public link to a progress photo in the progress-photos bucket. Null = no photo.';
