-- Lead review required. Legacy batches have no client key and keep their IDs.
create unique index marketplace_jobs_business_batch_key
  on public.marketplace_jobs (lower(btrim(payload->>'businessEmail')), (payload->>'clientBatchKey'))
  where payload->>'source' = 'business' and payload ? 'clientBatchKey';

create function public.protect_business_batch_key() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.payload->>'source' = 'business' and old.payload ? 'clientBatchKey'
    and (new.payload->>'source', new.payload->>'businessEmail', new.payload->>'clientBatchKey')
      is distinct from (old.payload->>'source', old.payload->>'businessEmail', old.payload->>'clientBatchKey')
  then raise exception 'Business batch identity is fixed'; end if;
  return new;
end;
$$;
revoke all on function public.protect_business_batch_key() from public, anon, authenticated;
create trigger protect_business_batch_key before update of payload on public.marketplace_jobs
  for each row execute function public.protect_business_batch_key();

create function public.submit_business_batch(p_batch_key text, p_payload jsonb)
returns setof public.marketplace_jobs language plpgsql set search_path = '' as $$
declare
  business_email text := public.auth_runner_id();
  candidate_id text := 'job-' || gen_random_uuid()::text;
begin
  if coalesce(business_email, '') = '' or not exists (
    select 1 from public.profiles where id = auth.uid() and 'business' = any(roles)
  ) then
    raise exception 'Business account required' using errcode = '42501';
  end if;
  if p_batch_key is null or p_batch_key !~ '^[a-zA-Z0-9_-]{12,80}$'
    or jsonb_typeof(p_payload) is distinct from 'object'
    or jsonb_typeof(p_payload->'batchStops') is distinct from 'array'
  then raise exception 'Invalid business batch'; end if;
  if jsonb_array_length(p_payload->'batchStops') not between 1 and 500
  then raise exception 'A batch requires between 1 and 500 stops'; end if;

  insert into public.marketplace_jobs (id, payload) values (candidate_id,
    (p_payload - array['runnerId','runnerEmail','runnerName','runnerPhone']) || jsonb_build_object(
      'id', candidate_id, 'source', 'business', 'status', 'pending', 'clientBatchKey', p_batch_key,
      'customerId', business_email, 'customerEmail', business_email,
      'businessId', business_email, 'businessEmail', business_email, 'paymentMethod', 'cash',
      'currentStopIndex', 0
    ))
  on conflict (lower(btrim(payload->>'businessEmail')), (payload->>'clientBatchKey'))
    where payload->>'source' = 'business' and payload ? 'clientBatchKey' do nothing;

  return query select j.* from public.marketplace_jobs j
    where j.payload->>'source' = 'business' and j.payload ? 'clientBatchKey'
      and lower(btrim(j.payload->>'businessEmail')) = business_email
      and j.payload->>'clientBatchKey' = p_batch_key;
end;
$$;
revoke all on function public.submit_business_batch(text,jsonb) from public, anon, authenticated;
grant execute on function public.submit_business_batch(text,jsonb) to authenticated;
