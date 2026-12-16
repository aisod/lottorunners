-- Lead review required. Allocate the paid total over the full Windhoek schedule.
alter table public.contract_occurrences
  alter column job_id drop not null,
  add column allocated_cents bigint not null default 0 check (allocated_cents >= 0),
  add column state text not null default 'planned'
    check (state in ('planned','generated','started','completed','skipped_refundable','cancelled_after_start'));

create function public.allocate_contract_occurrences(p_contract uuid) returns void
language sql security definer set search_path = '' as $$
  with dates as (
    select c.id, (d.day::date + c.departure_time) at time zone 'Africa/Windhoek' as scheduled_at, o.amount_cents,
      row_number() over (order by d.day) as occurrence_number, count(*) over () as occurrence_count
    from public.ride_contracts c join public.product_orders o on o.id = c.id
    cross join lateral generate_series(c.starts_on::timestamp, (c.ends_before - 1)::timestamp,
      interval '1 day') d(day)
    where c.id = p_contract and extract(isodow from d.day)::integer = any(c.weekdays)
  )
  insert into public.contract_occurrences(contract_id, scheduled_at, allocated_cents)
    select id, scheduled_at, amount_cents / occurrence_count +
      (occurrence_number <= amount_cents % occurrence_count)::integer from dates
  on conflict (contract_id, scheduled_at) do update set allocated_cents = excluded.allocated_cents
$$;

create function public.initialise_contract_occurrences() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.allocate_contract_occurrences(new.id);
  return new;
end;
$$;
create trigger initialise_contract_occurrences after insert on public.ride_contracts
  for each row execute function public.initialise_contract_occurrences();

select public.allocate_contract_occurrences(id) from public.ride_contracts;
update public.contract_occurrences o set state = case j.payload->>'status'
  when 'completed' then 'completed'
  when 'in_progress' then 'started'
  when 'cancelled' then 'skipped_refundable'
  else 'generated' end from public.marketplace_jobs j where j.id = o.job_id;
update public.contract_occurrences set state = 'skipped_refundable' where job_id is not null and state = 'planned';

create function public.reconcile_contract_job() returns trigger
language plpgsql security definer set search_path = '' as $$
declare new_status text := new.payload->>'status';
begin
  if new_status is not distinct from old.payload->>'status' then return new; end if;
  update public.contract_occurrences set state = case
    when new_status = 'completed' then 'completed'
    when new_status = 'in_progress' then 'started'
    when state = 'started' or old.payload->>'status' = 'in_progress' then 'cancelled_after_start'
    else 'skipped_refundable' end
  where job_id = new.id and state in ('generated','started') and new_status in ('in_progress','completed','cancelled');
  return new;
end;
$$;
create trigger reconcile_contract_job after update of payload on public.marketplace_jobs
  for each row execute function public.reconcile_contract_job();

create function public.reconcile_contract_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('paused','cancelled') then
    update public.marketplace_jobs j set payload = j.payload || '{"status":"cancelled"}'::jsonb,
      updated_at = clock_timestamp()
    from public.contract_occurrences o where o.contract_id = new.id and o.job_id = j.id
      and j.payload->>'status' in ('pending','accepted','en_route','arrived');
  end if;
  update public.contract_occurrences set state = 'skipped_refundable'
    where contract_id = new.id and state = 'planned'
      and (new.status = 'cancelled' or scheduled_at <= clock_timestamp());
  return new;
end;
$$;
create trigger reconcile_contract_status after update of status on public.ride_contracts
  for each row execute function public.reconcile_contract_status();

update public.ride_contracts set status = status where status in ('paused','cancelled');

create or replace function public.generate_contract_rides(p_now timestamptz default clock_timestamp()) returns integer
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
    where c.status in ('active','paused') and c.starts_on <= v_today + 14
      and exists (select 1 from public.contract_occurrences o
        where o.contract_id = c.id and o.state = 'planned' and o.scheduled_at <= p_now + interval '14 days')
    order by c.id for update skip locked
  loop
    update public.contract_occurrences set state = 'skipped_refundable'
      where contract_id = v_contract.id and state = 'planned' and scheduled_at <= p_now;
    if v_contract.status = 'paused' then continue; end if;
    select lower(email) into v_email from auth.users where id = v_contract.user_id;
    if v_email is null then continue; end if;
    for v_occurrence in select scheduled_at from public.contract_occurrences
      where contract_id = v_contract.id and state = 'planned'
        and scheduled_at > p_now and scheduled_at <= p_now + interval '14 days'
      order by scheduled_at
    loop
      v_job := 'contract-' || gen_random_uuid()::text;
      update public.contract_occurrences set job_id = v_job, state = 'generated'
        where contract_id = v_contract.id and scheduled_at = v_occurrence;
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

revoke all on function public.allocate_contract_occurrences(uuid), public.initialise_contract_occurrences(),
  public.reconcile_contract_job(), public.reconcile_contract_status() from public, anon, authenticated;
