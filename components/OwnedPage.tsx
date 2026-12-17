"use client";

import { useEffect, useId, useRef, useState } from "react";
import CollectionPage from "./CollectionPage";
import PortfolioPage, { type PortfolioView } from "./PortfolioPage";
import { PillTabs, type PillTab } from "./ui/PillTabs";

type View = "cards" | PortfolioView;
const VIEWS: PillTab<View>[] = [
  { value: "cards", label: "Cards" },
  { value: "overview", label: "Value" },
  { value: "products", label: "Holdings" },
  { value: "performance", label: "Performance" },
];

/** Collection: the cards you own, and what they and your other portfolios are worth. */
export default function OwnedPage({ initialView }: { initialView: View }) {
  const [view, setView] = useState(initialView);
  const panelId = useId();

  // Switching between Cards and the rest draws the tabs again, which would lose the keyboard's place.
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
  return view === "cards" ? (
    <CollectionPage tab="completed" tabs={tabs} panel={panel} />
  ) : (
    <PortfolioPage view={view} tabs={tabs} panel={panel} />
  );
}
