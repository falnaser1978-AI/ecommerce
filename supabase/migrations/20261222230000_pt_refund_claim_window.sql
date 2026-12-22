-- MyFatoorah's refund call can take over 15 seconds, so refund-payment waits up to 60. The claim
-- must outlast the whole call (lookup 15 + refund 60 + lookup 15 seconds).
create or replace function public.pt_claim_refund(p_booking uuid, p_mode text)
returns jsonb language plpgsql set search_path = '' as $$
declare
  b public.pt_bookings;
begin
  select * into b from public.pt_bookings where id = p_booking for update;
  if not found then return jsonb_build_object('state', 'missing'); end if;
  if b.payment_status = 'refunded' then return jsonb_build_object('state', 'done'); end if;
  if b.payment_status not in ('paid', 'refund_due') or b.invoice_id is null then
    return jsonb_build_object('state', 'not_paid');
  end if;
  if b.gateway_mode <> p_mode then return jsonb_build_object('state', 'other_mode'); end if;
  if b.refund_claimed_at > now() - interval '2 minutes' then
    return jsonb_build_object('state', 'busy');
  end if;
  update public.pt_bookings set refund_claimed_at = now() where id = p_booking;
  return jsonb_build_object('state', 'claimed', 'invoice', b.invoice_id, 'price', b.price_kwd);
end;
$$;
