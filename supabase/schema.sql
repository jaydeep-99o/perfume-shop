-- MAISON ÉCLAT — Supabase schema (Phase 2)
--
-- Run this once in your Supabase project: Dashboard → SQL Editor → New query →
-- paste → Run. Row Level Security (RLS) is ON for every table:
--   • customers can read ONLY their own orders
--   • product writes are admin-only
--   • order rows are inserted only by the server (service-role key,
--     which bypasses RLS) — never by the browser
-- This follows least-privilege / deny-by-default. Review before production.

-- ===========================================================================
-- profiles — one row per auth user, carries their role.
-- ===========================================================================
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text,
  role       text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Helper: is the calling user an admin? (security definer so it can read the
-- profiles table regardless of the caller's own row-level access)
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles: update own" on public.profiles
  for update using (id = auth.uid());

-- Auto-create a profile row whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===========================================================================
-- products — commerce + presentation data (Phase 2b admin manages these).
-- ===========================================================================
create table if not exists public.products (
  id          text primary key,          -- slug, e.g. 'noir-velour'
  name        text not null,
  subtitle    text,
  tagline     text,
  description text,
  price       numeric(10,2) not null,    -- USD
  volume_ml   integer,
  accent      text,                      -- liquid colour (hex)
  glass       text,                      -- glass tint (hex)
  cap         text,                      -- cap colour (hex)
  shape       jsonb,                     -- bottle geometry params
  notes       jsonb,                     -- { top:[], heart:[], base:[] }
  active      boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now()
);

alter table public.products enable row level security;

create policy "products: public read active" on public.products
  for select using (active = true or public.is_admin());
create policy "products: admin insert" on public.products
  for insert with check (public.is_admin());
create policy "products: admin update" on public.products
  for update using (public.is_admin());
create policy "products: admin delete" on public.products
  for delete using (public.is_admin());

-- ===========================================================================
-- orders + order_items — written server-side only (service role key).
--
-- `razorpay_order_id` is UNIQUE and that is load-bearing: both the webhook and
-- /api/verify try to store the same order, and the resulting unique_violation
-- is how the second one knows to do nothing. Dropping the constraint would
-- duplicate every order.
-- ===========================================================================
create table if not exists public.orders (
  id                  uuid primary key default gen_random_uuid(),
  razorpay_order_id   text unique,
  razorpay_payment_id text,
  user_id             uuid references auth.users(id) on delete set null,
  email               text,
  amount_total        numeric(10,2),
  currency            text default 'inr',
  status              text not null default 'paid',
  created_at          timestamptz not null default now()
);

create table if not exists public.order_items (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  product_id  text,
  name        text,
  unit_amount numeric(10,2),
  qty         integer not null default 1
);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- No INSERT policy for normal users: the server writes with the service-role
-- key, which bypasses RLS. Customers (and admins) may only READ.
create policy "orders: read own or admin" on public.orders
  for select using (user_id = auth.uid() or public.is_admin());

create policy "order_items: read own or admin" on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and (o.user_id = auth.uid() or public.is_admin())
    )
  );

-- To make yourself an admin after signing up, run (with your email):
--   update public.profiles set role = 'admin' where email = 'you@example.com';
