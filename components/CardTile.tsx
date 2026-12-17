"use client";

import { memo, useState } from "react";
import { resolveCatalogCard } from "@/lib/catalog";
import type { CardActions } from "@/lib/collection-context";
import { formatMoney, getTcgplayerLink } from "@/lib/tcgplayer";
import { cardImageSrc, remainingCopies, type Card } from "@/lib/types";
import { CardArt } from "./CardArt";
import { PlaysetMeter, playsetLabel, versionLabel } from "./PlaysetMeter";
import { PriceLink } from "./PriceLink";
import { QuantityInput } from "./QuantityInput";
import { Icon } from "./ui/icons";
import { Menu } from "./ui/Menu";

interface CardTileProps {
  card: Card;
  /** Copies owned: of this version, or on Missing Playables of any version that counts. */
  ownedCopies: number;
  actions: CardActions;
  onOpen: (card: Card) => void;
  onEdit: (card: Card) => void;
  onDelete: (card: Card) => void;
}

/**
 * What the playset meter shows: copies owned out of copies the card aims for.
 * For the Wishlist and Missing Playables, which only store what's still
 * needed; owned copies are in Completed.
 */
export function meterFor(card: Card, ownedCopies: number): { owned: number; total: number; label: string } {
  const total = ownedCopies + remainingCopies(card);
  // Only Missing Playables counts every version (see ownedCopies in CollectionPage).
  const label = (card.section === "playables" ? playsetLabel : versionLabel)(ownedCopies, total);
  return { owned: ownedCopies, total, label };
}

const STEP_BUTTON =
  "press tile-reveal mr-1 flex h-7 w-7 items-center justify-center rounded-md bg-ink/90 hover:bg-straw hover:text-ink touch:hidden";
const AMOUNT_BUTTON = "press flex h-7 w-6 items-center justify-center rounded-md text-muted hover:text-text";

const END_BUTTON = "press flex h-7 w-6 shrink-0 items-center justify-center rounded-md touch:h-11 touch:w-11";

