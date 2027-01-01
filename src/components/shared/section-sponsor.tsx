import type { Category } from "@/lib/content/types";

/** "The Politics section is sponsored by …". Nothing unless a sponsor is switched on. */
export function SectionSponsorLine({ category }: { category: Category }) {
  if (!category.sponsor) return null;
  return (
    <p className="mt-4 text-sm text-muted">
      The {category.name} section is sponsored by{" "}
      <a
        href={category.sponsor.url}
        target="_blank"
        rel="sponsored noopener noreferrer"
        className="font-semibold text-accent underline underline-offset-2"
      >
        {category.sponsor.name}
      </a>
    </p>
  );
}
