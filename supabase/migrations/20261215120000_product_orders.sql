alter table public.subscription_packages
  add column term_days integer check (term_days between 1 and 366),
  add column covered_service text check (covered_service in ('ride', 'errand', 'delivery', 'truck')),
  add column covered_bookings integer check (covered_bookings between 1 and 10000);

create table public.bus_departures (
  id uuid primary key default gen_random_uuid(),
  origin text not null check (char_length(trim(origin)) between 1 and 160),
  destination text not null check (char_length(trim(destination)) between 1 and 160),
  departure_at timestamptz not null,
  fare_nad numeric(10,2) not null check (fare_nad > 0),
  seat_count integer not null check (seat_count between 1 and 500),
  published boolean not null default false
);

create table public.contract_routes (
  id uuid primary key default gen_random_uuid(),
  origin text not null check (char_length(trim(origin)) between 1 and 160),
  destination text not null check (char_length(trim(destination)) between 1 and 160),
  pickup_lat double precision not null check (pickup_lat between -90 and 90),
  pickup_lng double precision not null check (pickup_lng between -180 and 180),
  dropoff_lat double precision not null check (dropoff_lat between -90 and 90),
  dropoff_lng double precision not null check (dropoff_lng between -180 and 180),
  term_days integer not null check (term_days between 7 and 366),
  fare_nad numeric(10,2) not null check (fare_nad > 0),
  published boolean not null default false
);

create table public.product_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  request_id uuid not null,
  kind text not null check (kind in ('bus', 'package', 'contract')),
  item_id text not null,
  label text not null,
  terms jsonb not null,
  quantity integer not null check (quantity between 1 and 500),
  amount_nad numeric(12,2) not null check (amount_nad > 0),
  status text not null default 'pending' check (status in ('pending','confirmed','failed','refund_review','refunded')),
  hold_until timestamptz,
  provider text,
  provider_token text,
  payment_url text,
  verified_at timestamptz,
  confirmed_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id, request_id),
  unique(provider, provider_token)
);
create index product_bus_holds_idx on public.product_orders(item_id, status, hold_until)
  where kind = 'bus';
create index product_owner_idx on public.product_orders(user_id, created_at desc);

create table public.ride_contracts (
  id uuid primary key references public.product_orders(id),
  user_id uuid not null,
  route_id uuid not null references public.contract_routes(id),
  route_snapshot jsonb not null,
  weekdays integer[] not null,
  departure_time time not null,
  starts_on date not null,
  ends_before date not null check (ends_before > starts_on),
  status text not null default 'active' check (status in ('active', 'paused', 'cancelled')),
  renewed_from uuid unique references public.ride_contracts(id)
);

create table public.contract_occurrences (
  contract_id uuid not null references public.ride_contracts(id),
  scheduled_at timestamptz not null,
  job_id text not null unique,
  primary key (contract_id, scheduled_at)
);

