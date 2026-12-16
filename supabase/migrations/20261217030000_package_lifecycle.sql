-- Lead review required. Store the unit allocation in quotient/remainder form.
alter table public.subscription_packages
  add column covered_pickup_address text,
  add column covered_dropoff_address text,
  add column covered_vehicle_type text;

alter table public.product_orders
  add column amount_cents bigint generated always as ((amount_nad * 100)::bigint) stored,
  add unique (id, amount_cents);

alter table public.package_entitlements
  add column starts_at timestamptz,
  add column covered_pickup_address text,
  add column covered_dropoff_address text,
  add column covered_vehicle_type text,
  add column allocated_units integer,
  add column unit_cents bigint,
  add column extra_cent_units integer,
  add column order_total_cents bigint;

update public.package_entitlements e set
  starts_at = coalesce(o.confirmed_at, o.created_at),
  allocated_units = (o.terms->>'bookings')::integer,
  unit_cents = o.amount_cents / (o.terms->>'bookings')::integer,
  extra_cent_units = o.amount_cents % (o.terms->>'bookings')::integer,
  order_total_cents = o.amount_cents
from public.product_orders o where o.id = e.id;

alter table public.package_entitlements
  alter column starts_at set not null,
  alter column allocated_units set not null,
  alter column unit_cents set not null,
  alter column extra_cent_units set not null,
  alter column order_total_cents set not null,
  add foreign key (id, order_total_cents) references public.product_orders(id, amount_cents),
  add constraint package_allocation_matches_total check (
    allocated_units > 0 and unit_cents >= 0 and extra_cent_units >= 0 and
    extra_cent_units < allocated_units and unit_cents * allocated_units + extra_cent_units = order_total_cents
  );

create function public.snapshot_package_booking_terms() returns trigger
language plpgsql security definer set search_path = '' as $$
declare package public.subscription_packages%rowtype;
begin
  if new.kind = 'package' then
    select * into strict package from public.subscription_packages where id = new.item_id;
    new.terms := new.terms || jsonb_build_object('pickup_address', package.covered_pickup_address,
      'dropoff_address', package.covered_dropoff_address, 'vehicle_type', package.covered_vehicle_type);
  end if;
  return new;
end;
$$;
create trigger snapshot_package_booking_terms before insert on public.product_orders
  for each row execute function public.snapshot_package_booking_terms();

create function public.allocate_package_units() returns trigger
language plpgsql security definer set search_path = '' as $$
declare purchase public.product_orders%rowtype;
begin
  select * into strict purchase from public.product_orders where id = new.id and kind = 'package';
  new.starts_at := clock_timestamp();
  new.covered_pickup_address := purchase.terms->>'pickup_address';
  new.covered_dropoff_address := purchase.terms->>'dropoff_address';
  new.covered_vehicle_type := purchase.terms->>'vehicle_type';
  new.allocated_units := (purchase.terms->>'bookings')::integer;
  new.order_total_cents := purchase.amount_cents;
  new.unit_cents := new.order_total_cents / new.allocated_units;
  new.extra_cent_units := new.order_total_cents % new.allocated_units;
  return new;
end;
$$;
create trigger allocate_package_units before insert on public.package_entitlements
  for each row execute function public.allocate_package_units();

alter table public.package_ledger add column usage_state text;
update public.package_ledger l set usage_state = case
  when exists (select 1 from public.marketplace_jobs j where j.id = l.job_id
    and j.payload->>'status' in ('pending','accepted','en_route','arrived')) then 'reserved'
  else 'consumed' end where l.kind = 'use';
alter table public.package_ledger add constraint package_usage_state check (
  (kind = 'use' and usage_state is not null and usage_state in ('reserved','started','consumed','restored','forfeited'))
  or (kind <> 'use' and usage_state is null)
);

create or replace function public.package_units(p_entitlement uuid) returns integer
language sql stable set search_path = '' as $$
  select coalesce(sum(case when usage_state = 'restored' then 0 else units end), 0)::integer
  from public.package_ledger where entitlement_id = p_entitlement
$$;

