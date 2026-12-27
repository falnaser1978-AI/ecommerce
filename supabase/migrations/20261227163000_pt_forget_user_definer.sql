-- payment_events is read-only even for service_role, so pt_forget_user must run as its owner to
-- clear a member's id. Still callable by service_role only.
alter function public.pt_forget_user(uuid) security definer;
