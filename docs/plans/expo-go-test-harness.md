# Plan: Expo Go test harness for Lotto Runners

Ticket: LR-TBD (idea: `docs/ideas/expo-go-test-harness.md`)
Branch: `feat/LR-TBD-expo-go-test-harness`, cut from `develop` inside the existing clean `develop` folder
`C:\Users\TK\Documents\GitHub\TK\lr-develop` (no new worktree; the dirty `dev/agent-integration` checkout is
untouched). Tommy commits and merges it into `develop`; interns branch from `develop`. No agent commits or pushes.

Decided 2026-12-09: each intern runs their own laptop + local database; live GPS is a known limit
(plain http on the LAN), interns enter addresses by hand.

**Lead review required** (AGENTS.md rule 6): adds `package.json` dependencies (in `apps/mobile`).

## How it works

```
intern laptop (same Wi-Fi as phone)
  bun run mobile
    1. guard: Supabase URL in .env* must be local (localhost / LAN IP) or unset with local-dev mode; else abort
    2. vite dev --port 8082 --host        (existing web app, current branch)
    3. expo start (apps/mobile)           → QR code in terminal
phone: Expo Go scans QR → loads apps/mobile bundle from Metro (:8081)
       → WebView opens http://<laptop-ip>:8082 (host taken from Metro's hostUri, no config)
       → web app's existing host-following Supabase URL reaches local Supabase on the laptop
```

## Phases

### Phase 0: Prove the risky parts (prototype, throwaway)

Verified when: an Android phone on the same Wi-Fi opens the web app inside Expo Go and signs in as
`customer@lr.test` against local Supabase.

#### Step 0.1: Network + Expo Go probe (Size: XS)

- Acceptance criteria: phone Chrome opens `http://<laptop-ip>:8082`; note the Expo Go version/SDK installed
  from Play Store on a test phone; Windows firewall allows Node on ports 8081/8082 (private network).
- Verification command: `bun run dev -- --port 8082` then open the URL on the phone.
- Files likely touched: none.
- Test seams: manual, on device.
- Blocked by: none.

### Phase 1: The Expo app (`apps/mobile`)

Verified when: `bunx expo start` in `apps/mobile` shows a QR; scanning it shows the web app full screen with a
branch banner; Android back goes back inside the app; `bunx tsc --noEmit` passes in `apps/mobile`.

#### Step 1.1: Scaffold (Size: S)

- Acceptance criteria: Expo app created with `create-expo-app` (blank TypeScript template), SDK = the one the
  Play Store Expo Go supports (from step 0.1); `react-native-webview` added with `expo install`; Android only.
- Verification command: `cd apps/mobile; bunx expo start` → QR shows; `bunx tsc --noEmit` passes.
- Files likely touched: `apps/mobile/{package.json,bun.lock,app.config.ts,tsconfig.json,App.tsx,.gitignore}`.
- Test seams: Expo Go on a phone.
- Blocked by: 0.1.

#### Step 1.2: WebView screen + dev URL + banner (Size: S)

- Acceptance criteria: WebView loads `http://<metro-host>:8082` (host from `Constants.expoConfig.hostUri`,
  port overridable by `EXPO_PUBLIC_WEB_PORT`); a clear error screen with retry if the web server is unreachable;
  thin banner shows `branch @ short-sha` (read from git in `app.config.ts` at start); Android hardware back
  calls `webView.goBack()` when possible; safe-area padding so the web app's bottom tab bar isn't covered.
- Verification command: scan QR; navigate signin → customer home → back button; kill vite → error screen;
  restart → retry works.
- Files likely touched: `apps/mobile/App.tsx`, `apps/mobile/src/dev-url.ts`, `apps/mobile/app.config.ts`.
- Test seams: on device; pure `dev-url.ts` helper unit-tested in step 2.2.
- Blocked by: 1.1.

### Phase 2: One command + production guard (root)

Verified when: `bun run mobile` from a fresh clone (after `bun install`) starts both servers and prints the QR;
with a production Supabase URL in `.env` it refuses to start and prints why, without printing the value.

#### Step 2.1: Guard + launcher script (Size: S)

