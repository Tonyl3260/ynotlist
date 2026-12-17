"use client";

import { memo } from "react";
import { targetCopies } from "@/lib/catalog";
import { getTcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import type { PriceChange } from "@/lib/use-price-changes";
import { CardArt } from "./CardArt";
import { versionLabel } from "./PlaysetMeter";
import { TileButton, TileInfo, TileMeter, TilePrice } from "./TileInfo";

interface CatalogCardTileProps {
  card: CatalogCard;
  /** Copies owned of exactly this version. */
  owned: number;
  /** This exact version is already on the wishlist. */
  wishlisted: boolean;
  change: PriceChange | null;
  onAdd: (card: CatalogCard, copies: number) => void;
  onRemove: (card: CatalogCard) => void;
  onOpen: (card: CatalogCard) => void;
}

/** A card on Discover. The round button puts it on the Wishlist, or takes it off. */
export const CatalogCardTile = memo(function CatalogCardTile({
  card,
  owned,
  wishlisted,
  change,
  onAdd,
  onRemove,
  onOpen,
}: CatalogCardTileProps) {
  const target = targetCopies(card.cardNumber);
  const label = wishlisted ? "Remove from Wishlist" : "Add to Wishlist";
  return (
    <article className="tile" data-number={card.cardNumber}>
      <CardArt src={card.imageUrl} />
      <TileMeter owned={owned} total={target} label={versionLabel(owned, target)} />
      <TileInfo name={card.name} number={card.cardNumber} printing={card} onOpen={() => onOpen(card)} />
      <TilePrice price={card.marketPrice} change={change} link={getTcgplayerLink(card, card)} name={card.name}>
        <TileButton
          label={`${label}: ${card.name}`}
          title={label}
          icon={wishlisted ? "check" : "plus"}
          isOn={wishlisted}
          onClick={() => (wishlisted ? onRemove(card) : onAdd(card, 1))}
        />
      </TilePrice>
    </article>
  );
});
