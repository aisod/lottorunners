-- Lead review required.
create or replace function public.enforce_marketplace_job_rules() returns trigger
language plpgsql set search_path = '' as $$
declare
  actor text := coalesce(public.auth_runner_id(), '');
  admin boolean := coalesce(public.caller_is_admin(), false);
  trusted boolean := current_user not in ('authenticated', 'anon');
  old_status text; new_status text; reason text;
  runner boolean; owner_job boolean; allowed boolean := false;
  idx integer; stop_count integer; field text;
begin
  if tg_op = 'INSERT' then
    if not trusted and not admin and (new.payload->>'status' <> 'pending' or coalesce(new.payload->>'runnerId', '') <> '' or coalesce(new.payload->>'runnerEmail', '') <> '') then
      raise exception 'not_allowed' using errcode = 'P0001';
    end if;
    new.payload := jsonb_set(new.payload, '{statusHistory}', jsonb_build_array(jsonb_build_object('status',new.payload->>'status','at',now(),'by',nullif(actor,''),'reason',null)));
    return new;
  end if;
  old_status := old.payload->>'status'; new_status := new.payload->>'status';
  reason := nullif(btrim(coalesce(new.payload->>'cancellationReason', new.payload->>'reason', '')), '');
  runner := actor <> '' and actor = public.job_runner_email(old.payload);
  owner_job := actor <> '' and (actor = public.job_owner_customer_email(old.payload) or (old.payload->>'source' = 'business' and actor = public.job_owner_business_email(old.payload)));
  if old_status in ('completed','cancelled') and new.payload is distinct from old.payload and not (admin and reason is not null) then
    raise exception 'invalid_transition' using errcode = 'P0001';
  end if;
  if not (admin or trusted) and (public.job_owner_customer_email(new.payload) is distinct from public.job_owner_customer_email(old.payload) or public.job_owner_business_email(new.payload) is distinct from public.job_owner_business_email(old.payload)) then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  if old_status <> 'pending' and not (admin or current_user = 'service_role') then
    foreach field in array array['estimatedFare','pricing','pickup','pickupAddress','dropoff','dropoffAddress','destination','destinationAddress','stops','batchStops','serviceType'] loop
      if old.payload->field is distinct from new.payload->field then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    end loop;
  end if;
  if old_status is distinct from new_status then
    if old_status in ('completed','cancelled') then allowed := admin and reason is not null;
    elsif old_status = 'pending' and new_status = 'accepted' then
      allowed := admin or (trusted and actor <> '' and actor = public.job_runner_email(new.payload));
      if allowed and not admin then
        perform pg_advisory_xact_lock(hashtext(actor));
        if exists (select 1 from public.marketplace_jobs j where j.id <> old.id and public.job_runner_email(j.payload) = actor and j.payload->>'status' in ('accepted','en_route','arrived','in_progress')) then raise exception 'runner_has_active_job' using errcode = 'P0001'; end if;
        if coalesce(old.payload->>'scheduledAt','') ~ '^[0-9]+$' and (old.payload->>'scheduledAt')::numeric > extract(epoch from now() + interval '30 minutes') * 1000 then raise exception 'job_not_yet_available' using errcode = 'P0001'; end if;
      end if;
    elsif new_status = 'cancelled' then
      allowed := (old_status = 'pending' and (owner_job or admin or current_user = 'service_role' or (trusted and reason = 'no_runner'))) or (old_status = 'accepted' and (owner_job or admin or (runner and reason is not null))) or (old_status in ('en_route','arrived') and (admin or (owner_job and reason is not null))) or (old_status = 'in_progress' and admin and reason is not null);
    elsif old_status in ('accepted','en_route') and new_status = 'pending' then
      allowed := admin or (runner and reason is not null);
      if allowed then new.payload := new.payload - 'runnerId' - 'runnerEmail' - 'runnerName' - 'runnerPhone'; end if;
    elsif runner and ((old_status = 'accepted' and new_status = 'en_route') or (old_status = 'en_route' and new_status = 'arrived') or (old_status = 'arrived' and new_status = 'in_progress')) then allowed := true;
    elsif runner and old_status = 'in_progress' and new_status in ('en_route','completed') then
      idx := case when coalesce(old.payload->>'currentStopIndex','') ~ '^[0-9]+$' then (old.payload->>'currentStopIndex')::integer else 0 end;
      stop_count := case when jsonb_typeof(old.payload->'batchStops') = 'array' then greatest(jsonb_array_length(old.payload->'batchStops'),1) else 1 end;
      if new_status = 'en_route' then allowed := idx + 1 < stop_count and new.payload->>'currentStopIndex' = (idx+1)::text;
      else allowed := idx = stop_count-1 and nullif(btrim(coalesce(new.payload->>'proofPhotoUrl', new.payload->>'completionProof', '')), '') is not null; end if;
    end if;
    if not allowed then raise exception 'invalid_transition' using errcode = 'P0001'; end if;
    new.payload := jsonb_set(new.payload, '{statusHistory}', coalesce(case when jsonb_typeof(old.payload->'statusHistory') = 'array' then old.payload->'statusHistory' end, '[]'::jsonb) || jsonb_build_array(jsonb_build_object('status',new_status,'at',now(),'by',nullif(actor,''),'reason',reason)));
  else
    new.payload := jsonb_set(new.payload, '{statusHistory}', coalesce(old.payload->'statusHistory','[]'::jsonb));
  end if;
  if not (admin or trusted) and (new.payload->>'runnerId' is distinct from old.payload->>'runnerId' or new.payload->>'runnerEmail' is distinct from old.payload->>'runnerEmail') and not (runner and new_status = 'pending' and old_status in ('accepted','en_route') and reason is not null) then raise exception 'not_allowed' using errcode = 'P0001'; end if;
  return new;
