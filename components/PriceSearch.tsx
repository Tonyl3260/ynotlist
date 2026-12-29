"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { catalogCards, catalogSets } from "@/lib/catalog";
import { addDays } from "@/lib/price-history";
import { DEFAULT_PERIOD, isOddPrice } from "@/lib/movers";
import { catalogSearch } from "@/lib/search";
import type { CatalogCard } from "@/lib/types";
import { formatDate } from "@/lib/use-amounts";
import { useLatestFile, usePriceBook } from "@/lib/use-prices";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CatalogPopout } from "./CatalogPopout";
import { Loader } from "./Loader";
import { PeriodSelect } from "./PeriodSelect";
import { PriceChangeRow } from "./PriceChangeRow";
import { SearchBox } from "./ui/SearchBox";

/** Search any card to see how its price changed over the picked number of days. */
export function PriceSearch() {
  const file = useLatestFile();
  // Every set, so typing never has to wait for another file.
  const { book, failed } = usePriceBook(catalogSets);
  const [days, setDays] = useState(DEFAULT_PERIOD);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search).trim();
  const [openCard, setOpenCard] = useState<CatalogCard | null>(null);

  const found = useMemo(() => {
    if (!query) return [];
    const matches = catalogSearch(query);
    return catalogCards.filter((c) => matches(c, c.name, c.cardNumber, c.set));
  }, [query]);
  const { count: limit, sentinel } = useProgressiveList(found.length, query);

  const end = file?.dates[file.dates.length - 1];
  const start = end && addDays(end, -days);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <SearchBox
          value={search}
          onChange={setSearch}
          placeholder="Name, number or set, e.g. Nami OP06"
          label="Search by name, number or set"
          className="min-w-48!"
        />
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
            <>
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
              {sentinel}
            </>
          )}
        </>
      )}
      {openCard && <CatalogPopout key={openCard.printingKey} card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}
