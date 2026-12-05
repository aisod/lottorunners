-- Creates runner_locations on fresh databases (local Supabase, test projects).
-- Production already has this table (it was created outside the migrations), so
-- every statement here is a no-op there.

create table if not exists public.runner_locations (
  runner_id text primary key,
  lat double precision not null,
  lng double precision not null,
  heading double precision,
  updated_at timestamptz not null default now()
);

create index if not exists runner_locations_updated_idx
  on public.runner_locations (updated_at desc);

alter table public.runner_locations enable row level security;
