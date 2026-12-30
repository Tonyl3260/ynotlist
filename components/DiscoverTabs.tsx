"use client";

import type { ReactNode } from "react";
import { PathTabs, type PathTab } from "./ui/PathTabs";

type View = "cards" | "sealed" | "leaks";
const VIEWS: PathTab<View>[] = [
  { value: "cards", label: "All cards", path: "/" },
  { value: "sealed", label: "Sealed", path: "/sealed" },
  { value: "leaks", label: "Leaks", path: "/leaks" },
];

/** Discover's tabs, and the panel under them. */
export function DiscoverTabs({ view, children }: { view: View; children: ReactNode }) {
  const panelId = `discover-${view}`;
  return (
    <>
      <PathTabs label="Discover views" value={view} options={VIEWS} panelId={panelId} />
      <div id={panelId} role="tabpanel" aria-labelledby={`${panelId}-${view}`}>
        {children}
      </div>
    </>
  );
}
