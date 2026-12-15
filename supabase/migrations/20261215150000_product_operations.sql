create function public.admin_product_review()
returns table(id uuid, kind text, detail text, amount_nad numeric, requested_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  return query (
    select o.id, 'refund'::text, o.label, o.amount_nad, o.verified_at
    from public.product_orders o where o.status = 'refund_review'
    union all
    select d.id, 'account'::text, 'Open trips or financial activity'::text, null::numeric, d.requested_at
    from public.account_deletion_requests d where d.status = 'review'
  ) order by 5 limit 200;
end;
$$;

revoke execute on function public.admin_product_review() from public, anon;
grant execute on function public.admin_product_review() to authenticated;
