"use client";

import { useMemo, useState } from "react";
import { catalogCards, catalogSets } from "@/lib/catalog";
import { addDays, priceAt } from "@/lib/price-history";
import {
  DEFAULT_PERIOD,
  EXPENSIVE,
  EXPENSIVE_MIN_CHANGES,
  isBigMove,
  minimumsFor,
  movingCards,
  SET_DAYS_BEFORE_DROP,
  type Direction,
} from "@/lib/movers";
import { formatMoney } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { formatDate } from "@/lib/use-amounts";
import { useLatestFile, usePriceBook } from "@/lib/use-prices";
import { CatalogPopout } from "./CatalogPopout";
import { Loader } from "./Loader";
import { PeriodSelect } from "./PeriodSelect";
import { PriceChangeRow } from "./PriceChangeRow";

/** Cards with a big price increase or drop over the picked number of days. */
export function PriceMovers({ direction }: { direction: Direction }) {
  const [days, setDays] = useState(DEFAULT_PERIOD);
  return (
    <>
      <div className="mb-3">
        <PeriodSelect days={days} onChange={setDays} />
      </div>
      <MoversList days={days} direction={direction} />
    </>
  );
}

function MoversList({ days, direction }: { days: number; direction: Direction }) {
  const file = useLatestFile();
  // Longer periods need every set's history. For up to 7 days, the latest prices already show which sets can have one.
  const sets = useMemo(() => {
    if (!file) return [];
    if (days > 7) return catalogSets;
    const end = file.dates[file.dates.length - 1];
    const start = addDays(end, -days);
    return catalogCards
      .filter(
        (c) =>
          c.productId &&
          isBigMove(priceAt(file, c.productId, start), priceAt(file, c.productId, end), days, direction)
      )
      .map((c) => c.set);
  }, [file, days, direction]);
  const { book, failed } = usePriceBook(sets);
  const end = file?.dates[file.dates.length - 1];
  const movers = useMemo(
    () => (book && end ? movingCards(book.priceAt, end, days, direction) : []),
    [book, end, days, direction]
  );
  const [openCard, setOpenCard] = useState<CatalogCard | null>(null);

  if (!file || !book) return <Loader />;
  if (failed || !end || file.dates.length < 2) {
    return (
      <p className="py-12 text-center text-sm text-muted">
        The price history didn&apos;t load. Check your connection, then reload the page.
      </p>
    );
  }

  const { percent, dollars } = minimumsFor(days);
  return (
    <>
      <p className="text-sm text-muted">
        {direction === "rising" ? "Up" : "Down"} at least {percent}% and {formatMoney(dollars)} from{" "}
        {formatDate(addDays(end, -days))} to {formatDate(end)}.
        {direction === "dropping" && ` Only sets that were out for ${SET_DAYS_BEFORE_DROP} days before that.`}
        {` Cards worth $${EXPENSIVE} or more also need ${EXPENSIVE_MIN_CHANGES} price changes in that time, so one odd sale doesn't count.`}
      </p>
      {movers.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">
          No cards {direction === "rising" ? "rose" : "dropped"} that much in the last {days} day{days === 1 ? "" : "s"}.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {movers.map(({ card, from, to }) => (
            <PriceChangeRow key={card.productId} card={card} from={from} to={to} onOpen={() => setOpenCard(card)} />
          ))}
        </ul>
      )}
      {openCard && <CatalogPopout key={openCard.productId} card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}
