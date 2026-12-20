# Print subscriptions: decisions before building checkout

The /subscribe page already shows the two print plans with "Coming soon"
buttons (`printSubscriptions` in `src/lib/site-config.ts`, `enabled: false`).
Nothing is collected yet. Before Stripe Checkout is wired in, the newsroom
needs to settle the points below, so the page never promises something the
paper can't deliver.

## Business decisions (the publisher's call)

| Question | Why it matters | Decision |
|---|---|---|
| Yearly price for **Online + Print** and **Print only** | Shown on /subscribe; set as Prices in Stripe | _TBD_ |
| Monthly option as well as yearly? | Changes the plan cards and Stripe Prices | _TBD_ |
| Where do we deliver? (Oklahoma only, US only) | Checkout must reject addresses we can't serve | _TBD_ |
| Shipping included, or charged separately? | Price shown vs. price paid | _TBD_ |
| Refund and cancellation policy | Needed on /subscribe and in the receipt email; the page already says "You can change plans anytime" | _TBD_ |
| What happens to issues already mailed when someone cancels? | Part of the refund policy | _TBD_ |
| Sales tax: does Oklahoma tax this subscription? | Ask an accountant; Stripe Tax can collect it automatically | _TBD_ |
| Who prints and mails, and how do they get the address list each month? | Decides the export format (CSV from the admin page is simplest) | _TBD_ |
| First-issue timing: what's the cut-off date for the next mailing? | Tell subscribers when their first copy arrives | _TBD_ |
| Gift subscriptions? | Separate buyer and recipient addresses | _TBD_ |

## Technical plan (for the build, once the above is settled)

1. **Stripe account setup:** Products and Prices created in the Stripe
   dashboard. Only the Price IDs go into `site-config.ts` (no dollar amounts
   typed into code).
2. **Checkout:** a server route creates a Stripe Checkout Session in
   subscription mode, with shipping-address collection limited to the
   delivery area, and Stripe Tax if needed. This replaces the
   `TODO(stripe)` in `src/components/subscribe/print-plan-button.tsx`.
3. **Webhook:** a `/api/stripe/webhook` route verifies Stripe's signature and
   keeps a new `print_subscriptions` table up to date (customer, plan,
   status, mailing address, current period end). Row-level security: staff
   read only; the webhook writes with the server key.
4. **Customer portal:** Stripe's hosted portal for changing plan, updating
   the card or address, and cancelling. That keeps the "change plans anytime"
   promise without building account pages.
5. **Admin:** a "Print subscribers" page with a monthly mailing-list CSV
   export.
6. **Emails:** Stripe sends receipts. Add a short welcome email from us
   saying when the first issue arrives.
7. **Privacy page:** it currently says we collect only an email address. It
   must be updated to cover names, postal addresses and payments (handled by
   Stripe, never stored by us).
8. **Secrets in Vercel:** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`.
   Test mode first, on a preview deployment.
9. **Launch:** set `printSubscriptions.enabled` to `true`.
