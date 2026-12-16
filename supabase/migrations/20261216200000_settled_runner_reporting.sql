-- Draft only: these reports use the existing fixed payout rule, which is not
-- reconciled with quote-snapshotted policy. Keep them server-only until that
-- historical-rate and refund reconciliation has been reviewed.
create function public.my_settled_runner_payments()
returns table(job_id text, gross_nad numeric, runner_nad numeric, verified_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.job_id, p.amount_nad, round(p.amount_nad * public.runner_payout_share(), 2), p.verified_at
  from public.payments p join public.marketplace_jobs j on j.id = p.job_id
  where public.auth_runner_id() <> ''
    and public.job_runner_email(j.payload) = public.auth_runner_id()
    and j.payload->>'status' = 'completed'
    and p.status = 'completed' and p.verified_at is not null
  order by p.verified_at desc, p.id desc limit 200
$$;
revoke execute on function public.my_settled_runner_payments() from public, anon, authenticated;
grant execute on function public.my_settled_runner_payments() to service_role;

create function public.my_settled_runner_summary()
returns table(today_nad numeric, week_nad numeric, month_nad numeric, total_nad numeric, settled_jobs bigint)
language sql stable security definer set search_path = '' as $$
  with paid as (
    select p.job_id, p.amount_nad, p.verified_at at time zone 'Africa/Windhoek' as local_time
    from public.payments p join public.marketplace_jobs j on j.id = p.job_id
    where public.auth_runner_id() <> '' and public.job_runner_email(j.payload) = public.auth_runner_id()
      and j.payload->>'status' = 'completed' and p.status = 'completed' and p.verified_at is not null
  ), totals as (
    select coalesce(sum(amount_nad) filter (where local_time >= date_trunc('day', now() at time zone 'Africa/Windhoek')), 0) as today,
      coalesce(sum(amount_nad) filter (where local_time >= date_trunc('week', now() at time zone 'Africa/Windhoek')), 0) as week,
      coalesce(sum(amount_nad) filter (where local_time >= date_trunc('month', now() at time zone 'Africa/Windhoek')), 0) as month,
      coalesce(sum(amount_nad), 0) as total, count(distinct job_id) as jobs
    from paid
  )
  select round(today * public.runner_payout_share(), 2), round(week * public.runner_payout_share(), 2),
    round(month * public.runner_payout_share(), 2), round(total * public.runner_payout_share(), 2), jobs
  from totals
$$;
revoke execute on function public.my_settled_runner_summary() from public, anon, authenticated;
grant execute on function public.my_settled_runner_summary() to service_role;
