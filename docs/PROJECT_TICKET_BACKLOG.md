# Lotto Runners — Draft Ticket Backlog

These are proposed local-development tickets from the findings discussed so far. They are not posted to Nexus or GitHub and have no invented ticket IDs. Confirm each against the current branch before implementation. Keep work uncommitted until reviewed; do not touch production.

## Core signed-in journeys

- [ ] **QA — Complete customer-to-runner job lifecycle**  
       **Owner:** Nyasha (tester) · **Priority:** P0  
       **Done when:** Using local test accounts, customer creates a job; runner sees it, accepts it, progresses every status, and completes it; customer sees each update without unexpected reloads; both histories show the final state. Record route, account role, expected/actual result, timing, and screenshots. Include cancellation as a separate path.

- [ ] **QA — Verify admin approval and job assignment**  
       **Owner:** Nyasha (tester) · **Priority:** P1  
       **Done when:** New runner completes onboarding, admin approves through the UI, approved runner becomes eligible, and admin assignment appears for that runner. Verify no unrelated account data is visible.

- [ ] **QA — Verify business bulk request and invoice flow**  
       **Owner:** Nyasha (tester) · **Priority:** P1  
       **Done when:** A business test account creates and reviews a bulk request; record which invoice, receipt, and spending actions work versus placeholders.

## Usability and responsive UI

- [ ] **QA — Local visual audit across roles and viewport sizes**  
       **Owner:** Antigravity for browser evidence; Nyasha can reproduce findings · **Priority:** P1  
       **Done when:** Customer, runner, business, and admin key journeys are checked at phone, tablet, and desktop widths. Each issue has a route, viewport, screenshot, severity, reproduction steps, and expected result. Prioritize usability, clear primary actions, predictable navigation, readable forms, and uncluttered layouts before decoration. No UI redesign is included in this audit ticket.

- [ ] **UX — Fix verified responsive and usability defects**  
       **Owner:** Claude/developer · **Priority:** P1  
       **Done when:** Verified audit findings are grouped into small changes; primary actions are easy to find, secondary detail is grouped or collapsed when useful, mobile safe areas work, and no text or controls are clipped or hidden. Keep existing product behavior unless a separate decision changes it.

- [ ] **UX — Remove misleading runner banking defaults and repair help action**  
       **Owner:** Claude/developer · **Priority:** P1  
       **Done when:** Banking fields contain no realistic prefilled values; examples are clearly fake and non-sensitive; help opens a useful destination or is removed; phone keyboard and footer do not cover form actions.

## Security and data correctness

- [ ] **Review — Confirm profile-role migration and all profile write paths**  
       **Owner:** Lead/Claude · **Priority:** P1  
       **Done when:** Current migration and client/server call sites are reviewed; tests cover self-promotion, signup metadata, own email/role updates, and authorized admin approval. The reported PGlite suite is 18/18 passing; rerun if the migration changes. Production application is a separate lead decision.

- [ ] **Decision and fix — Restrict updates to unassigned pending jobs**  
       **Owner:** Lead, then Claude/developer · **Priority:** P1  
       **Done when:** Product rules specify which role may edit which pending-job fields; regression tests prove allowed updates and reject unauthorized status, owner, or assignment changes. Keep separate from the profile migration.

- [ ] **Review — Prevent stale sync from restoring cancelled or older jobs**  
       **Owner:** Claude/developer · **Priority:** P1  
       **Done when:** Local/remote merge behavior preserves the newest authoritative status and cannot resurrect a cancelled job; add focused regression coverage.

- [ ] **Security — Protect runner document uploads**  
       **Owner:** Claude/developer · **Priority:** P2  
       **Done when:** Bucket visibility, owner paths, allowed file types, size limits, and error handling are documented and tested using local storage. Decide whether identity documents must be private before implementation.

## Payments and unfinished features

- [ ] **Decision — Select payment provider and development mode**  
       **Owner:** Lead · **Priority:** P1  
       **Done when:** Provider, Namibia-supported methods, sandbox access, fees, commission, refunds, and payment responsibility are decided. Do not use keys from old product PDFs.

- [ ] **Payment — Build a safe sandbox checkout after provider decision**  
       **Owner:** Claude/developer · **Priority:** P2  
       **Done when:** Success, failure, cancellation, retry, and duplicate-submit cases work with sandbox or a clearly labeled local mock; card entry uses hosted fields/tokenization; no full card number or CVV is stored by the app.

- [ ] **Payment — Replace placeholder wallet, payout, and invoice behavior**  
       **Owner:** Claude/developer · **Priority:** P2  
       **Done when:** Fake balances, payout dates, settlement batches, and disabled receipt actions are either removed or replaced by real backed states. Wallet transfers, top-ups, invoices, and receipts are linked to explicit payment records or clearly marked unavailable.

