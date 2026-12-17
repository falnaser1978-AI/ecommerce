-- RepForge: admins.
-- Admins live in their own table, not a column on profiles: users may update their own
-- profile row, so a flag there could be set by anyone. Here users can only read their
-- own row; nobody can insert, update or delete through the API. Admins are added with
-- SQL (or a migration) by the project owner.

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.admins is
  'Users who can manage other users (admin-users Edge Function). Changed only with SQL.';

alter table public.admins enable row level security;

create policy "Users can see whether they are an admin"
  on public.admins for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;

-- The first admin: the test account.
insert into public.admins (user_id)
select id from auth.users where email = 'repforge-test@example.com'
on conflict do nothing;
