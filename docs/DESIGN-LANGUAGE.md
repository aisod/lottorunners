# Lotto Runners design language

What the app already looks like, written down so developers and Nyasha build new screens the same way. This is **not** a redesign or a new brand: every rule below comes from the existing code. Part 2 is a separate, prioritized UI/UX backlog.

Snapshot: 2026-12-05, branch `dev/agent-integration`. Paths are under `src/`.

**Evidence labels used in this document**

- **Code**: read in the source, with file:line.
- **Screen**: seen in the running local app (local Supabase, 2026-12-05).
- **Suggestion**: a recommendation, not a fact.
- **[inf]**: inferred from code about how it renders; check on a phone before acting.

---

## Part 1 — The design language as it exists

### 1. Color

**Code.** All tokens live in `styles.css` as oklch values sharing one brand hue, `--brand-hue: 258` (`styles.css:67`), exposed to Tailwind through `@theme inline` (`styles.css:14-62`). The file header already says to use semantic tokens, not hard-coded colors (`styles.css:11`).

| Token                              | Role                                  | Value (light)                               |
| ---------------------------------- | ------------------------------------- | ------------------------------------------- |
| `primary`                          | Brand blue, main actions, active nav  | ≈ #2563EB (`styles.css:77-78`)              |
| `accent` / `primary-glow` / `ring` | Lighter blue, focus rings, highlights | ≈ #3B82F6                                   |
| `background`                       | Page                                  | near-white, slightly cool                   |
| `card` / `popover`                 | Surfaces                              | white                                       |
| `secondary` / `muted`              | Quiet fills, inactive chips           | very light grey                             |
| `muted-foreground`                 | Secondary text                        | mid grey                                    |
| `destructive`                      | Errors, cancel, SOS                   | red                                         |
| `success`                          | Completed / positive (custom token)   | green (`styles.css:95`)                     |
| `border` / `input`                 | Hairlines, field borders              | light grey                                  |
| `chart-1…5`                        | Charts                                | primary, accent, teal-blue, orange, success |

Gradients and shadows: `--gradient-primary`, `--gradient-accent`, `--gradient-sheet`, `--gradient-auth`, `--shadow-card`, `--shadow-sheet`, `--shadow-glow` (`styles.css:118-125`). A dark theme is defined (`styles.css:130-153`) but nothing switches it on [inf: effectively unused].

**Rules (Suggestion, based on the above):**

- Use tokens: `bg-card`, `text-primary`, `text-muted-foreground`, `border-border`, `text-destructive`, `bg-success/…`. Do not add hex values, `bg-white`, or palette classes like `amber-*` / `neutral-*`.
- Warnings currently use Tailwind `amber-*` (≈25 uses, e.g. `runner.dashboard.tsx:130-164`) because there is no warning token. Until one is added, reuse the existing amber pattern rather than inventing another.

### 2. Typography

**Code.**

- One family: Plus Jakarta Sans for everything (`styles.css:60-61`), loaded at weights 400–800 (`routes/__root.tsx:62`).
- Body 15px / 1.5 (`styles.css:168`). `h1` and `h2` have clamp sizes (`styles.css:175-189`).

| Use                                  | Pattern in code                                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Console page title                   | `text-2xl font-black tracking-tight text-primary sm:text-3xl` (`components/portal-primitives.tsx:138`) |
| Flow header title (customer booking) | `text-base font-black tracking-tight text-primary` (`components/customer-flow-header.tsx:38`)          |
| Section title                        | `text-lg font-bold` (`portal-primitives.tsx:110`)                                                      |
| Body                                 | `text-sm` (most common size, ~400 uses)                                                                |
| Caption / meta                       | `text-xs text-muted-foreground`                                                                        |
| Eyebrow label                        | `text-xs font-semibold uppercase tracking-[0.22em]` (`portal-primitives.tsx:21`, ~89 uses)             |
| Key numbers (fares, KPIs)            | `text-2xl`/`text-3xl font-black` (`portal-primitives.tsx:69`)                                          |

**Rules (Suggestion):**

