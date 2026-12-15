insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('booking-chat-photos', 'booking-chat-photos', false, 5242880, array['image/jpeg']);

create function public.booking_chat_photo_visible(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.booking_chat_messages m
    where m.kind = 'photo' and m.body = p_name and public.booking_chat_member(m.thread_id)
  )
$$;
revoke execute on function public.booking_chat_photo_visible(text) from public, anon;
grant execute on function public.booking_chat_photo_visible(text) to authenticated;

create policy booking_chat_photo_read on storage.objects for select to authenticated
using (
  bucket_id = 'booking-chat-photos' and
  case when name ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9-]{36}/[a-f0-9-]{36}\.jpg$' then
    public.booking_chat_photo_visible(name) or (
      split_part(name, '/', 2) = auth.uid()::text and
      public.booking_chat_can_send(split_part(name, '/', 1)::uuid)
    )
  else false end
);

create function public.check_booking_chat_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'photo' and not exists (
    select 1 from storage.objects where bucket_id = 'booking-chat-photos' and name = new.body
  ) then
    raise exception 'Photo unavailable';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_booking_chat_photo() from public, anon, authenticated;
create trigger check_booking_chat_photo before insert on public.booking_chat_messages
  for each row execute function public.check_booking_chat_photo();

create policy booking_chat_photo_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'booking-chat-photos' and
  case when name ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}/[a-f0-9-]{36}/[a-f0-9-]{36}\.jpg$' then
    split_part(name, '/', 2) = auth.uid()::text and
    public.booking_chat_can_send(split_part(name, '/', 1)::uuid)
  else false end
);
