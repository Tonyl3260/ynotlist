"use client";

import { useEffect, useId, useRef, useState } from "react";
import CollectionPage from "./CollectionPage";
import PortfolioPage from "./PortfolioPage";
import { PillTabs, type PillTab } from "./ui/PillTabs";

type View = "cards" | "performance" | "sell" | "incoming";
const VIEWS: PillTab<View>[] = [
  { value: "cards", label: "Cards" },
  { value: "sell", label: "Sell" },
  { value: "incoming", label: "Incoming" },
  { value: "performance", label: "Performance" },
];

/** Collection: the cards you own, what you're selling, what's on the way, and what they and your other portfolios are worth. */
export default function OwnedPage({ initialView }: { initialView: View }) {
  const [view, setView] = useState(initialView);
  const panelId = useId();

  // Switching tabs draws the tabs again, which would lose the keyboard's place.
  const shownView = useRef(view);
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    if (document.activeElement === document.body) {
      document.getElementById(`${panelId}-${view}`)?.focus({ preventScroll: true });
    }
  }, [view, panelId]);

  const tabs = (
    <div className="mb-3 mt-1 flex">
      <PillTabs
        label="Collection views"
        value={view}
        options={VIEWS}
        onChange={setView}
        panelId={panelId}
        className="max-sm:w-full"
      />
    </div>
  );
  const panel = { id: panelId, role: "tabpanel", "aria-labelledby": `${panelId}-${view}` };
  if (view === "cards") return <CollectionPage key="cards" tab="completed" tabs={tabs} panel={panel} />;
  if (view === "performance") return <PortfolioPage tabs={tabs} panel={panel} />;
  if (view === "incoming") return <CollectionPage key="incoming" tab="incoming" tabs={tabs} panel={panel} />;
  return <CollectionPage key="selling" tab="selling" tabs={tabs} panel={panel} onShowCards={() => setView("cards")} />;
}
