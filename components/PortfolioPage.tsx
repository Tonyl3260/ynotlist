"use client";

import { FirebaseError } from "firebase/app";
import { useCallback, useMemo, useState } from "react";
import { useCollection } from "@/lib/collection-context";
import {
  holdingChanges,
  pickRange,
  rangeStarts,
  totalValue,
  viewRange,
  type Holding,
  type RangeId,
} from "@/lib/portfolio";
import { createPortfolio, deletePortfolio, PERSONAL, renamePortfolio } from "@/lib/portfolio-store";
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
import { AddHolding, EditHolding, MoveHolding, PortfolioName } from "./portfolio/HoldingDialogs";
import { Overview } from "./portfolio/Overview";
import { Performance } from "./portfolio/Performance";
import { Products } from "./portfolio/Products";
import { RangePicker } from "./portfolio/RangePicker";
import { Icon } from "./ui/icons";
import { Menu } from "./ui/Menu";
import { Select } from "./ui/Select";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "products", label: "Products" },
  { id: "performance", label: "Performance" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const NO_CHANGES = new Map<string, number>();
const SELECTED_KEY = "ynotlist:portfolio";

function readSelected(): string {
  try {
    return localStorage.getItem(SELECTED_KEY) ?? PERSONAL;
  } catch {
    return PERSONAL;
  }
}

type Dialog =
  | { type: "add" | "create" | "rename" | "delete" }
  // By key, so an open dialog always works on the row as it is now.
  | { type: "prices" | "edit" | "move" | "remove"; key: string };

export default function PortfolioPage() {
  const { uid, portfolios, holdings, loading, error, actions } = usePortfolio();
  const { cards, actions: cardActions } = useCollection();
  const { showToast } = useToast();
  const amounts = useAmounts();
  const [selectedId, setSelectedId] = useState(readSelected);
  const [tab, setTab] = useState<Tab>("overview");
  const [pickedRange, setPickedRange] = useState<RangeId>("1M");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const closeDialog = useCallback(() => setDialog(null), []);

  // Falls back to the first one if it was deleted on another device.
  const portfolio = portfolios.find((p) => p.id === selectedId) ?? portfolios[0];
  const isPersonal = portfolio.id === PERSONAL;
  const shown = useMemo(() => holdings.filter((h) => h.portfolioId === portfolio.id), [holdings, portfolio.id]);
  const sets = useMemo(() => holdings.flatMap((h) => h.set ?? []), [holdings]);
  const { book, failed } = usePriceBook(sets);

  const today = todayUtc();
  const priceOf = useCallback((h: Holding) => book?.priceAt(h, today) ?? null, [book, today]);
  const starts = useMemo(() => rangeStarts(shown, book), [shown, book]);
  const range = pickRange(starts, pickedRange);
  const start = range && starts[range.id];
  const view = useMemo(() => {
    const next = book && start ? viewRange(shown, book, start) : null;
    return next && next.included > 0 ? next : null;
  }, [book, start, shown]);
  const changes = useMemo(() => (book && start ? holdingChanges(shown, book, start) : NO_CHANGES), [book, start, shown]);
  const { value: total, unpriced } = useMemo(() => totalValue(shown, priceOf), [shown, priceOf]);
  const { value: combined } = useMemo(() => totalValue(holdings, priceOf), [holdings, priceOf]);

  const notMoved = useMemo(
    () => cards.filter((c) => c.section === "aa_wishlist" && c.status === "active" && c.copiesAcquired > 0),
    [cards]
  );
  const notMovedCopies = notMoved.reduce((sum, c) => sum + c.copiesAcquired, 0);

  function select(id: string) {
    setSelectedId(id);
    try {
      localStorage.setItem(SELECTED_KEY, id);
    } catch {
      // Storage unavailable (e.g. private browsing): it still applies for this visit.
    }
  }

  const orWarn = (work: Promise<void>) =>
    void work.catch(() => showToast({ message: "That didn't save. Check your connection and try again." }));

  if (error || loading || !book) {
    return (
      <>
        <PageHeader title="Portfolio" stats={[]} />
        {error ? (
          <EmptyState
            title="Your portfolio didn't load"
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
  const openRow = dialog && "key" in dialog ? shown.find((h) => h.key === dialog.key) : undefined;
  const others = portfolios.filter((p) => p.id !== portfolio.id);

  return (
    <>
      <PageHeader
        title="Portfolio"
        stats={[]}
        actions={
          <button type="button" onClick={() => setDialog({ type: "add" })} className="btn btn-primary">
            <Icon name="plus" className="h-4 w-4" />
            Add card
          </button>
        }
      />

      <div className="flex items-center gap-1">
        <Select
          label="Portfolio"
          value={portfolio.id}
          options={portfolios.map((p) => ({ value: p.id, label: p.name }))}
          onChange={select}
          className="w-60! font-semibold"
        />
        <Menu
          label="Manage portfolios"
          className="btn btn-bare btn-icon"
          items={[
            { label: "New portfolio", icon: "plus", onSelect: () => setDialog({ type: "create" }) },
            ...(isPersonal
              ? []
              : [
                  { label: "Rename", icon: "edit" as const, onSelect: () => setDialog({ type: "rename" }) },
                  {
                    label: "Delete",
                    icon: "trash" as const,
                    danger: true,
                    onSelect: () => setDialog({ type: "delete" }),
                  },
                ]),
          ]}
        >
          <Icon name="more" className="h-4 w-4" />
        </Menu>
      </div>

      <div
        role="tablist"
        aria-label="Portfolio views"
        onKeyDown={(e) => {
          const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
          if (by === 0) return;
          e.preventDefault();
          const next = (TABS.findIndex((t) => t.id === tab) + by + TABS.length) % TABS.length;
          setTab(TABS[next].id);
          (e.currentTarget.children[next] as HTMLElement).focus();
        }}
        className="mb-5 mt-3 flex border-b border-line"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="portfolio-panel"
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={`relative min-h-11 px-3 text-sm font-semibold sm:px-4 ${
              tab === t.id
                ? "text-straw after:absolute after:inset-x-3 after:bottom-0 after:h-[3px] after:bg-straw"
                : "text-muted hover:text-text"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {isPersonal && notMovedCopies > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 rounded-lg border border-line bg-surface px-4 py-2 text-sm">
          <p>
            {notMovedCopies === 1
              ? "1 copy you own is still on a Wishlist card, so it isn't counted here."
              : `${notMovedCopies} copies you own are still on Wishlist cards, so they aren't counted here.`}
          </p>
          <button type="button" onClick={() => orWarn(cardActions.moveGotCopies(notMoved))} className="btn text-straw">
            Move to Completed
          </button>
        </div>
      )}

      <div id="portfolio-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "overview" ? (
          <>
            <Overview
              total={total}
              combined={combined}
              view={view}
              rangeLabel={rangeLabel}
              rangePicker={rangePicker}
              amounts={amounts}
              onToggleAmounts={amounts.toggle}
            />
            {shown.length === 0 && (
              <p className="mt-3 text-center text-sm text-muted">
                {portfolio.name} is empty. Add a card{others.length > 0 && ", or move one here from another portfolio"}.
              </p>
            )}
          </>
        ) : shown.length === 0 ? (
          <EmptyState title={`${portfolio.name} is empty`}>
            {isPersonal
              ? "Cards in Completed show up here. You can also add one with Add card."
              : "Add a card, or move one here from another portfolio."}
          </EmptyState>
        ) : (
          <>
            <div className="mb-4 flex">{rangePicker}</div>
            {tab === "products" ? (
              <Products
                key={portfolio.id}
                holdings={shown}
                priceOf={priceOf}
                changes={changes}
                rangeLabel={rangeLabel}
                amounts={amounts}
                canMove={others.length > 0}
                onPrices={(h) => setDialog({ type: "prices", key: h.key })}
                onEdit={(h) => setDialog({ type: "edit", key: h.key })}
                onMove={(h) => setDialog({ type: "move", key: h.key })}
                onRemove={(h) => setDialog({ type: "remove", key: h.key })}
              />
            ) : (
              <Performance
                holdings={shown}
                priceOf={priceOf}
                total={total}
                unpriced={unpriced}
                changes={changes}
                rangeLabel={rangeLabel}
                amounts={amounts}
              />
            )}
          </>
        )}
      </div>

      <footer className="mt-8 space-y-1 border-t border-line pt-3 text-sm text-muted">
        <p>
          {lastDate ? `Last prices: ${formatDate(lastDate)}.` : "No prices yet."}
          {shown.length > 0 &&
            (unpriced === 0
              ? " Every item has a price."
              : ` ${unpriced} of ${shown.length} items unpriced, so they aren't in the total.`)}
        </p>
        <p>TCGplayer market prices for ungraded cards, through TCGCSV.</p>
        {failed && (
          <p role="status">Price history didn&apos;t load, so some prices come from the catalog. Reload to try again.</p>
        )}
      </footer>

      {dialog?.type === "add" && <AddHolding portfolio={portfolio} actions={actions} onClose={closeDialog} />}
      {dialog?.type === "edit" && openRow && (
        <EditHolding key={openRow.key} holding={openRow} actions={actions} onClose={closeDialog} />
      )}
      {dialog?.type === "move" && openRow && others.length > 0 && (
        <MoveHolding key={openRow.key} holding={openRow} portfolios={others} actions={actions} onClose={closeDialog} />
      )}
      {dialog?.type === "prices" && openRow && openRow.productId !== null && (
        <PriceHistoryModal productId={openRow.productId} name={openRow.name} onClose={closeDialog} />
      )}
      {dialog?.type === "remove" && openRow && (
        <ConfirmDialog
          title={openRow.quantity === 1 ? "Remove this copy?" : `Remove ${openRow.quantity} copies?`}
          message={`${openRow.name} will be removed from ${portfolio.name}${
            openRow.source.type === "card" ? " and from Completed" : ""
          }. This can't be undone.`}
          confirmLabel="Remove"
          onConfirm={() => {
            closeDialog();
            orWarn(actions.remove(openRow));
          }}
          onCancel={closeDialog}
        />
      )}
      {dialog?.type === "create" && (
        <PortfolioName
          title="New portfolio"
          taken={portfolios.map((p) => p.name)}
          onSave={async (name) => select(await createPortfolio(uid, name))}
          onClose={closeDialog}
        />
      )}
      {dialog?.type === "rename" && !isPersonal && (
        <PortfolioName
          title="Rename portfolio"
          initial={portfolio.name}
          taken={others.map((p) => p.name)}
          onSave={(name) => renamePortfolio(uid, portfolio.id, name)}
          onClose={closeDialog}
        />
      )}
      {dialog?.type === "delete" && !isPersonal && (
        <ConfirmDialog
          title={`Delete ${portfolio.name}?`}
          message={
            shown.length > 0
              ? "The cards in it will be deleted too. To keep them, move them to another portfolio first. This can't be undone."
              : "This can't be undone."
          }
          onConfirm={() => {
            closeDialog();
            orWarn(deletePortfolio(uid, portfolio.id));
          }}
          onCancel={closeDialog}
        />
      )}
    </>
  );
}
