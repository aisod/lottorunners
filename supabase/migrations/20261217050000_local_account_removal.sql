-- Lead review required. The disconnected adapter only supports disposable synthetic cases.
create function public.require_local_account_removal(p_id uuid, p_claim uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.account_deletion_requests d where d.id = p_id and d.user_id = p_user
      and d.claim_id = p_claim and d.claim_until > clock_timestamp()
      and d.step = 2 and d.status = 'cleanup_running' and d.policy_version = 'local-synthetic-removal-v1'
  ) or exists (
    select 1 from auth.users u where u.id = p_user
      and coalesce(u.email, '') !~ '^deletion-fixture\+[a-f0-9-]{36}@example\.test$'
  ) then
    raise exception 'Synthetic account removal lease unavailable';
  end if;
end;
$$;

create function public.local_account_removal_storage(p_id uuid, p_claim uuid, p_user uuid)
returns table(bucket text, name text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_local_account_removal(p_id, p_claim, p_user);
  return query select o.bucket_id, o.name from storage.objects o where
    coalesce(to_jsonb(o)->>'owner_id', to_jsonb(o)->>'owner') = p_user::text
    or (o.bucket_id in ('uploads', 'mobile-private-images') and split_part(o.name, '/', 1) = p_user::text)
    or (o.bucket_id = 'booking-chat-photos' and split_part(o.name, '/', 2) = p_user::text)
    order by o.bucket_id, o.name;
end;
$$;

create function public.local_revoke_account_removal_sessions(p_id uuid, p_claim uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_local_account_removal(p_id, p_claim, p_user);
  delete from auth.refresh_tokens where user_id::text = p_user::text;
  delete from auth.sessions where user_id = p_user;
end;
$$;

create function public.local_verify_account_removal(p_id uuid, p_claim uuid, p_user uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_local_account_removal(p_id, p_claim, p_user);
  return not exists (select 1 from auth.users where id = p_user)
    and not exists (select 1 from auth.sessions where user_id = p_user)
    and not exists (select 1 from auth.refresh_tokens where user_id::text = p_user::text)
    and not exists (select 1 from public.local_account_removal_storage(p_id, p_claim, p_user));
end;
$$;

revoke all on function public.require_local_account_removal(uuid,uuid,uuid),
  public.local_account_removal_storage(uuid,uuid,uuid), public.local_revoke_account_removal_sessions(uuid,uuid,uuid),
  public.local_verify_account_removal(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.local_account_removal_storage(uuid,uuid,uuid),
  public.local_revoke_account_removal_sessions(uuid,uuid,uuid), public.local_verify_account_removal(uuid,uuid,uuid)
  to service_role;