end; $$;


-- Lead review required. All operations remain local until applied by the lead.
create or replace function public.release_marketplace_job(p_job_id text, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb; result jsonb;
begin
  select payload into j from public.marketplace_jobs where id=p_job_id for update;
  if j is null or public.auth_runner_id() is null or public.auth_runner_id() <> public.job_runner_email(j) then raise exception 'not_allowed' using errcode='P0001'; end if;
  if j->>'status' not in ('accepted','en_route') or nullif(btrim(p_reason),'') is null then raise exception 'invalid_transition' using errcode='P0001'; end if;
  update public.marketplace_jobs set payload = payload || jsonb_build_object('status','pending','reason',btrim(p_reason)), updated_at=now() where id=p_job_id returning payload into result;
  return result;
end $$;
revoke all on function public.release_marketplace_job(text,text) from public;
grant execute on function public.release_marketplace_job(text,text) to authenticated;

create or replace function public.admin_reassign_job(p_job_id text, p_runner_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j jsonb; result jsonb; runner text := lower(btrim(coalesce(p_runner_email,''))); runner_name text;
begin
  if not coalesce(public.caller_is_admin(),false) then raise exception 'not_allowed' using errcode='P0001'; end if;
  select coalesce(nullif(display_name,''),split_part(email,'@',1)) into runner_name from public.profiles where lower(email)=runner and runner_status='approved' and 'runner'=any(roles) limit 1;
  if runner_name is null then raise exception 'not_allowed' using errcode='P0001'; end if;
  perform pg_advisory_xact_lock(hashtext(runner));
  select payload into j from public.marketplace_jobs where id=p_job_id for update;
  if j is null or j->>'status' in ('completed','cancelled') then raise exception 'invalid_transition' using errcode='P0001'; end if;
  if exists(select 1 from public.marketplace_jobs where id<>p_job_id and public.job_runner_email(payload)=runner and payload->>'status' in ('accepted','en_route','arrived','in_progress')) then raise exception 'runner_has_active_job' using errcode='P0001'; end if;
  update public.marketplace_jobs set payload=(payload - 'runnerPhone') || jsonb_build_object('runnerId',runner,'runnerEmail',runner,'runnerName',runner_name,'status',case when j->>'status'='pending' then 'accepted' else j->>'status' end), updated_at=now() where id=p_job_id returning payload into result;
  return result;
end $$;
revoke all on function public.admin_reassign_job(text,text) from public;
grant execute on function public.admin_reassign_job(text,text) to authenticated;

create or replace function public.expire_stale_marketplace_jobs() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.marketplace_jobs set payload=payload || jsonb_build_object('status','cancelled','cancellationReason','no_runner'), updated_at=now()
  where payload->>'status'='pending' and case when coalesce(payload->>'scheduledAt','') ~ '^[0-9]+$' then (payload->>'scheduledAt')::numeric <= extract(epoch from now() - interval '15 minutes')*1000 else case when coalesce(payload->>'createdAt','') ~ '^[0-9]+$' then (payload->>'createdAt')::numeric <= extract(epoch from now() - interval '10 minutes')*1000 else updated_at <= now()-interval '10 minutes' end end;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.expire_stale_marketplace_jobs() from public, anon, authenticated;
grant execute on function public.expire_stale_marketplace_jobs() to service_role;
