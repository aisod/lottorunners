# Local database setup (for Claude, other agents, and developers)

How to stand up a **local** Lotto Runners database with test accounts and run the app against it, so nobody tests against production. This was written for AI agents (Claude Code, Codex, Antigravity) to follow step by step, and it works the same for people (Tommy, Nyasha).

Checked working on Windows 11 on 2026-12-05 with Docker 29.8, Supabase CLI 3.1.0 and bun.

---

## Hard rules for agents

1. **Local only.** Never point anything at the production Supabase project, and never run:
   - `supabase link`
   - `supabase db push`
   - anything with `--linked`
2. **Never read, edit or print `.env`.** The only env file you may create is `.env.development.local`, and only with `scripts/setup-local-env.ps1`. Never print keys: filter command output if it might contain them.
3. **Don't delete test data.**
   - Do not run `supabase db reset`, `supabase stop --no-backup`, or delete Docker volumes unless Tommy asks. The team keeps local test data between sessions during development.
4. **Don't commit, push or merge.** Report what you ran and the real results.
5. **Run the seed against local Supabase only.** `supabase/seed.sql` contains fake accounts with a shared test password.

---

## What you get

| Service | Address |
|---|---|
| App (dev server) | http://localhost:8082 |
| Supabase API | http://localhost:54401 |
| Supabase Studio (database browser) | http://localhost:54403 |
| Test mail inbox | http://localhost:54404 |
| Postgres | `localhost:55432` (user `postgres`) |

Test accounts (password: `DEV_SEED_PASSWORD` in `src/lib/dev-seed.ts`, same as in `supabase/seed.sql`):

| Email | Role and state |
|---|---|
| `customer@lr.test` | Customer |
| `runner@lr.test` | Runner, approved |
| `newrunner@lr.test` | Runner, onboarding at the documents step |
| `business@lr.test` | Business |
| `admin@lr.test` | Admin |

---

## Prerequisites

### Google Maps configuration

| Variable | Purpose |
| --- | --- |
| `GOOGLE_MAPS_SERVER_KEY` | Server-only key for Places autocomplete and place details, forward and reverse geocoding, and Routes requests. Admin Operations review warns when the server key is missing. |
| `VITE_GOOGLE_MAPS_API_KEY` | Browser key for rendering Google Maps on the web. Use a key restricted to the web app's authorised origins and Maps JavaScript API. |
| `GOOGLE_MAPS_ANDROID_KEY` | Android build key for the native Maps SDK. Restrict it to the Android package and signing certificate. |

### Local tools

- **Docker Desktop** running (`docker version` shows a Server version).
- **Supabase CLI** 3.1 or newer (`supabase --version`).
- **bun** (`bun --version`); the repo uses bun, not npm.
- About 10 GB free disk space. The first start downloads several GB of images, which is slow on weak Wi-Fi. Later starts download nothing.

---

## Setup, step by step

Run everything from the repo root.

**1. Install dependencies**
```powershell
bun install
```

**2. Check Windows reserved ports (Windows only)**

Windows can reserve ranges of ports, and then Supabase fails with "ports are not available".
```powershell
netsh interface ipv4 show excludedportrange protocol=tcp
```
`supabase/config.toml` uses **54400–54409** and **55432**. If any of those fall inside a listed range, change the ports in `supabase/config.toml` to a free block. That file only affects the local stack.

**3. Start local Supabase**
```powershell
supabase start -x logflare,vector
```
- `-x logflare,vector` skips the optional analytics and logging services. Their port was blocked on Tommy's machine, and nothing depends on them.
- On a **fresh** database this applies all migrations in `supabase/migrations/` and then loads `supabase/seed.sql` automatically.
- **Expected:** "Applying migration …" for every file, then the service list. `docker ps` shows the `supabase_*` containers as healthy.

**4. Point the app at local Supabase**
```powershell
powershell -ExecutionPolicy Bypass -File scripts/setup-local-env.ps1
```
- Writes `.env.development.local`, which is git-ignored, overrides `.env` only for `bun run dev`, and holds the local Docker keys.
- Refuses to run if Supabase isn't local, and never prints keys.
- If the file already exists, add `-Force` to replace it.

**5. Start the app**
```powershell
bun run dev -- --port 8082
```

**6. Verify (required before reporting success)**
- **Sign in:** go to http://localhost:8082/customer/signin and sign in as `admin@lr.test`, then open `/admin/users`. You should see the 5 test accounts, plus any you created. **If real people appear, stop: you are on production.**
- **Network:** in the browser's network tab, requests go to `localhost:54401` and **none** go to `supabase.co`.
- **Every account:** sign in as each of the other four. Each should land on its home: customer home, runner dashboard, runner onboarding, business dashboard.

---

## Everyday use

