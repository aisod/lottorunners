-- Versioned business rules. Only the database operator can grant policy membership.
create schema platform_policy_internal;
revoke all on schema platform_policy_internal from public, anon, authenticated, service_role;

create table platform_policy_internal.managers (
  user_id uuid primary key,
  revoked_at timestamptz
);

create table platform_policy_internal.registry (
  key text primary key,
  group_name text not null,
  label text not null,
  value_type text not null check (value_type in ('integer', 'boolean', 'text')),
  default_value jsonb not null,
  minimum numeric,
  maximum numeric,
  unit text,
  snapshot_at text not null
);

insert into platform_policy_internal.registry values
  ('commissionBps', 'money', 'Company commission', 'integer', '3333', 0, 10000, 'basis points', 'quote'),
  ('fullPaymentEnabled', 'money', 'Full payment enabled', 'boolean', 'true', null, null, null, 'quote'),
  ('splitPaymentEnabled', 'money', 'Split payment enabled', 'boolean', 'true', null, null, null, 'quote'),
  ('firstPaymentBps', 'money', 'First instalment', 'integer', '5000', 1, 9999, 'basis points', 'quote'),
  ('cancellationFeeCents', 'booking', 'Fee for cancellation before work starts', 'integer', '0', 0, 2147483647, 'cents', 'quote'),
  ('quoteMinutes', 'booking', 'Quote lifetime', 'integer', '5', 1, 30, 'minutes', 'quote'),
  ('busHoldMinutes', 'bus', 'Seat hold', 'integer', '15', 1, 30, 'minutes', 'checkout'),
  ('busCheckoutCutoffMinutes', 'bus', 'Checkout cutoff before departure', 'integer', '15', 0, 1440, 'minutes', 'checkout'),
  ('busCancellationCutoffMinutes', 'bus', 'Customer cancellation cutoff before departure', 'integer', '0', 0, 1440, 'minutes', 'checkout'),
  ('contractTermDays', 'contract', 'Contract term', 'integer', '30', 7, 366, 'days', 'purchase'),
  ('contractGenerationDays', 'contract', 'Contract generation horizon', 'integer', '14', 1, 30, 'days', 'purchase'),
  ('packageUnits', 'packageDefaults', 'Package units', 'integer', '10', 1, 10000, 'rides', 'purchase'),
  ('packageTermDays', 'packageDefaults', 'Package term', 'integer', '30', 1, 366, 'days', 'purchase'),
  ('packageMemberLimit', 'packageDefaults', 'Package member limit', 'integer', '1', 1, 20, 'members', 'purchase'),
  ('chatMessagesPerMinute', 'chat', 'Chat rate limit', 'integer', '20', 1, 60, 'messages per minute', 'immediate'),
  ('chatPageSize', 'chat', 'Chat page size', 'integer', '30', 1, 100, 'messages', 'immediate'),
  ('moderatorContextMessages', 'chat', 'Messages before and after the reported message', 'integer', '5', 0, 5, 'messages', 'immediate'),
  ('operationalRetentionDays', 'retention', 'Operational retention', 'integer', '30', 0, 365, 'days', 'deletion request'),
  ('financialRetentionDays', 'retention', 'Financial retention', 'integer', '365', 30, 3650, 'days', 'deletion request'),
  ('workerIntervalMinutes', 'workers', 'Worker interval', 'integer', '15', 1, 60, 'minutes', 'immediate'),
  ('workerBatchSize', 'workers', 'Worker batch size', 'integer', '100', 1, 1000, 'records', 'immediate'),
  ('deletionWorkerIntervalMinutes', 'workers', 'Deletion worker interval', 'integer', '15', 1, 60, 'minutes', 'immediate'),
  ('deletionWorkerBatchSize', 'workers', 'Deletion worker batch size', 'integer', '100', 1, 1000, 'requests', 'immediate'),
  ('reminderMinutesBefore', 'notifications', 'Scheduled reminder', 'integer', '30', 1, 1440, 'minutes', 'purchase'),
  ('locationFreshnessSeconds', 'tracking', 'Location freshness', 'integer', '60', 15, 300, 'seconds', 'immediate'),
  ('issuerName', 'billing', 'Issuer name', 'text', '"Lotto Runners (test documents)"', 1, 160, 'characters', 'issue'),
  ('issuerAddress', 'billing', 'Issuer address', 'text', '""', 0, 500, 'characters', 'issue'),
  ('issuerContact', 'billing', 'Issuer contact', 'text', '""', 0, 160, 'characters', 'issue');

create table platform_policy_internal.platform_policy_versions (
  id uuid primary key default gen_random_uuid(),
  version integer not null unique check (version > 0),
  schema_version integer not null check (schema_version = 1),
  settings jsonb not null,
  created_by uuid,
  created_at timestamptz not null default now(),
  effective_at timestamptz not null default now(),
  reason text not null check (char_length(btrim(reason)) between 1 and 500)
);

