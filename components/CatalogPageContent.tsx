"use client";

import { useCallback, useMemo, useState } from "react";
import {
  catalogCardId,
  catalogCards,
  catalogRarities,
  computeOwnedByCardNumber,
  filterCatalog,
  filterCatalogCardsByBlocks,
  resolveCatalogCard,
} from "@/lib/catalog";
import { NO_FILTERS, useCollection, usePageFilters } from "@/lib/collection-context";
import { sortCards } from "@/lib/sort";
import type { CatalogCard } from "@/lib/types";
import { useBlockSettings } from "@/lib/use-block-settings";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { BlockSwitches } from "./BlockSwitches";
import { CardDetailPopout } from "./CardDetailPopout";
import { CardGrid, EmptyState } from "./CardGrid";
import { CatalogCardTile } from "./CatalogCardTile";
import { FilterBar } from "./FilterBar";
import { PageHeader } from "./PageHeader";

// Sorting by set keeps this order within a set.
const CARDS_BY_NUMBER = [...catalogCards].sort((a, b) => a.cardNumber.localeCompare(b.cardNumber));

export default function CatalogPageContent() {
  const { cards, actions, sort, setSort } = useCollection();
  const [filters, setFilters] = usePageFilters("catalog");
  const { excludeBlock1, excludeBlock2, toggleBlock1, toggleBlock2 } = useBlockSettings("catalog");
  const [detailCard, setDetailCard] = useState<CatalogCard | null>(null);

  const filtered = useMemo(
    () =>
      filterCatalog(filterCatalogCardsByBlocks(CARDS_BY_NUMBER, { excludeBlock1, excludeBlock2 }), {
        query: filters.search,
        rarity: filters.rarity,
        set: filters.set,
        color: filters.color,
        subTypes: [],
      }),
    [filters, excludeBlock1, excludeBlock2]
  );
  const sorted = useMemo(() => sortCards(filtered, sort, (c) => c.marketPrice), [filtered, sort]);
  const count = useProgressiveList(
    sorted.length,
    JSON.stringify([filters, sort, excludeBlock1, excludeBlock2])
  );

  const owned = useMemo(() => computeOwnedByCardNumber(cards), [cards]);
  const ownedByVersion = useMemo(() => {
    const result = new Map<string, number>();
    for (const c of cards) {
      const printing = c.status === "completed" && resolveCatalogCard(c);
      if (!printing) continue;
      const id = catalogCardId(printing);
      result.set(id, (result.get(id) ?? 0) + c.copiesAcquired);
    }
    return result;
  }, [cards]);
  const wishlisted = useMemo(() => {
    const ids = new Set<string>();
    for (const c of cards) {
      if (c.section !== "aa_wishlist" || c.status !== "active") continue;
      const printing = resolveCatalogCard(c);
      if (printing) ids.add(catalogCardId(printing));
    }
    return ids;
  }, [cards]);

  const handleAdd = useCallback(
    async (card: CatalogCard, copies: number) => {
      await actions.addToWishlist(card, copies);
      setDetailCard(null);
    },
    [actions]
  );

  const hiddenBlocks = [excludeBlock1 && "Block 1", excludeBlock2 && "Block 2"].filter(Boolean).join(" and ");

  return (
    <>
      <PageHeader
        title="Catalog"
        stats={[
          {
            value: filtered.length.toLocaleString("en-US"),
            label: `${filtered.length === 1 ? "card" : "cards"}${hiddenBlocks ? `, ${hiddenBlocks} hidden` : ""}`,
          },
        ]}
      />
      <FilterBar
        filters={filters}
        rarities={catalogRarities}
        onChange={setFilters}
        sort={sort}
        onSortChange={setSort}
        resultCount={filtered.length}
        extra={
          <BlockSwitches
            excludeBlock1={excludeBlock1}
            excludeBlock2={excludeBlock2}
            onToggleBlock1={toggleBlock1}
            onToggleBlock2={toggleBlock2}
          />
        }
      />

      {filtered.length === 0 ? (
        <EmptyState
          title="No cards match"
          action={
            <button type="button" onClick={() => setFilters(NO_FILTERS)} className="btn btn-quiet">
              Clear search and filters
            </button>
          }
        >
          {hiddenBlocks
            ? `${hiddenBlocks} sets are hidden, so the card may be in one of those. Switch them back to Shown to include them.`
            : "Try a different name, number or set."}
        </EmptyState>
      ) : (
        <CardGrid>
          {sorted.slice(0, count).map((card) => (
            <CatalogCardTile
              key={catalogCardId(card)}
              card={card}
              owned={ownedByVersion.get(catalogCardId(card)) ?? 0}
              wishlisted={wishlisted.has(catalogCardId(card))}
              onAdd={handleAdd}
              onRemove={actions.removeFromWishlist}
              onOpen={setDetailCard}
            />
          ))}
        </CardGrid>
      )}

      {detailCard && (
        <CardDetailPopout
          key={catalogCardId(detailCard)}
          printing={detailCard}
          catalog={{
            owned: owned.get(detailCard.cardNumber) ?? 0,
            versionOwned: (version) => ownedByVersion.get(catalogCardId(version)) ?? 0,
            wishlisted,
            onAdd: handleAdd,
            onRemove: actions.removeFromWishlist,
            completedOf: (version) =>
              cards.filter((c) => c.status === "completed" && resolveCatalogCard(c) === version),
            actions,
          }}
          onClose={() => setDetailCard(null)}
        />
      )}
    </>
  );
}
