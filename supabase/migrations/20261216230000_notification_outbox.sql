create table public.notification_events (
  id uuid primary key default gen_random_uuid(),
  event_key text not null unique,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  job_id text not null,
  title text not null,
  body text not null,
  deep_link text,
  event_type text not null default 'job' check (event_type in ('job', 'message', 'reminder')),
  scheduled_at_ms numeric,
  state text not null default 'pending' check (state in ('pending', 'retry', 'delivered', 'cancelled', 'failed')),
  retry_count integer not null default 0 check (retry_count >= 0),
  next_attempt_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp(),
  delivered_at timestamptz
);
create index notification_events_retry_idx on public.notification_events(next_attempt_at, created_at, id)
  where state in ('pending', 'retry');
alter table public.notification_events enable row level security;
revoke all on public.notification_events from public, anon, authenticated;
alter table public.notifications add column event_id uuid unique references public.notification_events(id) on delete set null;
alter table public.notifications add column deep_link text;

create function public.deliver_notification_event(p_id uuid) returns boolean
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
      and event.scheduled_at_ms > extract(epoch from clock_timestamp()) * 1000
  ) then
    update public.notification_events set state = 'cancelled' where id = p_id;
    return false;
  end if;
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
revoke execute on function public.deliver_notification_event(uuid) from public, anon, authenticated;
grant execute on function public.deliver_notification_event(uuid) to service_role;

create function public.retry_notification_events(p_limit integer default 100) returns integer
language plpgsql security definer set search_path = '' as $$
declare event record; processed integer := 0;
begin
  if p_limit is null or p_limit not between 1 and 1000 then raise exception 'Invalid retry limit'; end if;
  for event in select id from public.notification_events where state in ('pending', 'retry')
    and next_attempt_at <= clock_timestamp()
    order by next_attempt_at, created_at, id for update skip locked limit p_limit
  loop
    perform public.deliver_notification_event(event.id);
    processed := processed + 1;
  end loop;
  return processed;
end;
$$;
revoke execute on function public.retry_notification_events(integer) from public, anon, authenticated;
grant execute on function public.retry_notification_events(integer) to service_role;

do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('lottorunners-notification-retry', '*/5 * * * *',
      'select public.retry_notification_events(100);');
  end if;
end;
$$;

create or replace function public.notify_job_participants() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  prior jsonb; state text; runner text; previous_runner text; customer text; business text;
  headline text; runner_headline text; recipient record; event_id uuid; key text;
  transition_id uuid := gen_random_uuid();
begin
  if tg_op = 'UPDATE' then prior := old.payload; end if;
  state := new.payload->>'status';
  runner := lower(coalesce(nullif(btrim(new.payload->>'runnerEmail'), ''), nullif(btrim(new.payload->>'runnerId'), '')));
  previous_runner := lower(coalesce(nullif(btrim(prior->>'runnerEmail'), ''), nullif(btrim(prior->>'runnerId'), '')));
  if state is distinct from (prior->>'status') then
    headline := case state
      when 'pending' then 'Booking request submitted'
      when 'accepted' then 'Runner accepted your job'
      when 'en_route' then 'Runner is on the way'
      when 'arrived' then 'Runner has arrived'
      when 'in_progress' then 'Job started'
      when 'completed' then 'Job completed'
      when 'cancelled' then 'Job cancelled' end;
  end if;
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
    key := jsonb_build_array('job', new.id, transition_id, recipient.id)::text;
    event_id := null;
    insert into public.notification_events(event_key, recipient_id, job_id, title, body, deep_link)
      values (key, recipient.id, new.id, recipient.title, 'Booking ' || left(new.id, 100), null)
      on conflict (event_key) do nothing returning id into event_id;
    if event_id is not null then perform public.deliver_notification_event(event_id); end if;
  end loop;
  return new;
end;
$$;

create function public.notify_booking_chat_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare thread public.booking_chat_threads%rowtype; recipient uuid; event_id uuid;
begin
  if new.sender_id is null or new.kind = 'status' then return new; end if;
  select * into thread from public.booking_chat_threads where id = new.thread_id;
  if not found or new.sender_id not in (thread.customer_id, thread.runner_id) then return new; end if;
  recipient := case when new.sender_id = thread.customer_id then thread.runner_id else thread.customer_id end;
  insert into public.notification_events(event_key, recipient_id, job_id, title, body, deep_link, event_type)
    values (jsonb_build_array('message', new.id, recipient)::text, recipient, thread.job_id,
      'New booking message', 'Booking ' || left(thread.job_id, 100), null, 'message')
    on conflict (event_key) do nothing returning id into event_id;
  if event_id is not null then perform public.deliver_notification_event(event_id); end if;
  return new;
end;
$$;
revoke execute on function public.notify_booking_chat_message() from public, anon, authenticated;
create trigger notify_booking_chat_message after insert on public.booking_chat_messages
  for each row execute function public.notify_booking_chat_message();

create function public.queue_scheduled_job_reminders(p_now timestamptz default clock_timestamp()) returns integer
language plpgsql security definer set search_path = '' as $$
declare candidate record; event_id uuid; queued integer := 0; minutes_before integer;
begin
  minutes_before := (public.get_effective_platform_policy()->'values'->>'reminderMinutesBefore')::integer;
  if minutes_before is null or minutes_before not between 1 and 1440 then raise exception 'Reminder policy unavailable'; end if;
  for candidate in
    with due as (
      select j.id, j.payload, case when jsonb_typeof(j.payload->'scheduledAt') = 'number'
        then (j.payload->>'scheduledAt')::numeric else null end as scheduled_ms
      from public.marketplace_jobs j where j.payload->>'status' in ('pending', 'accepted', 'en_route', 'arrived', 'in_progress')
    )
    select d.id as job_id, u.id as recipient_id, d.scheduled_ms,
      jsonb_build_array('reminder', d.id, d.scheduled_ms, u.id)::text as event_key
    from due d join auth.users u on lower(u.email) in (
      public.booking_chat_customer(d.payload), public.job_runner_email(d.payload),
      lower(trim(coalesce(d.payload->>'businessEmail', d.payload->>'businessId', '')))
    )
    where d.scheduled_ms > extract(epoch from p_now) * 1000
      and d.scheduled_ms <= extract(epoch from p_now + make_interval(mins => minutes_before)) * 1000
      and not exists (select 1 from public.notification_events e
        where e.event_key = jsonb_build_array('reminder', d.id, d.scheduled_ms, u.id)::text)
    order by d.scheduled_ms, d.id, u.id limit 100
  loop
    event_id := null;
    insert into public.notification_events(event_key, recipient_id, job_id, title, body, deep_link, event_type, scheduled_at_ms)
      values (candidate.event_key, candidate.recipient_id, candidate.job_id,
        'Upcoming booking', 'Booking ' || left(candidate.job_id, 100), null, 'reminder', candidate.scheduled_ms)
      on conflict (event_key) do nothing returning id into event_id;
    if event_id is not null then
      perform public.deliver_notification_event(event_id);
      queued := queued + 1;
    end if;
  end loop;
  return queued;
end;
$$;
revoke execute on function public.queue_scheduled_job_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.queue_scheduled_job_reminders(timestamptz) to service_role;

do $$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is not null then
    perform cron.schedule('lottorunners-notification-reminders', '* * * * *',
      'select public.queue_scheduled_job_reminders();');
  end if;
end;
$$;
