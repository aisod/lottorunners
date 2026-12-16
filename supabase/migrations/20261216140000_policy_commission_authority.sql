-- The published business rules are the only authority for the company commission.
-- admin_upsert_app_config still stores prices, but it can no longer set a different commission.

create or replace function public.admin_upsert_app_config(p_key text, p_value text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  incoming jsonb;
  policy_percent numeric;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  perform public.ensure_bootstrap_admin();

  if not public.caller_is_admin() then
    raise exception 'Admin role required';
  end if;

  if p_key is null or trim(p_key) = '' then
    raise exception 'Config key required';
  end if;

  if trim(p_key) = 'marketplace_pricing' then
    begin
      incoming := coalesce(p_value, '')::jsonb;
    exception when others then
      raise exception 'Pricing configuration must be valid JSON' using errcode = '22023';
    end;
    if jsonb_typeof(incoming) is distinct from 'object' then
      raise exception 'Pricing configuration must be an object' using errcode = '22023';
    end if;
    if incoming ? 'platformFeePercent' then
      select ((policy -> 'values' ->> 'commissionBps')::numeric / 100)
        into policy_percent
        from (select public.get_effective_platform_policy() as policy) current_policy;
      if jsonb_typeof(incoming -> 'platformFeePercent') is distinct from 'number'
         or (incoming ->> 'platformFeePercent')::numeric is distinct from policy_percent then
        raise exception 'The commission is set under Business rules in Settings'
          using errcode = '42501';
      end if;
    end if;
  end if;

  insert into public.app_config (key, value)
  values (trim(p_key), coalesce(p_value, ''))
  on conflict (key) do update set value = excluded.value;
end;
$$;

revoke all on function public.admin_upsert_app_config(text, text) from public;
grant execute on function public.admin_upsert_app_config(text, text) to authenticated;
