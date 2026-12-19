-- Lead review required: server-owned booking fields and cancellation fees.
update public.app_config set value = jsonb_set(value::jsonb, '{errandCategories}',
  coalesce(value::jsonb->'errandCategories','{}'::jsonb) || jsonb_build_object(
    'documents', jsonb_build_object('baseFare',150,'perKm',8,'minimumFare',160),
    'pharmacy_runs', jsonb_build_object('baseFare',55,'perKm',9,'minimumFare',65),
    'special_runs', jsonb_build_object('baseFare',80,'perKm',8,'minimumFare',90),
    'other', jsonb_build_object('baseFare',70,'perKm',8,'minimumFare',80)), true)::text
where key='marketplace_pricing';

create or replace function public.create_marketplace_job(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q jsonb; result jsonb; identity text; enabled boolean;
begin
 if auth.uid() is null then raise exception 'not_allowed' using errcode='P0001'; end if;
 identity := public.auth_runner_id();
 if identity is null or identity='' or public.job_owner_customer_email(p_payload) <> identity or coalesce(p_payload->>'source','customer') <> 'customer' or coalesce(p_payload->>'id','')='' then raise exception 'not_allowed' using errcode='P0001'; end if;
 q := public.quote_marketplace_job(p_payload);
 if p_payload->>'estimatedFare' is null or abs((p_payload->>'estimatedFare')::numeric - (q->>'estimatedFare')::numeric) > 1 then raise exception 'fare_changed' using errcode='P0001'; end if;
 select coalesce(value::jsonb = 'true'::jsonb,false) into enabled from public.app_config where key='onlinePaymentsEnabled';
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into result from jsonb_each(p_payload)
 where key = any(array['id','customerName','customerPhone','serviceType','subType','pickupAddress','pickup','dropoffAddress','dropoff','description','distanceKm','etaMin','scheduleMode','scheduledAt','extraHelpers','basketValue','durationMin','cargoPhotoUrls','errandCategory']);
 result := result || q || jsonb_build_object('customerId',identity,'customerEmail',identity,'source','customer','status','pending','paymentMethod',case when coalesce(enabled,false) then coalesce(p_payload->>'paymentMethod','cash') else 'cash' end,'createdAt',floor(extract(epoch from now())*1000),'cancellationFeeCents',0);
 insert into public.marketplace_jobs(id,payload) values (result->>'id',result) returning payload into result;
 return result;
end $$;

create or replace function public.apply_customer_cancellation_fee() returns trigger
language plpgsql set search_path = '' as $$
declare cfg jsonb; amount numeric; service text; actor text;
begin
 actor := coalesce(public.auth_runner_id(),'');
 if old.payload->>'status' is distinct from new.payload->>'status' and new.payload->>'status'='cancelled' then
   amount := 0;
   if old.payload->>'status' in ('en_route','arrived') and actor <> '' and actor=public.job_owner_customer_email(old.payload) and not public.caller_is_admin() then
     select value::jsonb into cfg from public.app_config where key='marketplace_pricing';
     service := old.payload->>'serviceType';
     if service='truck' then amount := (cfg->'truckSizeBase'->>coalesce(old.payload->>'subType','small'))::numeric;
     else amount := (cfg->'cancellationPolicy'->>service)::numeric; end if;
     if amount is null or amount < 0 then raise exception 'not_allowed' using errcode='P0001'; end if;
   end if;
   new.payload := jsonb_set(new.payload,'{cancellationFeeCents}',to_jsonb(round(amount*100)::bigint));
 elsif new.payload->'cancellationFeeCents' is distinct from old.payload->'cancellationFeeCents' then
   new.payload := case when old.payload ? 'cancellationFeeCents' then jsonb_set(new.payload,'{cancellationFeeCents}',old.payload->'cancellationFeeCents') else new.payload - 'cancellationFeeCents' end;
 end if;
 return new;
end $$;
create trigger zz_apply_customer_cancellation_fee before update on public.marketplace_jobs for each row execute function public.apply_customer_cancellation_fee();
