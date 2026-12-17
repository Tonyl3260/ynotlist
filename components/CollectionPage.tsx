"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import { updatePrintingsBatch, type PrintingUpdate } from "@/lib/cards";
import {
  catalogCardId,
  catalogRarities,
  computeOwnedByCardNumber,
  isAltVersion,
  planBaseMerges,
  planPrintingReview,
  resolveCatalogCard,
} from "@/lib/catalog";
import { NO_FILTERS, useCollection, usePageFilters } from "@/lib/collection-context";
import { sortCards } from "@/lib/sort";
import { formatMoney } from "@/lib/tcgplayer";
import { useToast } from "@/lib/toast-context";
import { remainingCopies, type Card } from "@/lib/types";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CardDetailPopout } from "./CardDetailPopout";
import { useCardForm } from "./CardFormProvider";
import { CardGrid, CardGridSkeleton, EmptyState } from "./CardGrid";
import { CardTile } from "./CardTile";
import { BaseMergeModal } from "./BaseMergeModal";
import { ExcludeAltsSwitch } from "./ExcludeAltsSwitch";
import { ConfirmDialog } from "./ConfirmDialog";
import { FilterBar } from "./FilterBar";
import { PageHeader, type Stat } from "./PageHeader";
import { PrintingReviewModal } from "./PrintingReviewModal";
import { RemoveSets } from "./RemoveSets";
import { SyncMissing } from "./SyncMissing";
import { Icon } from "./ui/icons";

type Tab = "aa_wishlist" | "playables" | "completed";

const TITLES: Record<Tab, { title: string; shortTitle?: string }> = {
  aa_wishlist: { title: "Wishlist" },
  playables: { title: "Missing Playables", shortTitle: "Missing" },
  completed: { title: "Completed" },
};

