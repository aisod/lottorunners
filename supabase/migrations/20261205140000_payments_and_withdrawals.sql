-- Payments (PayToday or the dev mock) and runner withdrawal requests.
-- Design: docs/PAYMENTS-PAYTODAY-PLAN.md.
--
-- payments: only the server writes (service role). Customers read their own rows; admins read all.
-- withdrawal_requests: a runner reads their own rows and can request a withdrawal for themselves;
-- an admin approves, rejects or marks it paid. Nobody else can see or change them.
--
-- Runner share of a completed payment is 66.67% (company 33.33%), decided 2026-12-05.
-- It is a constant in runner_payout_share() on purpose: app_config.marketplace_pricing has a
-- client-editable platformFeePercent (default 15) that does not match that decision.

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  job_id text not null,
  customer_email text not null check (customer_email = lower(trim(customer_email))),
  ref text not null unique,
  payment_type text not null check (payment_type in ('full', 'first_half', 'second_half')),
  amount_nad numeric(12, 2) not null check (amount_nad > 0),
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'failed', 'refunded', 'expired')),
  provider text not null default 'mock',
  provider_token text unique,
  raw_lookup jsonb,
  attempts integer not null default 0 check (attempts >= 0),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payments_job_id_idx on public.payments (job_id);
create index if not exists payments_customer_email_idx on public.payments (customer_email);
create index if not exists payments_pending_created_idx
  on public.payments (created_at)
  where status in ('pending', 'processing');

-- A job can be paid at most once per payment type.
create unique index if not exists payments_one_settled_per_job_type
  on public.payments (job_id, payment_type)
  where status in ('processing', 'completed');

create or replace function public.payments_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists payments_touch_updated_at on public.payments;
create trigger payments_touch_updated_at
  before update on public.payments
  for each row execute function public.payments_touch_updated_at();

alter table public.payments enable row level security;

drop policy if exists "payments_read" on public.payments;
create policy "payments_read" on public.payments
  for select to authenticated
  using (customer_email = public.auth_runner_id() or public.caller_is_admin());

-- No insert/update/delete policies or grants: the server writes with the service role.
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;
grant select, insert, update, delete on public.payments to service_role;

-- ---------------------------------------------------------------------------
-- withdrawal_requests
-- ---------------------------------------------------------------------------

create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  runner_email text not null check (runner_email = lower(trim(runner_email)) and runner_email <> ''),
  amount_nad numeric(12, 2) not null check (amount_nad > 0),
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'paid', 'rejected')),
  eft_reference text,
  admin_note text,
  decided_by text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint withdrawal_paid_needs_eft_reference
    check (status <> 'paid' or nullif(trim(coalesce(eft_reference, '')), '') is not null)
);

create index if not exists withdrawal_requests_runner_idx
  on public.withdrawal_requests (runner_email, status);

-- ---------------------------------------------------------------------------
-- Runner balance
-- ---------------------------------------------------------------------------

create or replace function public.runner_payout_share()
returns numeric
language sql
immutable
as $$
  select 0.6667::numeric;
$$;

comment on function public.runner_payout_share() is
  'Runner share of a completed payment (66.67%; company keeps 33.33%). Decided 2026-12-05.';

-- Unchecked balance for one runner. Not callable by clients; use runner_available_balance().
-- earned    = round(sum(completed payments on completed jobs assigned to the runner) * 0.6667, 2)
-- withdrawn = sum of requested + approved + paid withdrawals (a request reserves the money;
--             a rejected request releases it)
create or replace function public.runner_balance_unchecked(p_runner_email text)
returns numeric
language sql
stable
security definer
set search_path = public
as $$
  with runner as (
    select lower(trim(coalesce(p_runner_email, ''))) as email
  ),
  earned as (
    select coalesce(sum(p.amount_nad), 0) as total
    from public.payments p
    join public.marketplace_jobs j on j.id = p.job_id
    cross join runner r
    where r.email <> ''
      and p.status = 'completed'
      and j.payload ->> 'status' = 'completed'
      and public.job_runner_email(j.payload) = r.email
  ),
  withdrawn as (
    select coalesce(sum(w.amount_nad), 0) as total
    from public.withdrawal_requests w
    cross join runner r
    where w.runner_email = r.email
      and w.status in ('requested', 'approved', 'paid')
  )
  select round(earned.total * public.runner_payout_share(), 2) - withdrawn.total
  from earned, withdrawn;
$$;

revoke all on function public.runner_balance_unchecked(text) from public, anon, authenticated;
grant execute on function public.runner_balance_unchecked(text) to service_role;

