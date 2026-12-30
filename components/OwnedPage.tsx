"use client";

import CollectionPage from "./CollectionPage";
import PortfolioPage from "./PortfolioPage";
import { PathTabs, type PathTab } from "./ui/PathTabs";

type View = "cards" | "incoming" | "sell" | "performance";
const VIEWS: PathTab<View>[] = [
  { value: "cards", label: "Cards", path: "/collection" },
  { value: "incoming", label: "Incoming", path: "/collection/incoming" },
  { value: "sell", label: "Sell", path: "/collection/sell" },
  { value: "performance", label: "Performance", path: "/collection/performance" },
];
const CARD_TABS = { cards: "completed", incoming: "incoming", sell: "selling" } as const;

/** Collection: the cards you own, what you're selling, what's on the way, and what they and your other portfolios are worth. */
export default function OwnedPage({ view }: { view: View }) {
  const panelId = `collection-${view}`;
  const tabs = <PathTabs label="Collection views" value={view} options={VIEWS} panelId={panelId} />;
  const panel = { id: panelId, role: "tabpanel", "aria-labelledby": `${panelId}-${view}` };
  if (view === "performance") return <PortfolioPage tabs={tabs} panel={panel} />;
  return <CollectionPage tab={CARD_TABS[view]} tabs={tabs} panel={panel} />;
}