- [ ] **Product — Decide chat and notifications for first usable release**  
       **Owner:** Lead · **Priority:** P2  
       **Done when:** Required user notifications and chat events are listed, current placeholders are identified, and implementation is separated into scoped tickets.

## Intern testing tickets — current develop branch

These are draft ticket descriptions for Nexus; no ticket IDs or assignments have been created. Start with Nyasha on the safe, repeatable checks. Every test uses synthetic data in the confirmed local development environment. Do not create accounts, submit real payments, upload real identity documents, or test against production.

- [ ] **QA — Confirm the local test environment before testing**  
       **Owner:** Intern tester · **Priority:** P0 · **Effort:** XS  
       **Done when:** Open the local app URL supplied by the lead, sign in only with a lead-provided test account, and confirm requests in the browser Network panel go to the local/test backend. Do not open or print `.env` files or keys. If any request targets a production host or the backend cannot be identified, stop and report the URL and time; do not continue the test.

- [ ] **QA — Smoke-test customer booking on mobile**  
       **Owner:** Nyasha · **Priority:** P1 · **Effort:** S  
       **Done when:** At 390px width, check the customer home and booking flow for errand, ride, delivery, and truck. Check required fields, address suggestions, schedule choice, fare breakdown, multi-stop controls where available, back navigation, and validation messages. Use synthetic locations and stop before any real payment. Record route, steps, expected/actual result, screenshot, and severity for each defect.

- [ ] **QA — Check runner onboarding with synthetic photos**  
       **Owner:** Nyasha · **Priority:** P1 · **Effort:** S  
       **Done when:** At phone width, walk through profile, vehicle, service categories, training, document/photo upload, and banking screens with fake data and sample images only. Check required-field errors, image preview, upload progress, retry, save/resume, keyboard coverage, and footer access. Do not use real IDs, bank details, or personal photos; report any screen that requests them during testing.

- [ ] **QA — Verify runner job progress and customer tracking**  
       **Owner:** Intern tester · **Priority:** P1 · **Effort:** S  
       **Done when:** Using a seeded local job, test the intended pending → accepted → en route → arrived → in progress → completed path, plus cancellation if available. Verify the runner’s actions, customer tracking, status updates after reload, location/map states, and final history. Record where a status is blocked, duplicated, delayed, or requires an unexpected reload. Use simulated location; do not contact a real customer or runner.

- [ ] **QA — Check admin runner approval and job assignment**  
       **Owner:** Intern tester · **Priority:** P2 · **Effort:** S  
       **Done when:** With a lead-provided local admin and test runner account, verify the review screen, approval/rejection feedback, and assignment flow. Confirm the runner sees only eligible assigned work. Do not change roles, approval state, or production data outside the documented test flow; capture errors and screenshots.

- [ ] **QA — Smoke-test business bulk jobs and invoices**  
       **Owner:** Intern tester · **Priority:** P2 · **Effort:** S  
       **Done when:** With a local business test account, create and review a synthetic bulk request. Check validation, job list/history, spending totals, invoice/receipt links, and empty/error states. Clearly label anything that is a placeholder or not backed by a local record; do not trigger a real payment.

- [ ] **QA — Reproduce Antigravity’s logged-in UI findings**  
       **Owner:** Nyasha · **Priority:** P1 · **Effort:** XS  
       **Done when:** On the same local build and viewport noted in the Antigravity report, try the customer address-suggestion overlap, runner active-job map timeout overlay, and offline “Start task” behavior. For each, mark reproducible/not reproducible, include exact steps and a screenshot, and note browser/device width. Do not attempt a code fix in this ticket.

- [ ] **Onboarding — Submit a concise first QA report**  
       **Owner:** Nyasha · **Priority:** P2 · **Effort:** XS  
       **Done when:** Combine results from one assigned QA ticket into a short report with build/environment, test account role (never password), route, viewport, steps, expected/actual result, evidence, and severity. Separate confirmed defects from questions. Ask the lead to review the report before opening or changing a Nexus ticket.

## Release readiness

- [ ] **CI — Establish the current test, type-check, lint, and build baseline**  
       **Owner:** Claude/developer · **Priority:** P1  
       **Done when:** Checks run on the current branch; existing baseline failures are distinguished from new failures; no new errors are introduced.

- [ ] **CI — Add pull-request checks after the baseline is recorded**  
       **Owner:** Claude/developer · **Priority:** P2  
       **Done when:** CI runs unit tests, type-check, lint, and build without using production credentials or data. Integration tests require local or dedicated test Supabase settings.

## Working assumptions

- All testing in this backlog is local with synthetic test accounts and data.
- Antigravity owns visible browser evidence; Claude owns implementation after findings are confirmed.
- Nyasha is initially assigned small GitHub onboarding and testing tickets, not migrations, secrets, payment implementation, or production operations.
- This list is compiled from findings retained in the current conversation. Reconcile it against the full audit before calling it exhaustive.
