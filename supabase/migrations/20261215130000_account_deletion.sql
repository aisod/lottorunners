create table public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  status text not null default 'requested'
    check (status in ('requested', 'review', 'processing', 'completed')),
  step integer not null default 0 check (step between 0 and 3),
  attempts integer not null default 0,
  claim_id uuid,
  claim_until timestamptz,
  policy_version text,
  requested_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz
);
alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from public, anon, authenticated;
grant select (id, user_id, status, requested_at) on public.account_deletion_requests to authenticated;
create policy own_deletion_request on public.account_deletion_requests for select to authenticated
using (user_id = auth.uid() and exists(select 1 from public.profiles where id = auth.uid()));

create function public.account_deletion_has_open_activity(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with account as (select lower(email) as email from auth.users where id = p_user)
  select exists (
    select 1 from public.marketplace_jobs j, account a
    where j.payload->>'status' not in ('completed','cancelled')
      and a.email in (public.booking_chat_customer(j.payload), public.job_runner_email(j.payload),
        lower(trim(j.payload->>'businessEmail')), lower(trim(j.payload->>'businessId')))
  ) or exists (
    select 1 from public.payments p, account a
    where p.customer_email = a.email and p.status in ('pending','processing')
  ) or exists (
    select 1 from public.withdrawal_requests w, account a
    where w.runner_email = a.email and w.status in ('requested','approved')
  ) or exists (
    select 1 from account a where public.runner_balance_unchecked(a.email) > 0
  ) or exists (
    select 1 from public.product_orders o where o.user_id = p_user
    and (o.status in ('pending', 'refund_review') or (o.status = 'confirmed' and o.kind = 'bus'
      and (o.terms->>'departure_at')::timestamptz > now()))
  ) or exists (
    select 1 from public.ride_contracts c where c.user_id = p_user and c.status <> 'cancelled'
      and c.ends_before > (now() at time zone 'Africa/Windhoek')::date
  ) or exists (
    select 1 from public.package_entitlements e where e.user_id = p_user and e.refunded_at is null
      and e.expires_at > now() and public.package_units(e.id) > 0
  )
$$;

create function public.request_account_deletion(p_confirm boolean)
returns table(id uuid, status text, requested_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if p_confirm is distinct from true or not exists (select 1 from auth.users where auth.users.id = v_user) then
    raise exception 'Sign in and confirm account deletion' using errcode = '42501';
  end if;
  insert into public.account_deletion_requests(user_id, status)
  values (v_user, case when public.account_deletion_has_open_activity(v_user) then 'review' else 'requested' end)
  on conflict (user_id) do nothing;
  return query select d.id, d.status, d.requested_at from public.account_deletion_requests d where d.user_id = v_user;
end;
$$;

-- The approved policy adapter is responsible for account freeze, data cleanup and
-- Auth removal in that order. It reconciles a completed step before retrying it.
create function public.claim_account_deletion(p_policy_version text)
returns table(id uuid, user_id uuid, claim_id uuid, step integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_request public.account_deletion_requests%rowtype;
begin
  if nullif(trim(p_policy_version), '') is null then raise exception 'Retention policy required'; end if;
  select d.* into v_request from public.account_deletion_requests d
    where d.status in ('requested', 'processing') and d.user_id is not null
      and (d.claim_until is null or d.claim_until <= clock_timestamp())
      and (d.policy_version is null or d.policy_version = p_policy_version)
    order by d.requested_at for update skip locked limit 1;
  if not found then return; end if;
  if public.account_deletion_has_open_activity(v_request.user_id) then
    update public.account_deletion_requests d set status = 'review', claim_id = null, claim_until = null
      where d.id = v_request.id;
    return;
  end if;
  return query update public.account_deletion_requests d set status = 'processing',
    attempts = d.attempts + 1, claim_id = gen_random_uuid(),
    claim_until = clock_timestamp() + interval '10 minutes', policy_version = p_policy_version
    where d.id = v_request.id returning d.id, d.user_id, d.claim_id, d.step;
end;
$$;

create function public.advance_account_deletion(p_id uuid, p_claim uuid, p_step integer) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_step = 2 and exists (
    select 1 from public.account_deletion_requests d join auth.users u on u.id = d.user_id
    where d.id = p_id
  ) then raise exception 'Auth account still exists'; end if;
  update public.account_deletion_requests d
    set step = p_step + 1, claim_id = null, claim_until = null,
      status = case when p_step = 2 then 'completed' else 'processing' end,
      completed_at = case when p_step = 2 then clock_timestamp() end,
      user_id = case when p_step = 2 then null else d.user_id end
    where d.id = p_id and d.claim_id = p_claim and d.claim_until > clock_timestamp()
      and d.status = 'processing' and d.step = p_step and p_step between 0 and 2;
  return found;
end;
$$;

create function public.review_account_deletion(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  update public.account_deletion_requests d set status = 'requested' where d.id = p_id and d.status = 'review'
    and not public.account_deletion_has_open_activity(d.user_id);
  return found;
end;
$$;

revoke execute on function public.account_deletion_has_open_activity(uuid), public.request_account_deletion(boolean),
  public.claim_account_deletion(text), public.advance_account_deletion(uuid,uuid,integer),
  public.review_account_deletion(uuid) from public, anon, authenticated;
grant execute on function public.request_account_deletion(boolean), public.review_account_deletion(uuid) to authenticated;
grant execute on function public.claim_account_deletion(text),
  public.advance_account_deletion(uuid,uuid,integer) to service_role;
