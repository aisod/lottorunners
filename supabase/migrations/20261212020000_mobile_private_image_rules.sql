-- A job participant can edit its payload. Only the customer can attach their
-- private photos. Ordinary status updates preserve the existing attachment list.
create function public.guard_job_cargo_photo_attachments()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  photos jsonb := new.payload -> 'cargoPhotos';
  customer_email text := lower(coalesce(nullif(btrim(new.payload ->> 'customerEmail'), ''),
                                        btrim(new.payload ->> 'customerId')));
begin
  -- Admins are exempt: they can already read every photo, and the web app re-saves a pending job
  -- with an upsert, which runs this trigger as an insert.
  if current_user <> 'authenticated' or photos is null or photos in ('null'::jsonb, '[]'::jsonb)
     or public.caller_is_admin() then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if photos = old.payload -> 'cargoPhotos'
       and customer_email is not distinct from lower(coalesce(nullif(btrim(old.payload ->> 'customerEmail'), ''),
                                                              btrim(old.payload ->> 'customerId'))) then
      return new;
    end if;
  end if;
  if jsonb_typeof(photos) <> 'array' then
    raise exception 'Cargo photos must be a list of object names';
  end if;
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and lower(p.email) = customer_email)
     or exists (
       select 1 from jsonb_array_elements(photos) as photo(value)
       where jsonb_typeof(photo.value) <> 'string'
          or split_part(photo.value #>> '{}', '/', 1) <> auth.uid()::text
          or split_part(photo.value #>> '{}', '/', 2) <> 'cargo'
     ) then
    raise exception 'Only the customer can attach their own cargo photos' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_job_cargo_photo_attachments() from public;
create trigger guard_job_cargo_photo_attachments
before insert or update of payload on public.marketplace_jobs
for each row execute function public.guard_job_cargo_photo_attachments();

-- The runner cannot directly read the customer's profile to resolve the owner UUID.
create function public.can_read_assigned_cargo_photo(object_name text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select (storage.foldername(object_name))[2] is not distinct from 'cargo'
    and public.caller_is_approved_runner()
    and exists (
      select 1
      from public.marketplace_jobs j
      join public.profiles customer
        on lower(customer.email) = lower(coalesce(nullif(btrim(j.payload ->> 'customerEmail'), ''),
                                                  btrim(j.payload ->> 'customerId')))
      where customer.id::text = (storage.foldername(object_name))[1]
        and lower(coalesce(nullif(btrim(j.payload ->> 'runnerId'), ''),
                           btrim(j.payload ->> 'runnerEmail'))) = public.auth_runner_id()
        and j.payload ->> 'status' in ('accepted', 'en_route', 'arrived', 'in_progress')
        and jsonb_typeof(j.payload -> 'cargoPhotos') = 'array'
        and (j.payload -> 'cargoPhotos') ? object_name
    );
$$;

revoke all on function public.can_read_assigned_cargo_photo(text) from public;
grant execute on function public.can_read_assigned_cargo_photo(text) to authenticated;

create policy "assigned runner can read active job cargo photos" on storage.objects
for select to authenticated using (
  bucket_id = 'mobile-private-images' and public.can_read_assigned_cargo_photo(name)
);

-- Use the caller's own profile, which their normal profile policy allows them to read.
create function public.can_write_mobile_private_image(object_name text)
returns boolean
language sql stable security invoker
set search_path = ''
as $$
  select (storage.foldername(object_name))[1] = (select auth.uid())::text
    and (
      (storage.foldername(object_name))[2] is distinct from 'runner'
      or exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid())
          and (p.runner_status is null or p.runner_status in ('not_started', 'in_progress', 'rejected'))
      )
    );
$$;

revoke all on function public.can_write_mobile_private_image(text) from public;
grant execute on function public.can_write_mobile_private_image(text) to authenticated;

drop policy "mobile image owner can insert" on storage.objects;
drop policy "mobile image owner can update" on storage.objects;
drop policy "mobile image owner can remove" on storage.objects;

create policy "mobile image owner can insert" on storage.objects
for insert to authenticated with check (
  bucket_id = 'mobile-private-images' and public.can_write_mobile_private_image(name)
);
create policy "mobile image owner can update" on storage.objects
for update to authenticated using (
  bucket_id = 'mobile-private-images' and public.can_write_mobile_private_image(name)
) with check (
  bucket_id = 'mobile-private-images' and public.can_write_mobile_private_image(name)
);
create policy "mobile image owner can remove" on storage.objects
for delete to authenticated using (
  bucket_id = 'mobile-private-images' and public.can_write_mobile_private_image(name)
);
