create function public.admin_chat_report_queue(p_offset integer default 0)
returns table(message_id bigint, reporter_id uuid, job_id text, reason text, status text, reported_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  if p_offset < 0 then raise exception 'Invalid offset'; end if;
  return query select e.message_id, e.reporter_id, e.job_id, e.reason, e.status, e.reported_at
    from public.booking_chat_report_evidence e where e.status = 'open'
    order by e.reported_at, e.message_id, e.reporter_id limit 100 offset p_offset;
end;
$$;

create function public.admin_chat_report_context(p_message bigint, p_reporter uuid)
returns table(id bigint, kind text, body text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_evidence public.booking_chat_report_evidence%rowtype; v_limit integer;
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  select e.* into v_evidence from public.booking_chat_report_evidence e
    where e.message_id = p_message and e.reporter_id = p_reporter;
  if not found then raise exception 'Report unavailable' using errcode = '42501'; end if;
  v_limit := least(5, greatest(0, coalesce((public.get_effective_platform_policy()->'values'->>'moderatorContextMessages')::integer, 0)));
  return query
    with prior as (
      select m.message_id as id, m.kind, m.body, m.created_at from public.booking_chat_report_context_evidence m
      where m.report_message_id = p_message and m.reporter_id = p_reporter and m.message_id < p_message
      order by m.message_id desc limit v_limit
    ), following as (
      select m.message_id as id, m.kind, m.body, m.created_at from public.booking_chat_report_context_evidence m
      where m.report_message_id = p_message and m.reporter_id = p_reporter and m.message_id > p_message
      order by m.message_id limit v_limit
    )
    select * from (
      select * from prior
      union all select v_evidence.message_id, v_evidence.kind, v_evidence.body, v_evidence.message_created_at
      union all select * from following
    ) context order by context.id;
end;
$$;

create function public.admin_resolve_chat_report(p_message bigint, p_reporter uuid, p_status text, p_resolution text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not public.caller_is_admin() then raise exception 'Access denied' using errcode = '42501'; end if;
  if p_status not in ('resolved', 'dismissed') or nullif(btrim(p_resolution), '') is null
    or char_length(p_resolution) > 2000 then raise exception 'Invalid resolution'; end if;
  update public.booking_chat_reports r set status = p_status, resolution = btrim(p_resolution),
    resolved_by = auth.uid(), resolved_at = clock_timestamp()
    where r.message_id = p_message and r.reporter_id = p_reporter and r.status = 'open';
  if found then return true; end if;
  update public.booking_chat_report_evidence e set status = p_status, resolution = btrim(p_resolution),
    resolved_by = auth.uid(), resolved_at = clock_timestamp()
    where e.message_id = p_message and e.reporter_id = p_reporter and e.status = 'open';
  if not found then return false; end if;
  insert into public.booking_chat_report_audit(message_id, reporter_id, actor_id, action, status, reason, resolution)
    select e.message_id, e.reporter_id, auth.uid(), 'updated', e.status, e.reason, e.resolution
    from public.booking_chat_report_evidence e where e.message_id = p_message and e.reporter_id = p_reporter;
  return true;
end;
$$;

revoke execute on function public.admin_chat_report_queue(integer), public.admin_chat_report_context(bigint, uuid),
  public.admin_resolve_chat_report(bigint, uuid, text, text) from public, anon, authenticated;
grant execute on function public.admin_chat_report_queue(integer), public.admin_chat_report_context(bigint, uuid),
  public.admin_resolve_chat_report(bigint, uuid, text, text) to authenticated;
