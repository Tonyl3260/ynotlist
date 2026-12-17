"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { catalogCards, catalogSets } from "@/lib/catalog";
import { addDays } from "@/lib/price-history";
import { DEFAULT_PERIOD, isOddPrice } from "@/lib/movers";
import type { CatalogCard } from "@/lib/types";
import { formatDate } from "@/lib/use-amounts";
import { useLatestFile, usePriceBook } from "@/lib/use-prices";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CatalogPopout } from "./CatalogPopout";
import { Loader } from "./Loader";
import { PeriodSelect } from "./PeriodSelect";
import { PriceChangeRow } from "./PriceChangeRow";
import { Icon } from "./ui/icons";

/** Search any card to see how its price changed over the picked number of days. */
export function PriceSearch() {
  const file = useLatestFile();
  // Every set, so typing never has to wait for another file.
  const { book, failed } = usePriceBook(catalogSets);
  const [days, setDays] = useState(DEFAULT_PERIOD);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search).trim().toLowerCase();
  const [openCard, setOpenCard] = useState<CatalogCard | null>(null);

  const found = useMemo(() => {
    const words = query.split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return catalogCards.filter((c) => {
      const text = `${c.name} ${c.cardNumber} ${c.set}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [query]);
  const limit = useProgressiveList(found.length, query);

  const end = file?.dates[file.dates.length - 1];
  const start = end && addDays(end, -days);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Card name or number"
            aria-label="Search by card name or number"
            className="field pl-9!"
          />
        </div>
        <PeriodSelect days={days} onChange={setDays} />
      </div>
      {!file || !book || !end || !start ? (
        <Loader />
      ) : failed || file.dates.length < 2 ? (
        <p className="py-12 text-center text-sm text-muted">
          The price history didn&apos;t load. Check your connection, then reload the page.
        </p>
      ) : (
        <>
          <p role="status" className="text-sm text-muted">
            {!query
              ? `Search any card to compare its market price on ${formatDate(start)} and ${formatDate(end)}.`
              : found.length === 0
                ? "No cards match. Check the spelling, or try the card number."
                : `${found.length} ${found.length === 1 ? "card" : "cards"}, ${formatDate(start)} to ${formatDate(end)}`}
          </p>
          {found.length > 0 && (
            <ul className="mt-3 space-y-2">
              {found.slice(0, limit).map((card) => {
                const isOdd = isOddPrice(book.priceAt, card, start);
                return (
                  <PriceChangeRow
                    key={card.printingKey}
                    card={card}
                    from={isOdd ? null : book.priceAt(card, start)}
                    to={book.priceAt(card, end)}
                    note={isOdd ? `${formatDate(start)} price looks wrong` : undefined}
                    onOpen={() => setOpenCard(card)}
                  />
                );
              })}
            </ul>
          )}
        </>
      )}
      {openCard && <CatalogPopout key={openCard.printingKey} card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}
