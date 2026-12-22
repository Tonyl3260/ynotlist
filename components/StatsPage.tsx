"use client";

import { useMemo, useState } from "react";
import { resolveCatalogCard, summarizeSetProgress, TARGET_OWNED_COPIES } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { formatMoney } from "@/lib/tcgplayer";
import { remainingCopies, type Card } from "@/lib/types";
import { useLatestPrices } from "@/lib/use-prices";
import { EmptyState } from "./CardGrid";
import { Figure } from "./Figure";
import { Loader } from "./Loader";
import { PageHeader } from "./PageHeader";
import { PlaysetMeter } from "./PlaysetMeter";
import { PillTabs } from "./ui/PillTabs";

const format = (n: number) => n.toLocaleString("en-US");

/** Copies and cost left on the Wishlist and Playset, counted as those pages do. */
function summarizeNeeded(cards: Card[]) {
  const needed = { wishlist: 0, missing: 0, cost: 0, unpriced: 0 };
  for (const card of cards) {
    if (card.status !== "active" || card.section === "rebuy_dip") continue;
    const copies = remainingCopies(card);
    if (copies === 0) continue;
    needed[card.section === "playables" ? "missing" : "wishlist"] += copies;
    const price = resolveCatalogCard(card)?.marketPrice ?? null;
    if (price === null) needed.unpriced++;
    else needed.cost += price * copies;
  }
  return needed;
}

/** What Collection is worth, at the Portfolio's prices so the two agree. */
function summarizeCompleted(cards: Card[], priceOf: (productId: number | null) => number | null) {
  const completed = { value: 0, unpriced: 0 };
  for (const card of cards) {
    if (card.status !== "completed") continue;
    const price = priceOf(resolveCatalogCard(card)?.productId ?? null);
    if (price === null) completed.unpriced++;
    else completed.value += price * card.copiesAcquired;
  }
  return completed;
}

const priceNote = (unpriced: number) =>
  unpriced > 0 ? `${format(unpriced)} card${unpriced === 1 ? "" : "s"} with no price not counted` : "at market price";

export default function StatsPage() {
  const { cards, loading, error } = useCollection();
  const sets = useMemo(() => summarizeSetProgress(cards), [cards]);
  const needed = useMemo(() => summarizeNeeded(cards), [cards]);
  const priceOf = useLatestPrices();
  const completed = priceOf && summarizeCompleted(cards, priceOf);
  const ownedCopies = useMemo(() => cards.reduce((sum, c) => sum + c.copiesAcquired, 0), [cards]);
  const playsets = sets.reduce((sum, s) => sum + s.playsets, 0);
  const numbers = sets.reduce((sum, s) => sum + s.cards, 0);
  const [setOrder, setSetOrder] = useState<"newest" | "done">("newest");
  // Share of each set's copies owned; the newest first when they tie.
  const shownSets = useMemo(() => {
    if (setOrder === "newest") return sets;
    const share = (s: (typeof sets)[number]) => s.copies / (s.cards * TARGET_OWNED_COPIES || 1);
    return [...sets].sort((a, b) => share(b) - share(a));
  }, [sets, setOrder]);

  if (error || loading) {
    return (
      <>
        <PageHeader title="Stats" stats={[]} />
        {error ? (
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
        ) : (
          <Loader />
        )}
      </>
    );
  }

  return (
    <>
      <PageHeader title="Stats" stats={[]} />
      <dl className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5 max-lg:[&>:last-child]:col-span-2">
        <Figure
          label="Playsets completed"
          value={format(playsets)}
          detail={`of ${format(numbers)} cards, not counting leaders`}
          tone="text-gain"
        />
        <Figure label="Copies owned" value={format(ownedCopies)} detail="every version" tone="text-gain" />
        <Figure
          label="Collection value"
          value={completed ? formatMoney(completed.value) : "…"}
          detail={completed ? priceNote(completed.unpriced) : "loading prices"}
          tone="text-gain"
        />
        <Figure
          label="Copies needed"
          value={format(needed.wishlist + needed.missing)}
          detail={`${format(needed.wishlist)} Wishlist, ${format(needed.missing)} Playset`}
        />
        <Figure
          label="Estimated cost to finish"
          value={formatMoney(needed.cost)}
          detail={priceNote(needed.unpriced)}
        />
      </dl>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className="text-xl font-bold">Progress by set</h2>
          <p className="text-sm text-muted">
            Playsets of {TARGET_OWNED_COPIES} finished in each set. The bar counts copies, so partial playsets show too.
          </p>
        </div>
        <PillTabs
          label="Order sets by"
          value={setOrder}
          options={[
            { value: "newest", label: "Newest" },
            { value: "done", label: "Most complete" },
          ]}
          onChange={setSetOrder}
        />
      </div>
      <ul className="mt-3 grid grid-cols-1 gap-x-8 md:grid-cols-2 xl:grid-cols-3">
        {shownSets.map((s) => {
          const target = s.cards * TARGET_OWNED_COPIES;
          const percent = target ? Math.floor((s.copies / target) * 100) : 0;
          return (
            <li key={s.setCode} className="border-t border-line py-2.5">
              <div className="mb-1.5 flex items-baseline gap-2 text-sm">
                <span className="shrink-0 font-semibold">{s.setCode}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{s.setName}</span>
                <span className={`shrink-0 ${s.playsets === s.cards ? "font-semibold text-gain" : ""}`}>
                  {s.playsets}/{s.cards}
                </span>
                <span
                  title="Copies owned toward this set's playsets"
                  className={`w-10 shrink-0 text-right text-xs ${percent > 0 ? "font-semibold" : "text-muted"}`}
                >
                  {percent}%
                </span>
              </div>
              <PlaysetMeter
                owned={s.copies}
                total={target}
                label={`${s.copies} of ${target} copies toward ${s.setCode} playsets`}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
