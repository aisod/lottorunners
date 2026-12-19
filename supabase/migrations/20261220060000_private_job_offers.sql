-- Lead review required. Offer fields are explicitly allowlisted; no address text is exposed.
drop policy if exists "jobs_read" on public.marketplace_jobs;
create policy "jobs_read" on public.marketplace_jobs for select to authenticated using (
  public.caller_is_admin()
  or public.job_owner_customer_email(payload) = public.auth_runner_id()
  or public.job_owner_business_email(payload) = public.auth_runner_id()
  or (public.job_runner_email(payload) <> '' and public.job_runner_email(payload) = public.auth_runner_id())
);

create or replace function public.fetch_marketplace_jobs_feed()
returns table(id text, payload jsonb, updated_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.expire_stale_marketplace_jobs();
  return query select j.id, j.payload, j.updated_at from public.marketplace_jobs j
  where public.caller_is_admin()
    or public.job_owner_customer_email(j.payload) = public.auth_runner_id()
    or public.job_owner_business_email(j.payload) = public.auth_runner_id()
    or (public.job_runner_email(j.payload) <> '' and public.job_runner_email(j.payload) = public.auth_runner_id())
  order by j.updated_at desc;
end $$;

create or replace function public.pending_job_offers()
returns table(id text, service_type text, area text, distance_to_pickup_km numeric, estimated_pay numeric, scheduled_at numeric)
language sql security definer set search_path = '' as $$
  select j.id,
    case when j.payload->>'serviceType' in ('errand','ride','delivery','truck') then j.payload->>'serviceType' end,
    null::text, null::numeric,
    case when jsonb_typeof(j.payload->'estimatedFare') = 'number' then round((j.payload->>'estimatedFare')::numeric * public.runner_payout_share(), 2) end,
    case when jsonb_typeof(j.payload->'scheduledAt') = 'number' then (j.payload->>'scheduledAt')::numeric end
  from public.marketplace_jobs j
  where public.caller_is_approved_runner() and public.job_is_open_pending(j.payload)
  order by j.updated_at desc;
$$;
revoke all on function public.pending_job_offers() from public, anon;
grant execute on function public.pending_job_offers() to authenticated;