create table platform_policy_internal.platform_policy_current (
  singleton boolean primary key check (singleton),
  version_id uuid not null references platform_policy_internal.platform_policy_versions(id)
);

create table platform_policy_internal.platform_policy_drafts (
  editor_id uuid primary key,
  base_version integer not null references platform_policy_internal.platform_policy_versions(version),
  schema_version integer not null check (schema_version = 1),
  settings jsonb not null,
  saved_at timestamptz not null default now()
);

create table platform_policy_internal.platform_policy_audit (
  correlation_id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  old_version_id uuid references platform_policy_internal.platform_policy_versions(id),
  new_version_id uuid not null references platform_policy_internal.platform_policy_versions(id),
  changed_keys text[] not null,
  reason text not null,
  original_commission jsonb,
  recorded_at timestamptz not null default now()
);

alter table platform_policy_internal.managers enable row level security;
alter table platform_policy_internal.registry enable row level security;
alter table platform_policy_internal.platform_policy_versions enable row level security;
alter table platform_policy_internal.platform_policy_current enable row level security;
alter table platform_policy_internal.platform_policy_drafts enable row level security;
alter table platform_policy_internal.platform_policy_audit enable row level security;

create function platform_policy_internal.defaults() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_object_agg(key, default_value) from platform_policy_internal.registry
$$;

do $$
declare
  pricing text;
  original jsonb;
  percent numeric;
  initial_settings jsonb := platform_policy_internal.defaults();
  initial_id uuid;
