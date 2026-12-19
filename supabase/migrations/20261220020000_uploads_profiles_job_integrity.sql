-- Lead review required. Existing uploads must be audited before rollout.
update storage.buckets set public = false where id = 'uploads';
drop policy if exists "uploads_read" on storage.objects;
create policy "uploads_read" on storage.objects for select to authenticated
using (bucket_id = 'uploads' and (split_part(name, '/', 1) = auth.uid()::text or public.user_has_admin_role()));

revoke update (ride_categories) on public.profiles from authenticated;

create function public.lock_approved_documents() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.runner_status = 'approved' and new.documents is distinct from old.documents
    and auth.uid() is not null and not public.user_has_admin_role() then
    raise exception 'not_allowed' using errcode = 'P0001';
  end if;
  return new;
end; $$;
create trigger lock_approved_documents before update of documents on public.profiles
for each row execute function public.lock_approved_documents();

-- The batch RPC executes as its owner after validating the business account.
alter function public.submit_business_batch(text, jsonb) security definer;
create function public.guard_job_insert_identity() returns trigger
language plpgsql set search_path = '' as $$
declare caller text := public.auth_runner_id();
begin
  if auth.uid() is not null then
    if coalesce(caller, '') = '' then raise exception 'not_allowed' using errcode = 'P0001'; end if;
    new.payload := new.payload || jsonb_build_object('customerEmail', caller, 'customerId', caller);
    if current_user in ('authenticated', 'anon') then
      new.payload := new.payload - 'businessEmail' - 'businessId';
    end if;
  end if;
  return new;
end; $$;
create trigger guard_job_insert_identity before insert on public.marketplace_jobs
for each row execute function public.guard_job_insert_identity();
