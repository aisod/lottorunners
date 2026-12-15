# Lotto Runners email setup

## Test with your own Brevo account

You don't need a domain or Supabase for this test.

1. In Brevo, list and verify your email address under **Senders**.
2. In a private local file (default `.env.local`), set `BREVO_SMTP_LOGIN` and `BREVO_SMTP_KEY` from **SMTP & API**. Leave `BREVO_SENDER` empty to send from the recipient address, or set it to another verified address under **Senders**.
3. From the repository root, use Node 20.12+ to run `node scripts/send-test-mail.mjs <to-address> [envfile]`. Replace `<to-address>` with your own email address. Omit `[envfile]` to use the default.
4. Check your inbox and spam folder for **Lotto Runners test email**. `sent` means Brevo accepted the message. `missing` means a required input is absent. `rejected` includes the SMTP status code when available.

## Set up Supabase Auth email

Supabase Auth sends the emails. Brevo handles delivery. No Brevo credentials belong in the app.

1. In Brevo, open **Senders, domains & dedicated IPs → Domains**. Add `lottoerunners.com`. In Hostinger's DNS editor, add Brevo's verification and DKIM records exactly as shown. Check for an existing DMARC record before adding one. Leave MX and SPF alone. Confirm authentication in Brevo.
2. Verify **Lotto Runners** as the sender at `no-reply@lottoerunners.com`. Under **SMTP & API**, get the SMTP login and create an SMTP key. Disable link tracking for auth mail.
3. In Supabase **Authentication → SMTP Settings**, enable custom SMTP. Enter the sender above, host `smtp-relay.brevo.com`, port `587` (STARTTLS), Brevo SMTP login as username and SMTP key as password. Save.
4. Under **Authentication → Providers → Email**, enable email confirmation and set the OTP length to **6**. In **URL Configuration**, set the site's public origin and allow its `/customer/verify` and `/customer/reset-password` redirects. Keep the mobile redirect URLs.
5. Under **Authentication → Email Templates**, paste each file into its message body and save.

| Template | File | Subject |
| --- | --- | --- |
| Confirm signup | [confirmation.html](../supabase/templates/confirmation.html) | Confirm your Lotto Runners email |
| Magic link | [magic_link.html](../supabase/templates/magic_link.html) | Sign in to Lotto Runners |
| Reset password | [recovery.html](../supabase/templates/recovery.html) | Reset your Lotto Runners password |

The local stack uses the local mail inbox. Keep custom SMTP off there. With test accounts, check all three flows and resend. Use the newest code. Test links with separate requests in the original browser or app.
