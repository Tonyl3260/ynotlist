"use client";

import { memo, useState } from "react";
import { resolveCatalogCard } from "@/lib/catalog";
import type { CardActions } from "@/lib/collection-context";
import { formatMoney, getTcgplayerLink } from "@/lib/tcgplayer";
import { cardImageSrc, remainingCopies, type Card } from "@/lib/types";
import type { PriceChange } from "@/lib/use-price-changes";
import { CardArt } from "./CardArt";
import { playsetLabel, versionLabel } from "./PlaysetMeter";
import { QuantityInput } from "./QuantityInput";
import { TileAmount, TileButton, TileInfo, TileMeter, TilePrice } from "./TileInfo";
import { Icon } from "./ui/icons";

interface CardTileProps {
  card: Card;
  /** Copies owned: of this version, or on Playset of any version that counts. */
  ownedCopies: number;
  change: PriceChange | null;
  actions: CardActions;
  onOpen: (card: Card) => void;
  onDelete: (card: Card) => void;
}

/**
 * What the playset meter shows: copies owned out of copies the card aims for.
 * For the Wishlist and Playset, which only store what's still
 * needed; owned copies are in Collection.
 */
export function meterFor(card: Card, ownedCopies: number): { owned: number; total: number; label: string } {
  const total = ownedCopies + remainingCopies(card);
  // Only Playset counts every version (see ownedCopies in CollectionPage).
  const label = (card.section === "playables" ? playsetLabel : versionLabel)(ownedCopies, total);
  return { owned: ownedCopies, total, label };
}

const ROUND = "press flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface hover:bg-hover";

/** Memoized, with stable callbacks: in a long list only changed cards re-render. */
export const CardTile = memo(function CardTile({
  card,
  ownedCopies,
  change,
  actions,
  onOpen,
  onDelete,
}: CardTileProps) {
  const [amount, setAmount] = useState(1);
  const [pending, setPending] = useState(false);
  const isCompleted = card.status === "completed";
  const printing = resolveCatalogCard(card);
  const price = printing?.marketPrice ?? null;
  const name = card.name || "Untitled card";
  const countName = isCompleted ? "copies of this version" : "copies needed";

  async function addCopies() {
    if (pending) return;
    setPending(true);
    try {
      await actions.addCopies(card, amount);
      setAmount(1);
    } finally {
      setPending(false);
    }
  }

  function step(by: number) {
    if (isCompleted) void actions.setCompletedCount(card, card.copiesAcquired + by);
    else void actions.setNeeded(card, Math.max(0, remainingCopies(card) + by));
  }

  return (
    <article className="tile" data-card={card.id}>
      <div className="relative">
        <CardArt src={cardImageSrc(card)} />

        {/* Deletes right away. Edit is in the popout. */}
        <button
          type="button"
          onClick={() => onDelete(card)}
          aria-label={isCompleted ? `Remove all copies of ${name}` : `Delete ${name}`}
          title={isCompleted ? "Remove all copies" : "Delete"}
          className={`${ROUND} tile-reveal absolute left-1 top-1 z-10 text-loss touch:visible touch:after:absolute touch:after:-inset-2`}
        >
          <Icon name="trash" className="h-3.5 w-3.5" />
        </button>

        {/* Changes how many are wanted (or owned, in Collection). 0 takes the card off the list. */}
        <div className="absolute right-1 top-1 z-10 flex flex-col items-center gap-1 touch:-right-1 touch:-top-1">
          <QuantityInput
            value={isCompleted ? card.copiesAcquired : remainingCopies(card)}
            min={0}
            onCommit={(v) => void (isCompleted ? actions.setCompletedCount(card, v) : actions.setNeeded(card, v))}
            label={isCompleted ? "Copies of this version" : "Copies needed"}
            // On phones, the see-through border makes the tap area 44px.
            className={`h-7 w-7 rounded-full text-sm font-black text-ink touch:h-11 touch:w-11 touch:border-8 touch:border-transparent touch:bg-clip-padding ${
              isCompleted ? "bg-gain" : "bg-text"
            }`}
          />
          <button
            type="button"
            onClick={() => step(1)}
            aria-label={`Increase ${countName}`}
            className={`${ROUND} tile-reveal touch:hidden`}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label={`Decrease ${countName}`}
            className={`${ROUND} tile-reveal touch:hidden`}
          >
            <Icon name="minus" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {isCompleted ? (
        <p className="mt-2 h-3 truncate text-xs leading-none text-muted touch:text-[0.6875rem]">
          {price !== null && (
            <>
              Worth <span className="font-semibold text-text">{formatMoney(price * card.copiesAcquired)}</span>
            </>
          )}
        </p>
      ) : (
        // The Wishlist is about what's still wanted, so it only shows the count on the art.
        card.section === "playables" && <TileMeter {...meterFor(card, ownedCopies)} />
      )}
      <TileInfo name={name} number={card.cardNumber} printing={printing} onOpen={() => onOpen(card)} />
      {card.notes && <p className="truncate text-xs leading-4 text-muted">{card.notes}</p>}
      <TilePrice price={price} change={change} link={getTcgplayerLink(printing, card)} name={name}>
        {/* Collection uses the count on the art instead. */}
        {!isCompleted && (
          <TileAmount value={amount} onChange={setAmount}>
            <TileButton
              label={`Add ${amount}: mark as owned`}
              title={amount === 1 ? "Mark a copy as owned" : `Mark ${amount} copies as owned`}
              isBusy={pending}
              onClick={addCopies}
            />
          </TileAmount>
        )}
      </TilePrice>
    </article>
  );
});
