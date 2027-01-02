/** A small Stripe account: charges on invoices, plus the balance transactions behind them. */
export function fakeStripeLedger() {
  const txns = [];
  const charges = new Map();
  const invoices = new Map();
  let clock = Date.UTC(2027, 2, 1, 18) / 1000;
  const txn = (fields) => {
    const t = { id: `txn_${String(txns.length + 1).padStart(3, "0")}`, object: "balance_transaction", currency: "usd", fee: 0, description: null, created: (clock += 3600), reporting_category: fields.type, ...fields };
    txns.push(t);
    return t;
  };
  const account = {
    txns,
    txn,
    pay(amount, fee, tags, more = {}) {
      const id = `ch_${charges.size + 1}`;
      const charge = { id, object: "charge", payment_intent: `pi_${id}`, metadata: {}, customer: `cus_${id}`, billing_details: { name: `Customer ${id}`, email: `${id}@example.com` } };
      charges.set(id, charge);
      invoices.set(`pi_${id}`, { object: "invoice", parent: { subscription_details: { metadata: tags, subscription: "sub_1" } } });
      const t = txn({ type: "charge", amount, fee, source: charge, ...more });
      charge.balance_transaction = t.id;
      return { charge, txn: t };
    },
    refund: (charge, amount) => txn({ type: "refund", amount: -amount, source: { object: "refund", id: `re_${charge.id}`, charge: charge.id } }),
    dispute: (charge, amount, fee) => txn({ type: "adjustment", reporting_category: "dispute", amount: -amount, fee, source: { object: "dispute", id: `dp_${charge.id}`, charge: charge.id } }),
    event: (type, object, more = {}) => ({ id: `evt_${type}_${object.id}`, type, livemode: true, data: { object }, ...more }),
    balanceTransactions: {
      retrieve: async (id) => txns.find((t) => t.id === id),
      list: ({ created } = {}) => (async function* () { yield* txns.filter((t) => !created || t.created >= created.gte).reverse(); })(),
    },
    charges: { retrieve: async (id) => charges.get(id) },
    subscriptions: { retrieve: async () => ({ metadata: {} }) },
    invoicePayments: { list: async ({ payment }) => ({ data: invoices.has(payment.payment_intent) ? [{ invoice: invoices.get(payment.payment_intent) }] : [] }) },
  };
  return account;
}
