# Turning on the print subscription (Stripe setup)

The website code is ready. Until you finish these steps, the print card on
/subscribe shows a grey **Coming soon** button and nobody can be charged.
Nothing here needs code. You copy three values from Stripe into Vercel.

**Never paste these values into the code, an email, or a chat.** They go only
in Vercel's Environment Variables screen.

Do the whole thing in **test mode** first (fake cards, no real money). Then
repeat steps 2–6 in live mode.

---

## 1. Create a Stripe account

1. Go to stripe.com and sign up with the newsroom's email.
2. Fill in the business details Stripe asks for: legal name, EIN or SSN, and
   the bank account that payouts go to. You can do steps 2–6 in test mode
   before this is approved.
3. Top right of the dashboard, turn on the **Test mode** switch.

## 2. Create the product and price

1. Left menu: **Product catalog** → **+ Add product**.
2. Name: `Print Subscription`
3. Description: `Monthly 8-page print edition, mailed to your door. 12 issues a year, postage included. US addresses only.`
4. Pricing: **Recurring**, amount `100.00` USD, billing period **Yearly**.
5. Click **Add product**.
6. Open the product, find the price under **Pricing**, and copy its ID. It
   starts with `price_`. This is your **STRIPE_PRINT_PRICE_ID**.

## 3. Copy the secret key

1. Left menu: **Developers** → **API keys**.
2. Next to **Secret key**, click **Reveal** and copy it. It starts with
   `sk_test_` (or `sk_live_` in live mode). This is your **STRIPE_SECRET_KEY**.

## 4. Add the webhook (how Stripe tells the site someone subscribed)

1. **Developers** → **Webhooks** → **+ Add endpoint** (it may say "Add destination").
2. Endpoint URL: `https://www.northeasternjournal.com/api/stripe/webhook`
   - To test on a Vercel preview, use the preview's address instead, with
     `/api/stripe/webhook` on the end.
3. Under "Select events", tick these four:
   - `checkout.session.completed`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `customer.updated`
4. Save. On the endpoint's page, click **Reveal** under **Signing secret** and
   copy it. It starts with `whsec_`. This is your **STRIPE_WEBHOOK_SECRET**.

## 5. Turn on the customer portal and renewal emails

The confirmation email has a **Manage your subscription** button. It opens
Stripe's customer portal.

1. **Settings** (gear icon) → **Billing** → **Customer portal**.
2. Turn on:
   - **Customers can update their shipping address** (Customer information section)
   - **Customers can update payment methods**
   - **Customers can cancel subscriptions**: choose **At end of billing period**
     so they still get the issues they paid for.
3. Save.
4. **Settings** → **Billing** → **Subscriptions and emails**:
   - Turn on **Send emails about upcoming renewals**. The welcome email
     promises a reminder before each renewal.
   - Turn on **Send emails when card payments fail**.
   - Under **Manage failed payments**, choose to retry, then **cancel the
     subscription** if all retries fail.
5. **Settings** → **Business** → **Customer emails**: turn on **Successful
   payments** so subscribers get receipts.

## 6. Add the three values to Vercel

1. vercel.com → your Northeastern Journal project → **Settings** →
   **Environment Variables**.
2. Add each one. For a test run, tick only **Preview**. For the real launch,
   use your **live** values with only **Production** ticked.

   | Name | Value |
   |---|---|
   | `STRIPE_SECRET_KEY` | the `sk_…` key from step 3 |
   | `STRIPE_PRINT_PRICE_ID` | the `price_…` ID from step 2 |
   | `STRIPE_WEBHOOK_SECRET` | the `whsec_…` secret from step 4 |

3. **Redeploy**: **Deployments** → newest one → **⋯** → **Redeploy**. The
   button only switches from "Coming soon" after a redeploy.

## 7. Test it (test mode)

1. Open /subscribe on the preview and click **Subscribe for $100/year**.
2. Use the test card `4242 4242 4242 4242`, any future date, any 3-digit code,
   and a real-looking US address.
3. Check:
   - You land on the thank-you page.
   - The confirmation email arrives with the right first-issue month.
   - **Newsroom → Print subscribers** shows the new subscriber.
   - The **Manage your subscription** button in the email opens Stripe's page.
4. When it all works, repeat steps 2–6 with **Test mode switched off**, using
   the live values in **Production**.

---

## Each month: what to print and where to mail it

Newsroom → **Print subscribers**:

- **Copies for [month]**: how many papers to order for the next issue.
- **Mailing list for [month] (CSV)** gives a spreadsheet (CSV) of names and addresses,
  sorted by ZIP code, for the mail house or labels.
- **Need attention** counts subscribers whose card failed. Stripe retries
  automatically. They stay on the list until Stripe gives up.

Sign-ups on or before the **15th** start with next month's issue. Later
sign-ups start the month after. Nobody starts before **March 2027**. To change
these, edit `printSubscription` in `src/lib/site-config.ts` (`cutoffDay`,
`launchIssue`).

## Things to check with an accountant

- **Sales tax.** Oklahoma and some other states may tax newspaper
  subscriptions. The site doesn't add tax. Stripe Tax can be switched on later
  if you need it.
- **Fees.** Stripe charges about 2.9% + 30¢ per payment, roughly $3.20 per
  $100 subscription.
