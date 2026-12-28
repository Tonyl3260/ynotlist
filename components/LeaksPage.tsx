"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { catalogCardId, catalogCards } from "@/lib/catalog";
import { releasedVersion } from "@/lib/leak-pairs";
import { isRetired } from "@/lib/leak-rules";
import { lastChecked, leakPicture, useLeaks, useNewSinceVisit, type LeakedCard } from "@/lib/leaks";
import { dayNumber, priceAt, todayUtc } from "@/lib/price-history";
import type { CatalogCard } from "@/lib/types";
import { usePriceChanges } from "@/lib/use-price-changes";
import { useLatestFile } from "@/lib/use-prices";
import { CardArt } from "./CardArt";
import { TiltArt } from "./CardDetailPopout";
import { CardGrid, CardGridSkeleton, EmptyState } from "./CardGrid";
import { CatalogPopout } from "./CatalogPopout";
import { DiscoverTabs } from "./DiscoverTabs";
import { LeakPairs, type CardPrices } from "./LeakPairs";
import { PageHeader } from "./PageHeader";
import { TilePrice } from "./TileInfo";
import { Modal } from "./ui/Modal";

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
/** In the reader's own time zone. */
const checkedFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** "Out January 29, 2027, in 32 days" */
function whenOut(releasedOn: string): string {
  const days = dayNumber(releasedOn) - dayNumber(todayUtc());
  const date = dateFormat.format(new Date(releasedOn));
  if (days < 0) return `Came out ${date}`;
  return `Out ${date}, ${days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}`;
}

const factsOf = (card: LeakedCard) =>
  (
    [
      ["Color", card.color],
      ["Life", card.life],
      ["Cost", card.cost],
      ["Power", card.power],
      ["Counter", card.counter],
      ["Attribute", card.attribute],
      ["Subtypes", card.subTypes],
    ] as const
  ).filter(([, value]) => value !== null && value !== "");

/** New cards have a picture before anyone has typed out their text. */
const textOf = (card: LeakedCard) =>
  card.cardText ??
  (factsOf(card).some(([label]) => label === "Cost" || label === "Life")
    ? "No effect text."
    : leakPicture(card)
      ? "The text isn't typed out yet. Open the picture to read it."
      : "Its details aren't listed yet.");

/** Discover's Leaks tab: the revealed cards of sets that aren't out yet, newest first. */
export default function LeaksPage() {
  const { file, failed, retry } = useLeaks();
  const isNew = useNewSinceVisit(file);
  const [openCard, setOpenCard] = useState<LeakedCard | null>(null);
  // A released card opened from inside a leaked one's popout, on top of it.
  const [openPair, setOpenPair] = useState<CatalogCard | null>(null);
  const prices = useCardPrices();
  // The next check takes retired sets off the list. This hides them right away.
  const sets = useMemo(
    () => file?.sets.filter((s) => s.cards.length > 0 && !isRetired(s, catalogCards, todayUtc())) ?? [],
    [file]
  );
  // Newest reveals first.
  const cards = sets.flatMap((s) => s.cards).sort((a, b) => b.revealedOn.localeCompare(a.revealedOn));
  const total = cards.length;
  const newCount = isNew ? cards.filter(isNew).length : 0;

  return (
    <>
      <PageHeader
        title="Discover"
        stats={file ? [{ value: total.toLocaleString("en-US"), label: `${total === 1 ? "card" : "cards"} listed` }] : []}
      />
      <DiscoverTabs view="leaks">
        {failed ? (
          <EmptyState
            title="Leaks didn't load"
            action={
              <button type="button" onClick={retry} className="btn btn-primary">
                Try again
              </button>
            }
          >
            Check your connection, then try again.
          </EmptyState>
        ) : !file ? (
          <CardGridSkeleton />
        ) : sets.length === 0 ? (
          <EmptyState title="No upcoming sets">
            Cards from the next set show up here as they&apos;re revealed. Everything already out is under All cards.
          </EmptyState>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3 rounded-lg border border-line bg-surface px-4 py-3">
              <ul aria-label="Upcoming sets" className="space-y-3">
                {sets.map((set) => (
                  <li key={set.code}>
                    <h2 className="text-lg font-bold leading-tight">{set.name}</h2>
                    <p className="mt-0.5 text-sm text-muted">
                      {set.code} · {whenOut(set.releasedOn)}
                    </p>
                  </li>
                ))}
              </ul>
              <dl className="flex gap-x-8 text-sm">
                <div>
                  <dt className="text-muted">New since last visit</dt>
                  <dd className="font-semibold">{isNew ? newCount || "None" : "First visit"}</dd>
                </div>
                <div>
                  <dt className="text-muted">Last checked</dt>
                  <dd className="font-semibold">{checkedFormat.format(lastChecked(file))}</dd>
                </div>
              </dl>
            </div>
            <div className="mt-3">
              <CardGrid>
                {cards.map((card) => (
                  <LeakTile
                    key={card.productId ?? card.cardNumber}
                    card={card}
                    isNew={isNew?.(card) ?? false}
                    prices={prices}
                    onOpen={() => setOpenCard(card)}
                  />
                ))}
              </CardGrid>
            </div>
          </>
        )}
      </DiscoverTabs>
      {openCard && <LeakPopout card={openCard} prices={prices} onOpenPair={setOpenPair} onClose={() => setOpenCard(null)} />}
      {openPair && <CatalogPopout key={catalogCardId(openPair)} card={openPair} onClose={() => setOpenPair(null)} />}
    </>
  );
}