- Use the patterns above, preferably via `PortalSection` / `CustomerFlowHeader` / `portal-primitives`, rather than new one-off title styles.
- Prefer `font-extrabold` (800) over `font-black` (900). Weight 900 isn't loaded, so the browser fakes it (26 uses) [inf].
- Add `tabular-nums` to changing money/time values (used only 4 times today).

### 3. Spacing and layout

**Code.**

- **Customer pages** use `CustomerPageShell` (`components/customer-page-shell.tsx`):
  - widths `sm` = `max-w-md`, `md` = `max-w-2xl` (default), `lg`, `xl`, `full` (`:6-12`)
  - padding `px-4 sm:px-6` (`:57`)
  - sticky header `h-16` (`:109`)
- **Bottom nav clearance:** `pb-[calc(5.5rem+env(safe-area-inset-bottom))]` (`customer-page-shell.tsx:39, 54`).
- **Fixed footers:** `pb-[max(1rem,env(safe-area-inset-bottom))]` (`:83`).
- **Card padding:** mostly `p-4` (~140 uses), then `p-5`. `PortalSection` uses `px-5 py-5` (`portal-primitives.tsx:108-115`).
- **Gaps:** `gap-3` is the default rhythm (~109 uses).
- **Console content:** `p-4 sm:p-5 lg:p-6` (`components/console-shell.tsx`).

**Rules (Suggestion):**

- Build customer screens inside `CustomerPageShell`. Don't hand-roll `pb-28`/`pb-32`/`pb-36`; use the shell's footer and bottom-nav padding so content never sits under a bar.
- Card padding `p-4` on phones (`sm:p-5` if needed), and `gap-3` between stacked items.
- Any fixed bar must include the safe-area padding above.

### 4. Radii and surfaces

**Code.**

- **Radius:** base `--radius: 1.125rem` (18px; `styles.css:65`). In practice `rounded-xl` (~138 uses) is for controls and `rounded-2xl` (~118) for cards.
- **Card:** `rounded-2xl border-border/80 bg-card shadow-card` (`components/ui/card.tsx:9`).
- **Portal surfaces:** `rounded-2xl border bg-card/90 shadow-sm` (`portal-primitives.tsx:51, 107`).
- **Bottom sheet:** `rounded-t-3xl`, with sheet gradient and shadow and a grab handle (`components/bottom-sheet.tsx:15-22`).
- **Floating bars:** `bg-background/95 backdrop-blur` (`customer-page-shell.tsx:77`).

**Rules (Suggestion):**

- Controls (buttons, inputs, chips) use `rounded-xl`; cards and panels use `rounded-2xl`; sheets use `rounded-t-3xl`; pills use `rounded-full`.
- Use `shadow-card` for cards; avoid new `shadow-[...]` values (24 exist).

### 5. Controls

**Code.**

- **Button** (`components/ui/button.tsx:8-25`): `rounded-xl font-semibold`, press scale. Sizes: default `h-10`, `sm` `h-9`, `lg` `h-12`, `icon` `h-10`.
  - Pages usually make the main action `h-12 w-full` by className instead of `size="lg"` (`customer.choose-service.tsx:159`).
  - There are 63 raw `<button>`s alongside 116 `<Button>`s.
- **Inputs:**
  - `Input` is `h-11 rounded-xl bg-card` (`components/ui/input.tsx:9`).
  - Sign-in and sign-up use `AuthField`: `h-12`, leading icon, hard-coded `neutral` colors (`components/auth-field.tsx:29-31`).
- **Choice chips:** active is `bg-primary` and inactive is `bg-secondary text-primary` (`components/service-selector.tsx:77-83`).
- **Icons:** `lucide-react` everywhere, except the customer tab bar (inline SVG, `components/bottom-tab-bar.tsx:7-46`) and map markers/ratings (emoji, `lib/map-icons.ts`).
- **Feedback:** a toast component exists (`components/ui/sonner.tsx`) but `<Toaster>` is never mounted. Feedback uses `window.alert` (`lib/user-feedback.ts:4`).

**Rules (Suggestion):**

