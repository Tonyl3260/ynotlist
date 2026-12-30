"use client";

import { FirebaseError } from "firebase/app";
import { useCallback, useMemo, useState, type HTMLAttributes, type ReactNode } from "react";
import { OWNED_PLACES, useCollection } from "@/lib/collection-context";
import {
  holdingChanges,
  pickRange,
  rangeStarts,
  totalValue,
  viewRange,
  type Holding,
  type RangeId,
  type ValueChange,
} from "@/lib/portfolio";
import { addDays, todayUtc } from "@/lib/price-history";
import { useToast } from "@/lib/toast-context";
import { formatDate, useAmounts } from "@/lib/use-amounts";
import { usePortfolio } from "@/lib/use-portfolio";
import { usePriceBook } from "@/lib/use-prices";
import { EmptyState } from "./CardGrid";
import { ConfirmDialog } from "./ConfirmDialog";
import { Loader } from "./Loader";
import { PageHeader } from "./PageHeader";
import { PriceHistoryModal } from "./PriceHistoryModal";
import { AddHolding, EditHolding } from "./portfolio/HoldingDialogs";
import { Overview } from "./portfolio/Overview";
import { Performance } from "./portfolio/Performance";
import { Products } from "./portfolio/Products";
import { RangePicker } from "./portfolio/RangePicker";
import { Icon } from "./ui/icons";

interface PortfolioPageProps {
  /** Collection's tabs, and the attributes of the panel they switch. */
  tabs: ReactNode;
  panel: HTMLAttributes<HTMLDivElement>;
}

const NO_CHANGES = new Map<string, ValueChange>();

/** " from Sell", for a card that's on one of Collection's tabs. */
function placeOf({ source }: Holding): string {
  return source.type === "card" && source.card.status !== "active" ? ` from ${OWNED_PLACES[source.card.status]}` : "";
}

type Dialog =
  | { type: "add" }
  // By key, so an open dialog always works on the row as it is now.
  | { type: "prices" | "edit" | "remove"; key: string };

