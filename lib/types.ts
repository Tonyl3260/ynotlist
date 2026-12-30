import type { Timestamp } from "firebase/firestore";

// "rebuy_dip" is kept here (but dropped from SECTIONS below) only so old
// stored cards still type-check — it's no longer selectable anywhere in
// the UI. See CollectionPage's legacy-section notice.
export type Section = "aa_wishlist" | "playables" | "rebuy_dip";
/** On a list, in Collection, taken out of Collection to sell, or bought and on its way. */
export type CardStatus = "active" | "completed" | "selling" | "incoming";
/** The statuses of copies you have or have bought. */
export type OwnedStatus = Exclude<CardStatus, "active">;
/** Copies in Collection, Incoming or Sell are owned, so they fill a playset until they're gone. */
export const countsTowardPlayset = (status: CardStatus | undefined) =>
  status === "completed" || status === "incoming" || status === "selling";

// Labels are UI-only; stored section values are unchanged ("aa_wishlist"
// still means Wishlist, "playables" still means Playset).
export const SECTIONS: { id: Section; label: string }[] = [
  { id: "aa_wishlist", label: "Wishlist" },
  { id: "playables", label: "Playset" },
];

export type Condition = "NM" | "LP" | "MP" | "HP" | "DMG";

export interface HoldingDetails {
  /** Per copy, in dollars. Absent if not entered; 0 means it was free. */
  pricePaid?: number;
  condition?: Condition;
  /** YYYY-MM-DD */
  addedOn: string;
  notes?: string;
}

/** Some of a Collection card's copies, with their own details. */
export interface Lot extends HoldingDetails {
  id: string;
  quantity: number;
}

export interface Card {
  id: string;
  section: Section;
  status: CardStatus;

  // A card's image is EITHER an embedded, compressed copy (older cards added
  // from a picture, which the app no longer does) OR a catalog image URL.
  // Exactly one of these pairs is set. See cardImageSrc().
  imageBase64?: string;
  imageMimeType?: "image/webp" | "image/jpeg";
  imageUrl?: string;

  name?: string;
  cardNumber?: string;
  notes?: string;

  /** TCGplayer product id of this exact printing — the card's printing ID
   * whenever its catalog entry is matched. Owned counts stay keyed by
   * cardNumber regardless; this only affects price, link and details. */
  productId?: number;

  /** Identifies the printing when it has no productId (buildPrintingKey in
   * lib/printings.ts). Absent on hand-pasted and older cards until they go
   * through "Review printings". */
  printingKey?: string;

  /** Legacy: the API's card_image_id, which different printings can share.
   * Never written anymore. */
  cardImageId?: string;

  copiesWanted: number;
  copiesAcquired: number;

  /** On a Collection alt art or SP: its copies don't count toward the playset. */
  excludeFromPlayset?: boolean;
  /** On a Collection card: details entered in the Portfolio. Can cover fewer
   * copies than copiesAcquired, which stays the real count (see lib/lots.ts). */
  lots?: Lot[];
  /** On a Playset card: the user picked this version over the base one. */
  chosenVersion?: boolean;

  // Legacy Rebuy on Dip fields — read-only now, no UI writes them anymore.
  soldPrice?: number;
  soldDate?: string;

  /** Set only when this card was added by the Playables sync, never for
   * hand-added cards — lets the sync's cleanup step find (and only ever
   * offer to remove) cards it added itself. */
  source?: "sync";

  /** Wishlist only: its place in the user's own drag order. Absent until they rearrange it. */
  position?: number;

  createdAt: Timestamp;
  updatedAt: Timestamp;
  completedAt?: Timestamp;
}

/** Input shape for creating a card, before server-managed fields are added. */
export interface NewCardInput {
  section: Section;
  imageBase64?: string;
  imageMimeType?: "image/webp" | "image/jpeg";
  imageUrl?: string;
  copiesWanted: number;
  name?: string;
  cardNumber?: string;
  productId?: number;
  printingKey?: string;
  notes?: string;
  source?: "sync";
  /** Create directly as completed/owned (copiesAcquired = copiesWanted), e.g. "Add to Collection" from Browse Catalog. */
  addAsCompleted?: boolean;
}

/** The src to render for a card's image, whichever representation it has. */
export function cardImageSrc(card: Pick<Card, "imageBase64" | "imageMimeType" | "imageUrl">): string {
  if (card.imageUrl) return card.imageUrl;
  return `data:${card.imageMimeType};base64,${card.imageBase64}`;
}

/** Remaining copies still needed. Always derived, never stored. */
export function remainingCopies(card: Pick<Card, "copiesWanted" | "copiesAcquired">): number {
  return Math.max(0, card.copiesWanted - card.copiesAcquired);
}

/**
 * A row from data/cards.json, produced by scripts/fetch-cards.ts: one
 * TCGplayer product, plus the details shared by its card number (color to
 * subTypes), which are null if optcgapi doesn't have them. Its rules text is
 * in data/card-text.json instead (lib/card-text.ts), so the app loads it only
 * when it's shown.
 */
export interface CatalogCard {
  cardNumber: string;
  name: string;
  set: string;
  setName: string;
  rarity: string;
  color: string | null;
  cost: string | null;
  power: string | null;
  counter: number | null;
  attribute: string | null;
  /** Raw "A / B" string from the API, not split — see fetch-cards.ts for why. */
  subTypes: string | null;
  /** TCGplayer product for this exact printing. Null only on a "no base version" sync row. */
  productId: number | null;
  marketPrice: number | null;
  /** TCGplayer's lowest listing. */
  lowPrice: number | null;
  /** YYYY-MM-DD */
  priceDate: string;
  imageUrl: string;
  /** Unique per printing — see buildPrintingKey. */
  printingKey: string;
  isAltArt: boolean;
  /** Set on promo leaders, whose rarity is PR instead of L. */
  isLeader?: boolean;
  /** Set on the few cards whose text lets a deck have any number of them. */
  anyNumber?: boolean;
  /** On a leader whose text limits which cards its deck can have: that part of the text. */
  deckRule?: string;
}

/**
 * data/card-text.json: rules text by card number, plus by productId for the
 * few versions whose text differs from their number's.
 */
export interface CardTexts {
  byNumber: Record<string, string>;
  byProduct: Record<string, string>;
}

/** A card the catalog leaves out (a rarity it doesn't track), from data/extra-cards.json. Only the Portfolio uses these. */
export type ExtraCard = Pick<CatalogCard, "cardNumber" | "name" | "set" | "rarity" | "imageUrl"> & { productId: number };
