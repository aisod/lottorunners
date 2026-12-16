alter table public.booking_chat_reports
  add column reason text not null default 'unspecified',
  add column status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  add column resolution text,
  add column resolved_by uuid references auth.users(id) on delete set null,
  add column resolved_at timestamptz;

-- Evidence deliberately has no cascading references to the job, message or
-- users: those records may be removed while a report must be retained.
create table public.booking_chat_report_evidence (
  message_id bigint not null,
  reporter_id uuid not null,
  thread_id uuid not null,
  job_id text not null,
  sender_id uuid,
  kind text not null,
  body text not null,
  message_created_at timestamptz not null,
  reported_at timestamptz not null,
  reason text not null,
  status text not null,
  resolution text,
  resolved_by uuid,
  resolved_at timestamptz,
  primary key (message_id, reporter_id)
);
create table public.booking_chat_report_audit (
  id bigint generated always as identity primary key,
  message_id bigint not null,
  reporter_id uuid not null,
  actor_id uuid,
  action text not null check (action in ('created', 'updated', 'source_removed', 'backfilled')),
  status text not null,
  reason text not null,
  resolution text,
  created_at timestamptz not null default clock_timestamp()
);
create table public.booking_chat_report_context_evidence (
  report_message_id bigint not null,
  reporter_id uuid not null,
  message_id bigint not null,
  kind text not null,
  body text not null,
  created_at timestamptz not null,
  primary key (report_message_id, reporter_id, message_id),
  foreign key (report_message_id, reporter_id)
    references public.booking_chat_report_evidence(message_id, reporter_id) on delete cascade
);
create table public.booking_chat_block_evidence (
  blocker uuid not null,
  blocked uuid not null,
  captured_at timestamptz not null default clock_timestamp(),
  primary key (blocker, blocked)
);
alter table public.booking_chat_report_evidence enable row level security;
alter table public.booking_chat_report_audit enable row level security;
alter table public.booking_chat_report_context_evidence enable row level security;
alter table public.booking_chat_block_evidence enable row level security;
revoke all on public.booking_chat_report_evidence, public.booking_chat_report_audit, public.booking_chat_report_context_evidence, public.booking_chat_block_evidence
  from public, anon, authenticated;

insert into public.booking_chat_block_evidence(blocker, blocked)
select blocker, blocked from public.booking_chat_blocks on conflict do nothing;

create function public.capture_booking_chat_block() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.booking_chat_block_evidence(blocker, blocked)
    values (new.blocker, new.blocked) on conflict do nothing;
  return new;
end;
$$;
revoke execute on function public.capture_booking_chat_block() from public, anon, authenticated;
create trigger capture_booking_chat_block after insert on public.booking_chat_blocks
  for each row execute function public.capture_booking_chat_block();

