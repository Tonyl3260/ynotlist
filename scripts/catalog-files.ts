/**
 * Splits the full catalog that scripts/fetch-cards.ts builds into the two
 * files the app uses:
 *
 * - data/cards.json: every card, without its rules text or TCGplayer link,
 *   because the app loads it on every visit. The link is built from the
 *   productId (lib/tcgplayer.ts). The two deck rules that come from the text
 *   are kept as small fields, so deck checks never wait for the text.
 * - data/card-text.json: the rules text, which the app loads only when it's
 *   shown (lib/card-text.ts).
 *
 * Usage, to split an existing data/cards.json that still has the text:
 *   npx tsx scripts/catalog-files.ts
 */

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { CardTexts, CatalogCard } from "../lib/types";

export const CARDS_PATH = "data/cards.json";
export const CARD_TEXT_PATH = "data/card-text.json";

/** A catalog card with everything fetch-cards knows about it. */
export type FullCatalogCard = CatalogCard & { cardText: string | null; tcgplayerUrl: string | null };

const ANY_NUMBER = /you may have any number of this card in your deck/i;
const DECK_RULE = /cannot include .*? in your deck/i;

export function splitCatalog(full: FullCatalogCard[]): { cards: CatalogCard[]; texts: CardTexts } {
  // Each number's most common text, so only versions that differ need their own entry.
  const counts = new Map<string, Map<string, number>>();
  for (const { cardNumber, cardText } of full) {
    if (!cardText) continue;
    const forNumber = counts.get(cardNumber) ?? new Map<string, number>();
    forNumber.set(cardText, (forNumber.get(cardText) ?? 0) + 1);
    counts.set(cardNumber, forNumber);
  }
  const byNumber: Record<string, string> = {};
  for (const [number, texts] of counts) {
    byNumber[number] = [...texts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  }
  const byProduct: Record<string, string> = {};
  // The link isn't kept: lib/tcgplayer.ts builds it from the productId.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const cards = full.map(({ cardText, tcgplayerUrl, ...card }): CatalogCard => {
    if (cardText && card.productId && cardText !== byNumber[card.cardNumber]) byProduct[card.productId] = cardText;
    const deckRule = cardText?.match(DECK_RULE)?.[0];
    return {
      ...card,
      ...(cardText && ANY_NUMBER.test(cardText) && { anyNumber: true }),
      ...(deckRule && { deckRule }),
    };
  });
  return { cards, texts: { byNumber, byProduct } };
}

export function writeCatalog(full: FullCatalogCard[]): CatalogCard[] {
  const { cards, texts } = splitCatalog(full);
  writeFileSync(CARDS_PATH, JSON.stringify(cards, null, 2));
  writeFileSync(CARD_TEXT_PATH, JSON.stringify(texts, null, 2));
  return cards;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const full = JSON.parse(readFileSync(CARDS_PATH, "utf8")) as FullCatalogCard[];
  if (!full.some((c) => "cardText" in c)) {
    throw new Error(`${CARDS_PATH} has no card text to split; run npm run fetch-cards instead`);
  }
  const cards = writeCatalog(full);
  console.log(`Wrote ${cards.length} cards to ${CARDS_PATH} and their text to ${CARD_TEXT_PATH}`);
}