| Task | Command | Effect on data |
|---|---|---|
| Stop for the day | `supabase stop` | Data kept |
| Start again | `supabase start -x logflare,vector` | Data kept; seed not re-run |
| Check status | `supabase status` | Prints keys, so don't paste the output anywhere |
| Re-add missing seed accounts | `Get-Content supabase/seed.sql \| docker exec -i supabase_db_tmiarbdhhbvqlgawbita psql -U postgres -d postgres` | Adds only missing accounts; existing data untouched |
| Wipe and rebuild | `supabase db reset` | **Deletes all local data.** Only when Tommy asks |

After pulling new migrations, apply them to the running local database with `supabase migration up` (local only, no `--linked`).

---

## No Docker? Offline mode (UI checks only)

The app can run with no database at all. Users and jobs are kept in the browser, and the same 5 accounts are created automatically by `src/lib/dev-seed.ts`.

Create `.env.development.local` with:
```
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
VITE_SUPABASE_ANON_KEY=
VITE_ALLOW_LOCAL_DEV=true
SUPABASE_URL=
SUPABASE_PUBLISHABLE_KEY=
```
Then run `bun run dev -- --port 8082`.

Limits:
- Data stays in one browser.
- No database rules are exercised.
- The first sign-in on a fresh browser may need a reload, because the accounts appear about a second after the first load.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| `relation "public.runner_locations" does not exist` while applying migrations | Old checkout without `20260519110000_runner_locations_table.sql` | Pull the latest migrations |
| `ports are not available … bind: An attempt was made to access a socket …` | Windows reserved that port range | Step 2: move ports in `supabase/config.toml` |
| `[inbucket] … is no longer supported. Use [local_smtp]` | Newer CLI renamed the section | Rename the section in `supabase/config.toml` |
| Script fails with `NativeCommandError` | Old copy of `setup-local-env.ps1` on Windows PowerShell 5.1 | Use the current script |
| App says "Sign in requires Lovable Cloud" | Offline mode is on but `VITE_ALLOW_LOCAL_DEV` isn't `true`, or the dev server wasn't restarted | Fix the env file and restart the dev server |
| `Invalid email or password` for a seed account | Seed not loaded (database created before `seed.sql` existed) | Use "Re-add missing seed accounts" above |
| Phone on the same Wi-Fi can't sign in | Windows Firewall blocks incoming 8082 or 54401 | See "Sharing" below |

---

## Sharing one instance with Nyasha (later)

Whoever hosts runs Supabase and the dev server, and the others open the host's dev server, so everyone shares the host's local database. This needs a dev-only change in `src/lib/supabase/config.ts` (`adaptLocalSupabaseUrl`). With it, a page opened from another machine reaches Supabase on that same host instead of `localhost`. That change is in Tommy's working copy and is pending lead review; it isn't on this branch yet. Without it, a guest's browser looks for Supabase on their own `localhost` and sign-in fails.

### Option A — Tailscale (recommended next step)
Tommy's laptop is already on Tailscale (address `100.122.154.54`), which works across different networks.
1. Tommy shares the laptop with Nyasha in Tailscale, by inviting Nyasha to the tailnet or sharing the device.
2. In the Tailscale access rules, allow Nyasha's device to reach **only** ports `8082` (app) and `54401` (Supabase API) on Tommy's laptop. Do not open `54403` (Studio has no login) or `55432` (database).
3. Tommy allows incoming TCP 8082 and 54401 in Windows Firewall. Run as administrator, and once only:
   ```powershell
   New-NetFirewallRule -DisplayName "Lotto Runners dev (Tailscale)" -Direction Inbound -Protocol TCP -LocalPort 8082,54401 -InterfaceAlias "Tailscale" -Action Allow
   ```
4. Nyasha opens `http://100.122.154.54:8082` and signs in with the test accounts.

Limits:
- Tommy's laptop must be on, with Supabase and the dev server running.
- Both people change the same data.
- Not reachable from the public internet, which is intended.

### Option B — Same Wi-Fi only
Nyasha opens `http://<Tommy's Wi-Fi IP>:8082`. Use the same firewall rule but limited to the Wi-Fi network profile. The IP changes when the network changes, so this is fine for an afternoon, not as a routine.

### Option C — Hosted test project (long-term, ticket LR-006)
The lead creates a separate free Supabase project for testing and applies the migrations and `seed.sql` to it. Everyone runs the app on their own machine, pointing at that project through `.env.development.local`. It's always on, needs no laptop, and gives a shared, realistic database. This is the proper fix for "local dev uses production".

### Don't
- Don't expose the dev server, Supabase or Studio on a public tunnel (quick ngrok or Cloudflare links). The test accounts have a shared password, and Studio has no login.
- Don't share an instance whose dev server is still pointed at production.
