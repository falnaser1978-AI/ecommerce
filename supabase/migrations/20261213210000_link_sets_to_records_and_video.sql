-- RepForge: link every set to its exercise's personal record, and plan a file per set.

-- 1. Every row in workout_sets points to a row in personal_records (the record for that
--    exercise). A BEFORE trigger fills record_id, creating the record if this is the first
--    set of a new exercise, so the app never has to send it.
alter table public.workout_sets
  add column record_id uuid references public.personal_records (id);

create index workout_sets_record_id_idx on public.workout_sets (record_id);

create or replace function public.workout_sets_link_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.personal_records (user_id, exercise, best_weight, best_reps, achieved_on)
  values (new.user_id, new.exercise, new.weight, new.reps, new.workout_date)
  on conflict (user_id, lower(exercise)) do nothing;

  select pr.id into new.record_id
    from public.personal_records pr
   where pr.user_id = new.user_id and lower(pr.exercise) = lower(new.exercise);
  return new;
end;
$$;

revoke execute on function public.workout_sets_link_record() from public, anon, authenticated;

create trigger workout_sets_link_record
before insert or update on public.workout_sets
for each row execute function public.workout_sets_link_record();

-- Link the rows that already exist (the trigger fills record_id), then make it required.
update public.workout_sets set exercise = exercise;
alter table public.workout_sets alter column record_id set not null;

-- 2. A file to keep with each set: a short form-check video, stored in Supabase Storage.
--    This column holds its path in the bucket (e.g. "<user id>/<set id>.mp4"). Optional and
--    empty for now; nothing uploads to it yet.
alter table public.workout_sets
  add column form_video_path text check (form_video_path is null or length(trim(form_video_path)) > 0);

comment on column public.workout_sets.form_video_path is
  'Optional path of a form-check video for this set in Supabase Storage. Empty until uploads are built.';
comment on column public.workout_sets.record_id is
  'The personal record for this set''s exercise. Filled automatically by a trigger.';
