# Turning on ad sales (Stripe setup)

Until you finish these steps, the button on /advertise says
**Coming soon**, nothing a visitor types is sent or saved, and nobody can be
charged. This is separate from the print subscription (docs/STRIPE_SETUP.md):
its own products, its own webhook and its own switch.

Do it all in Stripe's **test mode** on a Vercel preview first, then repeat in
live mode. Never put the secret keys (`sk_…`, `whsec_…`) in the code, an email
or a chat.

## 1. Run the database migration

In Supabase, open the SQL editor and run `supabase/migrations/0035_advertising.sql`.
It adds the ad orders table, a private image folder, and the section sponsor
fields. It changes nothing that exists.

## 2. Create the products and prices in Stripe

**Product catalog** → **+ Add product**. Make these 11 products. Give each one
two **recurring** prices in USD: one **Monthly**, one **Yearly**.

| Product | Monthly | Yearly | Goes in `stripe-prices.ts` under |
|---|---|---|---|
| `Site Ad` | $50 | $500 | `site` |
| `Print Ad: Business Card` | $35 | $350 | `print.business_card` |
| `Print Ad: Eighth Page` | $60 | $600 | `print.eighth` |
| `Print Ad: Quarter Page` | $110 | $1,100 | `print.quarter` |
| `Print Ad: Half Page` | $200 | $2,000 | `print.half` |
| `Print Ad: Full Page` | $350 | $3,500 | `print.full` |
| `Site + Print Ad: Business Card` | $70 | $700 | `both.business_card` |
| `Site + Print Ad: Eighth Page` | $95 | $950 | `both.eighth` |
| `Site + Print Ad: Quarter Page` | $145 | $1,450 | `both.quarter` |
| `Site + Print Ad: Half Page` | $235 | $2,350 | `both.half` |
| `Site + Print Ad: Full Page` | $385 | $3,850 | `both.full` |

The amounts must match exactly. The site compares them before every sale and
refuses if they differ.

## 3. Paste the 22 price IDs into the code

Each price has an ID starting with `price_`. Replace the matching
`REPLACE_…` text in `src/lib/ads/stripe-prices.ts`. Checkout stays closed while
any is left. Price IDs are not secret. Test mode and live mode have different
IDs, so swap them when you go live.

## 4. Add the ads webhook

**Developers** → **Webhooks** → **+ Add endpoint**:

- URL: `https://www.northeasternjournal.com/api/ads/webhook`
- Events:
  - `checkout.session.completed`
  - `checkout.session.async_payment_succeeded`
  - `checkout.session.async_payment_failed`
  - `checkout.session.expired`
  - `customer.subscription.updated`
  - `customer.subscription.deleted`

Copy its **Signing secret** (`whsec_…`). Leave the print subscription's
endpoint alone.

## 5. Add the settings in Vercel

**Settings** → **Environment Variables**:

| Name | Value |
|---|---|
| `STRIPE_SECRET_KEY` | your `sk_…` key (the same one print uses; skip if already there) |
| `STRIPE_ADS_WEBHOOK_SECRET` | the `whsec_…` from step 4 |
| `NEXT_PUBLIC_CHECKOUT_TURNSTILE_SITE_KEY` and `CHECKOUT_TURNSTILE_SECRET_KEY` | the Cloudflare Turnstile pair (docs/DONATIONS.md, step 3; skip if already there) |
| `ADS_CHECKOUT_ENABLED` | `true` |

`SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET` must be set too; they are already
used by other parts of the site. Then **redeploy**.

If the button still says Coming soon, **Newsroom → Advertising** lists what is
missing.

## 6. Test it

1. Order an ad with card `4242 4242 4242 4242`, any future date, any CVC.
2. It should appear in **Newsroom → Advertising** as **Pending review**.
3. Approve it. Site ads then show below stories, within about five minutes.

## Day to day

- **Approving** a site ad starts it running. **Rejecting** keeps it off the
  site but doesn't refund it: refund and cancel in Stripe.
- **Print ads** don't place themselves. Open the file from Newsroom →
  Advertising and lay it into the paper.
- **Canceling**: an advertiser emails you, and you cancel the plan in Stripe. A
  canceled site ad comes off the site by itself.
- **Changing a price**: edit `src/lib/ads/pricing.ts`, create a new price in
  Stripe, and update its ID. Existing advertisers keep their old price.
- **The switch covers everything.** Setting `ADS_CHECKOUT_ENABLED` to anything
  but `true` also hides ads that are already running and stops the site hearing
  about renewals and cancellations. Once you have paying advertisers, don't use
  it just to pause sales.

## Check with your printer

`PRINT_PAGE` in `src/lib/ads/pricing.ts` assumes a printed area of 10 x 15
inches. It sets the mockup's proportions and the "wrong shape" and "blurry"
warnings. Change it to your paper's real size.
