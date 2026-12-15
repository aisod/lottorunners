-- Schedule on Supabase installations with Cron enabled. Lead can provision the same
-- two SQL calls externally if the target installation has no pg_cron extension.
do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule(
      'lottorunners-product-maintenance', '*/15 * * * *',
      'select public.generate_contract_rides(); select public.expire_package_entitlements();'
    );
  end if;
end;
$$;
