# Lotto Runners — Intern testing tasks (2026-12-09)

## Read this first

- **The mobile app doesn't exist yet.** The ChatGPT/Codex planning (2026-12-08/09) chose React Native + Expo,
  Android-first, built in `apps/mobile/` next to the web app. Nothing has been scaffolded. Until it is, all
  testing is on the **web app at phone size (390 × 844)**, which is what the mobile app will copy.
- **Test the `develop` branch.** It has all the fix branches merged (auth flash, root loading screen,
  bank details, commission 33.33%, local DB setup, payment tables and mock endpoints).
- **Never test against production.** Follow `docs/LOCAL-DATABASE-SETUP.md` to run a local Supabase with seeded
  test accounts. If `.env` points at the live project, stop and ask Tommy.
- Don't sign up real accounts, don't enter real card or bank numbers, don't commit or push.

## Setup (each intern, once)

```powershell
git clone <repo-url> lottorunners
cd lottorunners
git checkout develop
bun install
```

Then follow `docs/LOCAL-DATABASE-SETUP.md`, start Docker Desktop + `supabase start -x logflare,vector`,
and test either:

- **On desktop (390 × 844):** `bun run dev -- --port 8082`, then open Chrome DevTools → device toolbar.
- **On a real Android phone over USB (recommended, live GPS works):** plug in your phone with USB
  debugging enabled and run `bun run mobile:usb` — see `apps/mobile/README.md` for full handover steps
  (including the Wi-Fi Chrome fallback and the Expo Go wrapper status).

Test accounts (all share the password `DEV_SEED_PASSWORD` from `src/lib/dev-seed.ts`; ask Tommy if unsure):

| Account             | Role                                      |
| ------------------- | ----------------------------------------- |
| `customer@lr.test`  | Customer                                  |
| `runner@lr.test`    | Runner, approved                          |
| `newrunner@lr.test` | Runner, still onboarding (documents step) |
| `business@lr.test`  | Business                                  |
| `admin@lr.test`     | Admin                                     |

Safety check before testing: sign in as `admin@lr.test` and open `/admin/users`. You should see only these
test accounts. **If real people appear, stop: you are on production.**

## How to report

One line per step: `Step | URL | PASS / FAIL / BLOCKED | what you saw | screenshot file`.
Then a "New issues" list: URL, steps to reproduce, what happened, what you expected, screenshot.
If you can't run a step, write BLOCKED and why. Don't guess.

## Tasks

### Intern A — Customer journey (Nexus T24, customer side)

1. Sign in as the seeded customer.
2. Book each service type: errand, taxi, delivery, truck. Check the fare estimate shows N$ and the
   platform fee line.
3. Address search: type an address and pick a suggestion. **Known bug to re-check:** suggestions can go behind
   the sticky header and pressing Enter can reset the selection.
4. Track an accepted job. After the runner completes it, rate the runner.
   Confirm the customer has **no "Mark complete" button**.
5. Activity page: view and cancel an active trip.
6. Wallet and payment screens. These bugs were found in code on 2026-12-04 and are still open on `develop`.
   Confirm each one and screenshot it (don't type a real card):
   - `/customer/wallet` says "Coming soon" but still lists fake "Recent transactions".
   - `/customer/payment-methods` opens with a sample card (name "John Carter", number and expiry filled in)
     and lets you save it as your payment method.
   - After saving a card, revisit the page: only 4 digits show in the card field, and Save is disabled
     until you retype the whole number.
   - Untick "Save my card details" and save: the old saved card is still there afterwards.

### Intern B — Runner journey (T24 runner side, T26)

1. Sign in as the seeded runner. Go online and accept the job Intern A booked.
2. Move it through en route → arrived → in progress → completed.
   **Known bugs to re-check:** "Start task" fails silently when the runner is offline; the button stays stale
   after advancing until reload; a map timeout leaves a blurred overlay over the header and bottom nav.
3. Onboarding → Banking (T26): no account number prefilled; after saving and reloading, only the last
   4 digits show. Use a fake number like `0000001234`.
4. Sign in as `newrunner@lr.test`. Onboarding → Documents and Vehicle: every field and button fits at 390px,
   the bottom buttons aren't jammed against the phone's home bar, and the "Need help with document
   verification?" line says support isn't available yet (it shouldn't look like a dead button).

### Intern C — Admin and business (T25)

1. Sign in as the seeded admin. Approve a pending runner.
2. Assign a pending job to a runner.
3. Service pricing: set the platform fee to `33.33` (two decimals must save).
4. Sign in as `business@lr.test`: post a bulk job, open invoices and spending. Invoices are known to be
   estimates with no payment link and PDF export disabled; just confirm the screens load and fit at 390px.

### Intern D — Sign-in, security and layout sweep

1. Signed out, hard-refresh `/customer/home`, `/runner/dashboard`, `/business/dashboard`, `/admin/overview`.
   Only a loading screen should show, then `/customer/signin`. No protected content, even for a split second.
2. `/customer/welcome`: all fields and the Runner/Business options fit, no sideways scroll.
   (No "Customer" option is known and waiting on a decision.)
3. As customer B, try to open and edit customer A's pending job. It must be refused.
4. Every screen visited: bottom tab bar and map controls are never covered.

## Not ready to test yet

- Real payments (PayToday keys not received), wallet top-ups and transfers, runner withdrawals.
- Anything on the mobile (Expo) app — it hasn't been built.
