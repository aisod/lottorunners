-- Pricing is needed by signed-in customers; other configuration remains restricted.
create policy "authenticated_read_marketplace_pricing"
  on public.app_config
  for select
  to authenticated
  using (key = 'marketplace_pricing');
