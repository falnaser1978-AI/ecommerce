-- RepForge: roles you can pick per account (admin or user).
-- public.admins becomes public.user_roles with a role column, so changing a role is an
-- update and never a delete. Existing rows stay and keep role 'admin'. An account with no
-- row is a plain user. Users can still only read their own row; nobody can write through the
-- API: roles change only through the admin-users Edge Function (admins only) or SQL.

alter table public.admins rename to user_roles;

alter table public.user_roles
  add column role text not null default 'user' check (role in ('admin', 'user')),
  add column updated_at timestamptz not null default now();

-- Everyone who was in admins is an admin.
update public.user_roles set role = 'admin';

create trigger user_roles_set_updated_at
before update on public.user_roles
for each row execute function public.set_updated_at();

alter policy "Users can see whether they are an admin" on public.user_roles
  rename to "Users can see their own role";

comment on table public.user_roles is
  'Role per account: admin or user (no row = user). Changed by the admin-users Edge Function or SQL.';
comment on column public.user_roles.role is 'admin: Users tab and admin-users function. user: normal account.';
