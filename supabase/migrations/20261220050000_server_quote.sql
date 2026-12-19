insert into public.app_config(key,value) values ('marketplace_pricing', '{}') on conflict (key) do nothing;
update public.app_config set value = (jsonb_build_object(
 'ride', jsonb_build_object('baseFare',30,'perKm',12,'minimumFare',30),
 'delivery', jsonb_build_object('baseFare',20,'perKm',10,'minimumFare',20),
 'errand', jsonb_build_object('baseFare',25,'perKm',8,'minimumFare',25),
 'truck', jsonb_build_object('baseFare',120,'perKm',22,'minimumFare',120),
 'truckSizeBase', jsonb_build_object('small',250,'medium',850,'large',1950),
 'truckExtraHelperFee',80,
 'errandCategories', jsonb_build_object(
   'personal_shopper',jsonb_build_object('baseFare',60,'perKm',8,'minimumFare',80,'basketPercent',0.1,'basketCap',200),
   'delivery',jsonb_build_object('baseFare',30,'perKm',10,'minimumFare',45),
   'queue_sitting',jsonb_build_object('baseFare',50,'perKm',4,'minimumFare',70,'perHalfHour',25)),
 'cancellationPolicy', jsonb_build_object('pending',0,'accepted',0,'errand',25,'ride',30,'delivery',20,'truck','sizeBase','platformBps',3333,'runnerBps',6667)
) || value::jsonb)::text where key='marketplace_pricing';

create or replace function public.quote_marketplace_job(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
 c jsonb; rate jsonb; service text; category text; size text;
 lat1 double precision; lon1 double precision; lat2 double precision; lon2 double precision;
 straight double precision; dist numeric; base numeric; perkm numeric; fare numeric; minimum numeric;
begin
 if auth.uid() is null then raise exception 'not_allowed' using errcode='P0001'; end if;
 select value::jsonb into c from public.app_config where key='marketplace_pricing';
 service := p_payload->>'serviceType';
 if service not in ('ride','delivery','errand','truck') or service is null then raise exception 'not_allowed' using errcode='P0001'; end if;
 lat1 := (p_payload#>>'{pickup,lat}')::double precision; lon1 := (p_payload#>>'{pickup,lng}')::double precision;
 lat2 := (p_payload#>>'{dropoff,lat}')::double precision; lon2 := (p_payload#>>'{dropoff,lng}')::double precision;
 dist := (p_payload->>'distanceKm')::numeric;
 if lat1 is null or lon1 is null or lat2 is null or lon2 is null or dist is null or lat1 not between -90 and 90 or lat2 not between -90 and 90 or lon1 not between -180 and 180 or lon2 not between -180 and 180 then raise exception 'distance_out_of_range' using errcode='P0001'; end if;
 straight := 12742 * asin(sqrt(least(1.0, power(sin(radians(lat2-lat1)/2),2) + cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lon2-lon1)/2),2))));
 if straight < 0.001 then raise exception 'same_pickup_destination' using errcode='P0001'; end if;
 if dist < straight * 0.9 or dist > straight * 1.6 then raise exception 'distance_out_of_range' using errcode='P0001'; end if;
 rate := c->service;
 category := p_payload->>'errandCategory';
 if service='errand' and category is not null then
   rate := c->'errandCategories'->category;
   if rate is null then raise exception 'not_allowed' using errcode='P0001'; end if;
 end if;
 base := (rate->>'baseFare')::numeric; perkm := (rate->>'perKm')::numeric;
 if service='truck' then
   size := coalesce(p_payload->>'subType','small');
   base := (c->'truckSizeBase'->>size)::numeric;
 end if;
 minimum := coalesce((rate->>'minimumFare')::numeric,base);
 if base is null or perkm is null or minimum is null or base < 0 or perkm < 0 or minimum < 0 then raise exception 'not_allowed' using errcode='P0001'; end if;
 fare := base + perkm * dist;
 if service='truck' then fare := fare + coalesce((c->>'truckExtraHelperFee')::numeric,0) * greatest(0,coalesce((p_payload->>'extraHelpers')::integer,0)); end if;
 if category='personal_shopper' and service='errand' then fare := fare + least(coalesce((rate->>'basketCap')::numeric,0), greatest(0,coalesce((p_payload->>'basketValue')::numeric,0)) * coalesce((rate->>'basketPercent')::numeric,0)); end if;
 if category='queue_sitting' and service='errand' then fare := fare + greatest(1,ceil(greatest(0,coalesce((p_payload->>'durationMin')::numeric,30))/30)) * coalesce((rate->>'perHalfHour')::numeric,0); end if;
 fare := round(greatest(minimum,fare),2);
 return jsonb_build_object('estimatedFare',fare,'pricing',jsonb_build_object('baseFare',base,'perKm',perkm,'distanceKm',dist,'source','routes','computedAt',now()));
end $$;

create or replace function public.create_marketplace_job(p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q jsonb; result jsonb; identity text;
begin
 if auth.uid() is null then raise exception 'not_allowed' using errcode='P0001'; end if;
 identity := public.auth_runner_id();
 if identity is null or identity='' or public.job_owner_customer_email(p_payload) <> identity or coalesce(p_payload->>'source','customer') <> 'customer' or coalesce(p_payload->>'id','')='' or p_payload->>'status' is distinct from 'pending' or coalesce(p_payload->>'runnerId','')<>'' or p_payload ? 'rating' then raise exception 'not_allowed' using errcode='P0001'; end if;
 q := public.quote_marketplace_job(p_payload);
 if p_payload->>'estimatedFare' is null or abs((p_payload->>'estimatedFare')::numeric - (q->>'estimatedFare')::numeric) > 1 then raise exception 'fare_changed' using errcode='P0001'; end if;
 result := p_payload || q;
 insert into public.marketplace_jobs(id,payload) values (result->>'id',result);
 return result;
end $$;
revoke all on function public.quote_marketplace_job(jsonb) from public;
revoke all on function public.create_marketplace_job(jsonb) from public;
grant execute on function public.quote_marketplace_job(jsonb) to authenticated;
grant execute on function public.create_marketplace_job(jsonb) to authenticated;
drop policy if exists jobs_insert on public.marketplace_jobs;

create or replace function public.enforce_customer_rating() returns trigger language plpgsql set search_path='' as $$
begin
 if new.payload->'rating' is distinct from old.payload->'rating' then
   if auth.uid() is null or public.job_owner_customer_email(old.payload) <> public.auth_runner_id() or old.payload->>'status' <> 'completed' or old.payload ? 'rating' or jsonb_typeof(new.payload->'rating') <> 'number' or (new.payload->>'rating')::numeric not between 1 and 5 or trunc((new.payload->>'rating')::numeric) <> (new.payload->>'rating')::numeric then raise exception 'not_allowed' using errcode='P0001'; end if;
 end if;
 return new;
end $$;
create trigger enforce_customer_rating before update on public.marketplace_jobs for each row execute function public.enforce_customer_rating();