/** Collection's Performance tab: what the cards in Collection, Incoming and Sell are worth together, how that changed, and each of them. */
export default function PortfolioPage({ tabs, panel }: PortfolioPageProps) {
  const { holdings, loading, error, actions } = usePortfolio();
  const { cards, actions: cardActions } = useCollection();
  const { showToast } = useToast();
  const amounts = useAmounts();
  const [pickedRange, setPickedRange] = useState<RangeId>("1M");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  const sets = useMemo(() => holdings.flatMap((h) => h.set ?? []), [holdings]);
  const { book, failed } = usePriceBook(sets);

  const today = todayUtc();
  const priceOf = useCallback((h: Holding) => book?.priceAt(h, today) ?? null, [book, today]);
  const starts = useMemo(() => rangeStarts(holdings, book), [holdings, book]);
  const range = pickRange(starts, pickedRange);
  const start = range && starts[range.id];
  const view = useMemo(() => {
    const next = book && start ? viewRange(holdings, book, start) : null;
    return next && next.included > 0 ? next : null;
  }, [book, start, holdings]);
  const changes = useMemo(() => (book && start ? holdingChanges(holdings, book, start) : NO_CHANGES), [book, start, holdings]);
  const { value: total, unpriced } = useMemo(() => totalValue(holdings, priceOf), [holdings, priceOf]);

  const notMoved = useMemo(
    () => cards.filter((c) => c.section === "aa_wishlist" && c.status === "active" && c.copiesAcquired > 0),
    [cards]
  );
  const notMovedCopies = notMoved.reduce((sum, c) => sum + c.copiesAcquired, 0);

  const orWarn = (work: Promise<void>) =>
    void work.catch(() => showToast({ message: "That didn't save. Check your connection and try again." }));

  if (error || loading || !book) {
    return (
      <>
        <PageHeader title="Collection" stats={[]} />
        {tabs}
        {error ? (
          <EmptyState
            title="Your collection didn't load"
            action={
              <button type="button" onClick={() => window.location.reload()} className="btn btn-primary">
                Reload
              </button>
            }
          >
            {error instanceof FirebaseError && error.code === "permission-denied"
              ? "The database refused to open it. Its rules may be out of date. Your saved cards are safe."
              : "Check your connection, then reload the page. Your saved cards are safe."}
          </EmptyState>
        ) : (
          <Loader />
        )}
      </>
    );
  }

  const lastDate = book.dates[book.dates.length - 1];
  // A range cut short by the price history covers the same dates as MAX.
  const isFullRange = !!range?.days && start === addDays(lastDate, -range.days);
  const rangeLabel = range && isFullRange ? range.label : "all time";
  const rangePicker = <RangePicker value={range?.id ?? null} starts={starts} onChange={setPickedRange} />;
  const openRow = dialog && "key" in dialog ? holdings.find((h) => h.key === dialog.key) : undefined;

  return (
    <>
      <PageHeader
        title="Collection"
        stats={[]}
        actions={
          <button type="button" onClick={() => setDialog({ type: "add" })} className="btn btn-add">
            <Icon name="plus" className="h-4 w-4" />
            Add card
          </button>
        }
      />

      {tabs}

      {notMovedCopies > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 rounded-lg border border-line bg-surface px-4 py-2 text-sm">
          <p>
            {notMovedCopies === 1
              ? "1 copy you own is still on a Wishlist card, so it isn't counted here."
              : `${notMovedCopies} copies you own are still on Wishlist cards, so they aren't counted here.`}
          </p>
          <button type="button" onClick={() => orWarn(cardActions.moveGotCopies(notMoved))} className="btn text-link">
            Move to Collection
          </button>
        </div>
      )}

      <div {...panel}>
        <Overview
          total={total}
          view={view}
          rangeLabel={rangeLabel}
          rangePicker={rangePicker}
          amounts={amounts}
          onToggleAmounts={amounts.toggle}
        />
        {holdings.length === 0 ? (
          <p className="mt-3 text-center text-sm text-muted">
            Nothing here yet. Cards in your Collection, Incoming and Sell tabs show here with what they&apos;re worth.
          </p>
        ) : (
          <div className="mt-3 space-y-8">
            <Performance
              holdings={holdings}
              priceOf={priceOf}
              changes={changes}
              rangeLabel={rangeLabel}
              amounts={amounts}
            />
            {/* Last, since it can be long. */}
            <section aria-labelledby="holdings">
              <h2 id="holdings" className="mb-3 text-xl font-bold">
                Holdings
              </h2>
              <Products
                holdings={holdings}
                priceOf={priceOf}
                changes={changes}
                rangeLabel={rangeLabel}
                amounts={amounts}
                onPrices={(h) => setDialog({ type: "prices", key: h.key })}
                onEdit={(h) => setDialog({ type: "edit", key: h.key })}
                onMove={(h) => orWarn(actions.moveToCollection(h))}
                onRemove={(h) => setDialog({ type: "remove", key: h.key })}
              />
            </section>
          </div>
        )}
      </div>

      <footer className="mt-8 space-y-1 border-t border-line pt-3 text-sm text-muted">
        <p>
          {lastDate ? `Last prices: ${formatDate(lastDate)}.` : "No prices yet."}
          {holdings.length > 0 &&
            (unpriced === 0
              ? " Every item has a price."
              : ` ${unpriced} of ${holdings.length} items unpriced, so they aren't in the total.`)}
        </p>
        <p>TCGplayer market prices for ungraded cards, through TCGCSV.</p>
        {failed && (
          <p role="status">Price history didn&apos;t load, so some prices come from the catalog. Reload to try again.</p>
        )}
      </footer>

      {dialog?.type === "add" && <AddHolding actions={actions} onClose={closeDialog} />}
      {dialog?.type === "edit" && openRow && (
        <EditHolding key={openRow.key} holding={openRow} actions={actions} onClose={closeDialog} />
      )}
      {dialog?.type === "prices" && openRow && openRow.productId !== null && (
        <PriceHistoryModal productId={openRow.productId} name={openRow.name} onClose={closeDialog} />
      )}
      {dialog?.type === "remove" && openRow && (
        <ConfirmDialog
          title={openRow.quantity === 1 ? "Remove this copy?" : `Remove ${openRow.quantity} copies?`}
          message={`${openRow.name} will be removed${placeOf(openRow)}. This can't be undone.`}
          confirmLabel="Remove"
          onConfirm={() => {
            closeDialog();
            orWarn(actions.remove(openRow));
          }}
          onCancel={closeDialog}
        />
      )}
    </>
  );
}
