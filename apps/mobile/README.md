# Lotto Runners mobile

The customer, runner and business apps share one Expo Router project on Expo SDK 54.

## Local development

Use Bun in this directory. Install with `bun install` and start Metro with `bun x expo start --offline`. Scan the QR code with Expo Go for SDK 54. A development session without database settings offers an in-memory customer preview. The optional development role switcher uses preview data.

For connected development, follow the repository’s [local database guide](../../docs/LOCAL-DATABASE-SETUP.md). Set `EXPO_PUBLIC_SUPABASE_URL` to the local instance and `EXPO_PUBLIC_SUPABASE_ANON_KEY` to its public client key. The phone needs to be able to reach that address. Use the computer’s private network address on Wi-Fi, or forward ports 54401 and 8081 with adb for an Android USB connection. Restart Metro after changing the settings.

Development builds refuse online databases, with one exception: the test project named in [src/supabase.ts](src/supabase.ts).

## Permissions and private photos

A customer can grant foreground location access to fill the pickup or choose a pin on the map. While an assigned runner has an active job and the app is open, the app sends their location at most once every 15 seconds. The tracking map displays the last reported position.

The camera and photo picker accept runner evidence, vehicle photos and moving photos. Private uploads require a signed-in account and the [private image migration](../../supabase/migrations/20261212010000_mobile_private_images.sql). The bucket accepts JPEGs up to 5 MiB. Preview links expire after five minutes. Stored booking data contains object paths.

With the photo access rules applied, an approved runner can open the customer's cargo photos while assigned to the active moving job. Runner documents and vehicle photos become read-only during review, approval or suspension. [Photo access migration](../../supabase/migrations/20261212020000_mobile_private_image_rules.sql)

**Web admin integration.** Use the administrator’s authenticated storage client to list `<profile UUID>/runner` in `mobile-private-images`. The filenames are `portrait.jpg`, `id-front.jpg`, `id-back.jpg`, `licence.jpg`, `insurance.jpg` and `vehicle.jpg`. Read cargo paths from the moving job’s `payload.cargoPhotos`. Call `createSignedUrl(path, 300)` when opening a photo. Runner review uses the existing `update_my_runner_status` RPC. Vehicle details and the four-digit payout reference are stored under the `mobile_` keys in `profiles.documents`.

## Release configuration

The app name is **Lotto Runners**. Tommy must confirm `com.lottorunners.mobile` for Android and iOS before the first build. The EAS preview profile selects an internal Android APK. Production selects an Android App Bundle. Configure the intended HTTPS Supabase URL and public client key in the corresponding build environment. Release mode requires both values and disables preview sign-in. Development keeps the local database address restriction.

Card and PayToday payments, remote push and background location are not available yet. Release signing, builds, installation and store submission require separate verification.

## Source layout

Routes live under `app/customer`, `app/runner` and `app/business`. Shared state lives in `src/store.tsx`, with account handling in `src/account.tsx` and job serialization in `src/jobs.ts`. The shared controls and theme live in `src/ui`. The map is the app’s only WebView.
