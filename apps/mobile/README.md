# Lotto Runners on your Android phone (Intern Handover)

This guide shows how to run and test the Lotto Runners web app from your checked-out git branch on
a real Android phone against your **local** Supabase database (never production).

There are two ways to run it on your phone:

1. **Phone Chrome over USB (`bun run mobile:usb`) — verified and recommended today.** Works with
   live GPS, normal Chrome camera/file uploads, no Wi-Fi firewall issues, and no Expo Go install.
2. **Expo Go wrapper (`bun run mobile`) — kept in this folder for the future native app**, not yet
   verified on a phone (Play Store Expo Go SDK 58 check is still pending).

---

## Before you start (one-time setup)

1. **Set up the repo and local database** by following `docs/LOCAL-DATABASE-SETUP.md`.
   Both `bun run mobile:usb` and `bun run mobile` refuse to start if your `.env` files point at
   production.
2. **Install Docker Desktop** and start local Supabase whenever you test:
   ```powershell
   supabase start -x logflare,vector
   ```
   (Never run `supabase db reset`, `supabase link`, or `supabase db push`.)

---

## Path 1 (Recommended today): Phone Chrome over USB (`bun run mobile:usb`)

Verified on Android (`Hisense E71`, Chrome) on 2026-12-09 across all 5 seed accounts, live GPS, and
customer → runner delivery booking.

### One-time phone + laptop setup

1. **Install Android Platform Tools (`adb`)** (~10 MB — you do **not** need full Android Studio):
   Download from https://developer.android.com/tools/releases/platform-tools, unzip it, and add the
   `platform-tools` folder to your `PATH` (or if you already have Android Studio, `bun run mobile:usb`
   finds `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe` automatically).
2. **Enable USB debugging on your Android phone:**
   - Settings → About phone → tap **Build number** 7 times to enable Developer options.
   - Settings → System → Developer options → turn on **USB debugging**.
3. **Plug your phone into your laptop with a USB data cable** and tap **Allow** on the phone's
   "Allow USB debugging?" prompt.

### Every time you test

1. Make sure **Docker Desktop** is open and local Supabase is running (`supabase start -x logflare,vector`).
2. From the repo root, run:
   ```powershell
   bun run mobile:usb
   ```
   This:
   - checks your database settings are local (never prints `.env` values),
   - forwards ports `8082` (web app) and `54401` (local Supabase) over USB via `adb reverse`,
   - starts Vite on port `8082`, and
   - opens **`http://localhost:8082`** in Chrome on your phone.
3. Because the phone loads `http://localhost:8082`, Android treats it as a secure origin — **live
   GPS works**, and you do not need to touch Windows Firewall or Wi-Fi settings.
4. Stop with `Ctrl+C`.

_(No USB cable? Run `bun run dev -- --port 8082 --host` after local DB setup, put your phone on the
same Wi-Fi, and open `http://<your-laptop-ip>:8082` in Chrome. Allow Node on Private networks if
Windows Firewall prompts. Note: live GPS is blocked over plain `http://` LAN IPs — enter addresses
by hand.)_

---

## Safety check before testing (required)

Sign in with the test accounts from `docs/LOCAL-DATABASE-SETUP.md` (shared test password is
`DEV_SEED_PASSWORD` in `src/lib/dev-seed.ts`):

| Account             | Role                                                            |
| ------------------- | --------------------------------------------------------------- |
| `customer@lr.test`  | Customer                                                        |
| `runner@lr.test`    | Runner, approved                                                |
| `newrunner@lr.test` | Runner, onboarding (or approved if previously approved locally) |
| `business@lr.test`  | Business                                                        |
| `admin@lr.test`     | Admin                                                           |

1. Sign in as **`admin@lr.test`** and open **`/admin/users`**.
2. Confirm **TOTAL USERS: 5** (only the `@lr.test` seed accounts plus any test user you created).
   **If real people appear, stop immediately: you are pointed at production.**

---

## Testing another branch

1. Press `Ctrl+C` to stop the dev server.
2. `git checkout <branch>`
3. Run `bun run mobile:usb` again (or reload Chrome on your phone).

---

## Already-logged phone UI issues (do not re-file as surprises)

Spotted on Android Chrome on 2026-12-09 (still open unless fixed on your branch):

- **`/customer/signin`:** Pressing `Enter` on the phone keyboard navigates to **Forgot your
  password** instead of submitting; tap the blue **Sign in** button instead.
- **`/customer/matching-runner`:** Bottom border of **Cancel Request** is slightly clipped at the
  bottom edge of the card.
- **`/runner/dashboard`:** The `Go Online / Offline` toggle has extra trailing space on the right,
  and the `3 completed jobs` badge slightly overlaps the wallet icon.

---

## Path 2 (Not yet verified on phone): Expo Go wrapper (`bun run mobile`)

This folder (`apps/mobile`) also holds an Expo SDK 58 WebView wrapper (`bun run mobile`) intended
to be the starting point for the native React Native app. It builds and passes `expo-doctor` and
TypeScript checks on desktop, **but has not yet been verified inside Expo Go on a real phone**
(Play Store Expo Go SDK 58 support is still unconfirmed).

To test it once Expo Go supports SDK 58:

1. Install **Expo Go** from the Play Store (check Expo Go → Settings for the supported SDK).
2. Put your phone and laptop on the **same Wi-Fi**.
3. From the repo root run `bun run mobile`, allow Node on **Private networks** if Windows Firewall
   asks, and scan the QR code in Expo Go.
4. Known limits of Expo Go over Wi-Fi: no live GPS over plain `http://` LAN (type addresses by
   hand); Android only; file picker/camera inside WebView is untested.

---

## Troubleshooting

| What you see                                   | Fix                                                                                             |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `Refusing to start: ... public host`           | Your `.env*` points at production. Follow `docs/LOCAL-DATABASE-SETUP.md`.                       |
| `Could not find adb`                           | Download Android Platform Tools (~10 MB) and add `platform-tools` to `PATH`.                    |
| `No Android phone detected over USB`           | Use a data USB cable (not charge-only), enable **USB debugging**, and unlock the phone.         |
| `USB debugging is not approved yet`            | Unlock the phone and tap **Allow** on the USB debugging popup, then rerun `bun run mobile:usb`. |
| Sign-in fails with a network error             | Start **Docker Desktop** and run `supabase start -x logflare,vector` (port `54401`).            |
| `Port 8082 is in use`                          | Run `bun run mobile:usb -- --port 8090` (or stop the other dev server).                         |
| Expo Go says the project's SDK isn't supported | Use `bun run mobile:usb` (Chrome) for now and tell the lead which SDK Expo Go reports.          |
