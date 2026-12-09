# Lotto Runners — Owner's Project Brief

**Personal reference for the project owner.** Status summarized from the current project conversation and reports as of 5 December 2026. This is not customer-facing copy or a release sign-off.

## Memorize this

**Book → Match → Move → Close.**

A customer books a job, a runner is matched and fulfils it, the app tracks progress, and the job closes as completed or cancelled.

## What the project is

Lotto Runners is a Namibia-focused errands and transport marketplace. Customers request errands, taxi rides, deliveries, or truck services. Runners accept and complete jobs. Businesses can post bulk requests. Admins approve runners, assign jobs, and manage pricing and settings.

The main job lifecycle is `pending → accepted → en_route → arrived → in_progress → completed`, with `cancelled` as another terminal state. Runner completion and customer rating are separate actions.

## How it is built

- React with TanStack Start, Tailwind CSS, and shared interface components.
- Supabase for authentication, Postgres, storage, and realtime updates.
- Leaflet and OpenStreetMap for maps.
- Four principal tables: `profiles`, `marketplace_jobs` (job details are JSON), `app_config`, and `runner_locations`.
- Some app state is saved locally and synchronized later; changes to job and auth flows need both paths considered.

## Progress reported since the last work session

- [x] Local Supabase is running; customer, runner, and admin test sign-ins were reported successful with five seeded accounts.
- [x] Profile-role hardening migration passed 18 PGlite regression tests locally. It has not been applied to production.
- [x] Root loading screen and customer completion messaging were reported fixed with passing focused unit tests.
- [x] Saved-card logic was restored to keep only the last four digits; two regression tests were added. Claude reported the full unit suite passed 65/65.
- [x] A development-only network address adjustment was reported so phones can reach local Supabase; phone sign-in still needs confirmation.
- [ ] Antigravity is still working through signed-in customer, runner, and admin browser journeys and responsive checks.
- [ ] Claude is preparing the branch-change inventory and usability-first design guide; those deliverables are not yet confirmed complete.

## Main remaining work

- [ ] Finish local signed-in journeys: customer booking, runner acceptance and progress, cancellation/completion, tracking, history, admin approval/assignment, and business bulk requests.
- [ ] Payment is not integrated: provider and fees are undecided; wallet top-ups/transfers and payment-linked invoices/receipts are incomplete. Use only a sandbox or local mock.
- [ ] Review document storage permissions and upload validation.
- [ ] Make a separate decision on the update rule for unassigned pending jobs.
- [ ] Complete the usability-first visual audit; prioritize clarity, repeat-use discoverability, predictable navigation, and responsive controls over decoration.
- [ ] Recheck type-check, lint, build, and CI before calling the branch ready.

## Current working rules

- Local Supabase and synthetic test data only. No production writes.
- Do not reset the local test data after the browser audit.
- Keep branch changes uncommitted for review; no merge or production rollout yet.
- Understand why an existing flow exists before removing or replacing it.