create function public.capture_booking_chat_context(p_message bigint, p_reporter uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_thread uuid; v_limit integer;
begin
  select e.thread_id into strict v_thread from public.booking_chat_report_evidence e
    where e.message_id = p_message and e.reporter_id = p_reporter;
  v_limit := least(5, greatest(0, coalesce((public.get_effective_platform_policy()->'values'->>'moderatorContextMessages')::integer, 0)));
  insert into public.booking_chat_report_context_evidence(report_message_id, reporter_id, message_id, kind, body, created_at)
  select p_message, p_reporter, context.id, context.kind, context.body, context.created_at from (
    (select m.id, m.kind, m.body, m.created_at from public.booking_chat_messages m
      where m.thread_id = v_thread and m.id < p_message order by m.id desc limit v_limit)
    union all
    (select m.id, m.kind, m.body, m.created_at from public.booking_chat_messages m
      where m.thread_id = v_thread and m.id > p_message order by m.id limit v_limit)
  ) context on conflict do nothing;
end;
$$;
revoke execute on function public.capture_booking_chat_context(bigint, uuid) from public, anon, authenticated;

create function public.capture_booking_chat_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.booking_chat_report_evidence (
    message_id, reporter_id, thread_id, job_id, sender_id, kind, body,
    message_created_at, reported_at, reason, status, resolution, resolved_by, resolved_at
  )
  select m.id, new.reporter_id, t.id, t.job_id, m.sender_id, m.kind, m.body,
    m.created_at, new.created_at, new.reason, new.status, new.resolution, new.resolved_by, new.resolved_at
  from public.booking_chat_messages m join public.booking_chat_threads t on t.id = m.thread_id
  where m.id = new.message_id
  on conflict (message_id, reporter_id) do update set
    reason = excluded.reason, status = excluded.status, resolution = excluded.resolution,
    resolved_by = excluded.resolved_by, resolved_at = excluded.resolved_at;
  if tg_op = 'INSERT' then perform public.capture_booking_chat_context(new.message_id, new.reporter_id); end if;
  insert into public.booking_chat_report_audit(message_id, reporter_id, actor_id, action, status, reason, resolution)
    values (new.message_id, new.reporter_id, auth.uid(),
      case when tg_op = 'INSERT' then 'created' else 'updated' end, new.status, new.reason, new.resolution);
  return new;
end;
$$;
revoke execute on function public.capture_booking_chat_report() from public, anon, authenticated;

-- Backfill while the original message and thread references are intact.
insert into public.booking_chat_report_evidence (
  message_id, reporter_id, thread_id, job_id, sender_id, kind, body,
  message_created_at, reported_at, reason, status, resolution, resolved_by, resolved_at
)
select m.id, r.reporter_id, t.id, t.job_id, m.sender_id, m.kind, m.body,
  m.created_at, r.created_at, r.reason, r.status, r.resolution, r.resolved_by, r.resolved_at
from public.booking_chat_reports r join public.booking_chat_messages m on m.id = r.message_id
join public.booking_chat_threads t on t.id = m.thread_id;

do $$
declare report record;
begin
  for report in select message_id, reporter_id from public.booking_chat_report_evidence loop
    perform public.capture_booking_chat_context(report.message_id, report.reporter_id);
  end loop;
end;
$$;

insert into public.booking_chat_report_audit(message_id, reporter_id, action, status, reason, resolution)
select message_id, reporter_id, 'backfilled', status, reason, resolution
from public.booking_chat_reports;

create function public.audit_booking_chat_report_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.booking_chat_report_audit(message_id, reporter_id, actor_id, action, status, reason, resolution)
    values (old.message_id, old.reporter_id, auth.uid(), 'source_removed', old.status, old.reason, old.resolution);
  return old;
end;
$$;
revoke execute on function public.audit_booking_chat_report_delete() from public, anon, authenticated;
create trigger audit_booking_chat_report_delete after delete on public.booking_chat_reports
  for each row execute function public.audit_booking_chat_report_delete();

create trigger capture_booking_chat_report after insert or update on public.booking_chat_reports
  for each row execute function public.capture_booking_chat_report();

-- Retained photo evidence must be released by the retention process before
-- its storage row may be removed. Storage API behavior still needs an isolated
-- real-stack verification before this guard is relied on.
create function public.protect_reported_chat_photo() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.bucket_id = 'booking-chat-photos' and (
    exists (select 1 from public.booking_chat_report_evidence e where e.kind = 'photo' and e.body = old.name)
    or exists (select 1 from public.booking_chat_report_context_evidence e where e.kind = 'photo' and e.body = old.name)
  ) then raise exception 'Reported chat photo is retained'; end if;
  return old;
end;
$$;
revoke execute on function public.protect_reported_chat_photo() from public, anon, authenticated;
create trigger protect_reported_chat_photo before delete on storage.objects
  for each row execute function public.protect_reported_chat_photo();

create function public.booking_chat_report_reason(p_thread uuid, p_message bigint, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_reason not in ('harassment', 'spam', 'unsafe', 'other') then
    raise exception 'Select a report reason';
  end if;
  if not public.booking_chat_member(p_thread) or not exists (
    select 1 from public.booking_chat_messages m where m.id = p_message and m.thread_id = p_thread
      and m.sender_id <> auth.uid()
  ) then raise exception 'Message unavailable' using errcode = '42501'; end if;
  insert into public.booking_chat_reports(message_id, reporter_id, reason)
    values (p_message, auth.uid(), p_reason) on conflict do nothing;
end;
$$;
revoke execute on function public.booking_chat_report_reason(uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.booking_chat_report_reason(uuid, bigint, text) to authenticated;
