-- Private runner evidence and moving photos. The first path segment is the owner's auth UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mobile-private-images', 'mobile-private-images', false, 5242880, array['image/jpeg']);

create policy "mobile image owner or admin can read" on storage.objects
for select to authenticated using (
  bucket_id = 'mobile-private-images'
  and ((storage.foldername(name))[1] = (select auth.uid())::text or public.caller_is_admin())
);

create policy "mobile image owner can insert" on storage.objects
for insert to authenticated with check (
  bucket_id = 'mobile-private-images' and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "mobile image owner can update" on storage.objects
for update to authenticated using (
  bucket_id = 'mobile-private-images' and (storage.foldername(name))[1] = (select auth.uid())::text
) with check (
  bucket_id = 'mobile-private-images' and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "mobile image owner can remove" on storage.objects
for delete to authenticated using (
  bucket_id = 'mobile-private-images' and (storage.foldername(name))[1] = (select auth.uid())::text
);
