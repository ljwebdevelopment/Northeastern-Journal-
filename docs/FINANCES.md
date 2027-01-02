# Finances

**Newsroom → Finances** tracks every cent in and out. Only administrators can
see it; the website and the database both enforce that.

## Turn on the page (no Stripe needed)

In Supabase, open the SQL editor and run `supabase/migrations/0036_finances.sql`,
after `0035_advertising.sql`, and then `0037_donations.sql`. It adds new tables and a private receipts folder
and changes nothing that exists. Hand-entered income and expenses work from then on.

## Connect Stripe, once it's live

1. **Live key.** In Vercel, `STRIPE_SECRET_KEY` must be your **live** key
   (`sk_live_…`), for **Production**. With a test key, nothing is recorded.
2. **Webhook.** In Stripe, with test mode off: **Developers** → **Webhooks** →
   **+ Add endpoint**. Leave your print and ads endpoints alone.
   - URL: `https://www.northeasternjournal.com/api/finances/webhook`
   - Events:
     - `charge.succeeded`, `charge.updated`
     - `refund.created`, `refund.updated`, `refund.failed`
     - `charge.dispute.created`, `charge.dispute.funds_withdrawn`,
       `charge.dispute.funds_reinstated`, `charge.dispute.closed`
     - `payout.created`, `payout.paid`, `payout.failed`, `payout.canceled`
3. **Secret.** Copy that endpoint's signing secret (`whsec_…`) into Vercel as
   `STRIPE_FINANCE_WEBHOOK_SECRET`. `SUPABASE_SERVICE_ROLE_KEY` and
   `CRON_SECRET` must be there too.
4. **Redeploy.** Newsroom → Finances → **Stripe** should say "Stripe is connected".
5. Press **Import from Stripe** once, for payments made before this was connected.
6. Press **Check against Stripe**. It should say everything matches.

Never put the keys in the code, an email or a chat.

## How the numbers work

- Profit = income − refunds − Stripe fees − expenses. Chargebacks count as refunds.
- Money counts on the day it is paid, Central Time. An annual payment counts in
  full that day.
- Each Stripe record has its own ID and can be stored only once, whether it comes
  from the webhook, the import or the nightly job.
- Bank transfers from Stripe are listed but never counted.
- Anything from Stripe that isn't recognized, or isn't in US dollars, is left out
  of the totals and flagged on the Overview.
- Some Stripe fees have no webhook. The nightly job picks those up.

## Day to day

- **An ad paid by check or cash**: record it on the **Advertising** page, not in
  Finances. It is the same record, so it can't be counted twice.
- **A donation by check or cash**: use **Add income** and choose a donation. Add the
  donor's email if you have it, so their donations are grouped on the Donors page.
- **Mistakes**: edit or void. Nothing is ever deleted, and every change is kept.
- **Stripe records** can't be changed here. Refund or correct it in Stripe.
- **A repeating expense changes price**: stop it and add a new one.
