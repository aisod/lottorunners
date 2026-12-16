-- Lead review required. Reuse the existing durable outbox and retry scheduler.
-- A booking has one creation event per recipient. Later status transitions are
-- individually recorded, including legitimate returns to an earlier status.
create or replace function public.notify_job_participants() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb; state text; runner text; previous_runner text; customer text; business text;
  headline text; runner_headline text; recipient record; event_id uuid; key text;
  transition_key text := gen_random_uuid()::text;
begin
  if tg_op = 'UPDATE' then prior := old.payload; end if;
  state := new.payload->>'status';
  runner := lower(coalesce(nullif(btrim(new.payload->>'runnerEmail'), ''), nullif(btrim(new.payload->>'runnerId'), '')));
  previous_runner := lower(coalesce(nullif(btrim(prior->>'runnerEmail'), ''), nullif(btrim(prior->>'runnerId'), '')));
  if state is distinct from (prior->>'status') then
    headline := case state
      when 'pending' then case when tg_op = 'INSERT' then 'Booking request submitted' end
      when 'accepted' then 'Runner accepted your job'
      when 'en_route' then 'Runner is on the way'
      when 'arrived' then 'Runner has arrived'
      when 'in_progress' then 'Job started'
      when 'completed' then 'Job completed'
      when 'cancelled' then 'Job cancelled' end;
  end if;
  if tg_op = 'INSERT' then transition_key := 'created'; end if;
  if state = 'cancelled' then
    runner := coalesce(runner, previous_runner); runner_headline := headline;
  elsif runner is not null and runner is distinct from previous_runner then
    runner_headline := 'Job assigned to you';
  end if;
  if headline is null and runner_headline is null then return new; end if;
  customer := lower(coalesce(nullif(btrim(new.payload->>'customerEmail'), ''), nullif(btrim(new.payload->>'customerId'), '')));
  business := lower(coalesce(nullif(btrim(new.payload->>'businessEmail'), ''), nullif(btrim(new.payload->>'businessId'), '')));
  for recipient in
    select u.id, case when runner_headline is not null and
        (lower(u.email) = runner or (state = 'cancelled' and lower(u.email) = previous_runner))
      then runner_headline else headline end as title
    from auth.users u where (headline is not null and lower(u.email) in (customer, business))
      or (runner_headline is not null and (lower(u.email) = runner
        or (state = 'cancelled' and lower(u.email) = previous_runner)))
  loop
    key := jsonb_build_array('job', new.id, transition_key, recipient.id)::text;
    event_id := null;
    insert into public.notification_events(event_key, recipient_id, job_id, title, body, deep_link)
      values (key, recipient.id, new.id, recipient.title, 'Booking ' || left(new.id, 100), null)
      on conflict (event_key) do nothing returning id into event_id;
    if event_id is not null then perform public.deliver_notification_event(event_id); end if;
  end loop;
  return new;
end;
$$;

create or replace function public.notify_booking_chat_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare thread public.booking_chat_threads%rowtype; recipient uuid; event_id uuid;
begin
  if new.sender_id is null or new.kind = 'status' then return new; end if;
  select * into thread from public.booking_chat_threads where id = new.thread_id;
  if not found or new.sender_id not in (thread.customer_id, thread.runner_id) then return new; end if;
  recipient := case when new.sender_id = thread.customer_id then thread.runner_id else thread.customer_id end;
  if recipient is null then return new; end if;
  insert into public.notification_events(event_key, recipient_id, job_id, title, body, deep_link, event_type)
    values (jsonb_build_array('message', new.id, recipient)::text, recipient, thread.job_id,
      'New booking message', 'Booking ' || left(thread.job_id, 100), null, 'message')
    on conflict (event_key) do nothing returning id into event_id;
  if event_id is not null then perform public.deliver_notification_event(event_id); end if;
  return new;
end;
$$;

create or replace function public.deliver_notification_event(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare event public.notification_events%rowtype;
begin
  select * into event from public.notification_events where id = p_id for update;
  if not found then return false; end if;
  if event.state = 'delivered' then return true; end if;
  if event.state in ('cancelled', 'failed') then return false; end if;
  if event.event_type = 'reminder' and not exists (
    select 1 from public.marketplace_jobs j where j.id = event.job_id
      and j.payload->>'status' in ('pending', 'accepted', 'en_route', 'arrived', 'in_progress')
      and case when jsonb_typeof(j.payload->'scheduledAt') = 'number'
        then (j.payload->>'scheduledAt')::numeric = event.scheduled_at_ms else false end
      and exists (select 1 from auth.users u where u.id = event.recipient_id and lower(u.email) in (
        public.booking_chat_customer(j.payload), public.job_runner_email(j.payload),
        lower(trim(coalesce(j.payload->>'businessEmail', j.payload->>'businessId', '')))
      ))
      and event.scheduled_at_ms > extract(epoch from clock_timestamp()) * 1000
  ) then
    update public.notification_events set state = 'cancelled' where id = p_id;
    return false;
  end if;
  if event.next_attempt_at > clock_timestamp() then return false; end if;
  begin
    insert into public.notifications(user_id, title, body, event_id, deep_link)
      values (event.recipient_id, event.title, event.body, event.id, event.deep_link)
      on conflict (event_id) do nothing;
  exception when others then
    update public.notification_events set
      state = case when retry_count + 1 >= 10 then 'failed' else 'retry' end,
      next_attempt_at = clock_timestamp() + make_interval(secs => least(3600, 30 * power(2, least(retry_count, 7)))::double precision),
      retry_count = retry_count + 1 where id = p_id;
    return false;
  end;
  update public.notification_events set state = 'delivered', delivered_at = clock_timestamp() where id = p_id;
  return true;
end;
$$;
