-- Keep public signup roles and runner onboarding while ensuring the client cannot grant
-- privileged roles or moderation outcomes through profile creation helpers.

create or replace function public.parse_roles_from_metadata(meta jsonb)
returns text[]
language sql
immutable
set search_path = public
as $$
  with allowed_roles as (
    select distinct btrim(role_name) as role_name
    from unnest(string_to_array(coalesce(meta ->> 'roles', ''), ',')) as roles(role_name)
    where btrim(role_name) in ('customer', 'runner', 'business')
  )
  select coalesce(array_agg(role_name order by role_name), array['customer']::text[])
  from allowed_roles;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  user_roles text[] := public.parse_roles_from_metadata(meta);
  requested_primary_role text := nullif(meta ->> 'primary_role', '');
  safe_primary_role text;
  safe_runner_status text;
  safe_runner_stage text;
begin
  safe_primary_role := case
    when requested_primary_role = any(user_roles) then requested_primary_role
    else user_roles[1]
  end;

  if 'runner' = any(user_roles) then
    safe_runner_status := case
      when meta ->> 'runner_status' in ('not_started', 'in_progress') then meta ->> 'runner_status'
      else null
    end;
    safe_runner_stage := case
      when meta ->> 'runner_stage' in (
        'service-selection', 'documents', 'vehicle', 'banking', 'training', 'verification'
      ) then meta ->> 'runner_stage'
      else null
    end;
  end if;

  insert into public.profiles (
    id, email, display_name, phone, roles, primary_role, runner_status, runner_stage, documents, updated_at
  )
  values (
    new.id,
    lower(new.email),
    nullif(meta ->> 'display_name', ''),
    nullif(meta ->> 'phone', ''),
    user_roles,
    safe_primary_role,
    safe_runner_status,
    safe_runner_stage,
    '{}'::jsonb,
    now()
  )
  on conflict (id) do update set
    email = lower(new.email),
    display_name = coalesce(excluded.display_name, public.profiles.display_name),
    phone = coalesce(excluded.phone, public.profiles.phone),
    updated_at = now();

  return new;
exception
  when others then
    raise warning 'handle_new_user failed for %: %', new.id, sqlerrm;
    return new;
end;
$$;

create or replace function public.ensure_profile_for_user(
  p_email text,
  p_phone text default null,
  p_roles text[] default array['customer']::text[],
  p_primary_role text default 'customer',
  p_runner_status text default null,
  p_runner_stage text default null,
  p_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  caller_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  safe_roles text[];
  safe_primary_role text;
  safe_runner_status text;
  safe_runner_stage text;
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  if caller_email = '' then
    raise exception 'Authenticated email is required to create a profile';
  end if;

  select coalesce(array_agg(role_name order by role_name), array['customer']::text[])
    into safe_roles
  from (
    select distinct role_name
    from unnest(coalesce(p_roles, array[]::text[])) as input_roles(role_name)
    where role_name in ('customer', 'runner', 'business')
  ) allowed_roles;

  safe_primary_role := case
    when p_primary_role = any(safe_roles) then p_primary_role
    else safe_roles[1]
  end;

  if 'runner' = any(safe_roles) then
    safe_runner_status := case
      when p_runner_status in ('not_started', 'in_progress') then p_runner_status
      else null
    end;
    safe_runner_stage := case
      when p_runner_stage in (
        'service-selection', 'documents', 'vehicle', 'banking', 'training', 'verification'
      ) then p_runner_stage
      else null
    end;
  end if;

  insert into public.profiles (
    id, email, display_name, phone, roles, primary_role, runner_status, runner_stage, documents, updated_at
  )
  values (
    uid,
    caller_email,
    nullif(trim(coalesce(p_display_name, '')), ''),
    nullif(trim(coalesce(p_phone, '')), ''),
    safe_roles,
    safe_primary_role,
    safe_runner_status,
    safe_runner_stage,
    '{}'::jsonb,
    now()
  )
  on conflict (id) do update set
    display_name = coalesce(excluded.display_name, public.profiles.display_name),
    phone = coalesce(excluded.phone, public.profiles.phone),
    runner_status = case
      when 'runner' = any(public.profiles.roles)
        and public.profiles.runner_status in ('not_started', 'in_progress', 'rejected')
        and safe_runner_status = 'in_progress' then 'in_progress'
      else public.profiles.runner_status
    end,
    runner_stage = case
      when 'runner' = any(public.profiles.roles)
        and public.profiles.runner_status is distinct from 'approved'
        and safe_runner_stage is not null then safe_runner_stage
      else public.profiles.runner_stage
    end,
    updated_at = now();

  return uid;
end;
$$;

revoke all on function public.ensure_profile_for_user(text, text, text[], text, text, text, text) from public;
grant execute on function public.ensure_profile_for_user(text, text, text[], text, text, text, text) to authenticated;

create or replace function public.update_my_runner_status(p_runner_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  if p_runner_status not in ('in_progress', 'pending_verification') then
    raise exception 'Invalid self-service runner status';
  end if;

  update public.profiles
  set runner_status = p_runner_status,
      runner_stage = case
        when p_runner_status = 'pending_verification' then 'verification'
        else runner_stage
      end,
      updated_at = now()
  where id = uid
    and 'runner' = any(roles)
    and (
      (p_runner_status = 'pending_verification' and (runner_status is null or runner_status in ('not_started', 'in_progress')))
      or (p_runner_status = 'in_progress' and (runner_status is null or runner_status in ('not_started', 'in_progress', 'rejected')))
    );

  if not found then
    raise exception 'Runner profile cannot make that status change';
  end if;
end;
$$;

revoke all on function public.update_my_runner_status(text) from public;
grant execute on function public.update_my_runner_status(text) to authenticated;

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles
  for insert to authenticated
  with check (
    auth.uid() = id
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and cardinality(roles) > 0
    and roles <@ array['customer', 'runner', 'business']::text[]
    and (primary_role is null or primary_role = any(roles))
    and (runner_status is null or runner_status in ('not_started', 'in_progress'))
    and (runner_status is null or 'runner' = any(roles))
    and (runner_stage is null or runner_stage in (
      'service-selection', 'documents', 'vehicle', 'banking', 'training', 'verification'
    ))
    and (runner_stage is null or 'runner' = any(roles))
  );

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- RLS limits rows; column privileges limit which profile fields authenticated
-- users can change. Sensitive role and moderation fields stay behind trusted RPCs.
revoke update on public.profiles from authenticated;
revoke update (email, roles, primary_role, runner_status, runner_stage)
  on public.profiles from authenticated;
grant update (display_name, phone, documents, ride_categories, updated_at)
  on public.profiles to authenticated;
