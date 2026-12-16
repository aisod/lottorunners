-- Existing requests have no trustworthy request-time retention snapshot. They
-- remain unclaimable until an authorised operator supplies one after review.
alter table public.account_deletion_requests
  add column case_id uuid not null default gen_random_uuid() unique,
  add column policy_snapshot jsonb,
  add column operational_retention_days integer,
  add column financial_retention_days integer,
  add column closed_at timestamptz,
  add column operational_expires_at timestamptz,
  add column financial_expires_at timestamptz,
  add column last_error text;

alter table public.account_deletion_requests drop constraint account_deletion_requests_status_check;
alter table public.account_deletion_requests add constraint account_deletion_requests_status_check
  check (status in ('requested', 'review', 'processing', 'completed',
    'resolving_obligations', 'freezing', 'cleanup_running',
    'account_removed_retention_pending', 'complete', 'retry_needed'));

create function public.snapshot_deletion_policy() returns trigger
language plpgsql security definer set search_path = '' as $$
declare snapshot jsonb;
begin
  snapshot := public.get_effective_platform_policy();
  if snapshot is null or snapshot->'values'->>'operationalRetentionDays' is null
      or snapshot->'values'->>'financialRetentionDays' is null then
    raise exception 'Retention policy unavailable';
  end if;
  new.policy_snapshot := snapshot;
  new.operational_retention_days := (snapshot->'values'->>'operationalRetentionDays')::integer;
  new.financial_retention_days := (snapshot->'values'->>'financialRetentionDays')::integer;
  return new;
end;
$$;
create trigger capture_deletion_policy before insert on public.account_deletion_requests
  for each row execute function public.snapshot_deletion_policy();
revoke all on function public.snapshot_deletion_policy() from public, anon, authenticated;

create or replace function public.claim_account_deletion(p_policy_version text)
returns table(id uuid, user_id uuid, claim_id uuid, step integer)
language plpgsql security definer set search_path = '' as $$
declare v_request public.account_deletion_requests%rowtype;
begin
  if nullif(trim(p_policy_version), '') is null then raise exception 'Retention policy required'; end if;
  select d.* into v_request from public.account_deletion_requests d
    where d.status in ('requested', 'processing', 'freezing', 'cleanup_running', 'retry_needed')
      and d.user_id is not null and d.policy_snapshot is not null
      and (d.claim_until is null or d.claim_until <= clock_timestamp())
      and (d.policy_version is null or d.policy_version = p_policy_version)
    order by d.requested_at for update skip locked limit 1;
  if not found then return; end if;
  -- Never wait for an account lock while holding the request row: callers may
  -- already hold inventory or job locks. Contention is retried by the worker.
  if not pg_try_advisory_xact_lock(hashtextextended('account-deletion:' || v_request.user_id::text, 0)) then return; end if;
  if public.account_deletion_has_open_activity(v_request.user_id) then
    update public.account_deletion_requests d set status = 'review', claim_id = null, claim_until = null
      where d.id = v_request.id;
    return;
  end if;
  return query update public.account_deletion_requests d
    set status = case when d.step = 0 then 'freezing' else 'cleanup_running' end,
      attempts = d.attempts + 1, claim_id = gen_random_uuid(),
      claim_until = clock_timestamp() + interval '10 minutes', policy_version = p_policy_version,
      last_error = null
    where d.id = v_request.id returning d.id, d.user_id, d.claim_id, d.step;
end;
$$;

create or replace function public.advance_account_deletion(p_id uuid, p_claim uuid, p_step integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare closed timestamptz := clock_timestamp();
begin
  if p_step = 2 and exists (
    select 1 from public.account_deletion_requests d join auth.users u on u.id = d.user_id
    where d.id = p_id
  ) then raise exception 'Auth account still exists'; end if;
  update public.account_deletion_requests d
    set step = p_step + 1, claim_id = null, claim_until = null,
      status = case when p_step = 2 then 'account_removed_retention_pending' else 'cleanup_running' end,
      closed_at = case when p_step = 2 then closed else d.closed_at end,
      operational_expires_at = case when p_step = 2 then closed + make_interval(days => d.operational_retention_days) else d.operational_expires_at end,
      financial_expires_at = case when p_step = 2 then closed + make_interval(days => d.financial_retention_days) else d.financial_expires_at end,
      user_id = case when p_step = 2 then null else d.user_id end
    where d.id = p_id and d.claim_id = p_claim and d.claim_until > clock_timestamp()
      and d.status in ('freezing', 'cleanup_running') and d.step = p_step and p_step between 0 and 2;
  return found;
end;
$$;

create function public.fail_account_deletion(p_id uuid, p_claim uuid, p_error text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.account_deletion_requests d set status = 'retry_needed',
    claim_id = null, claim_until = null, last_error = left(p_error, 500)
    where d.id = p_id and d.claim_id = p_claim and d.claim_until > clock_timestamp()
      and d.status in ('freezing', 'cleanup_running');
  return found;
end;
$$;
revoke execute on function public.fail_account_deletion(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.fail_account_deletion(uuid, uuid, text) to service_role;
