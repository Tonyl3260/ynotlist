"use client";

import { useEffect, useId, useRef, useState } from "react";
import CollectionPage from "./CollectionPage";
import { EmptyState } from "./CardGrid";
import { PageHeader } from "./PageHeader";
import PortfolioPage from "./PortfolioPage";
import { PillTabs, type PillTab } from "./ui/PillTabs";

type View = "cards" | "performance" | "sell";
const VIEWS: PillTab<View>[] = [
  { value: "cards", label: "Cards" },
  { value: "performance", label: "Performance" },
  { value: "sell", label: "Sell" },
];

/** Collection: the cards you own, what they and your other portfolios are worth, and what you're selling. */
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
  if (view === "cards") return <CollectionPage tab="completed" tabs={tabs} panel={panel} />;
  if (view === "performance") return <PortfolioPage tabs={tabs} panel={panel} />;
  return (
    <>
      <PageHeader title="Collection" stats={[]} />
      {tabs}
      {/* Only the tab for now. */}
      <div {...panel}>
        <EmptyState title="Nothing to sell yet">This is where the cards you want to sell will go.</EmptyState>
      </div>
    </>
  );
}
