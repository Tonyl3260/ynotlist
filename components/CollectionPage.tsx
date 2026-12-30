"use client";

import Link from "next/link";
import { useCallback, useMemo, useState, type HTMLAttributes, type ReactNode } from "react";
import { saveCardOrder, updatePrintingsBatch, type PrintingUpdate } from "@/lib/cards";
import {
  isAltVersion,
  isChaseVersion,
  catalogCardId,
  catalogRarities,
  colorsOf,
  computeOwnedByCardNumber,
  hasAnyType,
  planBaseMerges,
  planPrintingReview,
  resolveCatalogCard,
} from "@/lib/catalog";
import { rotationBlock } from "@/lib/blocks";
import { NO_FILTERS, useCollection, usePageFilters } from "@/lib/collection-context";
import { collapseOut } from "@/lib/motion";
import { catalogSearch } from "@/lib/search";
import { sortCards, type SortOption } from "@/lib/sort";
import { formatMoney } from "@/lib/tcgplayer";
import { useToast } from "@/lib/toast-context";
import { countsTowardPlayset, remainingCopies, type Card } from "@/lib/types";
import { usePriceChanges } from "@/lib/use-price-changes";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CardDetailPopout } from "./CardDetailPopout";
import { useCardForm } from "./CardFormProvider";
import { CardGrid, CardGridSkeleton, EmptyState } from "./CardGrid";
import { CardTile } from "./CardTile";
import { BaseMergeModal } from "./BaseMergeModal";
import { ExcludeAltsSwitch } from "./ExcludeAltsSwitch";
import { FilterBar } from "./FilterBar";
import { TogglePill } from "./ui/Filters";
import { CardFan } from "./Logo";
import { PageHeader, type Stat } from "./PageHeader";
import { PrintingReviewModal } from "./PrintingReviewModal";
import { RemoveSets } from "./RemoveSets";
import { SyncMissing } from "./SyncMissing";
import { useDragOrder } from "./use-drag-order";
import { WishlistSearch } from "./WishlistSearch";
import { Icon } from "./ui/icons";

type Tab = "aa_wishlist" | "playables" | "completed" | "selling" | "incoming";

/** Collection, Sell and Incoming hold copies you have or have bought. The others hold copies you want. */
const isOwnedTab = (tab: Tab): tab is "completed" | "selling" | "incoming" =>
  tab === "completed" || tab === "selling" || tab === "incoming";

const OWNED_COUNT_LABELS = { completed: "owned", selling: "to sell", incoming: "on the way" } as const;

const TITLES: Record<Tab, { title: string }> = {
  aa_wishlist: { title: "Buylist" },
  playables: { title: "Buylist" },
  completed: { title: "Collection" },
  selling: { title: "Collection" },
  incoming: { title: "Collection" },
};

/** Copies and money for a page: the cost to finish it, or what it's worth once owned. */
function statsFor(tab: Tab, tabCards: Card[]): Stat[] {
  const isCompleted = isOwnedTab(tab);
  let copies = 0;
  let total = 0;
  let unpriced = 0;
  for (const card of tabCards) {
    const count = isCompleted ? card.copiesAcquired : remainingCopies(card);
    const price = resolveCatalogCard(card)?.marketPrice ?? null;
    copies += count;
    if (price === null) unpriced++;
    else total += price * count;
  }
  const noun = copies === 1 ? "copy" : "copies";
  const suffix = unpriced > 0 ? `, ${unpriced} unpriced` : "";
  return [
    { value: copies.toLocaleString("en-US"), label: `${noun} ${isOwnedTab(tab) ? OWNED_COUNT_LABELS[tab] : "needed"}` },
    {
      value: formatMoney(total),
      label: `${isCompleted ? "total value" : "to finish"}${suffix}`,
    },
  ];
}

/** Identifies a saved card's exact version, or null if it has no number to go by. */
function versionId(card: Card): string | null {
  const printing = resolveCatalogCard(card);
  if (printing) return catalogCardId(printing);
  return card.cardNumber ? `${card.cardNumber}~~${card.name ?? ""}` : null;
}

function Notice({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div className="mb-1 flex flex-wrap items-center gap-x-3 rounded-lg border border-line bg-surface py-1 pl-3 pr-1 text-sm">
      <p className="min-w-40 flex-1 py-1">{children}</p>
      <div className="ml-auto flex">{actions}</div>
    </div>
  );
}

