create table public.product_scheduler_heartbeat (
  singleton boolean primary key default true check (singleton),
  last_started_at timestamptz,
  last_success_at timestamptz,
  last_failed_at timestamptz
);
insert into public.product_scheduler_heartbeat(singleton) values (true);
alter table public.product_scheduler_heartbeat enable row level security;
revoke all on public.product_scheduler_heartbeat from public, anon, authenticated;

create function public.run_product_maintenance() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.product_scheduler_heartbeat set last_started_at = clock_timestamp() where singleton;
  begin
    perform public.generate_contract_rides();
    perform public.expire_package_entitlements();
  exception when others then
    update public.product_scheduler_heartbeat set last_failed_at = clock_timestamp() where singleton;
    return false;
  end;
  update public.product_scheduler_heartbeat set last_success_at = clock_timestamp() where singleton;
  return true;
end;
$$;
revoke execute on function public.run_product_maintenance() from public, anon, authenticated;
grant execute on function public.run_product_maintenance() to service_role;

create function public.admin_product_scheduler_health()
returns table(status text, last_success_at timestamptz, last_failed_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare configured boolean := false; heartbeat public.product_scheduler_heartbeat%rowtype;
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  select * into strict heartbeat from public.product_scheduler_heartbeat where singleton;
  if to_regprocedure('cron.schedule(text,text,text)') is not null and to_regclass('cron.job') is not null then
    execute 'select exists(select 1 from cron.job where jobname = $1 and active and command = $2 and schedule = $3 and database = current_database())'
      into configured using 'lottorunners-product-maintenance', 'select public.run_product_maintenance();', '*/15 * * * *';
  end if;
  return query select case
    when not configured then 'missing'
    when heartbeat.last_started_at is not null and heartbeat.last_started_at < now() - interval '45 minutes' then 'stale'
    when heartbeat.last_failed_at is not null and (heartbeat.last_success_at is null or heartbeat.last_failed_at > heartbeat.last_success_at) then 'failed'
    when heartbeat.last_success_at is null then 'waiting'
    when heartbeat.last_success_at < now() - interval '45 minutes' then 'stale'
    else 'healthy' end, heartbeat.last_success_at, heartbeat.last_failed_at;
end;
$$;
revoke execute on function public.admin_product_scheduler_health() from public, anon, authenticated;
grant execute on function public.admin_product_scheduler_health() to authenticated;

-- Reuse the named job when pg_cron is installed; no scheduler is assumed on
-- systems where the extension is absent.
-- Rollback must restore the prior named job command before removing the wrapper:
-- select public.generate_contract_rides(); select public.expire_package_entitlements();
do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('lottorunners-product-maintenance', '*/15 * * * *',
      'select public.run_product_maintenance();');
  end if;
end;
$$;
