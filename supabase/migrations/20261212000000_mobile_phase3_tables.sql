-- Tables the native app (apps/mobile) reads: saved places, subscription packages,
-- notifications and business profiles. Local test rows live in supabase/seed.sql.

-- 1. Saved places (customer saved addresses, recent places) ---------------------
create table if not exists public.saved_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  address text not null check (char_length(address) between 1 and 200),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  created_at timestamptz not null default now()
);
create index if not exists saved_places_user_idx on public.saved_places (user_id, created_at desc);
alter table public.saved_places enable row level security;
drop policy if exists saved_places_select_own on public.saved_places;
drop policy if exists saved_places_insert_own on public.saved_places;
drop policy if exists saved_places_update_own on public.saved_places;
drop policy if exists saved_places_delete_own on public.saved_places;
create policy saved_places_select_own on public.saved_places for select to authenticated
  using (user_id = auth.uid());
create policy saved_places_insert_own on public.saved_places for insert to authenticated
  with check (user_id = auth.uid());
create policy saved_places_update_own on public.saved_places for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy saved_places_delete_own on public.saved_places for delete to authenticated
  using (user_id = auth.uid());
revoke all on public.saved_places from anon, public;
grant select, insert, update, delete on public.saved_places to authenticated;

-- 2. Subscription packages (read-only catalogue) -------------------------------
create table if not exists public.subscription_packages (
  id text primary key,
  name text not null,
  price_nad numeric(10, 2) not null check (price_nad >= 0),
  period text not null default 'month',
  max_members integer not null default 1 check (max_members >= 1),
  perks text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true
);
alter table public.subscription_packages enable row level security;
drop policy if exists subscription_packages_read on public.subscription_packages;
create policy subscription_packages_read on public.subscription_packages for select to authenticated
  using (active);
revoke all on public.subscription_packages from anon, public;
grant select on public.subscription_packages to authenticated;

-- 3. Notifications (written by the server, read and marked read by the owner) ---
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) <= 120),
  body text not null default '' check (char_length(body) <= 500),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists notifications_select_own on public.notifications;
drop policy if exists notifications_mark_read_own on public.notifications;
create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_mark_read_own on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.notifications from anon, public;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- 4. Business profile (replaces business_* keys inside profiles.documents) -------
create table if not exists public.business_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  company text not null default '' check (char_length(company) <= 120),
  billing_email text not null default '' check (char_length(billing_email) <= 200),
  cost_center text not null default '' check (char_length(cost_center) <= 80),
  policy text not null default '' check (char_length(policy) <= 1000),
  updated_at timestamptz not null default now()
);
alter table public.business_profiles enable row level security;
drop policy if exists business_profiles_select_own on public.business_profiles;
drop policy if exists business_profiles_insert_own on public.business_profiles;
drop policy if exists business_profiles_update_own on public.business_profiles;
create policy business_profiles_select_own on public.business_profiles for select to authenticated
  using (user_id = auth.uid());
create policy business_profiles_insert_own on public.business_profiles for insert to authenticated
  with check (user_id = auth.uid());
create policy business_profiles_update_own on public.business_profiles for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.business_profiles from anon, public;
grant select, insert, update on public.business_profiles to authenticated;

