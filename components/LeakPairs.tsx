"use client";

import { useMemo } from "react";
import { catalogCardId } from "@/lib/catalog";
import { findPairs } from "@/lib/leak-pairs";
import type { LeakedCard } from "@/lib/leaks";
import { getTcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import type { PriceChange } from "@/lib/use-price-changes";
import { CardArt } from "./CardArt";
import { TileInfo, TilePrice } from "./TileInfo";

export interface CardPrices {
  /** Today's price, or the catalog's until today's has loaded. */
  priceOf: (card: CatalogCard) => number | null;
  /** Over the last 7 days. */
  changeOf: (productId: number | null) => PriceChange | null;
}

/** Released cards that share a type with a leaked one. */
export function LeakPairs({ card, prices, onOpen }: { card: LeakedCard; prices: CardPrices; onOpen: (card: CatalogCard) => void }) {
  const { priceOf, changeOf } = prices;
  const { recommended, alts } = useMemo(() => findPairs(card, priceOf), [card, priceOf]);
  if (!card.subTypes) {
    return (
      <section aria-labelledby="pairs-title">
        <h3 id="pairs-title" className="text-lg font-bold">
          Recommended pairs
        </h3>
        <p className="mt-1 text-sm text-muted">Types not revealed yet</p>
      </section>
    );
  }
  const tile = (c: CatalogCard) => (
    <PairTile card={c} price={priceOf(c)} change={changeOf(c.productId)} onOpen={() => onOpen(c)} />
  );
  return (
    <>
      <section aria-labelledby="pairs-title">
        <h3 id="pairs-title" className="text-lg font-bold">
          Recommended pairs
        </h3>
        {recommended.length === 0 ? (
          <p className="mt-1 text-sm text-muted">No released card shares a type with it yet.</p>
        ) : (
          <>
            <p className="mb-3 mt-1 text-sm text-muted">Released cards that share its types, most in common first.</p>
            <ul className="card-grid [--cols:3] [--gap:0.375rem] sm:[--gap:0.75rem] md:[--cols:4]">
              {recommended.map((c) => (
                <li key={catalogCardId(c)} className="grid">
                  {tile(c)}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      {alts.length > 0 && (
        <section aria-labelledby="alt-pairs-title">
          <h3 id="alt-pairs-title" className="text-lg font-bold">
            AA pairs
          </h3>
          <p className="mb-3 mt-1 text-sm text-muted">Alt arts, SPs, mangas and other special versions, highest price first.</p>
          {/* Runs to the popout's edges, so the cut-off tile shows there's more. */}
          <ul className="-mx-5 flex snap-x scroll-px-5 gap-1.5 overflow-x-auto overscroll-x-contain px-5 pb-2 sm:gap-3">
            {alts.map((c) => (
              <li key={catalogCardId(c)} className="grid w-32 shrink-0 snap-start sm:w-44">
                {tile(c)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function PairTile({
  card,
  price,
  change,
  onOpen,
}: {
  card: CatalogCard;
  price: number | null;
  change: PriceChange | null;
  onOpen: () => void;
}) {
  return (
    <article className="tile min-w-0 [content-visibility:visible]" data-number={card.cardNumber}>
      <CardArt src={card.imageUrl} />
      <TileInfo name={card.name} number={card.cardNumber} printing={card} onOpen={onOpen} />
      <TilePrice price={price} change={change} link={getTcgplayerLink(card, card)} name={card.name} />
    </article>
  );
}
