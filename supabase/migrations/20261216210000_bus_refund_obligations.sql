create table public.product_refund_obligations (
  order_id uuid primary key references public.product_orders(id),
  amount_nad numeric(12,2) not null check (amount_nad > 0),
  status text not null default 'pending' check (status in ('pending', 'recorded')),
  created_at timestamptz not null default clock_timestamp(),
  recorded_at timestamptz,
  recorded_by uuid
);
alter table public.product_refund_obligations enable row level security;
revoke all on public.product_refund_obligations from public, anon, authenticated;

-- Existing orders lack a checkout-time policy snapshot and require review.
create function public.snapshot_bus_cancellation_policy() returns trigger
language plpgsql security definer set search_path = '' as $$
declare cutoff integer;
begin
  if new.kind = 'bus' then
    cutoff := (public.get_effective_platform_policy()->'values'->>'busCancellationCutoffMinutes')::integer;
    if cutoff is null or cutoff not between 0 and 1440 then raise exception 'Bus cancellation policy unavailable'; end if;
    new.terms := new.terms || jsonb_build_object('cancellation_cutoff_minutes', cutoff);
  end if;
  return new;
end;
$$;
revoke execute on function public.snapshot_bus_cancellation_policy() from public, anon, authenticated;
create trigger snapshot_bus_cancellation_policy before insert on public.product_orders
  for each row execute function public.snapshot_bus_cancellation_policy();

create function public.cancel_bus_order(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_order public.product_orders%rowtype; v_departure public.bus_departures%rowtype; v_cutoff integer;
begin
  select * into v_order from public.product_orders where id = p_id and user_id = auth.uid() and kind = 'bus';
  if not found then raise exception 'Order unavailable' using errcode = '42501'; end if;
  -- Match settle_product_order: inventory first, then order.
  select * into strict v_departure from public.bus_departures where id = v_order.item_id::uuid for update;
  select * into strict v_order from public.product_orders where id = p_id for update;
  if v_order.user_id is distinct from auth.uid() or v_order.kind <> 'bus'
      or v_order.item_id <> v_departure.id::text then raise exception 'Order unavailable'; end if;
  if v_order.status in ('refund_review', 'refunded') and exists (
    select 1 from public.product_refund_obligations where order_id = p_id
  ) then return true; end if;
  if v_order.status <> 'confirmed' or v_order.verified_at is null or v_order.confirmed_at is null then
    raise exception 'Order unavailable';
  end if;
  v_cutoff := (v_order.terms->>'cancellation_cutoff_minutes')::integer;
  if v_cutoff is null then raise exception 'Cancellation requires review'; end if;
  if v_departure.departure_at <= clock_timestamp() + make_interval(mins => v_cutoff) then
    raise exception 'Cancellation deadline passed';
  end if;
  insert into public.product_refund_obligations(order_id, amount_nad)
    values (v_order.id, v_order.amount_nad) on conflict (order_id) do nothing;
  update public.product_orders set status = 'refund_review' where id = p_id;
  return true;
end;
$$;
revoke execute on function public.cancel_bus_order(uuid) from public, anon, authenticated;
grant execute on function public.cancel_bus_order(uuid) to authenticated;

create function public.enforce_bus_refund_obligation() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'bus' and new.status = 'refunded' and old.status <> 'refunded' then
    if not exists (select 1 from public.product_refund_obligations r
      where r.order_id = new.id and r.amount_nad = new.amount_nad and r.status = 'pending') then
      raise exception 'A matching pending refund obligation is required';
    end if;
    if old.status <> 'refund_review' or new.verified_at is null
      or current_setting('lr.confirmed_bus_refund', true) is distinct from new.id::text then
      raise exception 'Administrator confirmation is required';
    end if;
    update public.product_refund_obligations set status = 'recorded', recorded_at = clock_timestamp(),
      recorded_by = auth.uid() where order_id = new.id and status = 'pending';
  end if;
  return new;
end;
$$;
revoke execute on function public.enforce_bus_refund_obligation() from public, anon, authenticated;
create trigger enforce_bus_refund_obligation before update of status on public.product_orders
  for each row execute function public.enforce_bus_refund_obligation();

-- This records a refund only after an administrator confirms it occurred.
create function public.admin_record_confirmed_product_refund(p_id uuid, p_confirmed boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.caller_is_admin() or p_confirmed is distinct from true then
    raise exception 'Access denied' using errcode = '42501';
  end if;
  if exists (select 1 from public.product_orders o join public.product_refund_obligations r on r.order_id = o.id
    where o.id = p_id and o.kind = 'bus' and o.status = 'refunded' and r.status = 'recorded') then
    return true;
  end if;
  if not exists (
    select 1 from public.product_orders o join public.product_refund_obligations r on r.order_id = o.id
    where o.id = p_id and o.kind = 'bus' and o.status = 'refund_review' and r.status = 'pending'
      and o.verified_at is not null and r.amount_nad = o.amount_nad
  ) then
    raise exception 'Refund unavailable';
  end if;
  perform set_config('lr.confirmed_bus_refund', p_id::text, true);
  perform public.record_product_refund(p_id);
  update public.product_refund_obligations set status = 'recorded', recorded_at = coalesce(recorded_at, clock_timestamp()),
    recorded_by = coalesce(recorded_by, auth.uid()) where order_id = p_id and status = 'pending';
  return true;
end;
$$;
revoke execute on function public.admin_record_confirmed_product_refund(uuid, boolean) from public, anon, authenticated;
grant execute on function public.admin_record_confirmed_product_refund(uuid, boolean) to authenticated;

create or replace function public.admin_product_review()
returns table(id uuid, kind text, detail text, amount_nad numeric, requested_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  return query (
    select o.id, 'refund'::text, o.kind || ': ' || o.label, o.amount_nad, o.verified_at
      from public.product_orders o where o.status = 'refund_review'
    union all
    select d.id, 'account'::text, 'Open trips or financial activity'::text, null::numeric, d.requested_at
      from public.account_deletion_requests d where d.status = 'review'
  ) order by 5 limit 200;
end;
$$;
