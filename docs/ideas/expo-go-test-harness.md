# Lotto Runners on Expo Go (test harness)

## Problem Statement

How might we let any intern open the branch they're testing on their own Android phone in under a minute,
by scanning a QR code, without any risk of touching production?

## Recommended Direction

Add `apps/mobile`: a minimal Expo app (Expo Router, one screen) that shows the existing web app full screen
in a WebView, pointed at the laptop's dev server on the same Wi-Fi. A single `bun run mobile` starts the web dev
server and Expo together, refuses to start if `.env` points at a non-local Supabase, and prints the QR code.
A small banner shows branch and commit. This becomes the home for the native rewrite: native screens later
replace web routes one by one inside the same project.

Opening `http://<laptop-ip>:8082` in the phone's browser already works without Expo (the dev server listens on the
network and the PWA is set up). The wrapper is worth it for the one-command start, the production guard, the
branch banner and as the place the native app grows.

## Key Assumptions to Validate

- [ ] Phone can reach the laptop on the interns' Wi-Fi: open `http://<laptop-ip>:8082` in phone Chrome first
- [ ] Expo Go runs `react-native-webview` at our SDK version: one Android smoke test
- [ ] Supabase email sign-in works inside the WebView: sign in as `customer@lr.test` on the phone
- [ ] Local Supabase is reachable from the phone via the host-following URL (`src/lib/supabase/config.ts`):
      `admin@lr.test` sees only seed users

## MVP Scope

In: `apps/mobile` Expo app (Android), WebView of the dev server, `bun run mobile` one-command start,
production guard, branch banner, Android back button goes back inside the WebView, a short README for interns.

Out: native screens, iOS, store builds, push notifications, background GPS.

## Not Doing (and Why)

- Native screen rewrite now: weeks of work; interns need something to test this week
- iOS: interns are on Android; Expo Go on iOS would need extra network permissions checked
- EAS / remote builds: needs an Expo account and a build budget; same Wi-Fi covers today
- Monorepo / Bun workspaces restructure: a separate `apps/mobile/package.json` is enough until code is shared
- Anything from Ja.Nee.Bra's Expo setup: hard rule, Lotto Runners stays separate

## Open Questions

- Does each intern run their own laptop + local Supabase, or do all phones point at one shared laptop?
- Which Expo SDK version do the interns' Expo Go apps support (must match)?
- Dev-server port: 8082 (CLAUDE.md) or 8080 (vite.config default)?