- Acceptance criteria: `scripts/mobile/start.ts` loads env the way Vite does (`loadEnv("development")`, so
  `.env`, `.env.local`, `.env.development*` all count); allows only loopback / private-LAN Supabase hosts, or no
  Supabase URL with `VITE_ALLOW_LOCAL_DEV`; otherwise exits non-zero naming the file pattern, never the value.
  Then runs `bun install` in `apps/mobile` if `node_modules` is missing, starts `vite dev --port 8082` and
  `expo start` together, stops both on Ctrl+C. Root `package.json` gains only the `"mobile"` script.
- Verification command: `bun run mobile` with local env → QR; with a fake `https://x.supabase.co` in
  `.env.development.local` → refused.
- Files likely touched: `scripts/mobile/start.ts`, `scripts/mobile/supabase-guard.ts`, `package.json`
  (scripts only).
- Test seams: guard is a pure function → unit test.
- Blocked by: 1.2.

#### Step 2.2: Unit tests (Size: XS)

- Acceptance criteria: tests cover guard (localhost, 127.0.0.1, 192.168.x, 10.x, 100.64/10 Tailscale allowed;
  `*.supabase.co` and any public host refused; unset + local-dev allowed; unset without local-dev refused) and
  `dev-url.ts` (hostUri parsing, port override, missing hostUri).
- Verification command: `bun x vitest run tests/unit/mobile-supabase-guard.test.ts tests/unit/mobile-dev-url.test.ts`
- Files likely touched: `tests/unit/mobile-supabase-guard.test.ts`, `tests/unit/mobile-dev-url.test.ts`.
- Test seams: pure functions.
- Blocked by: 2.1.

### Phase 3: Keep root checks clean + docs

Verified when: root `bun run test`, `bun x tsc --noEmit`, `bun run lint` are no worse than the `develop`
baseline; an intern can follow the README alone.

#### Step 3.1: Root tooling isolation (Size: XS)

- Acceptance criteria: root ESLint ignores `apps/mobile` (it has React Native code and its own tsconfig);
  root `tsconfig.json` unchanged (it only includes `src/` and `tests/`); `.gitignore` covers
  `apps/mobile/.expo/`.
- Verification command: the three root checks, compared with a baseline run on `develop` first.
- Files likely touched: `eslint.config.js`, `.gitignore` (or `apps/mobile/.gitignore`).
- Test seams: the checks themselves.
- Blocked by: 2.2.

#### Step 3.2: Intern README (Size: XS)

- Acceptance criteria: `apps/mobile/README.md`: install Expo Go, same Wi-Fi, firewall prompt, `bun run mobile`,
  scan, switch branches (stop, `git checkout`, rerun), known limits; link from
  `docs/INTERN-TESTING-TASKS-2026-12-09.md`.
- Verification command: read-through; follow it once on a second machine if available.
- Files likely touched: `apps/mobile/README.md`, `docs/INTERN-TESTING-TASKS-2026-12-09.md`.
- Test seams: n/a.
- Blocked by: 3.1.

### Phase 4: End-to-end check on a phone

Verified when: on a real Android phone via Expo Go, at the phone's own size: sign in as each of the 5 seed
accounts, customer books a job, runner sees it; screenshots of signin, customer home, runner dashboard with
the branch banner visible; `/admin/users` shows only seed accounts.

## Decision log

| Decision                        | Chosen option                                  | Why                                                                               |
| ------------------------------- | ---------------------------------------------- | --------------------------------------------------------------------------------- |
| What runs in Expo Go            | WebView of the web dev server                  | Web app can't run in React Native; interns need to test now (Tommy, 2026-12-09)   |
| Where                           | `apps/mobile`, own `package.json`              | Planned home of the native rewrite; no monorepo restructure yet                   |
| How the phone finds the web app | Metro `hostUri` host + port 8082               | Zero config; follows the laptop's current IP like the existing Supabase URL logic |
| Production safety               | Launcher refuses non-local Supabase URLs       | `.env` may still point at production (AGENTS.md rule 5)                           |
| Platform                        | Android only                                   | Interns are on Android (Tommy)                                                    |
| Separation                      | Nothing from Ja.Nee.Bra is read or copied      | Hard rule                                                                         |
| Where it's built                | Feature branch in existing `lr-develop` folder | Tommy has too many worktrees; merges into `develop` himself                       |
| GPS on phone                    | Not supported in this harness                  | Android blocks geolocation on http LAN pages; HTTPS dev not worth it now          |
| Hosting                         | Each intern's own laptop + local DB            | Lets each intern test any branch independently                                    |

