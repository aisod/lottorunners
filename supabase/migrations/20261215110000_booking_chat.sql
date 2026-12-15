create table public.booking_chat_threads (
  id uuid primary key default gen_random_uuid(),
  job_id text not null references public.marketplace_jobs (id) on delete cascade,
  customer_id uuid not null references auth.users (id) on delete cascade,
  runner_id uuid not null references auth.users (id) on delete cascade,
  current_assignment boolean not null default true,
  check (customer_id <> runner_id)
);
create unique index booking_chat_current_idx on public.booking_chat_threads(job_id)
  where current_assignment;

create table public.booking_chat_messages (
  id bigint generated always as identity primary key,
  thread_id uuid not null references public.booking_chat_threads(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete cascade,
  request_id uuid,
  kind text not null check (kind in ('text', 'photo', 'location', 'status')),
  body text not null,
  created_at timestamptz not null default clock_timestamp(),
  unique (thread_id, sender_id, request_id)
);
create index booking_chat_history_idx on public.booking_chat_messages(thread_id, id desc);

create table public.booking_chat_reports (
  message_id bigint not null references public.booking_chat_messages(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, reporter_id)
);
create table public.booking_chat_blocks (
  blocker uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  primary key (blocker, blocked)
);

alter table public.booking_chat_threads enable row level security;
alter table public.booking_chat_messages enable row level security;
alter table public.booking_chat_reports enable row level security;
alter table public.booking_chat_blocks enable row level security;
revoke all on public.booking_chat_threads, public.booking_chat_messages,
  public.booking_chat_reports, public.booking_chat_blocks from public, anon, authenticated;

create function public.booking_chat_customer(payload jsonb) returns text
language sql immutable set search_path = '' as $$
  select lower(coalesce(nullif(btrim(payload->>'customerEmail'), ''), btrim(payload->>'customerId'), ''))
$$;

-- An assigned runner can update job progress, but cannot transfer customer identity.
create function public.protect_booking_chat_customer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated')
    and public.job_runner_email(old.payload) <> ''
    and public.booking_chat_customer(new.payload) is distinct from public.booking_chat_customer(old.payload)
  then
    raise exception 'Assigned booking owner cannot change' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger protect_booking_chat_customer before update of payload on public.marketplace_jobs
  for each row execute function public.protect_booking_chat_customer();

-- Callers hold a lock on the booking before synchronizing assignment state.
create function public.sync_booking_chat(p_job_id text, p_payload jsonb, p_status_changed boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_thread uuid;
  v_customer uuid;
  v_runner uuid;
  v_status text := p_payload->>'status';
  v_created boolean := false;
begin
  select id into v_customer from auth.users where lower(email) = public.booking_chat_customer(p_payload);
  select id into v_runner from auth.users where lower(email) = public.job_runner_email(p_payload);

  update public.booking_chat_threads set current_assignment = false
  where job_id = p_job_id and current_assignment and (
    customer_id is distinct from v_customer or runner_id is distinct from v_runner
    or v_status = 'pending'
  );

  if v_customer is null or v_runner is null or v_customer = v_runner or v_status = 'pending' then
    return null;
  end if;
  select id into v_thread from public.booking_chat_threads where job_id = p_job_id and current_assignment;
  if v_thread is null then
    insert into public.booking_chat_threads(job_id, customer_id, runner_id)
    values (p_job_id, v_customer, v_runner) returning id into v_thread;
    v_created := true;
  end if;
  if (v_created or p_status_changed)
    and v_status in ('accepted', 'en_route', 'arrived', 'in_progress', 'completed', 'cancelled') then
    insert into public.booking_chat_messages(thread_id, kind, body) values (v_thread, 'status', v_status);
  end if;
  return v_thread;
end;
$$;

create function public.sync_booking_chat_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.sync_booking_chat(new.id, new.payload, true);
  else
    perform public.sync_booking_chat(new.id, new.payload,
      (new.payload->>'status') is distinct from (old.payload->>'status'));
  end if;
  return new;
end;
$$;
create trigger sync_booking_chat after insert or update of payload on public.marketplace_jobs
  for each row execute function public.sync_booking_chat_trigger();

create function public.open_booking_chat(p_job_id text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_payload jsonb;
  v_email text;
  v_thread uuid;
begin
  select lower(email) into v_email from auth.users where id = auth.uid();
  select payload into v_payload from public.marketplace_jobs where id = p_job_id for update;
  if v_email is null or v_payload is null or v_email not in (
    public.booking_chat_customer(v_payload), public.job_runner_email(v_payload)
  ) then
    raise exception 'Booking chat unavailable' using errcode = '42501';
  end if;
  v_thread := public.sync_booking_chat(p_job_id, v_payload, false);
  if v_thread is null then raise exception 'Booking chat unavailable'; end if;
  return v_thread;
end;
$$;

create function public.booking_chat_member(p_thread uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.booking_chat_threads
    where id = p_thread and current_assignment and auth.uid() in (customer_id, runner_id)
  )
$$;

create function public.booking_chat_can_send(p_thread uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.booking_chat_threads t join public.marketplace_jobs j on j.id = t.job_id
    where t.id = p_thread and t.current_assignment and auth.uid() in (t.customer_id, t.runner_id)
      and j.payload->>'status' in ('accepted', 'en_route', 'arrived', 'in_progress')
      and not exists (
        select 1 from public.booking_chat_blocks b
        where (b.blocker, b.blocked) in ((t.customer_id, t.runner_id), (t.runner_id, t.customer_id))
      )
  )
$$;

create function public.booking_chat_history(p_thread uuid, p_before bigint default null)
returns table(id bigint, kind text, body text, mine boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, m.kind, m.body, coalesce(m.sender_id = auth.uid(), false), m.created_at
  from public.booking_chat_messages m
  where public.booking_chat_member(p_thread) and m.thread_id = p_thread
    and (p_before is null or m.id < p_before)
  order by m.id desc limit 30
$$;

create function public.send_booking_chat(p_thread uuid, p_request uuid, p_kind text, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_message bigint;
  v_job text;
begin
  select job_id into v_job from public.booking_chat_threads where id = p_thread;
  perform 1 from public.marketplace_jobs where id = v_job for update;
  if not public.booking_chat_member(p_thread) or p_request is null then
    raise exception 'Booking chat unavailable' using errcode = '42501';
  end if;
  select id into v_message from public.booking_chat_messages
  where thread_id = p_thread and sender_id = v_actor and request_id = p_request;
  if found then return v_message; end if;

  if not public.booking_chat_can_send(p_thread) then
    raise exception 'Booking chat is closed or blocked' using errcode = '42501';
  end if;
  if (
    select count(*) from public.booking_chat_messages
    where thread_id = p_thread and sender_id = v_actor and created_at > now() - interval '1 minute'
  ) >= 20 then raise exception 'Message limit reached'; end if;

  if p_kind = 'text' and char_length(btrim(p_body)) between 1 and 2000 then
    p_body := btrim(p_body);
  elsif p_kind = 'location' and char_length(p_body) <= 60 and
      p_body ~ '^-?[0-9]{1,3}(\.[0-9]{1,8})?,-?[0-9]{1,3}(\.[0-9]{1,8})?$' then
    if split_part(p_body, ',', 1)::numeric not between -90 and 90
      or split_part(p_body, ',', 2)::numeric not between -180 and 180 then
      raise exception 'Invalid location';
    end if;
  elsif p_kind = 'photo' and p_body = p_thread::text || '/' || v_actor::text || '/' || p_request::text || '.jpg' then
    null;
  else
    raise exception 'Invalid message';
  end if;
  insert into public.booking_chat_messages(thread_id, sender_id, request_id, kind, body)
  values (p_thread, v_actor, p_request, p_kind, p_body) returning id into v_message;
  return v_message;
end;
$$;

create function public.booking_chat_block(p_thread uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.marketplace_jobs j join public.booking_chat_threads t on t.job_id = j.id
  where t.id = p_thread for update of j;
  if not public.booking_chat_member(p_thread) then raise exception 'Booking chat unavailable'; end if;
  insert into public.booking_chat_blocks(blocker, blocked)
  select auth.uid(), case when customer_id = auth.uid() then runner_id else customer_id end
  from public.booking_chat_threads where id = p_thread
  on conflict do nothing;
end;
$$;

create function public.booking_chat_report(p_thread uuid, p_message bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.booking_chat_member(p_thread) or not exists (
    select 1 from public.booking_chat_messages where id = p_message and thread_id = p_thread
      and sender_id <> auth.uid()
  ) then raise exception 'Message unavailable'; end if;
  insert into public.booking_chat_reports(message_id, reporter_id)
  values (p_message, auth.uid()) on conflict do nothing;
end;
$$;

create function public.booking_chat_request_id() returns uuid
language sql volatile set search_path = '' as $$ select gen_random_uuid() $$;

revoke execute on function public.sync_booking_chat(text, jsonb, boolean),
  public.sync_booking_chat_trigger(), public.protect_booking_chat_customer(),
  public.open_booking_chat(text), public.booking_chat_member(uuid), public.booking_chat_can_send(uuid),
  public.booking_chat_history(uuid, bigint), public.send_booking_chat(uuid, uuid, text, text),
  public.booking_chat_block(uuid), public.booking_chat_report(uuid, bigint),
  public.booking_chat_request_id()
from public, anon, authenticated;
grant execute on function public.open_booking_chat(text), public.booking_chat_member(uuid),
  public.booking_chat_can_send(uuid), public.booking_chat_history(uuid, bigint),
  public.send_booking_chat(uuid, uuid, text, text), public.booking_chat_block(uuid),
  public.booking_chat_report(uuid, bigint), public.booking_chat_request_id() to authenticated;
