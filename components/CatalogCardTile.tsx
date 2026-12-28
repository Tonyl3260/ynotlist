"use client";

import { memo, useState } from "react";
import { targetCopies } from "@/lib/catalog";
import { getEbayLink } from "@/lib/ebay";
import { getTcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import type { PriceChange } from "@/lib/use-price-changes";
import { CardArt } from "./CardArt";
import { versionLabel } from "./PlaysetMeter";
import { TileAddMenu, TileAmount, TileInfo, TileMeter, TilePrice } from "./TileInfo";
import { Icon } from "./ui/icons";
import type { MenuItem } from "./ui/Menu";

interface CatalogCardTileProps {
  card: CatalogCard;
  /** Copies owned of exactly this version. */
  owned: number;
  /** This exact version is already on the wishlist. */
  wishlisted: boolean;
  change: PriceChange | null;
  /** Adds owned copies to Collection. */
  onAddOwned: (card: CatalogCard, copies: number) => void;
  /** Wants more copies on the Wishlist. */
  onAddWanted: (card: CatalogCard, copies: number) => void;
  onWish: (card: CatalogCard, copies: number) => void;
  onUnwish: (card: CatalogCard) => void;
  onOpen: (card: CatalogCard) => void;
}

/** A card on Discover. The heart puts it on the Wishlist or takes it off, and + adds copies to Collection or the Wishlist. */
export const CatalogCardTile = memo(function CatalogCardTile({
  card,
  owned,
  wishlisted,
  change,
  onAddOwned,
  onAddWanted,
  onWish,
  onUnwish,
  onOpen,
}: CatalogCardTileProps) {
  const [amount, setAmount] = useState(1);
  const target = targetCopies(card.cardNumber);
  const wishLabel = wishlisted ? "Remove from Wishlist" : "Add to Wishlist";

  /** Uses the number beside the +, then puts it back to 1. */
  const add = (to: (card: CatalogCard, copies: number) => void) => () => {
    to(card, amount);
    setAmount(1);
  };
  const addChoices: MenuItem[] = [
    { label: `Add ${amount} to Collection`, icon: "completed", onSelect: add(onAddOwned) },
    { label: `Add ${amount} to Buylist`, icon: "wishlist", onSelect: add(onAddWanted) },
  ];

  return (
    <article className="tile" data-number={card.cardNumber}>
      <div className="relative">
        <CardArt src={card.imageUrl} />
        <button
          type="button"
          onClick={wishlisted ? () => onUnwish(card) : add(onWish)}
          aria-label={`${wishLabel}: ${card.name}`}
          title={wishLabel}
          // The ::after makes the tap area 44px.
          className={`press absolute right-1 top-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-line bg-surface hover:bg-hover touch:after:absolute touch:after:-inset-1.5 ${
            wishlisted ? "text-link" : "text-text"
          }`}
        >
          <Icon name="heart" className="h-4 w-4" filled={wishlisted} />
        </button>
      </div>
      <TileMeter owned={owned} total={target} label={versionLabel(owned, target)} />
      <TileInfo name={card.name} number={card.cardNumber} printing={card} onOpen={() => onOpen(card)} />
      <TilePrice price={card.marketPrice} change={change} link={getTcgplayerLink(card, card)} ebay={getEbayLink(card)} name={card.name}>
        <TileAmount value={amount} onChange={setAmount}>
          <TileAddMenu label={`Add ${card.name}`} items={addChoices} />
        </TileAmount>
      </TilePrice>
    </article>
  );
});