create table public.package_entitlements (
  id uuid primary key references public.product_orders(id),
  user_id uuid not null,
  service text not null,
  member_limit integer not null check (member_limit > 0),
  expires_at timestamptz not null,
  refunded_at timestamptz
);
create table public.package_members (
  entitlement_id uuid not null references public.package_entitlements(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (entitlement_id, user_id)
);
create table public.package_ledger (
  id bigint generated always as identity primary key,
  entitlement_id uuid not null references public.package_entitlements(id),
  kind text not null check (kind in ('grant', 'use', 'expiry', 'refund')),
  units integer not null,
  job_id text unique,
  created_at timestamptz not null default clock_timestamp(),
  check ((kind = 'use' and units = -1 and job_id is not null) or
    (kind = 'grant' and units > 0 and job_id is null) or
    (kind in ('expiry', 'refund') and units <= 0 and job_id is null))
);
create unique index package_ledger_lifecycle_idx on public.package_ledger(entitlement_id, kind)
  where kind <> 'use';

alter table public.bus_departures enable row level security;
alter table public.contract_routes enable row level security;
alter table public.product_orders enable row level security;
alter table public.ride_contracts enable row level security;
alter table public.contract_occurrences enable row level security;
alter table public.package_entitlements enable row level security;
alter table public.package_members enable row level security;
alter table public.package_ledger enable row level security;
revoke all on public.bus_departures, public.contract_routes, public.product_orders, public.ride_contracts,
  public.contract_occurrences, public.package_entitlements, public.package_members, public.package_ledger
from public, anon, authenticated;

grant select on public.bus_departures, public.contract_routes, public.ride_contracts to authenticated;
grant select, update on public.product_orders to service_role;
create policy bus_departures_read on public.bus_departures for select to authenticated
  using ((published and departure_at > now()) or public.caller_is_admin());
create policy contract_routes_read on public.contract_routes for select to authenticated
  using (published or public.caller_is_admin());
create policy ride_contracts_read on public.ride_contracts for select to authenticated using (user_id = auth.uid());

create function public.admin_save_bus_departure(
  p_id uuid, p_origin text, p_destination text, p_departure_at timestamptz,
  p_fare_nad numeric, p_seat_count integer, p_published boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_old public.bus_departures%rowtype;
  v_reserved integer;
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  if p_id is null then
    insert into public.bus_departures(origin, destination, departure_at, fare_nad, seat_count, published)
      values (trim(p_origin), trim(p_destination), p_departure_at, p_fare_nad, p_seat_count, p_published)
      returning id into p_id;
  else
    select * into strict v_old from public.bus_departures where id = p_id for update;
    select coalesce(sum(quantity), 0) into v_reserved from public.product_orders
    where kind = 'bus' and item_id = p_id::text and
      (status = 'confirmed' or (status = 'pending' and hold_until > clock_timestamp()));
    if p_seat_count < v_reserved or (v_reserved > 0 and
      (trim(p_origin), trim(p_destination), p_departure_at) is distinct from
      (v_old.origin, v_old.destination, v_old.departure_at)) then
      raise exception 'Departure has existing reservations';
    end if;
    update public.bus_departures set origin = trim(p_origin), destination = trim(p_destination),
      departure_at = p_departure_at, fare_nad = p_fare_nad, seat_count = p_seat_count, published = p_published
    where id = p_id;
  end if;
  return p_id;
end;
$$;

create function public.start_product_order(
  p_user uuid, p_request uuid, p_kind text, p_item text,
  p_quantity integer default 1, p_weekdays integer[] default null, p_time time default null,
  p_renewed_from uuid default null
) returns public.product_orders language plpgsql security definer set search_path = '' as $$
declare
  v_order public.product_orders%rowtype;
  v_bus public.bus_departures%rowtype;
  v_package public.subscription_packages%rowtype;
  v_route public.contract_routes%rowtype;
  v_prior public.ride_contracts%rowtype;
  v_reserved integer;
  v_label text;
  v_amount numeric;
  v_terms jsonb;
  v_hold timestamptz;
begin
  if not exists (select 1 from auth.users where id = p_user) or p_request is null
    or p_quantity not between 1 and 500 or (p_kind <> 'bus' and p_quantity <> 1) then
    raise exception 'Invalid order';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user::text || ':' || p_request::text, 0));
  select * into v_order from public.product_orders where user_id = p_user and request_id = p_request;
  if found then
    if (v_order.kind, v_order.item_id, v_order.quantity) is distinct from (p_kind, p_item, p_quantity) then
      raise exception 'Order request already used';
    end if;
    return v_order;
  end if;

  case p_kind
  when 'bus' then
    select * into strict v_bus from public.bus_departures where id = p_item::uuid for update;
    if not v_bus.published or v_bus.departure_at <= clock_timestamp() + interval '15 minutes' then
      raise exception 'Departure unavailable';
    end if;
    select coalesce(sum(quantity),0) into v_reserved from public.product_orders
    where kind = 'bus' and item_id = v_bus.id::text and
      (status = 'confirmed' or (status = 'pending' and hold_until > clock_timestamp()));
    if v_reserved + p_quantity > v_bus.seat_count then raise exception 'Insufficient seats'; end if;
    v_hold := clock_timestamp() + interval '15 minutes';
    v_label := v_bus.origin || ' to ' || v_bus.destination;
    v_terms := jsonb_build_object('departure_at', v_bus.departure_at);
    v_amount := v_bus.fare_nad * p_quantity;
    p_item := v_bus.id::text;
  when 'package' then
    select * into strict v_package from public.subscription_packages where id = p_item and active;
    if v_package.term_days is null or v_package.covered_service is null or
      v_package.covered_bookings is null or v_package.price_nad <= 0 then
      raise exception 'Package unavailable';
    end if;
    v_label := v_package.name;
    v_amount := v_package.price_nad;
    v_terms := jsonb_build_object('term_days', v_package.term_days, 'service', v_package.covered_service,
      'bookings', v_package.covered_bookings, 'members', v_package.max_members);
  when 'contract' then
    select * into strict v_route from public.contract_routes where id = p_item::uuid and published;
    if p_time is null or p_time >= time '24:00' or coalesce(cardinality(p_weekdays), 0) not between 1 and 7
      or exists(select 1 from unnest(p_weekdays) d where d is null or d not between 1 and 7) then
      raise exception 'Invalid weekly schedule';
    end if;
    if p_renewed_from is not null then
      select * into strict v_prior from public.ride_contracts
        where id = p_renewed_from and user_id = p_user and route_id = v_route.id and status <> 'cancelled' for update;
      if exists(select 1 from public.ride_contracts where renewed_from = p_renewed_from) or
        exists(select 1 from public.product_orders where kind = 'contract'
          and user_id = p_user and status = 'pending' and terms->>'renewed_from' = p_renewed_from::text
          and created_at > now() - interval '30 minutes') then
        raise exception 'Renewal already requested';
      end if;
    end if;
    v_label := v_route.origin || ' to ' || v_route.destination;
    v_amount := v_route.fare_nad;
    v_terms := to_jsonb(v_route) || jsonb_build_object(
      'weekdays', p_weekdays, 'departure_time', p_time, 'renewed_from', p_renewed_from
    );
    p_item := v_route.id::text;
  else raise exception 'Invalid order';
  end case;

  insert into public.product_orders(user_id, request_id, kind, item_id, label, terms, quantity, amount_nad, hold_until)
    values (p_user, p_request, p_kind, p_item, v_label, v_terms, p_quantity, v_amount, v_hold)
    returning * into v_order;
  return v_order;
