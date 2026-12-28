"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { PillTabs, type PillTab } from "./ui/PillTabs";

type View = "cards" | "sealed" | "leaks";
const VIEWS: PillTab<View>[] = [
  { value: "cards", label: "All cards" },
  { value: "sealed", label: "Sealed" },
  { value: "leaks", label: "Leaks" },
];
const PATHS: Record<View, string> = { cards: "/", sealed: "/sealed", leaks: "/leaks" };

/** Set when a tab was picked, so the page it opens can keep the keyboard on it. */
let pickedTab = false;

/** Discover's tabs, and the panel under them. Each tab has its own address. */
export function DiscoverTabs({ view, children }: { view: View; children: ReactNode }) {
  const router = useRouter();
  const panelId = `discover-${view}`;

  useEffect(() => {
    for (const { value } of VIEWS) if (value !== view) router.prefetch(PATHS[value]);
  }, [router, view]);
  useEffect(() => {
    if (pickedTab) document.getElementById(`${panelId}-${view}`)?.focus({ preventScroll: true });
    pickedTab = false;
  }, [panelId, view]);

  return (
    <>
      <div className="mb-3 mt-1 flex">
        <PillTabs
          label="Discover views"
          value={view}
          options={VIEWS}
          onChange={(next) => {
            if (next === view) return;
            pickedTab = true;
            router.push(PATHS[next]);
          }}
          panelId={panelId}
          className="max-sm:w-full"
        />
      </div>
      <div id={panelId} role="tabpanel" aria-labelledby={`${panelId}-${view}`}>
        {children}
      </div>
    </>
  );
}
