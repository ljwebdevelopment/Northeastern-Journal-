import Link from "next/link";
import type { Category, Subcategory } from "@/lib/content/types";
import { subcategoryHref } from "@/lib/content/subcategories";
import { cn } from "@/lib/utils";

/**
 * The row of subcategories under a section's heading. Pass only live ones
 * (`getLiveSubcategories`); with none for this section it renders nothing.
 */
export function SubcategoryLinks({
  category,
  subcategories,
  current,
}: {
  category: Category;
  subcategories: Subcategory[];
  /** Slug of the subcategory being viewed; none on the section page itself. */
  current?: string;
}) {
  const own = subcategories.filter((s) => s.category === category.slug);
  if (own.length === 0) return null;

  const links = [
    { label: "All", href: `/category/${category.slug}`, active: !current },
    ...own.map((s) => ({
      label: s.name,
      href: subcategoryHref(category.slug, s.slug),
      active: s.slug === current,
    })),
  ];

  return (
    <nav aria-label={`${category.name} subcategories`} className="mt-6">
      <ul className="flex flex-wrap gap-2">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={link.active ? "page" : undefined}
              className={cn(
                "inline-block rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
                link.active
                  ? "border-brand bg-brand text-brand-foreground"
                  : "border-border text-foreground/80 hover:border-brand hover:text-brand"
              )}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
