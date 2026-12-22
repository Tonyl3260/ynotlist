import type { CatalogCard } from "./types";

/** data/card-play.json, built by scripts/card-play.ts. */
interface CardPlay {
  /** Card number -> C (Character), E (Event), S (Stage) or L (Leader). */
  types: Record<string, string>;
  /** Leader card number -> its Life. */
  life: Record<string, number>;
  /** Card number -> its types, for the cards whose subTypes don't split cleanly on " / ". */
  subtypes: Record<string, string[]>;
  /** Cards whose [Trigger] is "Activate this card's [Main] effect." */
  triggerMain: string[];
}

export type PlayKind = "character" | "event" | "stage";

let request: Promise<CardPlay> | null = null;

/** Loaded the first time the solo game opens, so the rest of the app never downloads it. */
export function loadCardPlay(): Promise<CardPlay> {
  if (!request) {
    const loading = import("@/data/card-play.json").then((m) => m.default as CardPlay);
    loading.catch(() => {
      if (request === loading) request = null;
    });
    request = loading;
  }
  return request;
}

/** Where a card goes when it's played. A card the data doesn't know is a Character if it has power. */
export function playKindOf(play: CardPlay, card: CatalogCard): PlayKind {
  const type = play.types[card.cardNumber];
  if (type === "E") return "event";
  if (type === "S") return "stage";
  if (type === "C") return "character";
  return card.power ? "character" : "event";
}

/** A leader's Life, or null when the data doesn't have it. */
export const lifeOf = (play: CardPlay, leaderNumber: string): number | null => play.life[leaderNumber] ?? null;

/** A card's types, exactly as the card data names them: "Former Baroque Works", "Cross Guild". */
export const typesOf = (play: CardPlay, card: CatalogCard): string[] =>
  play.subtypes[card.cardNumber] ??
  (card.subTypes ?? "")
    .split(" / ")
    .map((s) => s.trim())
    .filter(Boolean);

export type { CardPlay };
