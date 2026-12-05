-- Restrict who may edit marketplace_jobs.
--
-- Problem: caller_can_modify_job() (20260525142922) re-added a clause that let ANY signed-in
-- user update any unassigned pending job (USING and WITH CHECK). Runners already claim jobs
-- through the SECURITY DEFINER RPC accept_marketplace_job, so they do not need that right.
--
-- Rules after this migration:
--   * Pending, unassigned job: only the owner (customer, or business for business jobs) and
--     admins may edit or cancel it. Runners can only accept it through accept_marketplace_job.
--   * Assigned job: owner, assigned runner and admin keep update rights (unchanged).
--   * Only the assigned runner (or an admin) can move a job to 'completed'.
--   * Only an admin (or accept_marketplace_job / admin_assign_marketplace_job) can set or change
--     the runner on a job. New jobs created straight from the client must start unassigned and
--     must not be 'completed'.

-- 1. Row access: same as before, minus the "open pending job" clause.
create or replace function public.caller_can_modify_job(p_payload jsonb)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.caller_is_admin()
    or lower(coalesce(p_payload->>'customerId', '')) = public.auth_runner_id()
    or lower(coalesce(p_payload->>'customerEmail', '')) = public.auth_runner_id()
    or lower(coalesce(p_payload->>'runnerId', '')) = public.auth_runner_id()
    or lower(coalesce(p_payload->>'runnerEmail', '')) = public.auth_runner_id()
    or lower(coalesce(p_payload->>'businessId', '')) = public.auth_runner_id()
    or lower(coalesce(p_payload->>'businessEmail', '')) = public.auth_runner_id();
$$;

revoke all on function public.caller_can_modify_job(jsonb) from public;
grant execute on function public.caller_can_modify_job(jsonb) to authenticated;

drop policy if exists "jobs_update" on public.marketplace_jobs;
create policy "jobs_update"
  on public.marketplace_jobs
  for update
  to authenticated
  using (public.caller_can_modify_job(payload))
  with check (public.caller_can_modify_job(payload));

-- 2. Field rules that a row policy cannot express (it only sees the new row, not the change).
--
-- The trigger is SECURITY INVOKER on purpose, so current_user is the role running the statement:
--   * direct API writes (PostgREST) run as 'authenticated' / 'anon'  -> rules are enforced;
--   * SECURITY DEFINER RPCs (accept_marketplace_job, admin_assign_marketplace_job) run as the
--     function owner, and service_role is trusted                      -> rules are skipped.
-- A client cannot change current_user, so it cannot opt out, and the RPCs need no changes.
create or replace function public.enforce_marketplace_job_rules()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_new_id text;
  v_new_email text;
  v_old_id text;
  v_old_email text;
  v_caller text;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if public.caller_is_admin() then
    return new;
  end if;

  -- Runner identity, whichever of runnerId / runnerEmail is filled in (the client mirrors one
  -- into the other), trimmed and lower-cased like auth_runner_id().
  v_new_id := coalesce(
    nullif(lower(btrim(new.payload ->> 'runnerId')), ''),
    nullif(lower(btrim(new.payload ->> 'runnerEmail')), ''),
    ''
  );
  v_new_email := coalesce(
    nullif(lower(btrim(new.payload ->> 'runnerEmail')), ''),
    nullif(lower(btrim(new.payload ->> 'runnerId')), ''),
    ''
  );

  if tg_op = 'INSERT' then
    if v_new_id <> '' or v_new_email <> '' then
      raise exception 'A new job cannot be created with a runner assigned'
        using errcode = 'insufficient_privilege';
    end if;
    if (new.payload ->> 'status') = 'completed' then
      raise exception 'A new job cannot be created as completed'
        using errcode = 'insufficient_privilege';
    end if;
    return new;
  end if;

  v_old_id := coalesce(
    nullif(lower(btrim(old.payload ->> 'runnerId')), ''),
    nullif(lower(btrim(old.payload ->> 'runnerEmail')), ''),
    ''
  );
  v_old_email := coalesce(
    nullif(lower(btrim(old.payload ->> 'runnerEmail')), ''),
    nullif(lower(btrim(old.payload ->> 'runnerId')), ''),
    ''
  );

  -- Assigning, swapping or releasing a runner is reserved for admins and the accept RPCs.
  if v_new_id is distinct from v_old_id or v_new_email is distinct from v_old_email then
    raise exception 'Only an admin or the accept-job flow can change the runner on a job'
      using errcode = 'insufficient_privilege';
  end if;

  -- Only the assigned runner may move a job to completed (re-saving a completed job is fine,
  -- so the customer can still add a rating afterwards).
  if (new.payload ->> 'status') = 'completed'
     and (old.payload ->> 'status') is distinct from 'completed' then
    v_caller := public.auth_runner_id();
    if v_caller is null or v_caller = '' or v_old_id = '' or v_caller is distinct from v_old_id then
      raise exception 'Only the assigned runner or an admin can complete a job'
        using errcode = 'insufficient_privilege';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists marketplace_jobs_enforce_rules on public.marketplace_jobs;
create trigger marketplace_jobs_enforce_rules
  before insert or update of payload on public.marketplace_jobs
  for each row
  execute function public.enforce_marketplace_job_rules();
