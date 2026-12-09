# Lotto Runners — Development and UI/UX Fix Checklist

**Purpose:** one project-manager checklist of the known development, security, and UI/UX work discussed so far. Keep work local until reviewed. This checklist does not authorize production changes, commits, merges, or pushes.

**Status key:** `[x]` verified or reported complete as noted; `[ ]` still needs work or verification.

## Current local baseline

- [x] Local Supabase and app endpoints are listening (checked from this machine).
- [x] PGlite profile-role migration test: 18/18 passed.
- [x] Claude reported customer, runner, and admin sign-in against local Supabase; the admin directory showed five test accounts. Full journey testing remains open.
- [x] No production writes, commits, merges, or pushes were made in this work.
- [ ] Review the current uncommitted changes together before any commit or PR.
- [ ] Reconcile this checklist against the full original audit; only findings preserved in the conversation are itemized below.

## Priority 1 — Core signed-in journeys

### Customer

- [ ] Sign in and choose errand, taxi, delivery, and truck services.
- [ ] Complete booking validation, pricing display, and submission for each service type.
- [ ] Confirm a submitted job appears in customer activity/history and remains consistent after reload.
- [ ] Follow a job through runner acceptance, en-route, arrival, in-progress, completion, and cancellation paths.
- [ ] Confirm customer rating does not complete an active job or bypass the runner's completion action.
- [ ] Check empty, loading, error, retry, offline, and success states.

### Runner

- [ ] Complete runner onboarding: profile, documents, vehicle, service categories, training, and banking.
- [ ] Verify pending/unapproved runners cannot accept jobs and approved runners see eligible jobs.
- [ ] Accept a job and progress it through every runner status to completion.
- [ ] Confirm location publishing and customer tracking stay aligned with the assigned job.
- [ ] Test onboarding and job screens at phone width; ensure footers, tabs, and map controls are not covered.

### Admin and business

- [ ] Admin can review and approve a runner through the intended protected action.
- [ ] Admin can assign a pending job and adjust pricing/settings through protected functions.
- [ ] Business can create/review bulk jobs and see accurate spending and invoice information.
- [ ] Verify all role guards and redirects with the local customer, runner, and admin accounts.

## Priority 2 — UI/UX audit and cleanup

- [ ] Antigravity performs a visible browser walkthrough of customer, runner, business, and admin screens using only the local app/backend.
- [ ] Check key screens at 390px width and desktop width; record route, viewport, screenshot, reproduction steps, and severity for each issue.
- [ ] Reduce visual clutter: remove repeated information, group secondary details, and collapse long or infrequent sections where this preserves discoverability.
- [ ] Improve spacing and hierarchy: make the primary action obvious, give forms and content room to breathe, and keep related controls together.
- [ ] Check navigation consistency, back/close behavior, page titles, button labels, and confirmation messages.
- [ ] Check typography, contrast, keyboard focus, touch-target sizes, and accessible input labels.
- [ ] Check maps, bottom navigation, dialogs, toasts, and sticky controls for overlap or clipping.
- [ ] Check responsive behavior in onboarding, booking, dashboards, job details, and admin tables.
- [ ] Fix or remove the runner onboarding help button if it has no action.
- [ ] Remove realistic prefilled bank/account values; use clearly labeled non-sensitive examples only.
- [ ] Verify onboarding footers respect mobile safe areas and remain reachable above the keyboard.
- [ ] Confirm the root loading screen and protected-route loading/redirect states do not flash blank or unauthorized content.

## Priority 3 — Security and data integrity (local first)

- [x] Profile-role escalation migration is present in the local worktree and its PGlite test passed 18/18. This is not confirmation that production has the migration.
- [ ] Have the lead review the profile migration and direct profile-write call sites before any production rollout.
- [ ] Keep profile role, primary role, runner approval, runner stage, and email changes behind the intended database/server controls.
- [ ] Verify signup metadata and profile creation cannot grant admin or approved-runner status.
- [ ] Verify admin approval still works through its protected RPC and non-admin approval attempts fail.
- [ ] Check job sync/merge behavior cannot resurrect cancellations or overwrite newer server state.
- [ ] Keep the open update rule for unassigned pending jobs separate: inspect migration `20260525142922`, capture the intended product rule, then decide/fix in its own item.
- [ ] Verify document bucket access, ownership paths, file type/size validation, and whether identity documents must be private.
- [ ] Do not store full card numbers, CVVs, bank details, or identity numbers in localStorage, sessionStorage, or persisted client state.

## Priority 4 — Payments and unfinished product features

- [ ] Confirm the payment provider and supported Namibia payment methods before integrating a real gateway.
- [ ] Implement a provider sandbox or clearly labeled mock checkout for local development; never use real card details in tests.
- [ ] Verify payment success, failure, cancellation, duplicate submission, and retry behavior.
- [ ] Define and implement wallet funding and transfers if they are in product scope.
- [ ] Link invoices to actual payment records/statuses if required by the business workflow.
- [ ] Confirm whether chat and notifications are required for the first usable release; identify current placeholders and missing behavior.
- [ ] Confirm number history/verification requirements and whether they block runner onboarding.

## Priority 5 — Engineering and release readiness

- [ ] Run unit tests, type-check, lint, and build on the current integration branch; compare failures with the known baseline.
- [ ] Add or repair CI checks so pull requests report test, type-check, lint, and build results.
- [ ] Keep local/test configuration isolated from production and verify all integration tests use dedicated local/test settings.
- [ ] Check generated route-tree changes and exclude unrelated generated edits.
- [ ] Prepare small reviewable tickets/PRs from verified findings; no untested work should be presented as complete.
- [ ] Before changing or removing a large code path, trace its product purpose, lifecycle rules, database policy, and local-to-remote sync behavior.

## Known completion evidence and limits

- The local app and Supabase ports were reachable from this machine. Claude reported sign-in success for customer, runner, and admin, with requests staying on localhost; the full UI journey has not been independently verified here.
- The profile-role test is an in-memory database test, not proof that production is fixed.
- Earlier reviews identified missing/primitive payment behavior and the UI issues listed above. Recheck the latest local diff before assigning implementation tickets.
- The current branch contains uncommitted work. Keep it intact and review the complete diff before making a commit or PR.
