-- Migration: Stripe → Razorpay.
--
-- Only needed if you already ran the original `schema.sql` and have an `orders`
-- table with `stripe_session_id`. On a fresh project just run `schema.sql`,
-- which already has the new shape.
--
-- Safe to run more than once.

-- `alter table ... rename column` has no IF EXISTS, so guard it.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name   = 'orders'
      and column_name  = 'stripe_session_id'
  ) then
    alter table public.orders rename column stripe_session_id to razorpay_order_id;
  end if;
end $$;

alter table public.orders
  add column if not exists razorpay_order_id text;

alter table public.orders
  add column if not exists razorpay_payment_id text;

-- The unique constraint is what makes order writes idempotent across the
-- webhook and /api/verify. `create unique index if not exists` is re-runnable
-- where `add constraint` is not.
create unique index if not exists orders_razorpay_order_id_key
  on public.orders (razorpay_order_id);

-- Historical Stripe rows keep their USD currency; new orders default to INR.
alter table public.orders
  alter column currency set default 'inr';