/** Wishlist, Playset, Collection and Sell: the same page over different cards. */
export default function CollectionPage({
  tab,
  tabs,
  panel,
}: {
  tab: Tab;
  /** The page's tabs, and the attributes of the panel they switch. */
  tabs: ReactNode;
  panel: HTMLAttributes<HTMLDivElement>;
}) {
  const { uid, cards, loading, error, actions, sort: sharedSort, setSort, wishlistMyOrder, setWishlistMyOrder } =
    useCollection();
  const sort: SortOption = tab === "aa_wishlist" && wishlistMyOrder ? "custom" : sharedSort;
  function changeSort(next: SortOption) {
    if (tab === "aa_wishlist") setWishlistMyOrder(next === "custom");
    if (next !== "custom") setSort(next);
  }
  const [filters, setFilters] = usePageFilters(tab);
  const { openEdit } = useCardForm();
  const { showToast } = useToast();
  const changeOf = usePriceChanges();
  const [openId, setOpenId] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDismissed, setReviewDismissed] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [searching, setSearching] = useState(false);

  const tabCards = useMemo(
    () =>
      cards.filter((c) => (isOwnedTab(tab) ? c.status === tab : c.section === tab && c.status === "active")),
    [cards, tab]
  );
  const stats = useMemo(() => statsFor(tab, tabCards), [tab, tabCards]);
  // Playset only offers the sets it has cards from.
  const missingSets = useMemo(
    () => (tab === "playables" ? [...new Set(tabCards.flatMap((c) => resolveCatalogCard(c)?.set ?? []))] : undefined),
    [tab, tabCards]
  );

  // An order that was just dropped, shown until the cards come back with it saved (or not saved).
  const [dropped, setDropped] = useState<Map<string, number> | null>(null);
  const [seenCards, setSeenCards] = useState(cards);
  if (cards !== seenCards) {
    setSeenCards(cards);
    setDropped(null);
  }

  const visibleCards = useMemo(() => {
    const matches = catalogSearch(filters.search);
    const hasCatalogFilter = 
      filters.rarity.length > 0 || filters.set.length > 0 || filters.color.length > 0 || filters.subTypes.length > 0;
    const filtered = tabCards.filter((c) => {
      const match = resolveCatalogCard(c);
      if (!matches(match ?? { name: c.name }, c.name, c.cardNumber, match?.set, match?.subTypes)) return false;
      if (filters.hideBase && !isAltVersion(c)) return false;
      if (filters.altsAndSr && match?.rarity !== "SR" && !isAltVersion(c)) return false;
      if (filters.hideAlts && isAltVersion(c)) return false;
      if (filters.chaseOnly && !isChaseVersion(c)) return false;
      if (filters.hideBlocks.length > 0) {
        const block = c.cardNumber ? rotationBlock(c.cardNumber) : null;
        if (block && filters.hideBlocks.includes(block)) return false;
      }
      if (!hasCatalogFilter) return true;
      // Rarity, set, color and type come from the catalog, so a card with no
      // catalog match can't pass any of them.
      return (
        !!match &&
        (filters.rarity.length === 0 || filters.rarity.includes(match.rarity)) &&
        (filters.set.length === 0 || filters.set.includes(match.set)) &&
        (filters.color.length === 0 || colorsOf(match).some((col) => filters.color.includes(col))) &&
        (filters.subTypes.length === 0 || hasAnyType(match, filters.subTypes))
      );
    });
    return sortCards(filtered, sort, (c) => resolveCatalogCard(c)?.marketPrice ?? null, {
      changeOf: (c) => changeOf(resolveCatalogCard(c)?.productId)?.percent ?? null,
      positionOf: (c) => dropped?.get(c.id) ?? c.position,
      addedAtOf: isOwnedTab(tab) ? undefined : (c) => c.createdAt?.toMillis() ?? null,
    });
  }, [tab, tabCards, filters, sort, changeOf, dropped]);

  // Dropping a card on the Wishlist can change its sort, which mustn't shorten the list you're looking at.
  const { count, sentinel } = useProgressiveList(
    visibleCards.length,
    JSON.stringify(tab === "aa_wishlist" ? [filters] : [filters, sort])
  );
  const shown = useMemo(() => visibleCards.slice(0, count), [visibleCards, count]);

  // Only the Wishlist, with nothing filtered out, can be dragged. Dropping a
  // card makes what's on screen "My order", whatever it was sorted by.
  const hasActiveFilter =
    !!filters.search.trim() ||
    filters.rarity.length > 0 ||
    filters.color.length > 0 ||
    filters.set.length > 0 ||
    filters.subTypes.length > 0 ||
    filters.hideBase ||
    !!filters.altsAndSr ||
    !!filters.hideAlts ||
    !!filters.chaseOnly ||
    filters.hideBlocks.length > 0;
  const canDrag = tab === "aa_wishlist" && !hasActiveFilter && shown.length > 1;
  const drag = useDragOrder(shown, canDrag, (ids) => {
    // Cards further down that aren't on the page yet keep their place after these.
    const moved = new Set(ids);
    const all = [...ids, ...visibleCards.filter((c) => !moved.has(c.id)).map((c) => c.id)];
    setDropped(new Map(all.map((id, i) => [id, i])));
    setWishlistMyOrder(true);
    saveCardOrder(uid, visibleCards, all).catch(() =>
      showToast({ message: "The new order didn't save. Check your connection and try again." })
    );
  });

  // Rebuy on Dip was removed from the app; cards still in it would be
  // stranded without this.
  const legacyRebuyCards = useMemo(
    () => cards.filter((c) => c.section === "rebuy_dip" && c.status === "active"),
    [cards]
  );
  // Got before copies went straight to Collection, so they're still on the Wishlist card.
  const withGotCopies = useMemo(
    () => cards.filter((c) => c.section === "aa_wishlist" && c.status === "active" && c.copiesAcquired > 0),
    [cards]
  );
  const gotCopies = withGotCopies.reduce((sum, c) => sum + c.copiesAcquired, 0);
  const [movingGot, setMovingGot] = useState(false);
  // Saved cards without a printing ID. Never changed without approval.
  const review = useMemo(() => planPrintingReview(cards), [cards]);
  const reviewCount = review.confirmed.length + review.unclear.filter((u) => u.options.length > 0).length;
  // Playset keeps one entry per number, the base printing.
  const basePlan = useMemo(() => planBaseMerges(cards), [cards]);
  const basePlanCount = basePlan.merges.length + basePlan.noBase.length;

  const owned = useMemo(() => computeOwnedByCardNumber(cards), [cards]);
  const ownedByVersion = useMemo(() => {
    const result = new Map<string, number>();
    for (const c of cards) {
      // Incoming copies are bought, so they count as owned.
      const key = countsTowardPlayset(c.status) && versionId(c);
      if (key) result.set(key, (result.get(key) ?? 0) + c.copiesAcquired);
    }
    return result;
  }, [cards]);
  // Playset is about the playset, so any version counts. The
  // Wishlist is about one exact version.
  function ownedCopies(card: Card): number {
    if (card.section === "playables") return (card.cardNumber && owned.get(card.cardNumber)) || 0;
    return card.copiesAcquired + versionOwned(card);
  }
  function versionOwned(card: Card): number {
    const key = versionId(card);
    return (key && ownedByVersion.get(key)) || 0;
  }

  // Moving every copy to Sell, or back, takes the card off this page.
  const openCard = (openId && cards.find((c) => c.id === openId && (!isOwnedTab(tab) || c.status === tab))) || null;
  // So Undo, which brings it back, doesn't open it again.
  if (openId && !openCard) setOpenId(null);
  const handleOpen = useCallback((card: Card) => setOpenId(card.id), []);
  // Takes it out right away, with Undo on the toast.
  const handleDelete = useCallback(
    (card: Card) => {
      const name = card.name || "Untitled card";
      const tile = document.querySelector(`[data-card="${card.id}"]`)?.closest(".card-grid > *");
      collapseOut(tile, () =>
        actions.remove(card).catch(() =>
          showToast({ message: `${name} wasn't deleted. Check your connection and try again.` })
        )
      );
      showToast({
        message: card.status !== "active" ? `Removed every copy of ${name}.` : `Deleted ${name}.`,
        action: {
          label: "Undo",
          onAction: () =>
            void actions.restore(card).catch(() =>
              showToast({ message: `${name} couldn't be brought back. Check your connection and try again.` })
            ),
        },
      });
    },
    [actions, showToast]
  );

  async function saveReview(updates: PrintingUpdate[]) {
    setReviewOpen(false);
    const updated = await updatePrintingsBatch(uid, updates);
    const failed = updates.length - updated;
    if (failed > 0) showToast({ message: `${failed} card${failed === 1 ? "" : "s"} didn't save. Please try again.` });
  }

  const searchButton = (
    <button type="button" onClick={() => setSearching(true)} className="btn btn-add">
      <Icon name="search" className="h-4 w-4" />
      Search cards
    </button>
  );

  let content: ReactNode;
  if (error) {
    content = (
      <EmptyState
        title="Your cards didn't load"
        action={
          <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
            Reload
          </button>
        }
      >
        Check your connection, then reload the page. Your saved cards are safe.
      </EmptyState>
    );
  } else if (loading) {
    content = <CardGridSkeleton />;
  } else if (visibleCards.length > 0) {
    content = (
      <>
        <CardGrid>
          {shown.map((card) =>
            canDrag ? (
              <div
                key={card.id}
                data-item={card.id}
                style={{ order: drag.orderOf(card.id) }}
                onPointerDown={(e) => drag.startDrag(e, card.id)}
                className={`relative grid grid-cols-1 select-none ${drag.draggingId === card.id ? "z-20" : ""}`}
              >
                <button
                  type="button"
                  data-grip
                  aria-label={`Move ${card.name || "card"}. Drag it, or use the arrow keys.`}
                  title="Drag to rearrange"
                  onKeyDown={(e) => drag.moveWithKeys(e, card.id)}
                  className="grip press absolute left-1/2 top-3 z-10 flex h-8 w-8 -translate-x-1/2 cursor-grab touch-none items-center justify-center rounded-full bg-ink/70 text-white hover:bg-ink touch:left-0 touch:top-0 touch:h-11 touch:w-11 touch:translate-x-0 touch:border-6 touch:border-transparent touch:bg-clip-padding"
                >
                  <Icon name="grip" className="h-4 w-4" />
                </button>
                <CardTile
                  card={card}
                  ownedCopies={ownedCopies(card)}
                  versionOwned={versionOwned(card)}
                  change={changeOf(resolveCatalogCard(card)?.productId)}
                  actions={actions}
                  onOpen={handleOpen}
                  onDelete={handleDelete}
                />
              </div>
            ) : (
              <CardTile
                key={card.id}
                card={card}
                ownedCopies={ownedCopies(card)}
                versionOwned={versionOwned(card)}
                change={changeOf(resolveCatalogCard(card)?.productId)}
                actions={actions}
                onOpen={handleOpen}
                onDelete={handleDelete}
              />
            )
          )}
        </CardGrid>
        {sentinel}
      </>
    );
  } else if (tabCards.length > 0) {
    content = (
      <EmptyState
        title="No cards match"
        icon={<CardFan className="mb-5 h-24" />}
        action={
          <button type="button" onClick={() => setFilters(NO_FILTERS)} className="btn btn-quiet">
            Clear search and filters
          </button>
        }
      >
        Try a different search, or clear everything to see all {tabCards.length}.
      </EmptyState>
    );
  } else if (tab === "aa_wishlist") {
    content = (
      <EmptyState title="Your wishlist is empty" action={searchButton}>
        Search for a card here, or tap the heart on any card in Discover.
      </EmptyState>
    );
  } else if (tab === "playables") {
    content = (
      <EmptyState title="Nothing missing yet">
        Import leaders you don&apos;t own, or other cards you own fewer than four of. You can also search for
        single cards.
      </EmptyState>
    );
  } else if (tab === "selling") {
    content = (
      <EmptyState
        title="Nothing to sell yet"
        action={
          <Link href="/collection" className="btn btn-add">
            <Icon name="completed" className="h-4 w-4" />
            Pick from your cards
          </Link>
        }
      >
        Keep the cards you want to sell here, apart from the ones you&apos;re keeping. Open any card in your Collection
        and choose &ldquo;Move to Sell&rdquo;.
      </EmptyState>
    );
  } else if (tab === "incoming") {
    content = (
      <EmptyState
        title="Nothing on the way"
        action={
          <Link href="/" className="btn btn-add">
            <Icon name="catalog" className="h-4 w-4" />
            Go to Discover
          </Link>
        }
      >
        Keep cards you&apos;ve bought here until they&apos;re delivered. Open any card in Discover and choose &ldquo;Add
        to Incoming&rdquo;, then &ldquo;Move to Collection&rdquo; once it arrives.
      </EmptyState>
    );
  } else {
    content = (
      <EmptyState
        title="No cards yet"
        action={
          <Link href="/" className="btn btn-add">
            <Icon name="catalog" className="h-4 w-4" />
            Go to Discover
          </Link>
        }
      >
        This is where the cards you own go, with what they&apos;re worth. Tap + on any card in Discover to add one.
      </EmptyState>
    );
  }

  return (
    <>
      <PageHeader {...TITLES[tab]} stats={loading || error ? [] : stats} />
      {tabs}
      <div {...panel}>
        {tab === "playables" && !loading && !error && (
          <SyncMissing>{tabCards.length > 0 && <RemoveSets cards={tabCards} />}</SyncMissing>
        )}

        {legacyRebuyCards.length > 0 && (
          <Notice
            actions={
              <button type="button" onClick={() => actions.moveToWishlist(legacyRebuyCards)} className="btn text-link">
                Move to Wishlist
              </button>
            }
          >
            {legacyRebuyCards.length} card{legacyRebuyCards.length === 1 ? " is" : "s are"} in the removed Rebuy on Dip
            section and won&apos;t show on any page until moved.
          </Notice>
        )}
        {tab === "aa_wishlist" && gotCopies > 0 && (
          <Notice
            actions={
              <button
                type="button"
                disabled={movingGot}
                aria-busy={movingGot}
                onClick={async () => {
                  setMovingGot(true);
                  try {
                    await actions.moveGotCopies(withGotCopies);
                  } finally {
                    setMovingGot(false);
                  }
                }}
                className="btn text-link"
              >
                Move to Collection
              </button>
            }
          >
            {gotCopies} {gotCopies === 1 ? "copy" : "copies"} you already got {gotCopies === 1 ? "isn't" : "aren't"} in
            Collection yet: {withGotCopies.map((c) => `${c.name || "Untitled card"} (${c.copiesAcquired})`).join(", ")}.
          </Notice>
        )}
        {reviewCount > 0 && !reviewDismissed && (
          <Notice
            actions={
              <>
                <button type="button" onClick={() => setReviewDismissed(true)} className="btn btn-bare">
                  Later
                </button>
                <button type="button" onClick={() => setReviewOpen(true)} className="btn text-link">
                  Review printings
                </button>
              </>
            }
          >
            {reviewCount} saved card{reviewCount === 1 ? " needs its" : "s need their"} exact printing confirmed.
          </Notice>
        )}

        {tab === "playables" && basePlanCount > 0 && (
          <Notice
            actions={
              <button type="button" onClick={() => setMergeOpen(true)} className="btn text-link">
                Review list
              </button>
            }
          >
            {basePlan.merges.length > 0
              ? `${basePlan.merges.length} card${basePlan.merges.length === 1 ? "" : "s"} should be one entry, using the base version.`
              : `${basePlan.noBase.length} card${basePlan.noBase.length === 1 ? " has" : "s have"} no base version.`}
          </Notice>
        )}

        <FilterBar
          filters={filters}
          rarities={catalogRarities}
          sets={missingSets}
          onChange={setFilters}
          resultCount={visibleCards.length}
          sort={sort}
          onSortChange={changeSort}
          pill={
            <TogglePill
              label="Chase cards"
              title="Shows only SECs, promos and alt arts (AA, SP, Manga, TR and more)"
              on={!!filters.chaseOnly}
              onToggle={() => setFilters({ ...filters, chaseOnly: !filters.chaseOnly })}
            />
          }
          hasPriceChangeSort
          hasDateAddedSort={!isOwnedTab(tab)}
          hasCustomSort={tab === "aa_wishlist"}
          extra={
            tab === "playables" && (
              <div>
                <div className="-mx-2">
                  <ExcludeAltsSwitch />
                </div>
              </div>
            )
          }
        />

        {content}
      </div>

      {openCard && (
        <CardDetailPopout
          key={openCard.id}
          printing={resolveCatalogCard(openCard)}
          saved={{
            card: openCard,
            ownedCopies: ownedCopies(openCard),
            versionOwned: versionOwned(openCard),
            playsetOwned: (openCard.cardNumber && owned.get(openCard.cardNumber)) || 0,
            otherOwned:
              openCard.section === "aa_wishlist" && openCard.status === "active" && openCard.cardNumber
                ? cards.filter(
                    (c) =>
                      countsTowardPlayset(c.status) &&
                      c.cardNumber === openCard.cardNumber &&
                      versionId(c) !== versionId(openCard)
                  )
                : [],
            completedOf: (version) =>
              cards.filter((c) => c.status === "completed" && resolveCatalogCard(c) === version),
            actions,
            onEdit: () => {
              setOpenId(null);
              openEdit(openCard);
            },
            onDelete: () => {
              setOpenId(null);
              handleDelete(openCard);
            },
          }}
          onClose={() => setOpenId(null)}
        />
      )}
      {searching && <WishlistSearch onClose={() => setSearching(false)} />}
      {mergeOpen && (
        <BaseMergeModal
          plan={basePlan}
          onConfirm={(merges) => {
            setMergeOpen(false);
            void actions.mergeMissing(merges);
          }}
          onClose={() => setMergeOpen(false)}
        />
      )}
      {reviewOpen && (
        <PrintingReviewModal review={review} onConfirm={saveReview} onCancel={() => setReviewOpen(false)} />
      )}
    </>
  );
}
