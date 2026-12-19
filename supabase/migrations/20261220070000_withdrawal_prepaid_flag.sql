-- Lead review required.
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
    if new.status in ('approved', 'paid') then
      perform pg_advisory_xact_lock(hashtext('withdrawal:' || new.runner_email));
      perform 1 from public.payments p join public.marketplace_jobs j on j.id = p.job_id
        where public.job_runner_email(j.payload) = new.runner_email for update of p;
      if public.runner_balance_unchecked(new.runner_email) + old.amount_nad < new.amount_nad then
        raise exception 'balance_changed' using errcode = 'P0001';
      end if;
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
    set payload = payload || '{"paymentMethod":"prepaid_package"}'::jsonb where id = p_job;
  insert into public.package_ledger(entitlement_id, kind, units, job_id, usage_state)
    values (p_id, 'use', -1, p_job, 'reserved');
end;
$$;

insert into public.app_config(key, value) values ('onlinePaymentsEnabled', 'false') on conflict (key) do nothing;
