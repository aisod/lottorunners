create table public.billing_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('receipt', 'invoice')),
  reference text not null,
  issued_at timestamptz not null default clock_timestamp(),
  issuer text not null default 'Lotto Runners',
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 10000),
  unique (user_id, kind, reference)
);
alter table public.billing_documents enable row level security;
revoke all on public.billing_documents from public, anon, authenticated;
grant select on public.billing_documents to authenticated;
create policy own_billing_documents on public.billing_documents for select to authenticated
  using (user_id = auth.uid() and exists (select 1 from public.profiles where id = auth.uid()));

create function public.my_billing_periods() returns table(period text)
language sql stable security definer set search_path = '' as $$
  with account as (
    select lower(u.email) as email from auth.users u join public.profiles p on p.id = u.id
    where u.id = auth.uid() and 'business' = any(p.roles)
  )
  select to_char(p.verified_at at time zone 'Africa/Windhoek', 'YYYY-MM') as period
    from public.payments p join public.marketplace_jobs j on j.id = p.job_id, account a
    where p.customer_email = a.email
      and lower(trim(coalesce(j.payload->>'businessEmail', j.payload->>'businessId'))) = a.email
      and p.status = 'completed'
      and p.verified_at < date_trunc('month', now() at time zone 'Africa/Windhoek') at time zone 'Africa/Windhoek'
  union
  select d.reference from public.billing_documents d, account
    where d.user_id = auth.uid() and d.kind = 'invoice'
  order by 1 desc limit 60
$$;
revoke execute on function public.my_billing_periods() from public, anon;
grant execute on function public.my_billing_periods() to authenticated;

create function public.issue_billing_document(p_user uuid, p_kind text, p_ref text)
returns public.billing_documents language plpgsql security definer set search_path = '' as $$
declare
  v_doc public.billing_documents%rowtype;
  v_email text;
  v_lines jsonb;
  v_start date;
  v_end date;
begin
  select lower(email) into strict v_email from auth.users where id = p_user;
  select * into v_doc from public.billing_documents
    where user_id = p_user and kind = p_kind and reference = p_ref;
  if found then return v_doc; end if;

  if p_kind = 'receipt' then
    select jsonb_build_array(jsonb_build_object('label', 'Booking ' || left(p.job_id, 100),
      'amountCents', (p.amount_nad * 100)::bigint, 'date', p.verified_at))
    into v_lines from public.payments p where p.ref = p_ref and p.customer_email = v_email
      and p.status in ('completed','refunded') and p.verified_at is not null;
    if v_lines is null then
      select jsonb_build_array(jsonb_build_object('label', left(o.label, 160),
        'amountCents', (o.amount_nad * 100)::bigint, 'date', o.verified_at))
      into v_lines from public.product_orders o where o.id::text = p_ref and o.user_id = p_user
        and o.confirmed_at is not null and o.status in ('confirmed','refunded')
        and (o.kind = 'bus' or exists(select 1 from public.package_entitlements where id = o.id)
          or exists(select 1 from public.ride_contracts where id = o.id));
    end if;
  elsif p_kind = 'invoice' and p_ref ~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    if not exists(select 1 from public.profiles where id = p_user and 'business' = any(roles)) then return null; end if;
    v_start := (p_ref || '-01')::date;
    v_end := (v_start + interval '1 month')::date;
    if v_end > (now() at time zone 'Africa/Windhoek')::date then return null; end if;
    select jsonb_agg(jsonb_build_object('label', 'Booking ' || left(p.job_id, 100) || ' (' || p.payment_type || ')',
      'amountCents', (p.amount_nad * 100)::bigint, 'date', p.verified_at) order by p.verified_at, p.id)
    into v_lines from public.payments p join public.marketplace_jobs j on j.id = p.job_id
    where p.customer_email = v_email and lower(trim(coalesce(j.payload->>'businessEmail', j.payload->>'businessId'))) = v_email
      and p.verified_at >= v_start::timestamp at time zone 'Africa/Windhoek'
      and p.verified_at < v_end::timestamp at time zone 'Africa/Windhoek'
      and p.status = 'completed';
  end if;
  if v_lines is null then return null; end if;
  insert into public.billing_documents(user_id, kind, reference, lines)
  values (p_user, p_kind, p_ref, v_lines) on conflict do nothing;
  select * into strict v_doc from public.billing_documents where user_id = p_user and kind = p_kind and reference = p_ref;
  return v_doc;
end;
$$;
revoke execute on function public.issue_billing_document(uuid,text,text) from public, anon, authenticated;
grant execute on function public.issue_billing_document(uuid,text,text) to service_role;
