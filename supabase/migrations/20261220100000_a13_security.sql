-- Lead review required.
create or replace function public.create_marketplace_job(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q jsonb; result jsonb; identity text; enabled boolean;
begin
 if auth.uid() is null then raise exception 'not_allowed' using errcode='P0001'; end if;
 identity := public.auth_runner_id();
 if identity is null or identity='' or public.job_owner_customer_email(p_payload) <> identity or coalesce(p_payload->>'source','customer') <> 'customer' or coalesce(p_payload->>'id','')='' then raise exception 'not_allowed' using errcode='P0001'; end if;
 if p_payload ? 'cargoPhotoUrls' and p_payload->'cargoPhotoUrls' <> 'null'::jsonb then
   if jsonb_typeof(p_payload->'cargoPhotoUrls') <> 'object' then raise exception 'not_allowed' using errcode='P0001'; end if;
   if exists (select 1 from jsonb_each(p_payload->'cargoPhotoUrls') photo
     where jsonb_typeof(photo.value) <> 'string' or photo.value #>> '{}' !~ ('^' || auth.uid()::text || '/[^/]+(/[^/]+)*$')
       or photo.value #>> '{}' ~ '(^|/)\.\.?(/|$)') then
     raise exception 'not_allowed' using errcode='P0001';
   end if;
 end if;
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
     service := old.payload->>'serviceType';
     begin
     select value::jsonb into cfg from public.app_config where key='marketplace_pricing';
     service := old.payload->>'serviceType';
     if service='truck' then amount := (cfg->'truckSizeBase'->>coalesce(old.payload->>'subType','small'))::numeric;
     else amount := (cfg->'cancellationPolicy'->>service)::numeric; end if;
     exception when others then amount := null; end;
     if amount is null or amount < 0 or amount > 100000000 then
       amount := case service when 'errand' then 25 when 'ride' then 30 when 'delivery' then 20 when 'truck' then case coalesce(old.payload->>'subType','small') when 'medium' then 850 when 'large' then 1950 else 250 end else 0 end;
     end if;
   end if;
   new.payload := jsonb_set(new.payload,'{cancellationFeeCents}',to_jsonb(round(amount*100)::bigint));
 elsif new.payload->'cancellationFeeCents' is distinct from old.payload->'cancellationFeeCents' then
   new.payload := case when old.payload ? 'cancellationFeeCents' then jsonb_set(new.payload,'{cancellationFeeCents}',old.payload->'cancellationFeeCents') else new.payload - 'cancellationFeeCents' end;
 end if;
 return new;
end $$;
create or replace function public.submit_business_batch(p_batch_key text, p_payload jsonb)
returns setof public.marketplace_jobs language plpgsql security definer set search_path='' as $$
declare business_email text := public.auth_runner_id(); candidate_id text := 'job-' || gen_random_uuid()::text;
 result jsonb; stops jsonb := '[]'::jsonb; stop jsonb; clean_stop jsonb; origin jsonb; destination jsonb; q jsonb; total numeric := 0; dist double precision; lat1 double precision; lat2 double precision; lon1 double precision; lon2 double precision;
begin
 if auth.uid() is null or coalesce(business_email,'')='' or not exists (select 1 from public.profiles where id=auth.uid() and 'business'=any(roles)) then raise exception 'Business account required' using errcode='42501'; end if;
 if p_batch_key is null or p_batch_key !~ '^[a-zA-Z0-9_-]{12,80}$' or jsonb_typeof(p_payload) is distinct from 'object' then raise exception 'Invalid business batch'; end if;
 if exists (select 1 from public.marketplace_jobs j where j.payload->>'source'='business' and lower(btrim(j.payload->>'businessEmail'))=business_email and j.payload->>'clientBatchKey'=p_batch_key) then
 return query select j.* from public.marketplace_jobs j where j.payload->>'source'='business' and lower(btrim(j.payload->>'businessEmail'))=business_email and j.payload->>'clientBatchKey'=p_batch_key; return; end if;
 if jsonb_typeof(p_payload->'batchStops') is distinct from 'array' or jsonb_array_length(p_payload->'batchStops') not between 1 and 500 then raise exception 'Invalid business batch'; end if;
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into result from jsonb_each(p_payload) where key=any(array['customerName','customerPhone','businessName','batchName','serviceType','subType','pickupAddress','pickup','description','etaMin','scheduleMode','scheduledAt','extraHelpers','basketValue','durationMin','errandCategory']);
 origin := p_payload->'pickup';
 for stop in select value from jsonb_array_elements(p_payload->'batchStops') loop
  destination := stop->'coord';
  lat1 := (origin->>'lat')::double precision; lon1 := (origin->>'lng')::double precision; lat2 := (destination->>'lat')::double precision; lon2 := (destination->>'lng')::double precision;
  if lat1 is null or lat2 is null or lon1 is null or lon2 is null then raise exception 'distance_out_of_range' using errcode='P0001'; end if;
  dist := 12742 * asin(sqrt(least(1.0,power(sin(radians(lat2-lat1)/2),2)+cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lon2-lon1)/2),2))));
  q := public.quote_marketplace_job(result || jsonb_build_object('pickup',origin,'dropoff',destination,'distanceKm',dist));
  select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into clean_stop from jsonb_each(stop) where key=any(array['address','coord','notes']);
  stops := stops || jsonb_build_array(clean_stop || q); total := total + (q->>'estimatedFare')::numeric; origin := destination;
 end loop;
 result := result || jsonb_build_object('id',candidate_id,'source','business','status','pending','clientBatchKey',p_batch_key,'customerId',business_email,'customerEmail',business_email,'businessId',business_email,'businessEmail',business_email,'paymentMethod','cash','currentStopIndex',0,'batchStops',stops,'dropoff',stops->0->'coord','dropoffAddress',stops->0->'address','estimatedFare',total,'pricing',jsonb_build_object('source','server','legs',jsonb_array_length(stops)));
 insert into public.marketplace_jobs(id,payload) values(candidate_id,result) on conflict (lower(btrim(payload->>'businessEmail')), (payload->>'clientBatchKey')) where payload->>'source'='business' and payload ? 'clientBatchKey' do nothing;
 return query select j.* from public.marketplace_jobs j where j.payload->>'source'='business' and lower(btrim(j.payload->>'businessEmail'))=business_email and j.payload->>'clientBatchKey'=p_batch_key;
end $$;

revoke all on function public.release_marketplace_job(text,text) from anon;
revoke all on function public.admin_reassign_job(text,text) from anon;
revoke all on function public.quote_marketplace_job(jsonb) from anon;
revoke all on function public.create_marketplace_job(jsonb) from anon;
