# Lotto Runners usability proposal (4/10 → 8/10)

A usability-first refinement of the UI backlog in [DESIGN-LANGUAGE.md](DESIGN-LANGUAGE.md), Part 2. **Proposal only**: no UI changes, no new dependencies, no new product features. It starts from the current screens and the existing design language.

Snapshot: 2026-12-05, branch `dev/agent-integration`, local app and local Supabase only.

## How to read this

| Label      | Meaning                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Code**   | Read in the source (file:line under `src/`).                                                                                                           |
| **Screen** | Seen in the running local app, by Claude on 2026-12-05.                                                                                                |
| **AG**     | Antigravity browser evidence. **Pending:** the signed-in and P1 walkthroughs had not reported when this was written. Fill these cells from its report. |
| **[inf]**  | Inferred from code; confirm on a phone.                                                                                                                |
| **[S#]**   | Source pattern from the reference list at the end.                                                                                                     |

Sources were found and their pages confirmed through a search tool, not opened in a browser. Lines marked "interpretation" are ours, not the source's.

## 1. What "4/10" and "8/10" mean

The **current rating (4/10)** is the team's judgement. To make the target testable, it maps to standard measures:

| Measure                                                   | Benchmark                                                       | Current (estimate)                            | Target "8/10"                                    |
| --------------------------------------------------------- | --------------------------------------------------------------- | --------------------------------------------- | ------------------------------------------------ |
| SUS score per role                                        | 68 is the average of 500 studies [S-M1]                         | ≈ 50 or below (interpretation of 4/10)        | **≥ 80**                                         |
| Task completion, core tasks                               | 78% average across ≈1,200 tasks [S-M2]                          | Unknown; AG timed tasks will set the baseline | **≥ 90%**                                        |
| Single Ease Question (1–7), per task                      | ≈ 5.5 average [S-M3]                                            | Unknown; AG ease scores will set the baseline | **≥ 6.0**                                        |
| Errors per task (wrong taps, back-tracks, double submits) | Error frequency and severity is a core usability component [S8] | Unknown                                       | **≤ 1 per task; 0 data-changing errors**         |
| Median time on task                                       | Measured, not benchmarked                                       | AG baseline                                   | **≥ 30% faster** than baseline on T1, T3, T4, T6 |

**How to measure.** Run the same core tasks before and after each change, for each role. Report completion, SEQ, median time and errors per task, and a SUS score per role. Antigravity's timed tasks (T1–T8 in the P1 instructions) are a first, agent-run baseline. The real SUS target needs 5+ real users per role; see [S-M4] for sample sizes.

## 2. Core tasks per role

| Role     | Core tasks                                                                                                       | Main screens                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer | Book (errand / ride / delivery / truck); know the price; track; cancel; rate; repeat a booking                   | `/customer/home`, `choose-service`, `errand-details` / `delivery-request` / `moving-details`, `review-schedule`, `matching-runner`, `tracking-runner`, `activity`, `rate-runner` |
| Runner   | Finish onboarding; go online; judge and accept an offer; move a job through each status; see earnings and payout | `runner.onboarding.*`, `runner.dashboard`, `incoming-job-alert`, `active-job`, `earnings`                                                                                        |
| Business | Create a bulk request; check status; see spend and invoices                                                      | `business.dashboard`, `bulk-request`, `bulk-import`, `invoicing`                                                                                                                 |
| Admin    | Approve or reject runners; assign stuck jobs; change pricing safely; watch operations                            | `admin.overview`, `admin.users`, `admin.jobs`, `admin.service-pricing`                                                                                                           |

**What drags the rating down today (Code and Screen):**

- Fake data shown as real (wallet, prices, ETAs, home address, bank account).
- Main actions buried or off-screen at 390px.
- Disabled controls with no reason given.
- Several header and bottom-nav styles.
- `alert()` pop-ups instead of in-app feedback.
- Desktop-only admin and business tables.
- Little feedback while saving.

## 3. Proposals

**Priority:**

- **P1:** blocks or misleads a core task.
- **P2:** clear friction on a core task.
- **P3:** consistency and polish.

Acceptance criteria are written so Antigravity or a tester can check them at 390×844.

### Customer

**C1 — One honest price, before confirming (P1)**

- **Route:** `/customer/choose-service`, `/customer/review-schedule`
- **Evidence:**
  - Code: ride prices, ETAs and "old prices" are constants (`customer.choose-service.tsx:14-19, 140`).
  - Code: review computes its own total (`customer.review-schedule.tsx:441-447`).
  - Code: a "Platform fee N$5" line doesn't match the 15% admin setting (`:102`).
  - AG: pending (P1-4).
- **User problem:** The price can change between screens, and the breakdown contradicts the settings. People can't trust what they'll pay.
- **Recommendation:**
  - Use one fare source (the admin pricing) on every screen.
  - Show one total on the confirm screen, with the breakdown behind "How this is calculated".
  - Remove made-up ETAs and old prices.
- **Rationale:** Upfront pricing before booking [S1]; total price first, breakdown on request [S2]; visibility of system status [S7].
- **Acceptance:**
  - Price on choose-service = total on review = price saved on the job, for every service type.
  - The breakdown adds up to the total.
  - No hard-coded price or ETA in the customer flow.

**C2 — Remove fake money and fake places (P1)**

- **Route:** `/customer/wallet`, `/customer/payment-methods`, `/customer/home`
- **Evidence:**
  - Code: N$450 balance on 3 screens (`lib/customer-wallet.ts:2`).
  - Code: 3 hard-coded transactions (`wallet.tsx:50-54`).
  - Code: card form pre-filled with a sample holder and number, always "VISA" (`customer.payment-methods.tsx:23, 37-38, 168`).
  - Code: every location is labelled "Home — 123 Independence Ave" (`components/customer-home-page.tsx:49`).
  - AG: pending (P1-1, 2, 3, 5).
- **User problem:** People believe they have money, a saved card or a home address that don't exist. This breaks trust and leads to wrong bookings.
- **Recommendation:**
  - Hide the wallet balance and wallet payment until they're real, and show the payment method actually chosen.
  - Start the card form empty.
  - Label location "Current location" or the looked-up street.
  - Show honest empty states instead of samples.
- **Rationale:**
  - Designed empty states [S12].
  - Visibility of system status [S7].
  - Interpretation: placeholder data that looks real is a trust and error-prevention problem [S8]. No direct NN/g source was found.
- **Acceptance:**
  - A new account shows no balance, no transactions, no saved card and no "Home" address.
  - Every number and address on screen comes from the user or the server.

**C3 — Book in steps, one decision per step (P2)**

- **Route:** booking flow, from `errand-details` to `review-schedule`
- **Evidence:**
  - Code: review stacks 6 cards, with the total shown twice and the error shown twice (`customer.review-schedule.tsx:262-466`).
  - Code: errand-details shows pickup and drop-off errors without those fields (`customer.errand-details.tsx:261-266`).
- **User problem:** Too much on one screen, and errors point to fields the user can't see.
- **Recommendation:**
  - Keep one decision per screen.
  - The review screen shows: what, where, when, price, payment method, and one Confirm.
  - Move secondary details (fare breakdown, notes) behind expanders.
  - Remove the decorative hero and trust strip.
  - Show errors next to the field they belong to.
- **Rationale:** Staged and progressive disclosure [S10]; inline validation [S14]; recognition over recall [S8].
- **Acceptance:**
  - The review screen has at most 4 visible blocks plus Confirm, and Confirm is visible without scrolling at 390×844.
  - Every error message appears next to a visible field.
  - T1 completion is at least 90% with SEQ at least 6.

**C4 — Explain disabled buttons (P2)**

- **Route:** `/customer/review-schedule` ("Later"), booking steps
- **Evidence:** Code: Confirm stays disabled while the error text is only set on click, which can't fire (`customer.review-schedule.tsx:159-174, 480`).
- **User problem:** The button doesn't work, and the user isn't told why.
- **Recommendation:**
  - Show the reason under the button ("Choose a date and time at least 30 min from now").
  - Alternatively, keep the button enabled and show the error on tap.
- **Rationale:** Disabled buttons must explain why [S11].
- **Acceptance:** Whenever a main button is disabled, the reason is visible on screen.

**C5 — A tracking screen that answers "where is my runner and when?" (P2)**

- **Route:** `/customer/tracking-runner`, `/customer/matching-runner`
- **Evidence:**
  - Code: progress bar fixed at two-thirds (`:122`).
  - Code: a disabled "Job in progress" button used as a status label (`:183-185`).
  - Code: GPS freshness text appears twice (`:125-129, 266-271`).
  - Code: "Beep! Your runner is on the way" shown before anyone accepts (`customer.matching-runner.tsx:245-251`).
- **User problem:** Status is unclear or wrong, and the screen is cluttered.
- **Recommendation:**
  - Use a status timeline driven by the real job state (accepted → en route → arrived → in progress → completed).
  - Show the ETA, runner name and contact.
  - Keep secondary details in a bottom sheet that starts collapsed.
  - Make every status message accurate.
- **Rationale:** Visibility of system status [S7]; driver app lifecycle stages [S4]; bottom sheets for secondary content [S18].
- **Acceptance:**
  - Each job status change shows on the customer screen within 10 s, without a reload (AG measures).
  - No status text claims something the job state doesn't support.
  - The map stays at least 50% visible at 390×844 with the sheet collapsed.

**C6 — Cancel with a clear, specific confirmation (P2)**

- **Route:** `/customer/activity`, `/customer/matching-runner`
- **Evidence:** Code: cancel runs on a single tap (`activity.tsx:110-118`, `customer.matching-runner.tsx:351-358`).
- **User problem:** A stray tap cancels a real job.
- **Recommendation:**
  - Show a dialog that names the job and the consequence, with buttons "Cancel job" and "Keep job".
  - Once a runner has accepted, state any cancellation rule.
- **Rationale:** Specific, sparing confirmation dialogs [S6]; fee shown before the cancel is confirmed [S5].
- **Acceptance:**
  - Cancel always takes 2 deliberate taps on outcome-labelled buttons.
  - Choosing "Keep job" changes nothing.

**C7 — Easy repeat use (P2)**

- **Route:** `/customer/home`, `/customer/activity`, `/customer/saved-addresses`
- **Evidence:** Code: saved addresses exist as a separate screen. Booking starts from scratch each time [inf].
- **User problem:** Regular customers re-enter the same addresses and details.
- **Recommendation:**
  - Offer saved places as one-tap suggestions in the address fields.
  - Add "Book again" on completed jobs in activity, pre-filled and editable.
- **Rationale:** Saved places as shortcuts [S9]; recognition over recall [S8]; smart defaults [S15].
- **Acceptance:** A repeat errand to a saved address takes at most 50% of T1's baseline taps and time.

**C8 — In-app feedback instead of browser alerts (P2)**

- **Route:** customer-wide (`lib/user-feedback.ts:4`; `customer.delivery-request.tsx:109-113`)
- **Evidence:** Code: `window.alert` is used for status, errors and "Help". The toast component exists but is never shown.
- **User problem:** Browser alerts block the screen, look broken and can't be styled or translated.
- **Recommendation:**
  - Use the existing toast component (already in `components/ui/sonner.tsx`) for low-priority updates.
  - Keep dialogs for blocking decisions only.
  - Put help text inline.
- **Rationale:** Snackbar vs dialog guidance [S17].
- **Acceptance:** No `window.alert` calls remain in customer screens.

### Runner

**R1 — The active-job screen: one big action per state, always reachable (P1)**

- **Route:** `/runner/active-job`
- **Evidence:**
  - Code: the fixed sheet has no max height or scroll (`runner.active-job.tsx:295-403`).
  - Code: the status button has no saving state (`:185-210, 396-401`).
  - AG: pending (P1-7, P1-8).
- **User problem:** The main action can be off-screen. A double tap may skip a status. Runners use the app on the move.
- **Recommendation:**
  - Pin one primary action labelled with the next step ("I've arrived", "Start job", "Complete job").
  - Let the details scroll above it.
  - Disable the button and show progress while saving.
  - For "Complete job", require a deliberate swipe or hold.
- **Rationale:**
  - Visibility of system status prevents repeat taps [S7].
  - Driver app stages [S4].
  - Interpretation: a "nonstandard action" for consequential steps [S6].
  - Touch targets of 48px [S16].
- **Acceptance:**
  - The primary action is visible at 390×844 and 360×740 without scrolling, and is at least 48px tall.
  - A double tap advances exactly one status.
  - Completion can't be triggered by a single accidental tap.

**R2 — The job offer card: judge fast, act fast (P1)**

- **Route:** `/runner/incoming-job-alert`
- **Evidence:**
  - Code: Accept and Pass sit below 3 detail cards while the countdown runs (`runner.incoming-job-alert.tsx:184-204`).
  - Code: stops render as one run-on line (`:190, 231`).
  - AG: pending (P1-9).
- **User problem:** Runners may miss the countdown because the buttons are below the fold.
- **Recommendation:**
  - At the top: earnings for the job, pickup distance, destination and stops as a list, and the countdown.
  - Pin Accept (primary) and Pass (secondary) at the bottom.
- **Rationale:** Uber's offer card: key facts plus one prominent Accept before time runs out [S4]; destination and earnings shown before accepting [S3].
- **Acceptance:**
  - Accept is visible without scrolling at 360×740 for a 3-stop job.
  - Each stop is on its own line.
  - Earnings for the job are shown before accepting.

**R3 — Dashboard: the shift toggle first, one banner at most (P2)**

- **Route:** `/runner/dashboard`
- **Evidence:**
  - Code: up to 4 amber banners above the Shift card, and Online/Offline buttons about 36px tall (`runner.dashboard.tsx:129-243`).
  - Code: three badges stacked over the map (`:323-330`).
  - Screen: developer text "Live GPS sharing requires Lovable Cloud / Supabase" (`:142`).
- **User problem:** The one thing a runner opens the app for (go online) is buried, and the copy is meant for developers.
- **Recommendation:**
  - Put the Go online / Offline control at the top, at least 48px tall.
  - Merge the notices into one prioritised banner with plain language.
  - Show map badges as a single row of chips.
- **Rationale:** A home screen built around next actions [S20]; touch targets [S16]; system status in plain words [S7].
- **Acceptance:**
  - Go online is the first interactive control and at least 48px tall.
  - At most 1 notice banner is visible.
  - No developer or vendor wording is visible.
  - T3 SEQ is at least 6.

**R4 — Honest earnings and payout (P1)**

- **Route:** `/runner/dashboard`, `/runner/earnings`, `/runner/payout-details`
- **Evidence:**
  - Code: a default bank account and "Next payout Fri" are shown when nothing is saved (`lib/runner-workflow.ts:35-64`, `runner.dashboard.tsx:329`).
  - Screen: a masked account was shown on a test runner with no banking saved.
  - Code: the earnings chart overflows at 390px [inf] (`runner.earnings.tsx:94-107`).
- **User problem:** Runners see a payout account and a payout date that aren't theirs.
- **Recommendation:**
  - With no banking saved, show "Add payout account".
  - Remove the hard-coded payout day.
  - Show a per-job breakdown: fare, platform fee, your share.
  - Make the chart readable at 390px.
- **Rationale:** Clear earnings per trip and an explanation of what the estimate leaves out [S3]; empty states [S12].
- **Acceptance:**
  - A runner without banking sees no account number and no payout date.
  - Each completed job shows fare, fee and the runner's share, which add up.

**R5 — Onboarding that tells runners what's missing (P2)**

- **Route:** `runner.onboarding.*`
- **Evidence:**
  - Code: Continue is disabled with no reason (`banking:138`, `documents:265`, `vehicle:169`, `training:94`).
  - Code: a "Sample photography view" label (`documents.tsx:175`).
  - Code: ID says front and back but offers one slot (`:223-232`).
- **User problem:** Runners get stuck without knowing which field blocks them. Unclear document requirements cause rejections.
- **Recommendation:**
  - List the missing items above Continue.
  - Validate each field after it's filled in.
  - Add a separate front and back slot for ID.
  - Use real copy.
  - Labels above fields, with the right keyboard (numbers for account and branch).
- **Rationale:** Explain disabled buttons [S11]; inline validation, not premature [S14]; mobile form guidance [S15]; staged steps [S10].
- **Acceptance:**
  - Each onboarding step shows what's missing whenever Continue is disabled.
  - Numeric fields open the numeric keyboard.
  - A new user completes onboarding first time without help (AG).

### Business

**B1 — Hide what isn't built; make the next action obvious (P2)**

- **Route:** `/business/bulk-request`, `/business/invoicing`, `/business/dashboard`
- **Evidence:**
  - Code: a whole "Dispatch options" section of disabled "coming soon" controls (`business.bulk-request.tsx:196-234`).
  - Code: the main button and form error sit at the bottom.
  - Code: the PDF button is disabled on every invoice row (`business.invoicing.tsx:84`).
- **User problem:** Dead controls crowd out the real task, and business users can't tell what works.
- **Recommendation:**
  - Remove unbuilt controls from view until they ship.
  - Pin "Submit request" at the bottom.
  - Show errors at the field.
  - Lead the dashboard with "New request" and the active jobs.
- **Rationale:** Progressive disclosure [S10]; next-action home base [S20]; disabled buttons [S11].
- **Acceptance:**
  - No visible disabled "coming soon" controls.
  - Submit is reachable without scrolling back up.
  - T8 completion is at least 90%.

**B2 — Readable lists on a phone (P2)**

- **Route:** `/business/invoicing`
- **Evidence:** Code: the table is forced to `min-w-[620px]` (`business.invoicing.tsx:57`).
- **User problem:** The table needs sideways scrolling at 390px.
- **Recommendation:** Below `sm`, show each invoice as a card with period, amount and status. Keep the table on larger screens.
- **Rationale:** Mobile tables: help people find the slice they need [S19].
- **Acceptance:** No horizontal scrolling on `/business/invoicing` at 390px.

### Admin

**A1 — Overview = what needs me now (P2)**

- **Route:** `/admin/overview`
- **Evidence:**
  - Code: KPI tiles come after the map and table, and the pending count appears 3 times (`admin.overview.tsx:98, 115, 156-175, 212`).
  - Code: the table is forced to `min-w-[32rem]` (`:121`).
- **User problem:** Admins scroll past the map to find pending approvals and stuck jobs.
- **Recommendation:**
  - At the top: counts for pending approvals and unassigned jobs, each linking to its filtered list.
  - Map below.
  - Cards instead of a table on phones.
- **Rationale:** Next-action home base [S20]; mobile tables [S19].
- **Acceptance:**
  - Pending approvals and unassigned-job counts are visible without scrolling and link to the filtered lists.
  - Each count appears once.

**A2 — Approve or reject with evidence and confirmation (P2)**

- **Route:** `/admin/users`
- **Evidence:**
  - Code: Approve and Reject act immediately, with no document preview (`admin.users.tsx:405`).
  - Code: ride-category editing exists only at `lg` (`:466-486`).
  - Code: the table is forced to `min-w-[36rem]` (`:366`).
  - Screen: the admin's role shows as "Customer".
- **User problem:** Admins decide without seeing documents, and a mis-tap rejects a runner.
- **Recommendation:**
  - Open a runner detail sheet: documents, vehicle, status, then Approve or Reject.
  - Reject asks for a reason in a confirmation.
  - Use cards on phones.
  - Show "Admin" correctly.
- **Rationale:** Specific confirmations for consequential actions [S6]; recognition over recall [S8].
- **Acceptance:**
  - Documents are visible before deciding.
  - Reject needs a confirmation with a reason.
  - All admin actions are available at 390px.
  - T6 SEQ is at least 6.

**A3 — Assign jobs from a phone (P2)**

- **Route:** `/admin/jobs`
- **Evidence:** Code: the detail panel renders below the whole list (`admin.jobs.tsx:108-221`) [inf: tapping a row looks like nothing happens].
- **User problem:** On a phone, admins can't see what they selected.
- **Recommendation:** Open job details and Assign in a bottom sheet on phones.
- **Rationale:** Bottom sheets for secondary content [S18]; status visibility [S7].
- **Acceptance:** Tapping a job opens its details in view, and assign takes at most 3 taps.

**A4 — Safe pricing changes (P2)**

- **Route:** `/admin/service-pricing`
- **Evidence:** Code: one Save button at the top that applies immediately, with no unsaved indicator (`admin.service-pricing.tsx:42, 55`).
- **User problem:** Admins can't tell what changed, and prices go live with one tap.
- **Recommendation:**
  - Use a sticky save bar showing the number of unsaved changes, with Discard.
  - Confirm before publishing price changes, listing what changes.
  - Group settings into sections that can expand.
- **Rationale:** Progressive disclosure [S10]; specific confirmation [S6]; system status [S7].
- **Acceptance:**
  - Unsaved changes are always visible.
  - Saving shows what will change.
  - Discard restores the saved values.
  - T7 has zero errors.

### All roles

**X1 — Consistent navigation and headers (P3)**

- **Evidence:**
  - Code: two bottom-nav styles (`components/bottom-tab-bar.tsx` vs `components/runner-bottom-nav.tsx`).
  - Code: hand-built headers without back-button labels (DESIGN-LANGUAGE.md backlog #29).
- **Recommendation:**
  - Use `CustomerFlowHeader` on every customer sub-page.
  - Give both bottom navs the same structure: 3–5 tabs, same active style, at least 48px targets.
- **Rationale:** Navigation bar with 3–5 destinations [S18]; predictable navigation [S8].
- **Acceptance:** Every back button has an accessible name, and both navs pass a 48px target check.

**X2 — Readable, accessible forms (P2)**

- **Evidence:** Code: labels not linked to inputs (DESIGN-LANGUAGE.md backlog #28); 32px +/- buttons (`customer.moving-details.tsx:111-129`).
- **Recommendation:**
  - Visible labels above fields, linked with `htmlFor` and `id`.
  - Input types matched to the data (tel, email, number).
  - Targets at least 44px, and 48px for primary actions.
- **Rationale:** Mobile forms [S15]; target sizes [S16]; inline validation [S14].
- **Acceptance:**
  - An automated check finds zero unlabelled inputs on core screens.
  - No interactive target is under 44px on core screens.

**X3 — Status colors that mean the same everywhere (P3)**

- **Evidence:** Code: admin, business, customer and tracking each color job statuses differently (DESIGN-LANGUAGE.md §8).
- **Recommendation:** Use one status map through `StatusPill` (pending neutral, in-flight primary, completed success, cancelled danger), always with a text label.
- **Rationale:** Consistency and standards [S8]; don't rely on colour alone [S22].
- **Acceptance:** One status map used on all screens, and every status shows text.

**X4 — Slow and offline connections (P2)**

- **Evidence:**
  - Code: shimmer and Skeleton exist but are rarely used (DESIGN-LANGUAGE.md §8).
  - Code: no offline banner on customer or runner flows [inf].
  - Context: users on mid-range Android phones and patchy data.
- **Recommendation:**
  - Skeletons for lists.
  - An explicit "Finding a runner…" state.
  - An offline banner with retry.
  - "Last updated" on tracking.
  - Runner status taps that are kept and retried when the connection returns.
- **Rationale:** Loading feedback that matches the wait [S13]; offline UX guidance [S22]; building for low connectivity [S21].
- **Acceptance:**
  - With the network throttled to "Slow 3G", every core screen shows loading feedback within 1 s.
  - With the network off, an offline message appears and no action fails silently.

## 4. Order of work (Suggestion)

1. **Trust first:**
   - C1 (honest price)
   - C2 (no fake money or places)
   - R4 (honest payout)
2. **Core actions reachable and safe:**
   - R1 (active-job action)
   - R2 (offer card)
   - C6 (cancel confirmation)
   - C4 and R5 (explain disabled buttons)
3. **Clarity:**
   - C3 (booking steps)
   - C5 (tracking)
   - R3 (runner dashboard)
   - A1 (admin overview)
   - A2 (approve with evidence)
   - A4 (safe pricing)
4. **Repeat use and robustness:**
   - C7 (book again)
   - C8 (in-app feedback)
   - X4 (slow connections)
   - B1 (hide unbuilt)
5. **Consistency:**
   - X1 (navigation)
   - X2 (forms)
   - X3 (status colors)
   - B2, A3 (phone layouts)

Measure the core tasks (section 1) after each group. Stop and re-plan if a group doesn't move completion or SEQ.

**Out of scope for this proposal:** real payments, notifications, chat, new services, visual restyling (no glassmorphism or decorative trends), new dependencies.

## 5. Sources

Usability patterns:

| #   | Pattern                                     | Source                                                                                                                                                                                                                                      |
| --- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | Upfront price before confirming             | Uber, Upfront Pricing — https://www.uber.com/us/en/marketplace/pricing/upfront-pricing/ ; https://www.uber.com/ng/en/blog/ufp/                                                                                                              |
| S2  | Total first, breakdown on request           | Airbnb Newsroom — https://news.airbnb.com/total-price-display-is-now-standard-globally ; https://news.airbnb.com/airbnb-is-introducing-total-price-display-and-updating-guest-checkout                                                      |
| S3  | Earnings and destination before accepting   | Uber Ghana — https://www.uber.com/gh/en/blog/see-your-destination-before-accepting-a-ride/                                                                                                                                                  |
| S4  | Offer card with countdown; trip stages      | Uber Driver app guide — https://www.uber.com/us/en/drive/driver-app/                                                                                                                                                                        |
| S5  | Fee shown before confirming a cancel        | Uber Help — https://help.uber.com/riders/article/am-i-charged-for-cancelling?nodeId=24e75a3b-cf44-44e4-abae-8c2dce3b07a3                                                                                                                    |
| S6  | Specific, sparing confirmation dialogs      | NN/g — https://www.nngroup.com/articles/confirmation-dialog/                                                                                                                                                                                |
| S7  | Visibility of system status                 | NN/g — https://www.nngroup.com/articles/visibility-system-status/                                                                                                                                                                           |
| S8  | 10 usability heuristics                     | NN/g — https://www.nngroup.com/articles/ten-usability-heuristics/                                                                                                                                                                           |
| S9  | Saved places as shortcuts                   | Uber — https://www.uber.com/us/en/ride/how-it-works/saved-places/                                                                                                                                                                           |
| S10 | Progressive and staged disclosure           | NN/g — https://www.nngroup.com/articles/progressive-disclosure/                                                                                                                                                                             |
| S11 | Disabled buttons must explain why           | NN/g — https://www.nngroup.com/topic/buttons/ ; https://www.nngroup.com/articles/button-states-communicate-interaction/                                                                                                                     |
| S12 | Designed empty states                       | NN/g — https://www.nngroup.com/articles/empty-state-interface-design/                                                                                                                                                                       |
| S13 | Loading feedback                            | NN/g — https://www.nngroup.com/articles/skeleton-screens/                                                                                                                                                                                   |
| S14 | Inline validation, not premature            | Baymard — https://baymard.com/research-articles/inline-form-validation                                                                                                                                                                      |
| S15 | Mobile form inputs and defaults             | Luke Wroblewski, _Mobile First_ ch. 6 — https://www.lukew.com/mobilefirst/08-chapter-6/index.html                                                                                                                                           |
| S16 | Touch target sizes                          | W3C WCAG 2.2 — https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html ; Apple HIG — https://developer.apple.com/design/human-interface-guidelines/buttons ; Material — https://m3.material.io/foundations/designing/structure |
| S17 | Snackbar vs dialog                          | Material 3 — https://m3.material.io/components/snackbar/guidelines ; https://m3.material.io/components/dialogs/guidelines                                                                                                                   |
| S18 | Navigation bar; bottom sheets               | Material 3 — https://m3.material.io/components/navigation-bar ; https://m3.material.io/components/bottom-sheets                                                                                                                             |
| S19 | Mobile tables                               | NN/g — https://www.nngroup.com/articles/mobile-tables/                                                                                                                                                                                      |
| S20 | Next-action home base                       | Airbnb 2021 Release — https://news.airbnb.com/2021-release                                                                                                                                                                                  |
| S21 | Low connectivity and older Android phones   | Uber Engineering, Uber Lite — https://www.uber.com/us/en/blog/engineering-uber-lite/                                                                                                                                                        |
| S22 | Offline UX; multiple cues, not colour alone | web.dev — https://web.dev/articles/offline-ux-design-guidelines                                                                                                                                                                             |

Measurement:

| #    | Topic                       | Source                                                                                                              |
| ---- | --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| S-M1 | SUS average = 68            | MeasuringU — https://measuringu.com/sus/ ; https://measuringu.com/interpret-sus-score/                              |
| S-M2 | Task completion average 78% | MeasuringU — https://measuringu.com/task-completion/                                                                |
| S-M3 | SEQ average ≈ 5.5           | MeasuringU — https://measuringu.com/seq10/ ; NN/g — https://www.nngroup.com/articles/measuring-perceived-usability/ |
| S-M4 | SUS sample sizes            | MeasuringU — https://measuringu.com/sample-sizes-for-sus-ci/                                                        |

**Not sourced, so not used as evidence:** DoorDash or Uber Eats order-tracking design (no primary source found); swipe or hold-to-confirm from a ride-hailing primary source (NN/g S6 used instead).
