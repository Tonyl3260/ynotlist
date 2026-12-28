"use client";

import { useState } from "react";
import { catalogSets } from "@/lib/catalog";
import { useLeaks, type LeakedCard } from "@/lib/leaks";
import { addDays, todayUtc } from "@/lib/price-history";
import { CardArt } from "./CardArt";
import { CardGrid, CardGridSkeleton, EmptyState } from "./CardGrid";
import { DiscoverTabs } from "./DiscoverTabs";
import { PageHeader } from "./PageHeader";
import { TileInfo } from "./TileInfo";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

/** A card is marked new for this many days. */
const NEW_DAYS = 3;

const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Discover's Leaks tab: the revealed cards of sets that aren't out yet, newest first. */
export default function LeaksPage() {
  const { file, failed, retry } = useLeaks();
  const [openCard, setOpenCard] = useState<LeakedCard | null>(null);
  // Once a set is in the catalog, its cards are under All cards.
  const sets = file?.sets.filter((s) => !catalogSets.includes(s.code)) ?? [];
  const total = sets.reduce((sum, s) => sum + s.cards.length, 0);
  const newSince = addDays(todayUtc(), -NEW_DAYS);

  return (
    <>
      <PageHeader
        title="Discover"
        stats={file ? [{ value: total.toLocaleString("en-US"), label: `${total === 1 ? "card" : "cards"} revealed` }] : []}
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
            <p className="max-w-[65ch] text-sm text-muted">
              Checked daily, last on {dateFormat.format(new Date(file.checkedOn))}. Details can change before release.
            </p>
            {sets.map((set) => (
              <section key={set.code} aria-labelledby={`leaks-${set.code}`} className="mt-6">
                <h2 id={`leaks-${set.code}`} className="text-xl font-bold leading-tight">
                  {set.code} {set.name}
                </h2>
                <p className="mb-3 mt-1 text-sm text-muted">
                  {set.cards.length > 0 ? `${set.cards.length} revealed` : "No cards revealed yet"} · Release date:{" "}
                  {dateFormat.format(new Date(set.releasedOn))}
                </p>
                {set.cards.length > 0 && (
                  <CardGrid>
                    {set.cards.map((card) => (
                      <LeakTile
                        key={card.productId ?? card.cardNumber}
                        card={card}
                        isNew={card.revealedOn >= newSince}
                        onOpen={() => setOpenCard(card)}
                      />
                    ))}
                  </CardGrid>
                )}
              </section>
            ))}
          </>
        )}
      </DiscoverTabs>
      {openCard && <LeakPopout card={openCard} onClose={() => setOpenCard(null)} />}
    </>
  );
}

function LeakTile({ card, isNew, onOpen }: { card: LeakedCard; isNew: boolean; onOpen: () => void }) {
  return (
    <article className="tile [--tile-text:6rem]">
      <div className="relative">
        {card.imageUrl ? <CardArt src={card.imageUrl} /> : <NoPicture card={card} />}
        {isNew && (
          <span className="absolute left-1 top-1 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-on-accent">
            New
          </span>
        )}
      </div>
      <TileInfo name={card.name} number={card.cardNumber} printing={null} onOpen={onOpen} />
      <p className="truncate text-xs leading-4 text-muted touch:text-[0.6875rem]">
        {[card.rarity, dayFormat.format(new Date(card.revealedOn))].filter(Boolean).join(" • ")}
      </p>
    </article>
  );
}

/** In place of the art until Bandai posts it: what the card does, where there's room to read it. */
function NoPicture({ card }: { card: LeakedCard }) {
  return (
    <div className="tile-art flex flex-col justify-end gap-1 overflow-hidden p-2 text-xs leading-4 text-muted sm:p-3">
      {card.cardText && <p className="line-clamp-8 text-text max-sm:hidden">{card.cardText}</p>}
      <p className="font-semibold">{[card.color, card.type].filter(Boolean).join(" ")}</p>
      <p>No picture yet</p>
    </div>
  );
}

function LeakPopout({ card, onClose }: { card: LeakedCard; onClose: () => void }) {
  const facts = [
    ["Color", card.color],
    ["Life", card.life],
    ["Cost", card.cost],
    ["Power", card.power],
    ["Counter", card.counter],
    ["Attribute", card.attribute],
    ["Subtypes", card.subTypes],
  ].filter(([, value]) => value !== null && value !== "");
  return (
    <Modal
      title={card.name}
      description={[card.cardNumber, card.rarity, card.type].filter(Boolean).join(" · ")}
      width={card.imageUrl ? "sm:max-w-3xl" : undefined}
      onClose={onClose}
    >
      <div className={card.imageUrl ? "grid gap-5 sm:grid-cols-[19rem_1fr] sm:gap-x-7" : ""}>
        {card.imageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.imageUrl}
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
            {card.cardText ?? "Its details aren't listed yet."}
          </p>
          <p className="text-muted">Listed {dateFormat.format(new Date(card.revealedOn))}</p>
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
