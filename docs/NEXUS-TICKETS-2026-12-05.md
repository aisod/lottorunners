# Tickets to add to Nexus (2026-12-05)

Each ticket is sized for one branch and one PR.

- **Who** says which kind of agent can do it: a cheaper model (Sonnet/Codex), the stronger model (Opus), Antigravity (browser clicking), or Tommy/lead (a decision or production access).
- **Size:** S is under 2 hours, M is half a day to a day, L is several days.

## Merge order for branches already pushed or committed

These need a lead review before merging. The ones marked ★ change the database.

1. `fix/LR-TBD-integration-env-no-prod-fallback`: merge first. It stops integration tests reaching production.
2. ★ `fix/LR-TBD-profile-role-escalation`: then the lead applies migration `20261204200000` to production.
3. ★ `fix/LR-TBD-pending-job-edit-owner-admin`: stacked on 2. Merge it **after** `fix/LR-TBD-rating-does-not-complete-job`, so a customer's rating no longer resends `status: completed`. Then the lead applies `20261205120000`.
4. `fix/LR-TBD-rating-does-not-complete-job`, `fix/LR-TBD-runner-onboarding-bank-details`, `fix/LR-TBD-auth-route-flash`, `fix/LR-TBD-root-loading-screen`, `chore/LR-TBD-dev-supabase-follows-host`, `chore/LR-TBD-local-db-setup`.
5. `fix/LR-TBD-commission-default-33`: after merging, an admin re-saves the platform fee as 33.33 in Admin → Service pricing (see T2).
6. ★ `feat/LR-TBD-payments-tables-mock-provider`: stacked on 2.

## Ops and decisions (Tommy or lead)

| #   | Ticket                                                                                                                                                                                            | Who   | Size             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------- |
| T1  | Check production Supabase Auth for users ending `@test.lottorunners.local` created 2026-12-05, and delete any. Integration tests briefly ran against production.                                  | Tommy | S                |
| T2  | After the commission branch merges, re-save the platform fee as 33.33% in admin pricing. An `app_config` value already saved overrides the new default.                                           | Tommy | S                |
| T3  | PayToday merchant onboarding. Register at business.today.com.na, then ask PayToday support for keys, API docs, webhook, sandbox and refund process. See `docs/PAYMENTS-PAYTODAY-PLAN.md`.         | Tommy | M (waiting time) |
| T4  | Decide what the flat N$5 customer "Platform fee" is. It's shown in `fare-estimate.tsx` and `customer.review-schedule.tsx`, separate from the 33.33% commission. Keep it, rename it, or remove it? | Tommy | S                |
| T5  | Decide whether signup gets a "Customer" option. Today only Runner/Business show, and Customer is implicit.                                                                                        | Tommy | S                |
| T6  | Replace the `LR-TBD` placeholders in branch names and PRs with real ticket numbers.                                                                                                               | Tommy | S                |

## Engineering, low level (cheaper agents)

| #   | Ticket                                                                                                                                                                                      | Who             | Size |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | ---- |
| T7  | Customers can still edit identity fields (`customerId`, `customerEmail`, `businessId`) on their own job. Lock them in the job trigger, with PGlite tests.                                   | Sonnet/Codex    | S    |
| T8  | A stale customer write can move a job's status backwards (e.g. `in_progress` → `accepted`). Allow only forward transitions for non-admins, with tests.                                      | Sonnet/Codex    | M    |
| T9  | Runner document uploads go to a public storage bucket. Make it private, use owner-only paths and signed URLs, and add type/size limits. Needs a lead review.                                | Sonnet + review | M    |
| T10 | Fix the 2 remaining type errors (`src/lib/supabase/client.ts:23`, `src/routes/admin.users.tsx:112`).                                                                                        | Sonnet/Codex    | S    |
| T11 | Make `bun run lint` usable: ignore `.claude/worktrees`, set line endings in `.gitattributes`/Prettier so CRLF isn't flagged, and record a real baseline.                                    | Sonnet/Codex    | S    |
| T12 | Remove the stray `vite-project/` folder on `main` (a template app with its own package-lock). Confirm with the team first.                                                                  | Sonnet/Codex    | S    |
| T13 | Git-ignore local-only files: `supabase/.temp/`, `supabase/.branches/`, `resume-agent-sessions.*`.                                                                                           | Sonnet/Codex    | S    |
| T14 | Hard-coded real-looking bank details remain in git history (`src/lib/runner-workflow.ts` before the onboarding fix). If they're real, tell the owner. Rewriting history is a lead decision. | Tommy/lead      | S    |
| T15 | Add CI: unit tests, tsc, lint and build on every PR, with no production secrets.                                                                                                            | Sonnet/Codex    | M    |

## Payments (after the tables branch)

| #   | Ticket                                                                                                                                                                                                  | Who         | Size |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---- |
| T16 | Server endpoints `create` and `verify` on the Worker, using the provider layer and a service-role repository. Keys go in Worker secrets, and the server works out the amount.                           | Opus        | M    |
| T17 | Dev-only mock checkout page and the payment return page.                                                                                                                                                | Sonnet      | M    |
| T18 | Customer checkout in the booking flow: full payment or two halves. The job is dispatched only after the first half is paid; the second half is due on completion.                                       | Opus/Sonnet | L    |
| T19 | Remove the fake N$450 wallet, client-side "paid" states, the fabricated settlement batches and the full card form. Replace them with real payment states.                                               | Sonnet      | M    |
| T20 | Runner withdrawals: a request screen, admin approve/reject/mark-paid with an EFT reference, and a balance from `runner_available_balance`.                                                              | Sonnet      | M    |
| T21 | Admin refunds: mark a payment refunded after the refund is done in the PayToday portal.                                                                                                                 | Sonnet      | S    |
| T22 | Scheduled job: re-check pending payments and expire them after 30 minutes (Cloudflare Cron Trigger).                                                                                                    | Sonnet      | S    |
| T23 | Real PayToday adapter, status mapping and a small live charge test. **Blocked by T3.**                                                                                                                  | Opus        | M    |
| T27 | Add a `needs_review` payment status for a double payment (a second paid attempt) and for amount mismatches, with an admin list to resolve them. Today these stay `pending`, with the raw response kept. | Sonnet      | S    |

## QA (Antigravity, then Nyasha)

| #   | Ticket                                                                                                                                                                                       | Who         | Size |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ---- |
| T24 | On the local database: customer books, runner accepts, progresses and completes, customer rates. Confirm the customer has no "Mark complete" button and a stranger can't edit a pending job. | Antigravity | M    |
| T25 | Admin: approve runner, assign job, edit platform fee to 33.33 (two decimals accepted).                                                                                                       | Antigravity | S    |
| T26 | Runner onboarding banking: no prefilled bank account, and only the last 4 digits survive a reload.                                                                                           | Antigravity | S    |

## Rough timeline

- **Already built:** security, job-edit, rating, onboarding, commission and local DB setup. They're waiting on review and merge, about 1 day of lead time.
- **Low-level tickets T7–T15:** about 3–4 days of cheaper-agent work, and they can run in parallel.
- **Payments T16–T22:** about 1.5–2 weeks. T23 waits on PayToday (T3), which is likely the longest wait.