/** Copies and money for a page: the cost to finish it, or what it's worth once owned. */
function statsFor(tab: Tab, tabCards: Card[]): Stat[] {
  const isCompleted = tab === "completed";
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
    { value: copies.toLocaleString("en-US"), label: `${noun} ${isCompleted ? "owned" : "needed"}` },
    {
      value: formatMoney(total),
      label: `${isCompleted ? "total value" : "to finish"}${suffix}`,
      tone: isCompleted ? "sea" : "straw",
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

/** Wishlist, Missing Playables and Completed: the same page over different cards. */
export default function CollectionPage({ tab }: { tab: Tab }) {
  const { uid, cards, loading, error, actions, sort, setSort } = useCollection();
  const [filters, setFilters] = usePageFilters(tab);
  const { openEdit, pickImage } = useCardForm();
  const { showToast } = useToast();
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Card | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDismissed, setReviewDismissed] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);

  const tabCards = useMemo(
    () =>
      cards.filter((c) => (tab === "completed" ? c.status === "completed" : c.section === tab && c.status === "active")),
    [cards, tab]
  );
  const stats = useMemo(() => statsFor(tab, tabCards), [tab, tabCards]);

  const visibleCards = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const hasCatalogFilter = !!(filters.rarity || filters.set || filters.color);
    const filtered = tabCards.filter((c) => {
      if (q && !c.name?.toLowerCase().includes(q) && !c.cardNumber?.toLowerCase().includes(q)) return false;
      if (filters.altsOnly && !isAltVersion(c)) return false;
      if (!hasCatalogFilter) return true;
      // Rarity, set and color come from the catalog, so a card with no
      // catalog match can't pass any of them.
      const match = resolveCatalogCard(c);
      return (
        !!match &&
        (!filters.rarity || match.rarity === filters.rarity) &&
        (!filters.set || match.set === filters.set) &&
        (!filters.color || match.color === filters.color)
      );
    });
    return sortCards(filtered, sort, (c) => resolveCatalogCard(c)?.marketPrice ?? null);
  }, [tabCards, filters, sort]);

  const count = useProgressiveList(visibleCards.length, JSON.stringify([filters, sort]));

  // Rebuy on Dip was removed from the app; cards still in it would be
  // stranded without this.
  const legacyRebuyCards = useMemo(
    () => cards.filter((c) => c.section === "rebuy_dip" && c.status === "active"),
    [cards]
  );
  // Got before copies went straight to Completed, so they're still on the Wishlist card.
  const withGotCopies = useMemo(
    () => cards.filter((c) => c.section === "aa_wishlist" && c.status === "active" && c.copiesAcquired > 0),
    [cards]
  );
  const gotCopies = withGotCopies.reduce((sum, c) => sum + c.copiesAcquired, 0);
  const [movingGot, setMovingGot] = useState(false);
  // Saved cards without a printing ID. Never changed without approval.
  const review = useMemo(() => planPrintingReview(cards), [cards]);
  const reviewCount = review.confirmed.length + review.unclear.filter((u) => u.options.length > 0).length;
  // Missing Playables keeps one entry per number, the base printing.
  const basePlan = useMemo(() => planBaseMerges(cards), [cards]);
  const basePlanCount = basePlan.merges.length + basePlan.noBase.length;

  const owned = useMemo(() => computeOwnedByCardNumber(cards), [cards]);
  const ownedByVersion = useMemo(() => {
    const result = new Map<string, number>();
    for (const c of cards) {
      const key = c.status === "completed" && versionId(c);
      if (key) result.set(key, (result.get(key) ?? 0) + c.copiesAcquired);
    }
    return result;
  }, [cards]);
  // Missing Playables is about the playset, so any version counts. The
  // Wishlist is about one exact version.
  function ownedCopies(card: Card): number {
    if (card.section === "playables") return (card.cardNumber && owned.get(card.cardNumber)) || 0;
    return card.copiesAcquired + versionOwned(card);
  }
  function versionOwned(card: Card): number {
    const key = versionId(card);
    return (key && ownedByVersion.get(key)) || 0;
  }

  const openCard = openId ? (cards.find((c) => c.id === openId) ?? null) : null;
  const handleOpen = useCallback((card: Card) => setOpenId(card.id), []);

  async function saveReview(updates: PrintingUpdate[]) {
    setReviewOpen(false);
    const updated = await updatePrintingsBatch(uid, updates);
    const failed = updates.length - updated;
    if (failed > 0) showToast({ message: `${failed} card${failed === 1 ? "" : "s"} didn't save. Please try again.` });
  }

  const addButton = (
    <button type="button" onClick={pickImage} className="btn btn-primary">
      <Icon name="plus" className="h-4 w-4" />
      Add card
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
          {visibleCards.slice(0, count).map((card) => (
            <CardTile
              key={card.id}
              card={card}
              ownedCopies={ownedCopies(card)}
              actions={actions}
              onOpen={handleOpen}
              onEdit={openEdit}
              onDelete={setDeleting}
            />
          ))}
        </CardGrid>
      </>
    );
  } else if (tabCards.length > 0) {
    content = (
      <EmptyState
        title="No cards match"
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
      <EmptyState title="Your wishlist is empty" action={addButton}>
        Tap the heart on any catalog card, or paste, drop or choose a picture of one.
      </EmptyState>
    );
  } else if (tab === "playables") {
    content = (
      <EmptyState title="Nothing missing yet">
        Import leaders you don&apos;t own, or other cards you own fewer than four of. You can also search for
        single cards.
      </EmptyState>
    );
  } else {
    content = (
      <EmptyState title="No finished cards yet">Cards land here once you own the copies you wanted.</EmptyState>
    );
  }

  return (
    <>
      <PageHeader
        {...TITLES[tab]}
        stats={loading || error ? [] : stats}
        actions={
          tab === "aa_wishlist" && addButton
        }
      />

      {tab === "playables" && !loading && !error && (
        <SyncMissing>{tabCards.length > 0 && <RemoveSets cards={tabCards} />}</SyncMissing>
      )}

      {legacyRebuyCards.length > 0 && (
        <Notice
          actions={
            <button type="button" onClick={() => actions.moveToWishlist(legacyRebuyCards)} className="btn text-straw">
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
              className="btn text-straw"
            >
              Move to Completed
            </button>
          }
        >
          {gotCopies} {gotCopies === 1 ? "copy" : "copies"} you already got {gotCopies === 1 ? "isn't" : "aren't"} in
          Completed yet: {withGotCopies.map((c) => `${c.name || "Untitled card"} (${c.copiesAcquired})`).join(", ")}.
        </Notice>
      )}
      {reviewCount > 0 && !reviewDismissed && (
        <Notice
          actions={
            <>
              <button type="button" onClick={() => setReviewDismissed(true)} className="btn btn-bare">
                Later
              </button>
              <button type="button" onClick={() => setReviewOpen(true)} className="btn text-straw">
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
            <button type="button" onClick={() => setMergeOpen(true)} className="btn text-straw">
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
        onChange={setFilters}
        sort={sort}
        onSortChange={setSort}
        resultCount={visibleCards.length}
        extra={
          tab === "playables" ? (
            <ExcludeAltsSwitch />
          ) : (
            tab === "completed" && (
              <button
                type="button"
                aria-pressed={filters.altsOnly}
                onClick={() => setFilters({ ...filters, altsOnly: !filters.altsOnly })}
                className={`btn ${filters.altsOnly ? "btn-primary" : "btn-quiet"}`}
              >
                Alt art, SP and manga only
              </button>
            )
          )
        }
      />

      {content}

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
                      c.status === "completed" &&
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
              setDeleting(openCard);
            },
          }}
          onClose={() => setOpenId(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={deleting.status === "completed" ? "Remove all copies?" : "Delete this card?"}
          message={
            deleting.status === "completed"
              ? `Every copy of ${deleting.name || "this card"} will be removed from Completed. This can't be undone.`
              : `${deleting.name || "This card"} will be deleted from ${TITLES[tab].title}. This can't be undone.`
          }
          confirmLabel={deleting.status === "completed" ? "Remove all" : "Delete"}
          onConfirm={() => {
            setDeleting(null);
            void actions.remove(deleting);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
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
