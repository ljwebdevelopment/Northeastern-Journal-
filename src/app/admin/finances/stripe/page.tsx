import { StripeTools } from "@/components/admin/finances/stripe-tools";
import { panel } from "@/components/admin/finances/styles";
import { requireAdmin } from "@/lib/auth/roles";
import { canReadStripe, missingFinanceSetup } from "@/lib/finances/stripe-ledger";

export const metadata = { title: "Stripe" };
/** The first import can read years of payments. */
export const maxDuration = 300;

export default async function FinanceStripePage() {
  await requireAdmin("/admin/finances/stripe");
  const missing = missingFinanceSetup();
  return (
    <div className="max-w-3xl space-y-6">
      <section className={panel}>
        <h2 className="font-serif text-xl font-bold">{missing.length === 0 ? "Stripe is connected" : "Stripe isn't connected yet"}</h2>
        {missing.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Live payments, fees, refunds, chargebacks and bank transfers are recorded as they happen. Test payments are ignored.</p>
        ) : (
          <>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{missing.map((m) => <li key={m}>{m}</li>)}</ul>
            <p className="mt-3 text-sm text-muted">Steps are in docs/FINANCES.md. Income and expenses entered by hand work without it.</p>
          </>
        )}
      </section>
      <section className={panel}>
        <h2 className="font-serif text-xl font-bold">Import and check</h2>
        <p className="mb-5 mt-2 text-sm text-muted">
          <strong className="text-foreground">Import</strong> copies in every live payment Stripe already has. Run it once after connecting; running it again only adds what&apos;s missing.{" "}
          <strong className="text-foreground">Check</strong> compares every Stripe record with ours, to the cent, and changes nothing.
        </p>
        <StripeTools connected={canReadStripe} />
      </section>
    </div>
  );
}