- Main action per screen: one `<Button size="lg" className="w-full">` (`h-12`). Secondary actions: `variant="outline"` or `ghost`. Don't create new raw `<button>` styles.
- Tap targets are at least 40px high (`h-10`); primary at `h-12`.
- Form fields: `Input` + `Label` with `htmlFor`/`id`. Icon-only buttons need an `aria-label`.
- Use `lucide-react` icons.

### 6. Navigation

**Code.**

- **Customer:** bottom tab bar Home / Activity / Wallet / Profile (`components/bottom-tab-bar.tsx`), 11px labels, active `bg-secondary text-primary`, `z-[1200]`.
- **Runner:** bottom nav Home / Active / Earnings / Account (`components/runner-bottom-nav.tsx`), glass surface, active `bg-primary/12 rounded-2xl`, `z-50`.
- **Admin and business:** console shell with a 256px sidebar that becomes an off-canvas drawer below `lg` (`components/console-shell.tsx`). Nav items `rounded-xl px-4 py-3 text-sm font-semibold`, active `bg-primary`.
- **Booking flow headers:** `CustomerFlowHeader`, with a round back button (correctly labelled for screen readers), centered title and logo slot (`components/customer-flow-header.tsx:29-41`).
- **Map screens:** `AppHeader`, absolutely positioned over the map (`components/app-header.tsx:26`).

**Rules (Suggestion):**

- Customer sub-pages use `CustomerFlowHeader`; don't build new centered headers (several routes do: `activity.tsx:194`, `customer.payment-methods.tsx:62`).
- Keep one bottom nav per role, and don't add pages that hide content under it.

### 7. Maps

**Code.**

- **Setup:** react-leaflet with OpenStreetMap tiles. Zoom control off, default center Windhoek (`components/live-map.tsx:52, 85-93`). Client-only, with a shimmer placeholder while loading (`components/live-map-client.tsx:19-29`).
- **Markers** (`lib/map-icons.ts`, `styles.css:247-282`):
  - user: pulsing blue dot
  - runner: 38px circle with emoji, glowing when active
  - pickup: primary-coloured pin
  - destination: amber pin
- **Route lines:** dashed navy; the runner-to-pickup leg is amber (`live-map.tsx:126-142`).
- **Controls:** Leaflet controls and attribution are restyled (`styles.css:214-240`).
- **Layering:** bottom sheets `z-[1000]` sit over the map and under the tab bar `z-[1200]`.

**Rules (Suggestion):** keep map overlays (badges, ETA cards) in a single row or a collapsible sheet so the map stays visible at 390px, and never place controls under the bottom sheet or tab bar.

### 8. Status and feedback

**Code.**

- **Status pills:** `StatusPill` is `rounded-full text-[11px] font-bold uppercase` with tones neutral / primary / success / warning / danger (`portal-primitives.tsx:131, 246-251`).
- **Status colors are not consistent across screens:**
  - Admin colors everything except pending and cancelled as primary (`admin.jobs.tsx:27-31`).
  - Business colors in-flight jobs as warning and completed as primary (`business.dashboard.tsx:166-171`).
  - Customer activity colors every status primary (`activity.tsx:92`).
  - Trip tracking is always green (`components/trip-tracking.tsx:94-95`).
- **Empty states:** a plain line of `text-sm text-muted-foreground`.
- **Loading:** `.shimmer` utility and Skeleton (rare), `Loader2` spinners. Animations respect reduced motion (`styles.css:306-364`).
- **Errors:** `text-destructive` (~71 uses).

**Suggested single status map** (for reuse everywhere through `StatusPill`):

| Job status                                       | Tone    |
| ------------------------------------------------ | ------- |
| `pending`                                        | neutral |
| `accepted`, `en_route`, `arrived`, `in_progress` | primary |
| `completed`                                      | success |
| `cancelled`                                      | danger  |

### 9. Responsive rules

**Code.**

- **At 390px:** everything is a single column with a bottom nav.
- **`sm`:** portal blocks go from column to row (`portal-primitives.tsx:18, 108`).
- **`lg`:** console sidebars pin (`lg:pl-64`), and bottom bars widen to `lg:max-w-2xl`.
- **Desktop customer pages:** a tinted or auth-gradient background (`customer-page-shell.tsx:37, 51`).

