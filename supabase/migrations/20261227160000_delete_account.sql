-- Members can delete their own account (Edge Function delete-account; Apple requires it).
-- Their sets, records, unit and role go with the account (existing cascades). PT bookings and
-- payment_events are payment records, so they stay, without the member's id.
alter table public.pt_bookings alter column user_id drop not null;
alter table public.pt_bookings drop constraint pt_bookings_user_id_fkey;
alter table public.pt_bookings add constraint pt_bookings_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;
comment on column public.pt_bookings.user_id is
  'Who booked. Null = that member deleted their account; the booking stays as a payment record.';

-- Before the account goes: let go of unpaid slots and take the member's id out of the audit log.
create function public.pt_forget_user(p_user uuid)
returns void language plpgsql set search_path = '' as $$
begin
  -- Same lock as pt_hold_slot, so a booking can't start halfway through.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  perform public.pt_as('customer', null, 'Account deleted');
  update public.pt_bookings set payment_status = 'cancelled'
  where user_id = p_user and payment_status in ('pending', 'awaiting_payment');
  update public.payment_events set actor_user_id = null where actor_user_id = p_user;
end;
$$;
revoke execute on function public.pt_forget_user(uuid) from public, anon, authenticated;
grant execute on function public.pt_forget_user(uuid) to service_role;
