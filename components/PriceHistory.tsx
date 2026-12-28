"use client";

import { useMemo, useState } from "react";
import { cardRange, cardStarts, pickRange, type RangeId } from "@/lib/portfolio";
import { addDays, todayUtc } from "@/lib/price-history";
import { SEALED_SET } from "@/lib/sealed";
import type { CatalogCard } from "@/lib/types";
import { changeTone, formatDate, signedPercent, VISIBLE_AMOUNTS } from "@/lib/use-amounts";
import { usePriceBook } from "@/lib/use-prices";
import { Loader } from "./Loader";
import { RangePicker } from "./portfolio/RangePicker";
import { ValueChart } from "./portfolio/ValueChart";

const { money, signed } = VISIBLE_AMOUNTS;

/** The price of one exact version, or sealed product, over time, for a dialog. */
export function PriceHistory({ card }: { card: Pick<CatalogCard, "productId" | "set"> }) {
  const [picked, setPicked] = useState<RangeId>("3M");
  const sets = useMemo(() => [card.set], [card.set]);
  const { book, failed } = usePriceBook(sets);
  if (!book) return <Loader />;

  const isSealed = card.set === SEALED_SET;
  const price = book.priceAt(card, todayUtc());
  const starts = cardStarts(card, book);
  const range = pickRange(starts, picked);
  const start = range && starts[range.id];
  const view = start ? cardRange(card, book, start) : null;
  const from = view?.points[0].date;
  // A newer card's chart starts at its first price, so the text says when that was.
  const isFullRange = !!range?.days && from === addDays(book.dates[book.dates.length - 1], -range.days);
  const lastDate = book.dates.findLast((d) => book.priceAt(card, d) !== null);

  return (
    <div>
      <p className="text-sm text-muted">Market price</p>
      <p className="text-5xl font-black leading-tight tracking-tight sm:text-6xl">
        {price === null ? "No price" : money(price)}
      </p>
      <p className="mt-2 min-h-6 text-sm">
        {view && range && from && (
          <>
            <span className={`font-semibold ${changeTone(view.change)}`}>
              {signed(view.change)}
              {view.percent !== null && ` (${signedPercent(view.percent)})`}
            </span>{" "}
            <span className="text-muted">
              {isFullRange ? `in ${range.label}` : `since ${formatDate(from)}`}
            </span>
          </>
        )}
      </p>

      <div className="mt-4">
        {view ? (
          <ValueChart points={view.points} amounts={VISIBLE_AMOUNTS} label="Price over time" />
        ) : (
          <p className="flex min-h-60 items-center justify-center rounded-lg border border-dashed border-line px-6 text-center text-sm text-muted">
            The chart needs at least two days of prices for this {isSealed ? "product" : "card"}.
          </p>
        )}
      </div>
      <div className="mt-3 flex justify-center">
        <RangePicker value={range?.id ?? null} starts={starts} onChange={setPicked} />
      </div>

      {view && (
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-muted">Lowest in this range</dt>
            <dd className="text-2xl font-bold">{money(view.low)}</dd>
          </div>
          <div>
            <dt className="text-muted">Highest in this range</dt>
            <dd className="text-2xl font-bold">{money(view.high)}</dd>
          </div>
        </dl>
      )}
      <p className="mt-4 text-sm text-muted">
        {lastDate && `Last price: ${formatDate(lastDate)}. `}TCGplayer market prices for {isSealed ? "sealed products" : "ungraded cards"}, through TCGCSV.
        {failed && " Price history didn't load, so this is the last one that came with the app. Reload to try again."}
      </p>
    </div>
  );
}
