"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import CollectionPage from "./CollectionPage";
import { PillTabs, type PillTab } from "./ui/PillTabs";

type View = "aa_wishlist" | "playables";
const VIEWS: PillTab<View>[] = [
  { value: "aa_wishlist", label: "Wishlist" },
  { value: "playables", label: "Playset" },
];
const PATHS: Record<View, string> = { aa_wishlist: "/buylist", playables: "/missing" };

/** Set when a tab was picked, so the page it opens can keep the keyboard on it. */
let pickedTab = false;

/**
 * Buylist: the versions you want, and the playsets you're missing.
 * Each tab has its own address.
 */
export default function WantedPage({ view }: { view: View }) {
  const router = useRouter();
  const panelId = `${view}-panel`;
  const otherPath = PATHS[view === "playables" ? "aa_wishlist" : "playables"];

  useEffect(() => router.prefetch(otherPath), [router, otherPath]);
  useEffect(() => {
    if (pickedTab) document.getElementById(`${panelId}-${view}`)?.focus({ preventScroll: true });
    pickedTab = false;
  }, [panelId, view]);

  return (
    <CollectionPage
      tab={view}
      tabs={
        <div className="mb-3 mt-1 flex">
          <PillTabs
            label="Buylist views"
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
      }
      panel={{ id: panelId, role: "tabpanel", "aria-labelledby": `${panelId}-${view}` }}
    />
  );
}
