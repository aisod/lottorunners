-- Lead review required. These reports remain restricted to service_role.
-- Earlier jobs have no trusted commission snapshot and retain the legacy rate.
alter table public.marketplace_jobs
  add column reporting_commission_bps integer check (reporting_commission_bps between 0 and 10000);

create function public.snapshot_reporting_commission() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.reporting_commission_bps :=
      (public.get_effective_platform_policy()->'values'->>'commissionBps')::integer;
  else
    new.reporting_commission_bps := old.reporting_commission_bps;
  end if;
  return new;
end;
$$;
revoke all on function public.snapshot_reporting_commission() from public, anon, authenticated;
create trigger snapshot_reporting_commission before insert or update on public.marketplace_jobs
  for each row execute function public.snapshot_reporting_commission();

alter table public.payments add column refunded_at timestamptz;
update public.payments set refunded_at = updated_at where status = 'refunded';

create function public.stamp_payment_refund() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.refunded_at is not null then
    new.refunded_at := old.refunded_at;
  elsif new.status = 'refunded' then
    new.refunded_at := coalesce(new.refunded_at, clock_timestamp());
  end if;
  return new;
end;
$$;
revoke all on function public.stamp_payment_refund() from public, anon, authenticated;
create trigger stamp_payment_refund before insert or update on public.payments
  for each row execute function public.stamp_payment_refund();

create function public.settled_runner_payment_history()
returns table(payment_id uuid, job_id text, gross_nad numeric, runner_nad numeric, event_at timestamptz, sign integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.job_id, event.sign * p.amount_nad,
    event.sign * round(p.amount_nad * coalesce(
      (10000 - j.reporting_commission_bps) / 10000.0, public.runner_payout_share()
    ), 2), event.at, event.sign
  from public.payments p join public.marketplace_jobs j on j.id = p.job_id
  cross join lateral (values (1, p.verified_at), (-1, p.refunded_at)) event(sign, at)
  where public.auth_runner_id() <> ''
    and public.job_runner_email(j.payload) = public.auth_runner_id()
    and j.payload->>'status' = 'completed'
    and p.verified_at is not null and (p.status in ('completed', 'refunded') or p.refunded_at is not null)
    and event.at is not null
$$;
revoke all on function public.settled_runner_payment_history() from public, anon, authenticated;

create or replace function public.my_settled_runner_payments()
returns table(job_id text, gross_nad numeric, runner_nad numeric, verified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.job_id, h.gross_nad, h.runner_nad, h.event_at
  from public.settled_runner_payment_history() h
  order by h.event_at desc, h.payment_id desc, h.sign limit 200
$$;

create or replace function public.my_settled_runner_summary()
returns table(today_nad numeric, week_nad numeric, month_nad numeric, total_nad numeric, settled_jobs bigint)
language sql stable security definer set search_path = '' as $$
  with history as (
    select h.*, h.event_at at time zone 'Africa/Windhoek' as local_time
    from public.settled_runner_payment_history() h
  ), boundary as (select now() at time zone 'Africa/Windhoek' as local_now)
  select coalesce(sum(runner_nad) filter (where local_time >= date_trunc('day', local_now)), 0),
    coalesce(sum(runner_nad) filter (where local_time >= date_trunc('week', local_now)), 0),
    coalesce(sum(runner_nad) filter (where local_time >= date_trunc('month', local_now)), 0),
    coalesce(sum(runner_nad), 0), count(distinct job_id)
  from history cross join boundary
$$;
