# Payments plan: PayToday

Decided 2026-12-05 (Tommy): payments go through **PayToday**, as in the product spec.
- Customers pay by card in N$, either in full or in two halves (one before the job, one after).
- Commission is 33.33% to the company and 66.67% to the runner.
- Runners are paid through withdrawal requests that an admin approves.

Research date: 2026-12-05. Facts marked **[C]** are confirmed by a public source; **[U]** means unknown until PayToday answers.

## What PayToday offers today

| Topic | Finding |
|---|---|
| Integration | JS SDK and a WooCommerce plugin; no public REST reference. **[C]** [Custom web integrations](https://site.paytoday.com.na/help-center/custom-web-integrations/) |
| Credentials | Shop Key, Shop Handle and Private Key, issued by paytodaysupport@nedbank.com.na. **[C]** |
| Flow | Get an access token, create a payment intent (valid 30 minutes), then send the customer to a hosted `payment_url`. PayToday sends them back to `return_url?status=success\|failed`. **[C]** (SDK source) |
| Status check | `GET /web/payment/lookup/{payment_token}/`. The response format is **[U]**. |
| Webhook or signature | Nothing documented. **[U]** |
| Sandbox | The guide says there is none, so every test is a real charge, refunded in 3–5 days. An undocumented sandbox host exists in the SDK code. **[C]/[U]** |
| Refunds | No API; done manually in the portal. **[U]** |
| Runner payouts | No payout API, so payouts are manual EFT. **[U]** |
| Fees, onboarding | Business registers at business.today.com.na and waits for activation. Fees are not published. **[C]/[U]** |

## Design for this app

1. **Keys stay on the server.** Calls to PayToday run in Worker server functions, with the keys in Worker secrets and never in `VITE_*` variables. The SDK guide puts the keys in browser code; we must not do that.
2. **The server sets the amount.** `POST /api/payments/create` checks the customer owns the job and calculates the amount on the server from the job and pricing. It saves a `payments` row as `pending`, creates the intent with `invoice_number = ref`, and returns the `payment_url`.
3. **`payments` table** (new migration, lead review):
   - Columns: `id`, `job_id`, `customer_email`, `ref` (unique), `payment_type` (`full` / `first_half` / `second_half`), `amount_nad`, `status` (`pending` / `processing` / `completed` / `failed` / `refunded`), `provider_token` (unique), `raw_lookup`, `attempts`, `verified_at`, plus timestamps.
   - Access: customers can read their own rows; only the server writes.
4. **Verification:**
   - The return page calls `POST /api/payments/verify`. The server looks the payment up itself and marks it completed only if PayToday says it's paid **and** the amount matches. The `?status=` value on the return URL is never trusted.
   - The update is conditional, so a repeat call does nothing.
   - A scheduled job re-checks pending payments and expires them after 30 minutes.
5. **Two halves:**
   - There are two payment rows for the job.
   - The job is dispatched only once the first half is paid.
   - The second half is created when the runner completes the job.
6. **Runner payouts:**
   - A `withdrawal_requests` table holds each request.
   - The runner's balance is 66.67% of completed payments.
   - An admin approves the request, pays by EFT and records the reference.
7. **Refunds:** the refund is done in the PayToday portal; an admin then marks the payment refunded in the app.
8. **Remove the fake parts:** the N$450 wallet, client-side "paid" states, the fabricated settlement batches, and the full card form. PayToday's hosted page takes the card, so the app never sees card numbers.

## What Tommy needs from PayToday before payments can go live

1. An activated merchant account, plus the Shop Key, Shop Handle and Private Key.
2. API docs:
   - The create and lookup response formats.
   - Whether amounts are in N$ or cents.
   - The list of status values.
   - Whether `invoice_number` must be unique.
3. Whether a server webhook exists, and how to verify it (secret or signature). Also, what the Private Key is for.
4. A sandbox, or an agreed way to test with small real charges.
5. The refund process, including partial refunds.
6. Fees, settlement timing and the bank account money settles into.
7. Which cards are accepted (Visa, Mastercard) and whether the PayToday wallet is available.
8. Whether PayToday has any payout product for paying runners.

## Effort

| Piece | Can start now? | Effort |
|---|---|---|
| `payments` and `withdrawal_requests` tables, access rules, tests | Yes | 1 day |
| Server create and verify endpoints behind a provider interface, plus a local **mock provider** for dev | Yes | 2–3 days |
| Checkout and return screens, two-half flow, removing the fake wallet | Yes, using the mock | 2–3 days |
| Admin withdrawals and refunds screens | Yes | 1–2 days |
| Real PayToday adapter, live test with small charges | **No**, needs items 1–4 above | 1–2 days after docs arrive |
| **Total** | | **About 1.5–2 weeks of build**, plus PayToday's approval time |
