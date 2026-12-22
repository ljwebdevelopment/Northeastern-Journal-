import type { GuestWriter } from "@/lib/content/guest";

/** A guest writer's name (linked only if they gave a link) and credit line. */
export function GuestByline({ guest }: { guest: GuestWriter }) {
  return (
    <>
      <p className="break-words font-semibold">
        {guest.url ? (
          <a
            href={guest.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent"
          >
            {guest.name}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          guest.name
        )}
      </p>
      {guest.credit && <p className="break-words italic text-muted">{guest.credit}</p>}
    </>
  );
}
