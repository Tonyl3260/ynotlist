"use client";

import CollectionPage from "./CollectionPage";
import { PathTabs, type PathTab } from "./ui/PathTabs";

type View = "aa_wishlist" | "playables";
const VIEWS: PathTab<View>[] = [
  { value: "aa_wishlist", label: "Wishlist", path: "/buylist" },
  { value: "playables", label: "Playset", path: "/buylist/playset" },
];

/** Buylist: the versions you want, and the playsets you're missing. */
export default function WantedPage({ view }: { view: View }) {
  const panelId = `${view}-panel`;
  return (
    <CollectionPage
      tab={view}
      tabs={<PathTabs label="Buylist views" value={view} options={VIEWS} panelId={panelId} />}
      panel={{ id: panelId, role: "tabpanel", "aria-labelledby": `${panelId}-${view}` }}
    />
  );
}
