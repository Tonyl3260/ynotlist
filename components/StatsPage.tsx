"use client";

import { useMemo } from "react";
import { resolveCatalogCard, summarizeSetProgress, TARGET_OWNED_COPIES } from "@/lib/catalog";
import { useCollection } from "@/lib/collection-context";
import { formatMoney } from "@/lib/tcgplayer";
import { remainingCopies, type Card } from "@/lib/types";
import { EmptyState } from "./CardGrid";
import { Loader } from "./Loader";
import { PageHeader } from "./PageHeader";
import { PlaysetMeter } from "./PlaysetMeter";

const format = (n: number) => n.toLocaleString("en-US");

/** Copies and cost left on the Wishlist and Missing Playables, counted as those pages do. */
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

/** What Completed is worth, counted as that page does. */
function summarizeCompleted(cards: Card[]) {
  const completed = { value: 0, unpriced: 0 };
  for (const card of cards) {
    if (card.status !== "completed") continue;
    const price = resolveCatalogCard(card)?.marketPrice ?? null;
    if (price === null) completed.unpriced++;
    else completed.value += price * card.copiesAcquired;
  }
  return completed;
}

const priceNote = (unpriced: number) =>
  unpriced > 0 ? `${format(unpriced)} card${unpriced === 1 ? "" : "s"} with no price not counted` : "at market price";

function Figure({
  label,
  value,
  detail,
  tone = "",
}: {
  label: string;
  value: string;
  detail: string;
  tone?: string;
}) {
  return (
    <div className="flex flex-col rounded-lg border border-line bg-surface p-3 sm:p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`font-display text-3xl font-bold sm:text-4xl ${tone}`}>{value}</dd>
      <dd className="text-xs text-muted">{detail}</dd>
    </div>
  );
}

export default function StatsPage() {
  const { cards, loading, error } = useCollection();
  const sets = useMemo(() => summarizeSetProgress(cards), [cards]);
  const needed = useMemo(() => summarizeNeeded(cards), [cards]);
  const completed = useMemo(() => summarizeCompleted(cards), [cards]);
  const ownedCopies = useMemo(() => cards.reduce((sum, c) => sum + c.copiesAcquired, 0), [cards]);
  const playsets = sets.reduce((sum, s) => sum + s.playsets, 0);
  const numbers = sets.reduce((sum, s) => sum + s.cards, 0);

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
          tone="text-sea"
        />
        <Figure label="Copies owned" value={format(ownedCopies)} detail="every version" tone="text-sea" />
        <Figure
          label="Completed value"
          value={formatMoney(completed.value)}
          detail={priceNote(completed.unpriced)}
          tone="text-sea"
        />
        <Figure
          label="Copies needed"
          value={format(needed.wishlist + needed.missing)}
          detail={`${format(needed.wishlist)} Wishlist, ${format(needed.missing)} Missing`}
        />
        <Figure
          label="Estimated cost to finish"
          value={formatMoney(needed.cost)}
          detail={priceNote(needed.unpriced)}
          tone="text-straw"
        />
      </dl>

      <h2 className="mt-8 font-display text-2xl font-bold">Progress by set</h2>
      <p className="text-sm text-muted">
        Playsets of {TARGET_OWNED_COPIES} finished in each set. The bar counts copies, so partial playsets show too.
      </p>
      <ul className="mt-3 grid gap-x-8 md:grid-cols-2 xl:grid-cols-3">
        {sets.map((s) => {
          const target = s.cards * TARGET_OWNED_COPIES;
          return (
            <li key={s.setCode} className="border-t border-line py-2.5">
              <div className="mb-1.5 flex items-baseline gap-2 text-sm">
                <span className="shrink-0 font-semibold">{s.setCode}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{s.setName}</span>
                <span className={`shrink-0 ${s.playsets === s.cards ? "font-semibold text-sea" : ""}`}>
                  {s.playsets}/{s.cards}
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
