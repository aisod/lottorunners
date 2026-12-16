-- Requires lead review and coordinated client rollout. Legacy GPS fixes cannot
-- be attributed to a job and must not block the first scoped upsert.
alter table public.runner_locations add column if not exists job_id text;
alter table public.runner_locations add column if not exists accuracy double precision;
alter table public.runner_locations add column if not exists recorded_at timestamptz;
delete from public.runner_locations where job_id is null;
create index runner_locations_job_idx on public.runner_locations (job_id);

create function public.can_access_job_location(p_job text, p_runner text, p_write boolean)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.auth_runner_id() <> '' and exists (
    select 1 from public.marketplace_jobs j
    where j.id = p_job
      and public.job_runner_email(j.payload) = lower(trim(p_runner))
      and j.payload->>'status' in ('accepted', 'en_route', 'arrived', 'in_progress')
      and case when p_write then public.auth_runner_id() = public.job_runner_email(j.payload)
        else public.auth_runner_id() in (
          public.job_runner_email(j.payload), public.booking_chat_customer(j.payload),
          lower(trim(coalesce(nullif(j.payload->>'businessEmail', ''), j.payload->>'businessId', '')))
        ) or public.caller_is_admin() end
  )
$$;
revoke all on function public.can_access_job_location(text, text, boolean) from public, anon;
grant execute on function public.can_access_job_location(text, text, boolean) to authenticated, service_role;

drop policy if exists runner_locations_read on public.runner_locations;
drop policy if exists runner_locations_insert on public.runner_locations;
drop policy if exists runner_locations_update on public.runner_locations;
create policy runner_locations_read on public.runner_locations for select to authenticated
  using (public.can_access_job_location(job_id, runner_id, false));
create policy runner_locations_insert on public.runner_locations for insert to authenticated
  with check (recorded_at is not null and (accuracy is null or accuracy >= 0) and public.can_access_job_location(job_id, runner_id, true));
create policy runner_locations_update on public.runner_locations for update to authenticated
  using (lower(runner_id) = public.auth_runner_id())
  with check (recorded_at is not null and (accuracy is null or accuracy >= 0) and public.can_access_job_location(job_id, runner_id, true));

-- Serialize publication with completion or reassignment of the same job.
create function public.lock_runner_location_job() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('role', true) = 'authenticated'
      and lower(trim(new.runner_id)) is distinct from public.auth_runner_id() then
    raise exception 'Location requires an active assigned job' using errcode = '23514';
  end if;
  new.runner_id := lower(trim(new.runner_id));
  perform 1 from public.marketplace_jobs j
  where j.id = new.job_id
    and public.job_runner_email(j.payload) = lower(trim(new.runner_id))
    and j.payload->>'status' in ('accepted', 'en_route', 'arrived', 'in_progress')
  for share;
  if not found then
    raise exception 'Location requires an active assigned job' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.lock_runner_location_job() from public, anon, authenticated;
create trigger lock_runner_location_job before insert or update on public.runner_locations
  for each row execute function public.lock_runner_location_job();

create function public.clear_finished_job_location() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    delete from public.runner_locations where job_id = old.id;
    return old;
  end if;
  if coalesce(new.payload->>'status', '') not in ('accepted', 'en_route', 'arrived', 'in_progress')
     or public.job_runner_email(old.payload) is distinct from public.job_runner_email(new.payload) then
    delete from public.runner_locations where job_id = new.id;
  end if;
  return new;
end $$;
revoke all on function public.clear_finished_job_location() from public, anon, authenticated;
create trigger clear_finished_job_location after update of payload or delete on public.marketplace_jobs
  for each row execute function public.clear_finished_job_location();