-- Balance a runner can still withdraw. A runner may ask for their own balance; an admin for anyone.
create or replace function public.runner_available_balance(p_runner_email text default null)
returns numeric
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  caller_email text := public.auth_runner_id();
  target_email text := lower(trim(coalesce(p_runner_email, caller_email, '')));
begin
  if target_email = '' then
    raise exception 'Runner email is required';
  end if;
  if target_email is distinct from caller_email and not public.caller_is_admin() then
    raise exception 'Not allowed to read another runner''s balance';
  end if;
  return public.runner_balance_unchecked(target_email);
end;
$$;

revoke all on function public.runner_available_balance(text) from public, anon;
grant execute on function public.runner_available_balance(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- withdrawal_requests guards
-- ---------------------------------------------------------------------------

-- New requests start as 'requested' and cannot exceed the available balance.
create or replace function public.withdrawal_requests_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  available numeric;
begin
  new.runner_email := lower(trim(new.runner_email));
  if new.status is distinct from 'requested' then
    raise exception 'A new withdrawal request must have status requested';
  end if;

  -- Serialise requests per runner so two requests cannot both spend the same balance.
  perform pg_advisory_xact_lock(hashtext('withdrawal:' || new.runner_email));
  available := public.runner_balance_unchecked(new.runner_email);
  if new.amount_nad > available then
    raise exception 'Withdrawal of N$% exceeds available balance of N$%', new.amount_nad, available;
  end if;

  new.created_at := now();
  new.decided_by := null;
  new.decided_at := null;
  return new;
end;
$$;

drop trigger if exists withdrawal_requests_before_insert on public.withdrawal_requests;
create trigger withdrawal_requests_before_insert
  before insert on public.withdrawal_requests
  for each row execute function public.withdrawal_requests_before_insert();

-- Allowed moves: requested -> approved | rejected | paid, approved -> paid | rejected.
-- The runner, amount and creation time never change. Deciding stamps decided_by / decided_at.
create or replace function public.withdrawal_requests_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.runner_email is distinct from old.runner_email
    or new.amount_nad is distinct from old.amount_nad
    or new.created_at is distinct from old.created_at then
    raise exception 'Withdrawal runner, amount and created_at cannot change';
  end if;

  if new.status is distinct from old.status then
    if not (
      (old.status = 'requested' and new.status in ('approved', 'rejected', 'paid'))
      or (old.status = 'approved' and new.status in ('paid', 'rejected'))
    ) then
      raise exception 'Withdrawal cannot move from % to %', old.status, new.status;
    end if;
    new.decided_at := now();
    new.decided_by := coalesce(public.auth_runner_id(), new.decided_by);
  else
    new.decided_at := old.decided_at;
    new.decided_by := old.decided_by;
  end if;
  return new;
end;
$$;

drop trigger if exists withdrawal_requests_before_update on public.withdrawal_requests;
create trigger withdrawal_requests_before_update
  before update on public.withdrawal_requests
  for each row execute function public.withdrawal_requests_before_update();

revoke all on function public.withdrawal_requests_before_insert() from public, anon, authenticated;
revoke all on function public.withdrawal_requests_before_update() from public, anon, authenticated;
revoke all on function public.payments_touch_updated_at() from public, anon, authenticated;

alter table public.withdrawal_requests enable row level security;

drop policy if exists "withdrawals_read" on public.withdrawal_requests;
create policy "withdrawals_read" on public.withdrawal_requests
  for select to authenticated
  using (runner_email = public.auth_runner_id() or public.caller_is_admin());

drop policy if exists "withdrawals_insert_own" on public.withdrawal_requests;
create policy "withdrawals_insert_own" on public.withdrawal_requests
  for insert to authenticated
  with check (
    runner_email = public.auth_runner_id()
    and status = 'requested'
    and eft_reference is null
    and admin_note is null
    and decided_by is null
    and decided_at is null
  );

drop policy if exists "withdrawals_admin_update" on public.withdrawal_requests;
create policy "withdrawals_admin_update" on public.withdrawal_requests
  for update to authenticated
  using (public.caller_is_admin())
  with check (public.caller_is_admin());

-- Column privileges: runners can only supply who and how much; admins only decide.
revoke all on public.withdrawal_requests from anon, authenticated;
grant select on public.withdrawal_requests to authenticated;
grant insert (runner_email, amount_nad) on public.withdrawal_requests to authenticated;
grant update (status, eft_reference, admin_note) on public.withdrawal_requests to authenticated;
grant select, insert, update, delete on public.withdrawal_requests to service_role;
