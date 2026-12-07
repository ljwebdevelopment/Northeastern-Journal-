"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Press "/" anywhere on the site to jump to search, the shortcut readers know
 * from GitHub, YouTube and Slack. Where the page already has a search box, it focuses that instead.
 *
 * Ignored while typing (inputs, text areas, the article editor) and with a
 * modifier held, so it never swallows a real slash or a browser shortcut.
 */
export function SearchShortcut() {
  const router = useRouter();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return;

      event.preventDefault();
      const box = document.querySelector<HTMLInputElement>('main input[type="search"]');
      if (box) {
        box.focus();
        box.select();
      } else {
        router.push("/search");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return null;
}
