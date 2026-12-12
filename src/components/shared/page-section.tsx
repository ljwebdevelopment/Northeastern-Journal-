import { cn } from "@/lib/utils";

/**
 * A titled page section that renders only when it has something to show.
 *
 * Pass `show={false}` (an empty list, a missing URL, blank copy) and the
 * whole section, heading included, is left out. A heading over an empty box
 * reads as a broken page, so leaving the section out is better.
 */
export function PageSection({
  title,
  show = true,
  divider = true,
  className,
  children,
}: {
  title: React.ReactNode;
  show?: boolean;
  /** Top rule separating it from the section above. */
  divider?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  if (!show) return null;
  return (
    <section className={cn("py-10", divider && "border-t border-border", className)}>
      <h2 className="rule-red font-serif text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

/** True for a non-empty string once whitespace is trimmed. */
export const hasText = (value: string | null | undefined): value is string =>
  Boolean(value?.trim());