/** Today's prices, one download for every card on the page. */
function useCardPrices(): CardPrices {
  const file = useLatestFile();
  const changeOf = usePriceChanges();
  const priceOf = useCallback(
    (card: CatalogCard) => (file && card.productId ? priceAt(file, card.productId, todayUtc()) : null) ?? card.marketPrice,
    [file]
  );
  return { priceOf, changeOf };
}

/** Its details and text are in the popout. */
function LeakTile({
  card,
  isNew,
  prices,
  onOpen,
}: {
  card: LeakedCard;
  isNew: boolean;
  prices: CardPrices;
  onOpen: () => void;
}) {
  const picture = leakPicture(card);
  const released = releasedVersion(card);
  return (
    <article className="tile" data-number={card.cardNumber}>
      <div className="relative">
        {picture ? (
          <CardArt src={picture} />
        ) : (
          <div className="tile-art flex items-center justify-center p-2 text-center text-xs text-muted">No picture yet</div>
        )}
        {isNew && (
          <span className="absolute right-1 top-1 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-on-accent">New</span>
        )}
      </div>
      <h3 className="mt-2 text-sm font-bold leading-[1.15rem] touch:text-xs touch:leading-4">
        <button type="button" onClick={onOpen} title={card.name} className="tile-open block w-full text-left">
          <span className="line-clamp-2 [overflow-wrap:anywhere]">{card.name}</span>
        </button>
      </h3>
      <p className="mt-0.5 text-xs leading-4 text-muted touch:text-[0.6875rem]">
        {[card.rarity, card.cardNumber].filter(Boolean).join(" • ")}
      </p>
      {released && (
        <TilePrice price={prices.priceOf(released)} change={prices.changeOf(released.productId)} link={null} name={card.name} />
      )}
    </article>
  );
}

/** For a leaked card that's already in the catalog: its price, and the way to it on Discover. */
function ReleasedPrice({ card, prices }: { card: CatalogCard; prices: CardPrices }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <TilePrice
        price={prices.priceOf(card)}
        change={prices.changeOf(card.productId)}
        link={null}
        name={card.name}
      />
      <Link href={`/?card=${catalogCardId(card)}`} className="btn btn-quiet">
        View on Discover
      </Link>
    </div>
  );
}

function LeakPopout({
  card,
  prices,
  onOpenPair,
  onClose,
}: {
  card: LeakedCard;
  prices: CardPrices;
  onOpenPair: (card: CatalogCard) => void;
  onClose: () => void;
}) {
  const picture = leakPicture(card);
  const facts = factsOf(card);
  const released = releasedVersion(card);
  return (
    <Modal
      title={card.name}
      description={[card.cardNumber, card.rarity, card.type].filter(Boolean).join(" · ")}
      width="sm:max-w-6xl"
      onClose={onClose}
    >
      <div className="grid gap-x-7 gap-y-6 md:grid-cols-[12.5rem_1fr] lg:grid-cols-[15.25rem_1fr]">
        {/* The card stays put beside its pairs. With a lot of text on a short screen, it scrolls by itself. */}
        <div className="grid grid-cols-[45%_1fr] content-start gap-4 text-sm md:sticky md:top-0 md:max-h-[calc(min(88svh,54rem)-6.5rem)] md:grid-cols-1 md:self-start md:overflow-y-auto">
          {picture ? (
            <TiltArt src={picture} alt={card.name} />
          ) : (
            <div className="tile-art flex items-center justify-center p-2 text-center text-muted">No picture yet</div>
          )}
          <div className="space-y-3">
            {released && <ReleasedPrice card={released} prices={prices} />}
            {facts.length > 0 && (
              <dl className="flex flex-wrap gap-x-5 gap-y-2">
                {facts.map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          <p className="col-span-full max-w-prose whitespace-pre-line text-base leading-relaxed">{textOf(card)}</p>
        </div>
        <div className="min-w-0">
          <LeakPairs card={card} prices={prices} onOpen={onOpenPair} />
        </div>
      </div>
    </Modal>
  );
}
