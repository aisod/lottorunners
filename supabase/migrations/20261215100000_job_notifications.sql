-- Some local stacks grant table-wide UPDATE by default. Clients may only mark their own rows read.
revoke all on public.notifications from authenticated;
grant select, update (read_at) on public.notifications to authenticated;

create or replace function public.notify_job_participants()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  prior jsonb;
  state text;
  runner text;
  previous_runner text;
  customer text;
  business text;
  headline text;
  runner_headline text;
begin
  if tg_op = 'UPDATE' then prior := old.payload; end if;
  state := new.payload ->> 'status';
  runner := lower(coalesce(nullif(btrim(new.payload ->> 'runnerEmail'), ''),
                           nullif(btrim(new.payload ->> 'runnerId'), '')));
  previous_runner := lower(coalesce(nullif(btrim(prior ->> 'runnerEmail'), ''),
                                    nullif(btrim(prior ->> 'runnerId'), '')));

  if state is distinct from (prior ->> 'status') then
    headline := case state
      when 'accepted' then 'Runner accepted your job'
      when 'en_route' then 'Runner is on the way'
      when 'arrived' then 'Runner has arrived'
      when 'in_progress' then 'Job started'
      when 'completed' then 'Job completed'
      when 'cancelled' then 'Job cancelled'
    end;
  end if;

  if state = 'cancelled' then
    runner := coalesce(runner, previous_runner);
    runner_headline := headline;
  elsif runner is not null and runner is distinct from previous_runner then
    runner_headline := 'Job assigned to you';
  end if;
  if headline is null and runner_headline is null then return new; end if;

  customer := lower(coalesce(nullif(btrim(new.payload ->> 'customerEmail'), ''),
                             nullif(btrim(new.payload ->> 'customerId'), '')));
  business := lower(coalesce(nullif(btrim(new.payload ->> 'businessEmail'), ''),
                             nullif(btrim(new.payload ->> 'businessId'), '')));

  -- One row per recipient even if the business and customer are the same account.
  insert into public.notifications(user_id, title, body)
  select u.id, case when lower(u.email) = runner and runner_headline is not null
                    then runner_headline else headline end,
         'Booking ' || left(new.id, 100)
  from auth.users u
  where (headline is not null and lower(u.email) in (customer, business))
     or (runner_headline is not null and lower(u.email) = runner);
  return new;
exception when others then
  -- A missing inbox, constraint or permission failure must not roll back the job.
  return new;
end;
$$;

revoke all on function public.notify_job_participants() from public, anon, authenticated;
create or replace trigger marketplace_job_notifications
  after insert or update of payload on public.marketplace_jobs
  for each row execute function public.notify_job_participants();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime' and not puballtables)
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
                      and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;