/** Memoized, with stable callbacks: in a long list only changed cards re-render. */
export const CardTile = memo(function CardTile({ card, ownedCopies, actions, onOpen, onEdit, onDelete }: CardTileProps) {
  const [amount, setAmount] = useState(1);
  const [pending, setPending] = useState(false);
  const isCompleted = card.status === "completed";
  const printing = resolveCatalogCard(card);
  const price = printing?.marketPrice ?? null;
  const name = card.name || "Untitled card";
  const numberLabel = [card.cardNumber || "No number", printing?.rarity].filter(Boolean).join(" ");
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

  async function removeAll() {
    if (pending) return;
    setPending(true);
    try {
      await actions.removeAllCopies(card);
    } finally {
      setPending(false);
    }
  }

  function step(by: number) {
    if (isCompleted) void actions.setCompletedCount(card, card.copiesAcquired + by);
    else void actions.setNeeded(card, Math.max(0, remainingCopies(card) + by));
  }

  return (
    <article className="tile [--tile-text:6.25rem] touch:[--tile-text:8.25rem]" data-card={card.id}>
      <CardArt src={cardImageSrc(card)} />

      {/* Changes how many are wanted (or owned, in Completed). 0 takes the card off the list. */}
      <div className="absolute right-0 top-0 z-10 flex flex-col items-end gap-1">
        <QuantityInput
          value={isCompleted ? card.copiesAcquired : remainingCopies(card)}
          min={0}
          onCommit={(v) => void (isCompleted ? actions.setCompletedCount(card, v) : actions.setNeeded(card, v))}
          label={isCompleted ? "Copies of this version" : "Copies needed"}
          className={`h-8 w-9 rounded-bl-xl rounded-tr-[0.625rem] font-display text-xl font-extrabold touch:h-11 touch:w-11 touch:rounded-bl-[1.375rem] touch:border-b-10 touch:border-l-10 touch:border-transparent touch:bg-clip-padding touch:text-lg ${
            isCompleted ? "bg-sea text-ink" : "bg-text text-ink"
          }`}
        />
        <button type="button" onClick={() => step(1)} aria-label={`Increase ${countName}`} className={STEP_BUTTON}>
          <Icon name="plus" className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => step(-1)} aria-label={`Decrease ${countName}`} className={STEP_BUTTON}>
          <Icon name="minus" className="h-3.5 w-3.5" />
        </button>
      </div>

      {!isCompleted && <PlaysetMeter {...meterFor(card, ownedCopies)} />}

      <div className="flex flex-1 flex-col p-2 touch:p-1.5">
        <button
          type="button"
          onClick={() => onOpen(card)}
          title={name}
          className="tile-open block w-full truncate text-left text-[0.8125rem] font-semibold leading-5"
        >
          {name}
        </button>
        <div className="flex items-center justify-between gap-1 touch:flex-col touch:items-stretch touch:gap-0">
          <span className="truncate text-xs text-muted touch:hidden">{numberLabel}</span>
          <PriceLink
            printing={printing}
            link={getTcgplayerLink(printing, card)}
            cardName={name}
            cardNumber={numberLabel}
          />
        </div>
        {card.notes && <p className="truncate text-xs leading-4 text-muted">{card.notes}</p>}

        {isCompleted ? (
          // Wraps only if a long price leaves no room for the button.
          <div className="relative z-10 mt-auto flex flex-wrap items-center justify-between gap-x-1 pt-1.5">
            {price !== null && (
              <p className="whitespace-nowrap text-xs text-muted">
                <span className="touch:hidden">Worth </span>
                <span className="font-semibold text-sea">{formatMoney(price * card.copiesAcquired)}</span>
              </p>
            )}
            <button
              type="button"
              onClick={removeAll}
              disabled={pending}
              aria-busy={pending}
              aria-label={`Remove all copies of ${name}`}
              className="btn btn-danger-quiet -mr-1 ml-auto min-h-6! px-1! text-xs! touch:min-h-11!"
            >
              Remove all
            </button>
          </div>
        ) : (
          <div className="relative z-10 mt-auto flex items-center gap-1 pt-1.5">
            <div className="flex items-center rounded-md bg-ink touch:hidden">
              <button
                type="button"
                onClick={() => setAmount((a) => Math.max(1, a - 1))}
                aria-label="Decrease amount"
                className={AMOUNT_BUTTON}
              >
                <Icon name="minus" className="h-3 w-3" />
              </button>
              <QuantityInput
                value={amount}
                min={1}
                onCommit={setAmount}
                label="Copies to add"
                className="h-7 w-5 bg-transparent text-xs font-semibold"
              />
              <button
                type="button"
                onClick={() => setAmount((a) => a + 1)}
                aria-label="Increase amount"
                className={AMOUNT_BUTTON}
              >
                <Icon name="plus" className="h-3 w-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={addCopies}
              disabled={pending}
              aria-busy={pending}
              aria-label={`Add ${amount}: mark as owned`}
              title="Mark as owned"
              className="btn min-h-7! flex-1 bg-raised px-1! text-xs! text-sea hover:bg-sea hover:text-ink touch:min-h-11! touch:text-sm!"
            >
              Add
            </button>
            {card.section === "playables" ? (
              <Menu
                label={`More actions for ${name}`}
                className={`${END_BUTTON} text-muted hover:bg-hover hover:text-text`}
                items={[
                  { label: "Edit", icon: "edit", onSelect: () => onEdit(card) },
                  { label: "Delete", icon: "trash", danger: true, onSelect: () => onDelete(card) },
                ]}
              >
                <Icon name="more" className="h-4 w-4" />
              </Menu>
            ) : (
              // Edit is in the popout.
              <button
                type="button"
                onClick={() => onDelete(card)}
                aria-label={`Delete ${name}`}
                title="Delete"
                className={`${END_BUTTON} text-ribbon hover:bg-hover`}
              >
                <Icon name="trash" className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
});
