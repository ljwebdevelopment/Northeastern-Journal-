# Print subscription: decisions (December 2026)

Built. Setup steps for Stripe and Vercel are in [STRIPE_SETUP.md](STRIPE_SETUP.md).

| Question | Decision |
|---|---|
| Plans | One plan, **Print Subscription**, $100/year, billed annually (replaces the earlier Online+Print / Print-only idea) |
| Product | Monthly 8-page print edition, 12 issues a year |
| Delivery | US addresses only; postage included |
| Renewal | Auto-renews yearly; cancel anytime in Stripe's customer portal (takes effect at the end of the paid year) |
| Payments | Stripe Checkout (hosted). The site never sees card numbers |
| First issue | Sign up on or before the 15th, get next month's issue; later, the month after. Nobody before the **March 2027** launch edition. Issues arrive in the first week of the month |
| Sunday Letter | Included. Every buyer is enrolled on the same `subscribers` list as the free plan; nobody is added twice, and anyone who unsubscribed earlier is left alone |
| Mailing list | Newsroom → Print subscribers: copy counts + CSV sorted by ZIP |
| Goal | 100 subscribers by February 2027 |
| Sales tax | Not collected yet; check with an accountant. Stripe Tax can be added later |
| Gift subscriptions | Not offered yet |

## How it fits together

- `/subscribe` print card → `POST /api/print/checkout` → Stripe Checkout
  (collects name, email, required US shipping address).
- Stripe → `POST /api/stripe/webhook` (signature-checked) → saves the
  subscriber in `print_subscribers` (migration 0031), sends the confirmation
  email once, and keeps status/address in sync on later changes.
- Confirmation email → `/api/print/manage?token=…` → Stripe customer portal.
- Rules live in `src/lib/print/` (first-issue month, who gets which issue),
  covered by `tests/print-*.test.mjs`.
- Config: `printSubscription` in `src/lib/site-config.ts`; keys
  `STRIPE_SECRET_KEY`, `STRIPE_PRINT_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` in
  Vercel only. Without them the button shows "Coming soon".
