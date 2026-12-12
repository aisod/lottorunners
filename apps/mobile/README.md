# Lotto Runners mobile app

A standalone React Native app (Expo SDK 54, Expo Router) for customers, runners and businesses. The only
WebView is the OpenStreetMap map. It runs against a **local** Supabase, or on mock data with no database.

You need [bun](https://bun.sh) and Expo Go for **SDK 54** on your phone.

## Quickest start (no database)

From this folder:

```powershell
bun install
```

```powershell
bun x expo start --offline
```

Scan the QR code with Expo Go, with the phone on the same Wi-Fi. Without a `.env.local` file the app uses mock
data that resets on reload.

## With the local database

1. Set up local Supabase from the repo root: [docs/LOCAL-DATABASE-SETUP.md](../../docs/LOCAL-DATABASE-SETUP.md)
   (steps 1 to 3).
2. **Already had a local database?** Apply the new tables and add the sample rows. Neither command deletes data:

```powershell
supabase migration up
```

```powershell
Get-Content supabase/seed.sql | docker exec -i supabase_db_tmiarbdhhbvqlgawbita psql -U postgres -d postgres
```

3. In this folder, copy the env example, then fill in the anon key that `supabase status` prints:

```powershell
Copy-Item .env.example .env.local
```

4. Connect the phone. Pick one:

- **Android over USB** (keep the `localhost` URL). Forward both ports, then open the app:

```powershell
adb reverse tcp:54401 tcp:54401
```

```powershell
adb reverse tcp:8081 tcp:8081
```

- **Same Wi-Fi** (iPhone or Android): set `EXPO_PUBLIC_SUPABASE_URL` to your computer's network address, for
  example `http://192.168.1.20:54401`, and allow incoming port 54401 in your firewall for private networks only.

5. Start the app. Add `--clear` after you change `.env.local`:

```powershell
bun x expo start --offline
```

Sign in with a test account such as `customer@lr.test`, `runner@lr.test` or `business@lr.test`. The password is
`DEV_SEED_PASSWORD` in `src/lib/dev-seed.ts` at the repo root.

## Not built yet

Real payments, push notifications, background location, document uploads and store release builds. The app
blocks non-local database addresses on purpose until the release setup is done.

## Where things live

| Path                    | What it holds                                     |
| ----------------------- | ------------------------------------------------- |
| `app/customer/`         | Customer sign-in, booking, tracking and wallet    |
| `app/runner/`           | Runner onboarding, jobs and earnings              |
| `app/business/`         | Bulk requests, invoicing and team                 |
| `src/account.tsx`       | Sign-in, registration, password reset and roles   |
| `src/jobs.ts`           | Job loading, updates and live changes             |
| `src/workspace-data.ts` | Saved places, packages, notifications and company |
| `src/store.tsx`         | `useStore()`, what screens read and change        |
| `src/mock.ts`           | Mock data used when there is no database          |
| `src/ui/`               | Shared buttons, cards, form fields and theme      |

**Add a screen:** create a file under `app/`, wrap it in `<Screen>`, read data with `useStore()`, and open it with
`router.push()` from `expo-router`. Keep helpers out of `app/`: every file there becomes a route.

To test the **web** app on a phone, see [docs/PHONE-WEB-TESTING.md](../../docs/PHONE-WEB-TESTING.md).