**Rules (Suggestion):**

- Design at 390px first, and check that the bottom tab bar, fixed footers and map controls don't cover content.
- Tables need a mobile layout (stacked cards) rather than a forced `min-w-[…]` with horizontal scroll.

### 10. Known inconsistencies (Code)

- **Two bottom navs** with different z-index, surface, active style and icon source.
- **Console headers:** admin `h-16` vs business `h-14`.
- **Sidebar color:** the `--sidebar` token (dark navy) is unused. Admin hard-codes `#eef3ff` (`console-shell.tsx:126`), business uses `bg-white`.
- **Off-brand colors:** console gradients and several glows use non-brand values (`rgba(0,93,152,…)`, hue 248 or 265).
- **Primary actions** are built three ways (`h-12 rounded-xl`, `py-4 rounded-2xl`, `h-14`).
- **Inputs:** `Input` (token colors) vs `AuthField` (neutral palette).
- **Status colors** differ by screen (see §8).
- **Toasts** exist but `alert()` is used.

---

## Part 2 — Prioritized UI/UX backlog

> **Usability-first ordering:** [USABILITY-PROPOSAL.md](USABILITY-PROPOSAL.md) regroups these items by role and task. It adds source-backed rationale and measurable acceptance criteria, and defines the 4/10 → 8/10 target. Use it to plan the work; this table stays as the full issue list.

**Priorities:**

- **P1:** misleads users, or blocks or confuses a core journey.
- **P2:** noticeable friction, accessibility, or layout risk at 390px.
- **P3:** polish.

**Scope:** no UI code changes are made by this document. The Antigravity signed-in walkthrough was still running when this was written; add its screen evidence to the "Evidence" column when its report arrives.

### P1

| #   | Screen / route                      | Issue (evidence)                                                                                                                                                                                                                  | Expected improvement                                                        |
| --- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1   | `/customer/payment-methods`         | Form pre-fills a sample cardholder, card number and expiry; preview always says "VISA" (Code: `customer.payment-methods.tsx:23, 37-38, 168`).                                                                                     | Empty fields; show brand from the number or none.                           |
| 2   | Wallet, choose-service, review      | Hard-coded N$450 balance shown as real on 3 screens; review offers wallet payment; top-up only alerts (Code: `lib/customer-wallet.ts:2`, `wallet.tsx:27`, `customer.choose-service.tsx:155`, `customer.review-schedule.tsx:458`). | Hide balance and wallet payment until real; show the chosen payment method. |
| 3   | `/customer/wallet`                  | Three hard-coded "recent transactions" (Code: `wallet.tsx:50-54`).                                                                                                                                                                | Empty state.                                                                |
| 4   | `/customer/choose-service`          | Ride prices, "3 min away" ETAs and struck-through "old prices" are constants, not admin pricing (Code: `customer.choose-service.tsx:14-19, 140`); review computes its own total [inf: prices can disagree].                       | Read prices/ETAs from platform pricing; one fare source.                    |
| 5   | Customer home                       | Any GPS fix is labelled "Home — 123 Independence Ave, Windhoek" (Code: `components/customer-home-page.tsx:49`, `components/app-header.tsx:6`).                                                                                    | "Current location" or a geocoded address.                                   |
| 6   | `/runner/dashboard`, payout screens | Shows a default bank account and "Next payout Fri" when the runner has saved none (Code: `lib/runner-workflow.ts:35-64`, `runner.dashboard.tsx:329`; Screen: masked account shown on a fresh test runner).                        | "Add payout account" prompt; no hard-coded day.                             |
| 7   | `/runner/active-job`                | Fixed bottom sheet has no max height or scroll, holding customer, metrics, photos, proof and a 64px button above the nav (Code: `runner.active-job.tsx:295-403`) [inf: main button can be off-screen at 390px].                   | Cap height, scroll content, pin the main button.                            |
| 8   | `/runner/active-job`                | Status-advance button has no pending/disabled state (Code: `runner.active-job.tsx:185-210, 396-401`) [inf: double tap may skip a status].                                                                                         | Disable while the request runs.                                             |
| 9   | `/runner/incoming-job-alert`        | Accept/Pass sit below three detail cards while the countdown runs (Code: `runner.incoming-job-alert.tsx:184-204`).                                                                                                                | Pin Accept/Pass to the bottom.                                              |

