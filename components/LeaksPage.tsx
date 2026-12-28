"use client";

import { useState } from "react";
import { catalogSets } from "@/lib/catalog";
import { leakPicture, useLeaks, type LeakedCard } from "@/lib/leaks";
import { addDays, todayUtc } from "@/lib/price-history";
import { CardArt } from "./CardArt";
import { EmptyState } from "./CardGrid";
import { DiscoverTabs } from "./DiscoverTabs";
import { PageHeader } from "./PageHeader";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

/** A card is marked new for this many days. */
const NEW_DAYS = 3;

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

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
  const [openCard, setOpenCard] = useState<LeakedCard | null>(null);
  // Once a set is in the catalog, its cards are under All cards.
  const sets = file?.sets.filter((s) => !catalogSets.includes(s.code)) ?? [];
  const days = byDay(sets.flatMap((s) => s.cards));
  const total = sets.reduce((sum, s) => sum + s.cards.length, 0);
  const newSince = addDays(todayUtc(), -NEW_DAYS);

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
            <p className="max-w-[65ch] text-sm text-muted">
              Checked daily, last on {dateFormat.format(new Date(file.checkedOn))}. Details can change before release.
            </p>
            <ul aria-label="Upcoming sets" className="mt-3 space-y-1 text-sm">
              {sets.map((set) => (
                <li key={set.code}>
                  <span className="font-semibold">
                    {set.code} {set.name}
                  </span>{" "}
                  <span className="text-muted">
                    {set.cards.length > 0 ? `${set.cards.length} listed` : "No cards listed yet"} · Out{" "}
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
                      isNew={card.revealedOn >= newSince}
                      onOpen={() => setOpenCard(card)}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </DiscoverTabs>
      {openCard && <LeakPopout card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}

const LIST = "grid gap-2 sm:gap-3 lg:grid-cols-2";

/** Every leak looks the same: its picture, then its details and text. */
function LeakRow({ card, isNew, onOpen }: { card: LeakedCard; isNew: boolean; onOpen: () => void }) {
  const picture = leakPicture(card);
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

function LeakPopout({ card, onClose }: { card: LeakedCard; onClose: () => void }) {
  const picture = leakPicture(card);
  const facts = factsOf(card);
  return (
    <Modal
      title={card.name}
      description={[card.cardNumber, card.rarity, card.type].filter(Boolean).join(" · ")}
      width={picture ? "sm:max-w-3xl" : undefined}
      onClose={onClose}
    >
      <div className={picture ? "grid gap-5 sm:grid-cols-[19rem_1fr] sm:gap-x-7" : ""}>
        {picture && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={picture}
            alt={card.name}
            className="aspect-[5/7] w-full self-start rounded-lg object-contain max-sm:mx-auto max-sm:w-52"
          />
        )}
        <div className="space-y-4 text-sm">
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
          <p className="max-w-prose whitespace-pre-line leading-relaxed">
            {textOf(card)}
          </p>
          <p className="text-muted">Revealed {dateFormat.format(new Date(card.revealedOn))}</p>
          {card.productId && (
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
    </Modal>
  );
}