create or replace function public.use_package_booking(p_id uuid, p_job text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_entitlement public.package_entitlements%rowtype;
  v_job jsonb;
  v_now timestamptz;
  v_booking_ms numeric;
begin
  select * into strict v_entitlement from public.package_entitlements where id = p_id for update;
  if not exists(select 1 from public.package_members where entitlement_id = p_id and user_id = auth.uid()) then
    raise exception 'Package unavailable';
  end if;
  perform 1 from public.product_orders where id = p_id for update;
  select payload into strict v_job from public.marketplace_jobs where id = p_job and
    public.booking_chat_customer(payload) = (select lower(email) from auth.users where id = auth.uid()) for update;
  if exists(select 1 from public.package_ledger where job_id = p_job and entitlement_id = p_id) then return; end if;
  v_now := clock_timestamp();
  v_booking_ms := case when jsonb_typeof(v_job->'scheduledAt') = 'number'
    then (v_job->>'scheduledAt')::numeric else extract(epoch from v_now) * 1000 end;
  if v_entitlement.refunded_at is not null or v_entitlement.expires_at <= v_now
    or (v_job->>'scheduleMode' = 'later' and jsonb_typeof(v_job->'scheduledAt') is distinct from 'number')
    or v_booking_ms < extract(epoch from v_entitlement.starts_at) * 1000
    or v_booking_ms >= extract(epoch from v_entitlement.expires_at) * 1000
    or (v_entitlement.covered_pickup_address is not null and
      lower(btrim(v_job->>'pickupAddress')) is distinct from lower(btrim(v_entitlement.covered_pickup_address)))
    or (v_entitlement.covered_dropoff_address is not null and
      lower(btrim(v_job->>'dropoffAddress')) is distinct from lower(btrim(v_entitlement.covered_dropoff_address)))
    or (v_entitlement.covered_vehicle_type is not null and
      lower(btrim(v_job->>'subType')) is distinct from lower(btrim(v_entitlement.covered_vehicle_type)))
    or public.package_units(p_id) < 1 or v_job->>'status' is distinct from 'pending'
    or v_job->>'serviceType' is distinct from v_entitlement.service
    or v_job->>'paymentMethod' in ('prepaid_contract', 'prepaid_package')
    or nullif(v_job->>'businessEmail', '') is not null or nullif(v_job->>'businessId', '') is not null
    or exists(select 1 from public.payments where job_id = p_job and status in ('pending', 'processing', 'completed'))
  then raise exception 'Booking not eligible for this package'; end if;
  update public.marketplace_jobs
    set payload = payload || '{"paymentMethod":"prepaid_package","estimatedFare":0}'::jsonb where id = p_job;
  insert into public.package_ledger(entitlement_id, kind, units, job_id, usage_state)
    values (p_id, 'use', -1, p_job, 'reserved');
end;
$$;

-- The job update locks the ledger row only. Expiry/refund lock inventory, order,
-- then ledger rows and never wait for a marketplace job row.
create function public.reconcile_package_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare new_status text := new.payload->>'status';
begin
  if new_status is not distinct from old.payload->>'status' then return new; end if;
  if new_status not in ('in_progress','completed','cancelled') then return new; end if;
  perform 1 from public.package_ledger where job_id = new.id for update;
  update public.package_ledger l set usage_state = case
    when new_status = 'completed' then 'consumed'
    when new_status = 'in_progress' then 'started'
    when l.usage_state = 'reserved' and old.payload->>'status' in ('pending','accepted','en_route','arrived')
      and e.refunded_at is null and clock_timestamp() < e.expires_at then 'restored'
    else 'forfeited' end
  from public.package_entitlements e where e.id = l.entitlement_id and l.job_id = new.id
    and l.usage_state in ('reserved','started');
  return new;
end;
$$;
create trigger reconcile_package_booking after update of payload on public.marketplace_jobs
  for each row execute function public.reconcile_package_booking();

create or replace function public.expire_package_entitlements() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in select e.id from public.package_entitlements e
    where e.refunded_at is null and e.expires_at <= clock_timestamp() and not exists (
      select 1 from public.package_ledger l where l.entitlement_id = e.id and l.kind = 'expiry'
    ) for update of e skip locked
  loop
    perform 1 from public.product_orders where id = v_id for update;
    perform 1 from public.package_ledger where entitlement_id = v_id and kind = 'use' for update;
    insert into public.package_ledger(entitlement_id, kind, units)
    values (v_id, 'expiry', -public.package_units(v_id)) on conflict do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;

create or replace function public.record_product_refund(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.product_orders%rowtype;
begin
  select * into strict v_order from public.product_orders where id = p_id;
  -- Match the inventory-before-order locking used in settlement.
  if v_order.kind = 'bus' then
    perform 1 from public.bus_departures where id = v_order.item_id::uuid for update;
  elsif v_order.kind = 'package' then
    perform 1 from public.package_entitlements where id = p_id for update;
  elsif v_order.kind = 'contract' then
    perform 1 from public.ride_contracts where id = p_id for update;
  end if;
  select * into strict v_order from public.product_orders where id = p_id for update;
  if v_order.status = 'refunded' then return; end if;
  if v_order.status not in ('confirmed', 'refund_review') then raise exception 'Unverified settlement'; end if;
  if v_order.kind = 'package' and v_order.status = 'confirmed' then
    perform 1 from public.package_ledger where entitlement_id = p_id and kind = 'use' for update;
    insert into public.package_ledger(entitlement_id, kind, units)
    values (p_id, 'refund', -public.package_units(p_id));
    update public.package_entitlements set refunded_at = clock_timestamp() where id = p_id;
  elsif v_order.kind = 'contract' then
    update public.ride_contracts set status = 'cancelled' where id = p_id;
  end if;
  update public.product_orders set status = 'refunded' where id = p_id;
end;
$$;

revoke all on function public.snapshot_package_booking_terms(), public.allocate_package_units(),
  public.reconcile_package_booking() from public, anon, authenticated;
