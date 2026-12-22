-- pg_net was added by pt_payment_states and landed in public. Its functions stay in the net schema.
drop extension pg_net;
create extension pg_net with schema extensions;