## Not yet specified

- Phase 0: which Expo SDK the interns' Play Store Expo Go supports (SDK 58 may not be in the store yet);
  probed on a phone, not asked.
- Phase 4: whether document uploads (file picker / camera) work inside the WebView; probed, reported, not fixed
  in this ticket.
- Later (native rewrite): fog.

## Always / Never

- Always: Lotto Runners only; local or dev database only; Android; current branch's web app as-is.
- Never: native screens, iOS, EAS builds, store builds, push, background GPS, changes to `src/` app code,
  edits to `.env`, commits/pushes by the agent, anything from Ja.Nee.Bra.

## Progress

| Phase                | Status                                                                                                                                                                                                                                                                                                                                                   |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 Probe (Expo Go)    | **pending: Expo Go scan still needed** (USB phone path proved working on 2026-12-09; Play Store Expo Go SDK 58 compatibility not yet checked on a phone)                                                                                                                                                                                                 |
| 1 Expo app           | done 2026-12-09: SDK 58 (`expo` ~58.1.2, react-native 0.88.1), `expo-doctor` 20/20, mobile `tsc` clean, Android bundle builds                                                                                                                                                                                                                            |
| 2 Command + guard    | done 2026-12-09: `bun run mobile` + `bun run mobile:usb` (ADB USB Chrome launcher) share the production guard (`VITE_SUPABASE_URL` + `SUPABASE_URL`); unit tests pass                                                                                                                                                                                    |
| 3 Root checks + docs | done 2026-12-09: root tests pass, tsc/lint unchanged from baseline; intern handover written in `apps/mobile/README.md` and linked from `docs/INTERN-TESTING-TASKS-2026-12-09.md`                                                                                                                                                                         |
| 4 Phone end-to-end   | **partial (USB Chrome PASS; Expo Go pending):** on Hisense E71 over `adb reverse` (`localhost:8082` + `localhost:54401`), verified live GPS, all 5 seed logins, customer delivery booking (`N$ 58`), runner incoming job alert, and `/admin/users` showing only the 5 seed accounts (zero `supabase.co` traffic). Expo Go WebView checks remain pending. |

### Handoff notes (for whoever continues)

- Work is uncommitted on branch `feat/LR-TBD-expo-go-test-harness` in `C:\Users\TK\Documents\GitHub\TK\lr-develop`.
  Tommy commits and merges into `develop`. Do not commit, push, or switch branches.
- **Verified today (2026-12-09, Hisense E71 via ADB USB Chrome):** `bun run mobile:usb` path (Chrome at
  `http://localhost:8082` + `adb reverse` on `8082` and `54401`) passed end-to-end with live GPS, all 5
  seed accounts, customer delivery booking → runner incoming job alert, and `/admin/users` showing 5 local
  seed accounts only. Interns can test the web app on Android phones immediately using `apps/mobile/README.md`.
- **Minor UI defects spotted during the phone run (logged in `apps/mobile/README.md`, not changed here):**
  - `/customer/signin`: pressing `Enter` navigates to Forgot Password instead of submitting sign-in.
  - `/customer/matching-runner`: bottom border of `Cancel Request` is slightly clipped.
  - `/runner/dashboard`: `Go Online / Offline` toggle has trailing whitespace; `3 completed jobs` badge
    slightly overlaps the wallet icon.
- **Still untested (Expo Go path):** `bun run mobile` Ctrl+C cleanup, Play Store Expo Go SDK 58 support,
  WebView load, safe-area vs Android nav bar, hardware back button, error screen + Retry,
  `EXPO_PUBLIC_WEB_PORT` inlining, `pullToRefreshEnabled`, and WebView file picker/camera.
- Risk for Expo Go: Play Store Expo Go may not support SDK 58 yet. If a phone reports an older SDK,
  downgrade `apps/mobile` with `bun x expo install expo@^<sdk>.0.0 --fix`, then re-run `bun x expo-doctor`
  and `bun x tsc --noEmit` there.
- Before handing to Tommy: `bun run test`, `bun x tsc --noEmit`, `bun run lint` must not regress the baseline.