begin
  select value into pricing from public.app_config where key = 'marketplace_pricing';
  begin
    original := pricing::jsonb -> 'platformFeePercent';
  exception when invalid_text_representation or numeric_value_out_of_range then
    original := null;
  end;
  if jsonb_typeof(original) = 'number' then
    percent := (original #>> '{}')::numeric;
    if percent between 0 and 100 then
      initial_settings := jsonb_set(initial_settings, '{commissionBps}', to_jsonb(round(percent * 100)));
    end if;
  end if;
  insert into platform_policy_internal.platform_policy_versions (version, schema_version, settings, reason)
  values (1, 1, initial_settings, 'Initial business rules') returning id into initial_id;
  insert into platform_policy_internal.platform_policy_current values (true, initial_id);
  insert into platform_policy_internal.platform_policy_audit (new_version_id, changed_keys, reason, original_commission)
  values (initial_id, array['commissionBps'], 'Imported valid server commission or used the default',
    case when jsonb_typeof(original) = 'number' then original end);
end
$$;

create function platform_policy_internal.require_manager() returns uuid
language plpgsql stable set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or not public.caller_is_admin() or not exists (
    select 1 from platform_policy_internal.managers m join auth.users u on u.id = m.user_id
    where m.user_id = actor and m.revoked_at is null
  ) then
    raise exception 'Policy manager required' using errcode = '42501';
  end if;
  return actor;
end
$$;

create function platform_policy_internal.validate_settings(input jsonb) returns void
language plpgsql stable set search_path = '' as $$
declare field platform_policy_internal.registry%rowtype; item jsonb; amount numeric;
begin
  if jsonb_typeof(input) is distinct from 'object' then
    raise exception 'Policy settings must be an object' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_object_keys(input) k
    where not exists (select 1 from platform_policy_internal.registry r where r.key = k)
  ) then
    raise exception 'Unknown policy setting' using errcode = '22023';
  end if;
  for field in select * from platform_policy_internal.registry loop
    item := input -> field.key;
    if field.value_type = 'integer' and jsonb_typeof(item) = 'number' then
      amount := (item #>> '{}')::numeric;
      if amount = trunc(amount) and amount between field.minimum and field.maximum then continue; end if;
    elsif field.value_type = 'boolean' and jsonb_typeof(item) = 'boolean' then
      continue;
    elsif field.value_type = 'text' and jsonb_typeof(item) = 'string' then
      if char_length(btrim(item #>> '{}')) >= field.minimum
         and char_length(item #>> '{}') <= field.maximum then continue; end if;
    end if;
    raise exception 'Invalid policy setting: %', field.key using errcode = '22023';
  end loop;
  if not ((input->>'fullPaymentEnabled')::boolean or (input->>'splitPaymentEnabled')::boolean) then
    raise exception 'Enable at least one payment option' using errcode = '22023';
  end if;
  if not (input->>'fullPaymentEnabled')::boolean then
    -- A one-cent fare cannot produce two positive instalments.
    raise exception 'Split-only payment requires a server-enforced minimum split fare' using errcode = '22023';
  end if;
  if (input->>'financialRetentionDays')::integer < (input->>'operationalRetentionDays')::integer then
    raise exception 'Financial retention must cover operational retention' using errcode = '22023';
  end if;
end
$$;

create function platform_policy_internal.version_json(row_value platform_policy_internal.platform_policy_versions)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', row_value.id, 'version', row_value.version,
    'schemaVersion', row_value.schema_version, 'values', row_value.settings, 'effectiveAt', row_value.effective_at)
$$;

create function public.get_effective_platform_policy() returns jsonb
language sql stable security definer set search_path = '' as $$
  select platform_policy_internal.version_json(v)
  from platform_policy_internal.platform_policy_current c
  join platform_policy_internal.platform_policy_versions v on v.id = c.version_id
$$;

create function public.load_platform_policy_editor() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := platform_policy_internal.require_manager();
begin
  return jsonb_build_object(
    'current', (select platform_policy_internal.version_json(v) || jsonb_build_object('editorId', v.created_by)
      from platform_policy_internal.platform_policy_current c
      join platform_policy_internal.platform_policy_versions v on v.id = c.version_id),
    'draft', (select jsonb_build_object('baseVersion', base_version, 'schemaVersion', schema_version,
        'values', settings, 'savedAt', saved_at)
      from platform_policy_internal.platform_policy_drafts where editor_id = actor),
    'registry', (select jsonb_agg(to_jsonb(r) order by r.group_name, r.key) from platform_policy_internal.registry r),
    'versions', (select jsonb_agg(to_jsonb(h) order by h.version desc) from (
      select version, effective_at, reason from platform_policy_internal.platform_policy_versions
      order by version desc limit 30) h)
  );
end
$$;

create function public.get_platform_policy_version(p_version integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform platform_policy_internal.require_manager();
  return (select platform_policy_internal.version_json(v)
    from platform_policy_internal.platform_policy_versions v where v.version = p_version);
end
$$;

create function public.save_platform_policy_draft(p_base_version integer, p_values jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := platform_policy_internal.require_manager();
begin
  perform platform_policy_internal.validate_settings(p_values);
  insert into platform_policy_internal.platform_policy_drafts (editor_id, base_version, schema_version, settings)
  values (actor, p_base_version, 1, p_values)
  on conflict (editor_id) do update
    set base_version = excluded.base_version, settings = excluded.settings, saved_at = now();
end
$$;

create function public.publish_platform_policy(p_expected_version integer, p_values jsonb, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := platform_policy_internal.require_manager();
  previous_id uuid;
  previous platform_policy_internal.platform_policy_versions%rowtype;
  published platform_policy_internal.platform_policy_versions%rowtype;
  correlation uuid;
begin
  perform platform_policy_internal.validate_settings(p_values);
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'Enter a reason of 1 to 500 characters' using errcode = '22023';
  end if;
  select version_id into strict previous_id
  from platform_policy_internal.platform_policy_current where singleton for update;
  select * into strict previous
  from platform_policy_internal.platform_policy_versions where id = previous_id;
  if previous.version is distinct from p_expected_version then
    raise exception 'Policy changed. Reload before publishing.' using errcode = '40001';
  end if;
  insert into platform_policy_internal.platform_policy_versions (version, schema_version, settings, created_by, reason)
  values (previous.version + 1, 1, p_values, actor, btrim(p_reason)) returning * into published;
  update platform_policy_internal.platform_policy_current set version_id = published.id where singleton;
  insert into platform_policy_internal.platform_policy_audit (actor_id, old_version_id, new_version_id, changed_keys, reason)
  values (actor, previous.id, published.id, array(select key from jsonb_object_keys(p_values) key
    where previous.settings->key is distinct from p_values->key order by key), published.reason)
  returning correlation_id into correlation;
  perform public.save_platform_policy_draft(published.version, p_values);
  return platform_policy_internal.version_json(published) || jsonb_build_object('correlationId', correlation);
end
$$;

revoke all on function public.get_effective_platform_policy() from public, anon;
revoke all on function public.load_platform_policy_editor() from public, anon, service_role;
revoke all on function public.get_platform_policy_version(integer) from public, anon, service_role;
revoke all on function public.save_platform_policy_draft(integer, jsonb) from public, anon, service_role;
revoke all on function public.publish_platform_policy(integer, jsonb, text) from public, anon, service_role;
grant execute on function public.get_effective_platform_policy() to authenticated, service_role;
grant execute on function public.load_platform_policy_editor() to authenticated;
grant execute on function public.get_platform_policy_version(integer) to authenticated;
grant execute on function public.save_platform_policy_draft(integer, jsonb) to authenticated;
grant execute on function public.publish_platform_policy(integer, jsonb, text) to authenticated;
