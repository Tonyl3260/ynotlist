"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import {
  catalogCardId,
  catalogCards,
  catalogRarities,
  filterCatalog,
} from "@/lib/catalog";
import { NO_FILTERS, useCollection, usePageFilters } from "@/lib/collection-context";
import { sortCards } from "@/lib/sort";
import type { CatalogCard } from "@/lib/types";
import { useOwnedCopies } from "@/lib/use-owned-copies";
import { usePriceChanges } from "@/lib/use-price-changes";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { DISCOVER_SEARCH_ID } from "./AppNav";
import { CardGrid, EmptyState } from "./CardGrid";
import { CatalogCardTile } from "./CatalogCardTile";
import { CatalogPopout } from "./CatalogPopout";
import { DiscoverTabs } from "./DiscoverTabs";
import { FilterBar } from "./FilterBar";
import { CardFan } from "./Logo";
import { PageHeader } from "./PageHeader";
import { TogglePill } from "./ui/Filters";
import { Switch } from "./ui/Switch";

// Sorting by set keeps this order within a set.
const CARDS_BY_NUMBER = [...catalogCards].sort((a, b) => a.cardNumber.localeCompare(b.cardNumber));

export default function CatalogPageContent() {
  const { actions, discoverSort: sort, setDiscoverSort: setSort, excludeAlts, chaseOnly, setChaseOnly, chaseWithSr, setChaseWithSr } =
    useCollection();
  const showsSr = chaseOnly && chaseWithSr;
  // The pill always starts without SRs. The switch in Filters adds them.
  const setChase = (on: boolean, withSr: boolean) => {
    setChaseOnly(on);
    setChaseWithSr(withSr);
  };
  const [filters, setFilters] = usePageFilters("catalog");
  // Typing stays quick: the box shows each letter at once, and the cards catch up after.
  const deferredFilters = useDeferredValue(filters);
  const changeOf = usePriceChanges();
  // A link from the Leaks tab opens its card: "/?card=544523".
  const pathname = usePathname();
  const linkedId = useSearchParams().get("card");
  const [detailCard, setDetailCard] = useState<CatalogCard | null>(
    () => catalogCards.find((c) => catalogCardId(c) === linkedId) ?? null
  );
  function closeDetail() {
    setDetailCard(null);
    // So reloading doesn't open it again.
    if (linkedId) window.history.replaceState(null, "", pathname);
  }

  const filtered = useMemo(
    () =>
      filterCatalog(CARDS_BY_NUMBER, {
        query: deferredFilters.search,
        rarity: deferredFilters.rarity,
        set: deferredFilters.set,
        color: deferredFilters.color,
        subTypes: [],
        hideBlocks: deferredFilters.hideBlocks,
        hideAlts: deferredFilters.hideAlts,
        chaseOnly,
        chaseWithSr,
      }),
    [deferredFilters, chaseOnly, chaseWithSr]
  );
  const sorted = useMemo(() => sortCards(filtered, sort, (c) => c.marketPrice), [filtered, sort]);
  const { count, sentinel } = useProgressiveList(sorted.length, JSON.stringify([deferredFilters, sort, chaseOnly, chaseWithSr]));

  const { ownedByVersion, wishlisted } = useOwnedCopies();
  const addOwned = useCallback(
    (card: CatalogCard, copies: number) => void actions.addVersion(card, copies, excludeAlts && card.isAltArt),
    [actions, excludeAlts]
  );

  return (
    <>
      <PageHeader
        title="Discover"
        stats={[
          {
            value: filtered.length.toLocaleString("en-US"),
            label: filtered.length === 1 ? "card" : "cards",
          },
        ]}
      />
      <DiscoverTabs view="cards">
        <FilterBar
          filters={filters}
          rarities={catalogRarities}
          onChange={setFilters}
          sort={sort}
          onSortChange={setSort}
          searchId={DISCOVER_SEARCH_ID}
          pill={
            <TogglePill
              label={showsSr ? "Chase cards + SR" : "Chase cards"}
              title={`Shows only SECs, alt arts and promos${showsSr ? ", plus every SR" : ""}`}
              on={chaseOnly}
              onToggle={() => setChase(!chaseOnly, false)}
            />
          }
          extra={
            <div className="-mx-2">
              <Switch
                label="Chase cards + SR"
                title="Shows only SECs, alt arts and promos, plus every SR"
                checked={showsSr}
                onToggle={() => setChase(true, !showsSr)}
                stateText={showsSr ? "On" : "Off"}
              />
            </div>
          }
          extraChips={showsSr ? [{ label: "SRs added", onRemove: () => setChase(true, false) }] : []}
        />

        {filtered.length === 0 ? (
          <EmptyState
            title="No cards match"
            icon={<CardFan className="mb-5 h-24" />}
            action={
              <button
                type="button"
                onClick={() => {
                  setFilters(NO_FILTERS);
                  setChase(false, false);
                }}
                className="btn btn-quiet"
              >
                Clear search and filters
              </button>
            }
          >
            {chaseOnly
              ? `Chase cards is on, so regular commons, uncommons, rares${showsSr ? "" : ", SRs"} and leaders are hidden.`
              : "Try a different name, number or set."}
          </EmptyState>
        ) : (
          <>
            <CardGrid>
              {sorted.slice(0, count).map((card) => (
                <CatalogCardTile
                  key={catalogCardId(card)}
                  card={card}
                  owned={ownedByVersion.get(catalogCardId(card)) ?? 0}
                  wishlisted={wishlisted.has(catalogCardId(card))}
                  change={changeOf(card.productId)}
                  onAddOwned={addOwned}
                  onAddWanted={actions.addMoreToWishlist}
                  onWish={actions.addToWishlist}
                  onUnwish={actions.removeFromWishlist}
                  onOpen={setDetailCard}
                />
              ))}
            </CardGrid>
            {sentinel}
          </>
        )}
      </DiscoverTabs>

      {detailCard && (
        <CatalogPopout key={catalogCardId(detailCard)} card={detailCard} onClose={closeDetail} />
      )}
    </>
  );
}
