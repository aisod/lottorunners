-- A retry may be pending, but only one initial checkout may settle for a job.
-- The existing job/type index already protects the second half.
create unique index if not exists payments_one_initial_settlement
  on public.payments (job_id)
  where payment_type in ('first_half', 'full') and status in ('processing', 'completed');
