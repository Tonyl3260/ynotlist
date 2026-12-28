"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { catalogCardId, catalogCards } from "@/lib/catalog";
import { releasedVersion } from "@/lib/leak-pairs";
import { isRetired } from "@/lib/leak-rules";
import { lastChecked, leakPicture, useLeaks, useNewSinceVisit, type LeakedCard } from "@/lib/leaks";
import { priceAt, todayUtc } from "@/lib/price-history";
import { getTcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { usePriceChanges } from "@/lib/use-price-changes";
import { useLatestFile } from "@/lib/use-prices";
import { CardArt } from "./CardArt";
import { TiltArt } from "./CardDetailPopout";
import { EmptyState } from "./CardGrid";
import { CatalogPopout } from "./CatalogPopout";
import { DiscoverTabs } from "./DiscoverTabs";
import { LeakPairs, type CardPrices } from "./LeakPairs";
import { PageHeader } from "./PageHeader";
import { TilePrice } from "./TileInfo";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
/** In the reader's own time zone. */
const checkedFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

/** Everything revealed, by day, newest day first. */
function byDay(cards: LeakedCard[]) {
  const days = new Map<string, LeakedCard[]>();
  for (const c of cards) days.set(c.revealedOn, [...(days.get(c.revealedOn) ?? []), c]);
  return [...days].sort(([a], [b]) => b.localeCompare(a));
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
  const days = byDay(sets.flatMap((s) => s.cards));
  const total = sets.reduce((sum, s) => sum + s.cards.length, 0);
  const newCount = isNew ? sets.flatMap((s) => s.cards).filter(isNew).length : 0;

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
          <LeaksSkeleton />
        ) : sets.length === 0 ? (
          <EmptyState title="No upcoming sets">
            Cards from the next set show up here as they&apos;re revealed. Everything already out is under All cards.
          </EmptyState>
        ) : (
          <>
            <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
              <div>
                <dt className="text-muted">Last checked</dt>
                <dd className="font-semibold">{checkedFormat.format(lastChecked(file))}</dd>
              </div>
              <div>
                <dt className="text-muted">New since your last visit</dt>
                <dd className="font-semibold">
                  {isNew ? (newCount === 0 ? "None" : `${newCount} ${newCount === 1 ? "card" : "cards"}`) : "Counted from your next visit"}
                </dd>
              </div>
            </dl>
            <p className="mt-2 max-w-[65ch] text-sm text-muted">Checked every 3 hours. Details can change before release.</p>
            <ul aria-label="Upcoming sets" className="mt-3 space-y-1 text-sm">
              {sets.map((set) => (
                <li key={set.code}>
                  <span className="font-semibold">
                    {set.code} {set.name}
                  </span>{" "}
                  <span className="text-muted">
                    {set.cards.length} listed · {set.releasedOn < todayUtc() ? "Came out" : "Out"}{" "}
                    {dateFormat.format(new Date(set.releasedOn))}
                  </span>
                </li>
              ))}
            </ul>
            {days.map(([date, cards]) => (
              <section key={date} aria-labelledby={`leaks-${date}`} className="mt-8">
                <h2 id={`leaks-${date}`} className="mb-3 text-xl font-bold leading-tight">
                  {dateFormat.format(new Date(date))}
                </h2>
                <ul className={LIST}>
                  {cards.map((card) => (
                    <LeakRow
                      key={card.productId ?? card.cardNumber}
                      card={card}
                      isNew={isNew?.(card) ?? false}
                      prices={prices}
                      onOpen={() => setOpenCard(card)}
                    />
                  ))}
                </ul>
              </section>
            ))}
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

const LIST = "grid gap-2 sm:gap-3 lg:grid-cols-2";

/** Every leak looks the same: its picture, then its details and text. */
function LeakRow({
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
    <li className="relative flex gap-3 rounded-xl border border-line bg-surface p-2.5 sm:gap-4 sm:p-3 [@media(hover:hover)]:hover:border-line-strong">
      <div className="w-28 shrink-0 sm:w-40">
        {picture ? (
          <CardArt src={picture} />
        ) : (
          <div className="tile-art flex items-center justify-center p-2 text-center text-xs text-muted">No picture yet</div>
        )}
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <h3 className="font-bold leading-tight [overflow-wrap:anywhere]">
          <button type="button" onClick={onOpen} className="tile-open text-left text-base">
            {card.name}
          </button>
        </h3>
        <p className="mt-1 text-xs text-muted">
          {[card.cardNumber, card.rarity, card.type].filter(Boolean).join(" • ")}
          {isNew && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 font-bold text-on-accent">New</span>}
        </p>
        <dl className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-xs leading-5">
          {factsOf(card).map(([label, value]) => (
            <div key={label} className="flex gap-1">
              <dt className="text-muted">{label}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 max-w-[65ch] leading-relaxed">{textOf(card)}</p>
        {released && <ReleasedPrice card={released} prices={prices} />}
      </div>
    </li>
  );
}

function LeaksSkeleton() {
  return (
    <div role="status" aria-label="Loading leaks" className={LIST}>
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="animate-skeleton rounded-xl border border-line bg-surface p-2.5 sm:p-3">
          <div className="aspect-[5/7] w-28 rounded-md bg-raised sm:w-40" />
        </div>
      ))}
    </div>
  );
}

/** For a leaked card that's already in the catalog: its price, and the way to it on Discover. */
function ReleasedPrice({ card, prices }: { card: CatalogCard; prices: CardPrices }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <TilePrice
        price={prices.priceOf(card)}
        change={prices.changeOf(card.productId)}
        link={getTcgplayerLink(card, card)}
        name={card.name}
      />
      {/* Above the row's own button, which covers all of it. */}
      <Link href={`/?card=${catalogCardId(card)}`} className="btn btn-quiet relative z-10">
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
      width="sm:max-w-4xl"
      onClose={onClose}
    >
      <div className={picture ? "grid gap-5 sm:grid-cols-[19rem_1fr] sm:gap-x-7" : ""}>
        {picture && (
          <div className="self-start max-sm:mx-auto max-sm:w-64">
            <TiltArt src={picture} alt={card.name} />
          </div>
        )}
        <div className="space-y-4 text-sm">
          {released && <ReleasedPrice card={released} prices={prices} />}
          {facts.length > 0 && (
            <dl className="flex flex-wrap gap-x-6 gap-y-2">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <p className="max-w-prose whitespace-pre-line leading-relaxed">{textOf(card)}</p>
          <p className="text-muted">
            {card.isRevealDate ? "Revealed" : "Listed"} {dateFormat.format(new Date(card.revealedOn))}
          </p>
          {card.productId && !released && (
            <a
              href={`https://www.tcgplayer.com/product/${card.productId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-quiet"
            >
              View on TCGplayer
              <Icon name="external" className="h-4 w-4 text-muted" />
            </a>
          )}
        </div>
      </div>
      <div className="mt-6 space-y-6">
        <LeakPairs card={card} prices={prices} onOpen={onOpenPair} />
      </div>
    </Modal>
  );
}
