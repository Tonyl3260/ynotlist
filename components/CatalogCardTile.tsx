"use client";

import { memo } from "react";
import { targetCopies } from "@/lib/catalog";
import { getTcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { CardArt } from "./CardArt";
import { PlaysetMeter, versionLabel } from "./PlaysetMeter";
import { PriceLink } from "./PriceLink";
import { Icon } from "./ui/icons";

interface CatalogCardTileProps {
  card: CatalogCard;
  /** Copies owned of exactly this version. */
  owned: number;
  /** This exact version is already on the wishlist. */
  wishlisted: boolean;
  onAdd: (card: CatalogCard, copies: number) => void;
  onRemove: (card: CatalogCard) => void;
  onOpen: (card: CatalogCard) => void;
}

export const CatalogCardTile = memo(function CatalogCardTile({
  card,
  owned,
  wishlisted,
  onAdd,
  onRemove,
  onOpen,
}: CatalogCardTileProps) {
  const target = targetCopies(card.cardNumber);
  const heartLabel = wishlisted ? "Remove from Wishlist" : "Add to Wishlist";
  return (
    <article className="tile" data-number={card.cardNumber}>
      <CardArt src={card.imageUrl} />
      <button
        type="button"
        onClick={() => (wishlisted ? onRemove(card) : onAdd(card, 1))}
        aria-label={`${heartLabel}: ${card.name}`}
        title={heartLabel}
        className="group absolute right-0 top-0 z-10 touch:flex touch:h-11 touch:w-11 touch:items-start touch:justify-end"
      >
        <span
          className={`flex h-8 w-9 items-center justify-center rounded-bl-xl rounded-tr-[0.625rem] transition-colors duration-100 ${
            wishlisted ? "bg-straw text-ink" : "bg-ink/90 text-text group-hover:bg-straw group-hover:text-ink"
          }`}
        >
          <Icon
            name="heart"
            className="h-[1.125rem] w-[1.125rem] transition-transform duration-150 ease-out group-active:scale-75"
            filled={wishlisted}
          />
        </span>
      </button>
      <PlaysetMeter
        owned={owned}
        total={target}
        label={versionLabel(owned, target)}
      />
      <div className="p-2 touch:p-1.5">
        <button
          type="button"
          onClick={() => onOpen(card)}
          title={card.name}
          className="tile-open block w-full truncate text-left text-[0.8125rem] font-semibold leading-5"
        >
          {card.name}
        </button>
        <div className="flex items-center justify-between gap-1 touch:flex-col touch:items-stretch touch:gap-0">
          <span className="truncate text-xs text-muted touch:hidden" title={`${card.set}, ${card.rarity}`}>
            {card.cardNumber} {card.rarity}
          </span>
          <PriceLink
            printing={card}
            link={getTcgplayerLink(card, card)}
            cardName={card.name}
            cardNumber={`${card.cardNumber} ${card.rarity}`}
          />
        </div>
      </div>
    </article>
  );
});
