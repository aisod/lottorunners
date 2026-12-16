alter table public.billing_documents
  add column issuer_address text not null default '',
  add column issuer_contact text not null default '',
  add column currency text not null default 'NAD',
  add column total_cents bigint;

-- Existing documents retain their original issuer; calculate their stored total
-- from their already-issued lines without replacing historical details.
update public.billing_documents d set total_cents = (
  select coalesce(sum((line->>'amountCents')::bigint), 0)
  from jsonb_array_elements(d.lines) line
);
alter table public.billing_documents alter column total_cents set not null;

create function public.snapshot_billing_issuer() returns trigger
language plpgsql security definer set search_path = '' as $$
declare policy jsonb;
begin
  policy := public.get_effective_platform_policy()->'values';
  if policy is null or nullif(btrim(policy->>'issuerName'), '') is null then
    raise exception 'Billing issuer policy unavailable';
  end if;
  new.issuer := policy->>'issuerName';
  new.issuer_address := coalesce(policy->>'issuerAddress', '');
  new.issuer_contact := coalesce(policy->>'issuerContact', '');
  new.currency := 'NAD';
  select coalesce(sum((line->>'amountCents')::bigint), 0) into new.total_cents
    from jsonb_array_elements(new.lines) line;
  return new;
end;
$$;
revoke execute on function public.snapshot_billing_issuer() from public, anon, authenticated;
create trigger snapshot_billing_issuer before insert on public.billing_documents
  for each row execute function public.snapshot_billing_issuer();
