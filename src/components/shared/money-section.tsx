import { LockOpen, PenLine, Printer, Server } from "lucide-react";

const MONEY = [
  { icon: PenLine, title: "Paying journalists", text: "Reporters, writers, and photographers who cover our area." },
  { icon: Printer, title: "Printing and mailing", text: "Getting the paper made and delivered each month." },
  { icon: Server, title: "Keeping the site running", text: "Hosting, security, email, and software." },
  { icon: LockOpen, title: "Keeping it free", text: "No paywall for online readers." },
];

/** "Where your money goes", on /advertise and /donate. */
export function MoneySection({ closing }: { closing: string }) {
  return (
    <section aria-labelledby="money-heading" className="mt-20 border-t border-border pt-12">
      <h2 id="money-heading" className="text-center font-serif text-2xl font-bold">Where your money goes</h2>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {MONEY.map(({ icon: Icon, title, text }) => (
          <li key={title} className="rounded-2xl border border-border bg-surface p-5">
            <Icon className="h-6 w-6 text-accent" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-lg font-bold">{title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
          </li>
        ))}
      </ul>
      <p className="mx-auto mt-8 max-w-2xl text-center font-medium">
        {closing}
      </p>
    </section>
  );
}