end;
$$;

create function public.settle_product_order(p_id uuid, p_provider text, p_token text, p_amount numeric)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_order public.product_orders%rowtype;
  v_bus public.bus_departures%rowtype;
  v_prior public.ride_contracts%rowtype;
  v_renewal uuid;
  v_start date := (clock_timestamp() at time zone 'Africa/Windhoek')::date;
  v_reserved integer;
  v_status text := 'confirmed';
begin
  select * into strict v_order from public.product_orders where id = p_id;
  -- Inventory is always locked before the order.
  if v_order.kind = 'bus' then
    select * into strict v_bus from public.bus_departures where id = v_order.item_id::uuid for update;
  end if;
  select * into strict v_order from public.product_orders where id = p_id for update;
  if p_provider is null or p_token is null or
    (v_order.provider, v_order.provider_token) is distinct from (p_provider, p_token) then
    raise exception 'Payment reference mismatch';
  end if;
  if v_order.verified_at is not null then return v_order.status; end if;

  if v_order.amount_nad is distinct from p_amount or
    not exists (select 1 from auth.users where id = v_order.user_id) then
    v_status := 'refund_review';
  elsif v_order.kind = 'bus' then
    select coalesce(sum(quantity), 0) into v_reserved from public.product_orders
    where kind = 'bus' and item_id = v_order.item_id and id <> p_id and
      (status = 'confirmed' or (status = 'pending' and hold_until > clock_timestamp()));
    if v_bus.departure_at <= clock_timestamp() or v_reserved + v_order.quantity > v_bus.seat_count
      or (not v_bus.published and v_order.hold_until <= clock_timestamp())
      or (v_bus.departure_at is distinct from (v_order.terms->>'departure_at')::timestamptz)
      or (v_bus.origin || ' to ' || v_bus.destination) <> v_order.label then
      v_status := 'refund_review';
    end if;
  elsif v_order.kind = 'package' then
    insert into public.package_entitlements(id, user_id, service, member_limit, expires_at)
    values (p_id, v_order.user_id, v_order.terms->>'service', (v_order.terms->>'members')::integer,
      clock_timestamp() + make_interval(days => (v_order.terms->>'term_days')::integer));
    insert into public.package_members values (p_id, v_order.user_id);
    insert into public.package_ledger(entitlement_id, kind, units)
    values (p_id, 'grant', (v_order.terms->>'bookings')::integer);
  elsif v_order.kind = 'contract' then
    v_renewal := (v_order.terms->>'renewed_from')::uuid;
    if v_renewal is not null then
      select * into strict v_prior from public.ride_contracts where id = v_renewal for update;
      if v_prior.status = 'cancelled' or exists(select 1 from public.ride_contracts where renewed_from = v_renewal) then
        v_status := 'refund_review';
      end if;
      v_start := greatest(v_start, v_prior.ends_before);
    end if;
    if v_status = 'confirmed' then
      insert into public.ride_contracts(id, user_id, route_id, route_snapshot, weekdays,
        departure_time, starts_on, ends_before, renewed_from)
      values (p_id, v_order.user_id, v_order.item_id::uuid, v_order.terms,
        array(select jsonb_array_elements_text(v_order.terms->'weekdays')::integer),
        (v_order.terms->>'departure_time')::time, v_start,
        v_start + (v_order.terms->>'term_days')::integer, v_renewal);
    end if;
  end if;
  update public.product_orders set status = v_status, verified_at = clock_timestamp(),
    confirmed_at = case when v_status = 'confirmed' then clock_timestamp() end where id = p_id;
  return v_status;
