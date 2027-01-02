# Donations

The **Support the Journal** page is at `/donate`. Until the steps below are done,
its button reads "Coming soon" and nothing typed there is sent or saved.

Donors are listed under **Newsroom → Donors**, for administrators only. The money
is counted in **Finances**.

## Turn donations on

1. **Database.** In Supabase, run `0035_advertising.sql`, `0036_finances.sql`, then
   `0037_donations.sql` (skip any you already ran).
2. **Connect Finances to Stripe** first: see `docs/FINANCES.md`. Donations won't
   open with a live key until `STRIPE_FINANCE_WEBHOOK_SECRET` is set.
3. **Bot protection.** In Cloudflare, create a free **Turnstile** widget for
   `northeasternjournal.com`. Put its two keys in Vercel as
   `NEXT_PUBLIC_CHECKOUT_TURNSTILE_SITE_KEY` and `CHECKOUT_TURNSTILE_SECRET_KEY`.
   These cover donations and ads only. Don't use the names without `CHECKOUT`: those
   switch on checks for newsletter signup, comments and letters too.
4. **Webhook.** In Stripe, with test mode off: **Developers** → **Webhooks** →
   **+ Add endpoint**. Leave the other endpoints alone.
   - URL: `https://www.northeasternjournal.com/api/donate/webhook`
   - Events: `checkout.session.completed`, `checkout.session.expired`,
     `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`,
     `customer.subscription.deleted`
   - Copy its signing secret (`whsec_…`) into Vercel as
     `STRIPE_DONATIONS_WEBHOOK_SECRET`.
5. **Cancel link.** In Stripe: **Settings** → **Billing** → **Customer portal**.
   Allow customers to cancel subscriptions and update payment methods, and save.
   Without this, the "Manage or cancel" link doesn't work.
6. **Failed renewals.** In Stripe's billing settings, turn on retries and the email
   to customers when a card payment fails.
7. **Switch on.** In Vercel, for Production, set `DONATIONS_CHECKOUT_ENABLED` to
   `true` and check that `STRIPE_SECRET_KEY` is the live key and `RESEND_API_KEY`
   is set. **Redeploy.** Newsroom → Donors lists anything still missing.
8. Give $1 yourself. Check the receipt, the Donors page and Finances, then refund
   it in Stripe.

To stop taking new donations, set the switch to `false` and redeploy. Current
monthly donors keep giving, and keep their receipts and cancel link.

## Good to know

- There are no products or prices to create in Stripe. The server sets each amount
  and accepts only $1 to $5,000.
- To change the tax note, edit `donationTaxNote` in `src/lib/site-config.ts`.
- On the live site, a Stripe test key keeps donations closed. Use a test key on a
  preview or on your own computer. Test donations never reach Donors or Finances.
- One receipt goes out per payment, so monthly donors get one each month. Turn off
  Stripe's own receipt emails if you don't want donors to get two.
- A donor's message is stored in our database only. It isn't sent to Stripe.
- "Total given" on the Donors page is after refunds.
