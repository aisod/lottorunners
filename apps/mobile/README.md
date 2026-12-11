# Lotto Runners mobile app

## Run it

This folder is a standalone React Native app (Expo SDK 54, Expo Router). It has **no WebView, no sign-in and
no database yet**: a switcher at the top of every screen changes between customer, runner, business and admin,
and the data is mock data in memory (it resets on reload).

```powershell
bun run mobile
```

Scan the QR code with Expo Go 54, with the phone on the same Wi-Fi.

| Path            | What it holds                                          |
| --------------- | ------------------------------------------------------ |
| `app/(tabs)/`   | The Home, Activity and Profile screens                 |
| `src/data.ts`   | Types, mock users and services                         |
| `src/store.tsx` | Shared state; the one place to connect Supabase later  |
| `src/ui/`       | `Screen`, `Card`, `Button`, `Title`, `Body`, `JobCard` |

**Add a screen:** create `app/<name>.tsx`, wrap it in `<Screen>`, read data with `useStore()`, and open it
with `router.push("/<name>")` from `expo-router`. Keep helpers out of `app/`: every file there becomes a route.

There are no route guards yet: any role can open any route. They arrive with sign-in.

To test the **web** app on a phone, see [docs/PHONE-WEB-TESTING.md](../../docs/PHONE-WEB-TESTING.md).