end;
$$;

create function public.new_product_order_request() returns uuid
language sql volatile set search_path = '' as $$ select gen_random_uuid() $$;

create function public.my_product_orders()
returns table(id uuid, kind text, label text, quantity integer, amount_nad numeric, status text,
  hold_until timestamptz, terms jsonb, created_at timestamptz, verified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.id, o.kind, o.label, o.quantity, o.amount_nad, o.status, o.hold_until, o.terms,
    o.created_at, o.verified_at
  from public.product_orders o where o.user_id = auth.uid() and exists(select 1 from auth.users where id = auth.uid())
  order by o.created_at desc limit 60
$$;

create function public.set_ride_contract_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_status is null or p_status not in ('active', 'paused', 'cancelled') then raise exception 'Invalid status'; end if;
  update public.ride_contracts set status = p_status where id = p_id and user_id = auth.uid()
    and status <> 'cancelled' and exists(select 1 from auth.users where id = auth.uid());
  if not found then raise exception 'Contract unavailable'; end if;
end;
$$;

create function public.generate_contract_rides(p_now timestamptz default clock_timestamp()) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_contract public.ride_contracts%rowtype;
  v_occurrence timestamptz;
  v_today date := (p_now at time zone 'Africa/Windhoek')::date;
  v_email text;
  v_job text;
  v_count integer := 0;
begin
  for v_contract in select * from public.ride_contracts c
    where c.status = 'active' and c.ends_before > v_today and c.starts_on <= v_today + 14
    order by c.id for update skip locked
  loop
    select lower(email) into v_email from auth.users where id = v_contract.user_id;
    if v_email is null then continue; end if;
    for v_occurrence in select (d.day::date + v_contract.departure_time) at time zone 'Africa/Windhoek'
      from generate_series(greatest(v_today, v_contract.starts_on)::timestamp,
        least(v_today + 14, v_contract.ends_before - 1)::timestamp, interval '1 day') d(day)
      where extract(isodow from d.day)::integer = any(v_contract.weekdays)
    loop
      if v_occurrence <= p_now or v_occurrence > p_now + interval '14 days' then continue; end if;
      v_job := 'contract-' || gen_random_uuid()::text;
      insert into public.contract_occurrences values (v_contract.id, v_occurrence, v_job)
      on conflict (contract_id, scheduled_at) do nothing;
      if not found then continue; end if;
      insert into public.marketplace_jobs(id, payload) values(v_job, jsonb_build_object(
        'id', v_job, 'customerId', v_email, 'customerEmail', v_email, 'source', 'customer',
        'serviceType', 'ride', 'status', 'pending', 'subType', 'standard', 'estimatedFare', 0,
        'scheduleMode', 'later', 'paymentMethod', 'prepaid_contract',
        'createdAt', floor(extract(epoch from p_now) * 1000),
        'scheduledAt', floor(extract(epoch from v_occurrence) * 1000),
        'pickupAddress', v_contract.route_snapshot->>'origin',
        'dropoffAddress', v_contract.route_snapshot->>'destination',
        'pickup', jsonb_build_object('lat', v_contract.route_snapshot->'pickup_lat', 'lng', v_contract.route_snapshot->'pickup_lng'),
        'dropoff', jsonb_build_object('lat', v_contract.route_snapshot->'dropoff_lat', 'lng', v_contract.route_snapshot->'dropoff_lng'),
        'etaMin', 0, 'distanceKm', 0
      ));
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end;
$$;

create function public.package_units(p_entitlement uuid) returns integer
language sql stable set search_path = '' as $$
  select coalesce(sum(units), 0)::integer from public.package_ledger where entitlement_id = p_entitlement
$$;

create function public.my_package_entitlements()
returns table(id uuid, service text, expires_at timestamptz, units integer, member_limit integer, owned boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.service, e.expires_at, case when e.expires_at > now() and e.refunded_at is null
    then public.package_units(e.id) else 0 end, e.member_limit, e.user_id = auth.uid()
  from public.package_entitlements e join public.package_members m on m.entitlement_id = e.id
  where m.user_id = auth.uid()
  order by e.expires_at desc limit 60
$$;

create function public.add_package_member(p_id uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_entitlement public.package_entitlements%rowtype;
  v_member uuid;
begin
  select * into strict v_entitlement from public.package_entitlements
    where id = p_id and user_id = auth.uid() and refunded_at is null and expires_at > now() for update;
  select id into v_member from auth.users where lower(email) = lower(trim(p_email));
  if v_member is null then raise exception 'Member unavailable'; end if;
  if exists(select 1 from public.package_members where entitlement_id = p_id and user_id = v_member) then return; end if;
  if (select count(*) from public.package_members where entitlement_id = p_id) >= v_entitlement.member_limit
    then raise exception 'Member limit reached'; end if;
  insert into public.package_members values (p_id, v_member);
end;
$$;

create function public.use_package_booking(p_id uuid, p_job text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_entitlement public.package_entitlements%rowtype;
  v_job jsonb;
begin
  select * into strict v_entitlement from public.package_entitlements where id = p_id for update;
  if not exists(select 1 from public.package_members where entitlement_id = p_id and user_id = auth.uid()) then
    raise exception 'Package unavailable';
  end if;
  select payload into strict v_job from public.marketplace_jobs where id = p_job and
    public.booking_chat_customer(payload) = (select lower(email) from auth.users where id = auth.uid()) for update;
  if exists(select 1 from public.package_ledger where job_id = p_job and entitlement_id = p_id) then return; end if;
  if v_entitlement.refunded_at is not null or v_entitlement.expires_at <= clock_timestamp()
    or public.package_units(p_id) < 1 or v_job->>'status' <> 'pending'
    or v_job->>'serviceType' is distinct from v_entitlement.service
    or v_job->>'paymentMethod' = 'prepaid_contract'
    or nullif(v_job->>'businessEmail', '') is not null or nullif(v_job->>'businessId', '') is not null
    or exists(select 1 from public.payments where job_id = p_job and status in ('pending', 'processing', 'completed'))
  then raise exception 'Booking not eligible for this package'; end if;
  update public.marketplace_jobs
    set payload = payload || '{"paymentMethod":"prepaid_package","estimatedFare":0}'::jsonb where id = p_job;
  insert into public.package_ledger(entitlement_id, kind, units, job_id) values (p_id, 'use', -1, p_job);
end;
$$;

create function public.protect_product_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_fields text[] := array['customerEmail','customerId','businessEmail','businessId','serviceType',
    'subType','estimatedFare','paymentMethod','pickup','dropoff','pickupAddress','dropoffAddress','scheduledAt'];
begin
  if tg_op = 'UPDATE' and (
    exists(select 1 from public.contract_occurrences where job_id = old.id) or
    exists(select 1 from public.package_ledger where job_id = old.id)
  ) and exists (
    select 1 from unnest(v_fields) f where (new.payload -> f) is distinct from (old.payload -> f)
  ) then
    raise exception 'Prepaid booking terms are fixed';
  end if;
  return new;
end;
$$;
create trigger protect_product_booking before update of payload on public.marketplace_jobs
  for each row execute function public.protect_product_booking();

create function public.prevent_forged_prepaid_booking() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon')
    and new.payload->>'paymentMethod' in ('prepaid_contract', 'prepaid_package') then
    if tg_op = 'INSERT' or
      (new.payload->>'paymentMethod') is distinct from (old.payload->>'paymentMethod') then
      raise exception 'Prepaid coverage must be issued by the server' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
create trigger prevent_forged_prepaid_booking before insert or update of payload on public.marketplace_jobs
  for each row execute function public.prevent_forged_prepaid_booking();

create function public.prevent_payment_for_prepaid_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_method text;
begin
  select payload->>'paymentMethod' into v_method from public.marketplace_jobs where id = new.job_id for update;
  if v_method in ('prepaid_contract', 'prepaid_package') then
    raise exception 'This booking is already covered';
  end if;
  return new;
end;
$$;
create trigger prevent_payment_for_prepaid_booking before insert on public.payments
  for each row execute function public.prevent_payment_for_prepaid_booking();

create function public.expire_package_entitlements() returns integer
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
    insert into public.package_ledger(entitlement_id, kind, units)
    values (v_id, 'expiry', -public.package_units(v_id)) on conflict do nothing;
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;

-- Operations invokes this only after independent confirmation of a complete refund.
create function public.record_product_refund(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.product_orders%rowtype;
begin
  select * into strict v_order from public.product_orders where id = p_id for update;
  if v_order.status = 'refunded' then return; end if;
  if v_order.status not in ('confirmed', 'refund_review') then raise exception 'Unverified settlement'; end if;
  if v_order.kind = 'package' and v_order.status = 'confirmed' then
    perform 1 from public.package_entitlements where id = p_id for update;
    insert into public.package_ledger(entitlement_id, kind, units)
    values (p_id, 'refund', -public.package_units(p_id));
    update public.package_entitlements set refunded_at = clock_timestamp() where id = p_id;
  elsif v_order.kind = 'contract' then
    update public.ride_contracts set status = 'cancelled' where id = p_id;
  end if;
  update public.product_orders set status = 'refunded' where id = p_id;
end;
$$;

revoke execute on function public.admin_save_bus_departure(uuid,text,text,timestamptz,numeric,integer,boolean),
  public.start_product_order(uuid,uuid,text,text,integer,integer[],time,uuid),
  public.settle_product_order(uuid,text,text,numeric), public.my_product_orders(), public.new_product_order_request(),
  public.set_ride_contract_status(uuid,text), public.generate_contract_rides(timestamptz),
  public.package_units(uuid), public.my_package_entitlements(), public.add_package_member(uuid,text),
  public.use_package_booking(uuid,text), public.protect_product_booking(),
  public.expire_package_entitlements(), public.record_product_refund(uuid),
  public.prevent_forged_prepaid_booking(), public.prevent_payment_for_prepaid_booking()
from public, anon, authenticated;
grant execute on function public.admin_save_bus_departure(uuid,text,text,timestamptz,numeric,integer,boolean),
  public.my_product_orders(), public.new_product_order_request(), public.set_ride_contract_status(uuid,text), public.my_package_entitlements(),
  public.add_package_member(uuid,text), public.use_package_booking(uuid,text) to authenticated;
grant execute on function public.start_product_order(uuid,uuid,text,text,integer,integer[],time,uuid),
  public.settle_product_order(uuid,text,text,numeric), public.generate_contract_rides(timestamptz),
  public.expire_package_entitlements(), public.record_product_refund(uuid) to service_role;