### P2

| #   | Screen / route                                           | Issue (evidence)                                                                                                                                                                                                                                                                                     | Expected improvement                                                                      |
| --- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 10  | `/customer/review-schedule`                              | 6 stacked cards; total shown twice; error shown twice (Code: `:262-466, 447/476, 429/479`).                                                                                                                                                                                                          | Collapse fare breakdown; drop decorative hero/trust strip.                                |
| 11  | `/customer/review-schedule`                              | "Later" disables Confirm with no visible reason (Code: `:159-174, 480`); `pb-32` vs taller footer [inf: trust strip hidden] (`:247, 473-484`).                                                                                                                                                       | Inline hint; padding matched to footer.                                                   |
| 12  | `/customer/tracking-runner`                              | Progress bar fixed at two-thirds (Code: `:122`); disabled full-width "Job in progress" button used as a label (`:183-185`); duplicate GPS/freshness text (`:125-129, 266-271`).                                                                                                                      | Status-driven progress; plain status text; remove duplicates; collapsed sheet by default. |
| 13  | `/customer/matching-runner`                              | "Beep! Your runner is on the way" before any runner accepts (Code: `:245-251`); "Try another ride type" with only Cancel (`:295-303`).                                                                                                                                                               | Accurate copy; add "Change ride type".                                                    |
| 14  | Activity, matching                                       | Cancel runs on one tap (Code: `activity.tsx:110-118`, `customer.matching-runner.tsx:351-358`).                                                                                                                                                                                                       | Confirm dialog.                                                                           |
| 15  | `/customer/errand-details`                               | Shows pickup/drop-off errors on a screen without those fields (Code: `:261-266`).                                                                                                                                                                                                                    | Show the route card or link back.                                                         |
| 16  | Several customer and runner screens                      | Feedback and "Help" use `window.alert` (Code: `lib/user-feedback.ts:4`, `customer.delivery-request.tsx:109-113`).                                                                                                                                                                                    | Mount `<Toaster>`; inline help.                                                           |
| 17  | `/runner/dashboard`                                      | Up to 4 amber banners before Shift status; Online/Offline buttons ≈36px (Code: `:129-243`); developer text "Live GPS sharing requires Lovable Cloud / Supabase" (`:142`; Screen: seen in offline mode).                                                                                              | Shift toggle first; merge banners; 44px buttons; user-facing copy.                        |
| 18  | `/runner/dashboard` map                                  | Three overlay badges stack over a 320px map (Code: `:323-330`).                                                                                                                                                                                                                                      | One row of chips.                                                                         |
| 19  | `/runner/incoming-job-alert`                             | Multi-stop list joined with `\n` without `whitespace-pre-line`, so one run-on line (Code: `:190, 231`).                                                                                                                                                                                              | Render as a list.                                                                         |
| 20  | `/runner/earnings`                                       | 7-column chart with amount labels at 390px (Code: `:94-107`) [inf: labels overflow].                                                                                                                                                                                                                 | Tighter gap; hide labels on mobile.                                                       |
| 21  | Runner onboarding                                        | "Sample photography view" label; ID says front and back but has one slot (Code: `runner.onboarding.documents.tsx:175, 223-232`); Continue disabled without saying what's missing (`banking:138`, `documents:265`, `vehicle:169`, `training:94`).                                                     | Real copy; two ID slots; list missing fields.                                             |
| 22  | `/admin/overview`, `/admin/users`, `/business/invoicing` | Tables forced wide on phones: `min-w-[32rem]`, `min-w-[36rem]`, `min-w-[620px]` (Code: `admin.overview.tsx:121`, `admin.users.tsx:366`, `business.invoicing.tsx:57`).                                                                                                                                | Stacked cards below `sm`.                                                                 |
| 23  | `/admin/users`                                           | Approve/Reject without confirmation or document preview; ride-category editing only at `lg` (Code: `:405, 466-486`); admin's Role column says "Customer" (Screen).                                                                                                                                   | Confirm step; link to documents; show "Admin".                                            |
| 24  | `/admin/jobs`                                            | Detail panel renders below the whole list (Code: `:108-221`) [inf: tapping a row on a phone looks like nothing happens].                                                                                                                                                                             | Open detail in a sheet.                                                                   |
| 25  | `/admin/service-pricing`                                 | Single Save at the top, applies immediately, no unsaved indicator (Code: `:42, 55`).                                                                                                                                                                                                                 | Sticky save bar with dirty state.                                                         |
| 26  | `/business/bulk-request`, `/business/invoicing`          | Whole "Dispatch options" section of disabled "coming soon" controls; PDF button disabled on every row; inert payment-methods block (Code: `business.bulk-request.tsx:196-234`, `business.invoicing.tsx:84`).                                                                                         | Hide unbuilt features; pin main action.                                                   |
| 27  | `/customer/welcome`                                      | "Register as" checkboxes act as radios; no Customer option; no `<form>` [inf: Enter doesn't submit] (Code: `customer.welcome.tsx:119-132`).                                                                                                                                                          | Labelled radio group inside a form. _(Product decision pending on the Customer option.)_  |
| 28  | Many forms                                               | Labels not linked to inputs or placeholder-only fields (Code: `customer.errand-details.tsx:239-282`, `customer.delivery-request.tsx:159`, `admin.service-pricing.tsx:181`, `business.bulk-request.tsx:170-181`, `admin.users.tsx:318-341`, `admin.jobs.tsx:167`).                                    | `Label htmlFor` + `id`, or `aria-label`.                                                  |
| 29  | Many headers                                             | Icon-only back buttons without `aria-label` (Code: `customer.delivery-request.tsx:96`, `customer.review-schedule.tsx:249`, `customer.tracking-runner.tsx:90`, `wallet.tsx:17`, `activity.tsx:186`, `customer.payment-methods.tsx:56`, `runner.earnings.tsx:30`, `runner.onboarding.banking.tsx:32`). | Use `CustomerFlowHeader`.                                                                 |
| 30  | `/customer/moving-details`                               | Helper +/- buttons are 32px, unlabelled, not disabled at limits (Code: `:111-129`).                                                                                                                                                                                                                  | ≥40px, `aria-label`, disable at bounds.                                                   |

### P3

| #   | Screen / route          | Issue (evidence)                                                                                                                                                            | Expected improvement                             |
| --- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 31  | Runner screens          | Disabled notification bells explained only by hover tooltips (Code: `runner.active-job.tsx:251-259`, `runner.incoming-job-alert.tsx:154-163`, `runner.earnings.tsx:46-55`). | Remove until notifications exist.                |
| 32  | Runner, admin, business | Hard-coded `bg-white` / `bg-white/80` instead of `bg-card` (Code: `runner.active-job.tsx:264, 278, 295`).                                                                   | Use tokens.                                      |
| 33  | Support contacts        | Support emails use the domain spelled "lottoerunners.com" (Code: `lib/user-feedback.ts:10, 22`).                                                                            | Confirm the correct domain.                      |
| 34  | App-wide                | Status colors differ per screen (§8); off-brand glows; two bottom-nav styles; two console header heights (§10).                                                             | Adopt the single status map and existing tokens. |

### Patterns behind the backlog (Suggestion)

1. **Fake data presented as real** (wallet, prices, ETAs, address, bank details, card form, progress bar). Fix first: it damages trust and hides real gaps.
2. **Unbuilt features left visible** as disabled controls or alerts. Hide them until built.
3. **Hand-tuned bottom padding** around fixed bars and sheets. Use the shell's padding, cap sheet heights and scroll their content.
4. **Primary actions buried** under banners and extra cards. One obvious main action per screen, pinned when the page scrolls.
5. **Desktop-first admin/business tables.** Give them a stacked mobile layout.
6. **Accessibility basics:** linked labels, `aria-label` on icon buttons, 40–44px targets, a confirmation step before cancel/reject.
