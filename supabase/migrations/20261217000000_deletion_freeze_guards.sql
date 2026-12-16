-- Preliminary guards. This does not authorise real account removal:
-- concurrency, quote/payment paths and retention still need isolated testing.
create function public.account_is_frozen(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.account_deletion_requests d where d.user_id = p_user
    and d.status in ('processing', 'freezing', 'cleanup_running', 'retry_needed'))
$$;
revoke execute on function public.account_is_frozen(uuid) from public, anon, authenticated;
grant execute on function public.account_is_frozen(uuid) to service_role;

create function public.guard_frozen_product_order() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not pg_try_advisory_xact_lock(hashtextextended('account-deletion:' || new.user_id::text, 0)) then
    raise exception 'Account is temporarily unavailable. Try again';
  end if;
  if public.account_is_frozen(new.user_id) then raise exception 'Account is frozen'; end if;
  return new;
end;
$$;
revoke execute on function public.guard_frozen_product_order() from public, anon, authenticated;
create trigger guard_frozen_product_order before insert on public.product_orders
  for each row execute function public.guard_frozen_product_order();

create function public.guard_frozen_marketplace_booking() returns trigger
language plpgsql security definer set search_path = '' as $$
declare participant uuid;
begin
  for participant in select u.id from auth.users u where lower(u.email) in (
    public.booking_chat_customer(new.payload), public.job_runner_email(new.payload),
    lower(trim(coalesce(new.payload->>'businessEmail', new.payload->>'businessId', '')))
  ) order by u.id loop
    if not pg_try_advisory_xact_lock(hashtextextended('account-deletion:' || participant::text, 0)) then
      raise exception 'Account is temporarily unavailable. Try again';
    end if;
    if public.account_is_frozen(participant) then raise exception 'Account is frozen'; end if;
  end loop;
  return new;
end;
$$;
revoke execute on function public.guard_frozen_marketplace_booking() from public, anon, authenticated;
create trigger guard_frozen_marketplace_booking before insert on public.marketplace_jobs
  for each row execute function public.guard_frozen_marketplace_booking();
create trigger guard_frozen_marketplace_reassignment before update of payload on public.marketplace_jobs
  for each row when (
    public.booking_chat_customer(old.payload) is distinct from public.booking_chat_customer(new.payload)
    or public.job_runner_email(old.payload) is distinct from public.job_runner_email(new.payload)
    or lower(trim(coalesce(old.payload->>'businessEmail', old.payload->>'businessId', ''))) is distinct from
       lower(trim(coalesce(new.payload->>'businessEmail', new.payload->>'businessId', '')))
  ) execute function public.guard_frozen_marketplace_booking();
