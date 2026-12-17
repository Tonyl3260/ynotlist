/**
 * "Block" grouping for the Exclude Block 1 / Exclude Block 2 toggles.
 * Display-time only — never changes saved cards, owned counts, or what
 * scripts/fetch-cards.ts writes to data/cards.json (ST15-20 are the only
 * permanently-excluded range, handled separately via
 * isAlwaysExcludedCardNumber, not togglable). Matched by card-number
 * prefix (not release set) so reprints are caught consistently, same
 * convention as lib/excluded-sets.ts.
 */
import { normalizeSetId, setPrefixFromCardNumber } from "./excluded-sets";

export type Block = "block1" | "block2";

export interface BlockSettings {
  excludeBlock1: boolean;
  excludeBlock2: boolean;
}

/** Older sets are shown until the user hides them. */
export const DEFAULT_BLOCK_SETTINGS: BlockSettings = { excludeBlock1: false, excludeBlock2: false };

export const BLOCK_1_SETS = [
  "OP01",
  "OP02",
  "OP03",
  "OP04",
  ...Array.from({ length: 9 }, (_, i) => `ST${String(i + 1).padStart(2, "0")}`), // ST01-ST09
];

export const BLOCK_2_SETS = [
  "OP05",
  "OP06",
  "OP07",
  "OP08",
  "EB01",
  ...Array.from({ length: 5 }, (_, i) => `ST${String(i + 10).padStart(2, "0")}`), // ST10-ST14
];

/** The two lists above, as shown to the user. */
export const BLOCK_1_TEXT = "OP01–OP04, ST01–ST09";
export const BLOCK_2_TEXT = "OP05–OP08, EB01, ST10–ST14";

/** Permanently excluded at catalog-generation time — not part of either block, not togglable. */
export const ALWAYS_EXCLUDED_SETS = Array.from({ length: 6 }, (_, i) => `ST${String(i + 15).padStart(2, "0")}`); // ST15-ST20

/** Never hidden by either block toggle, in any printing (including alt art). */
export const PROTECTED_CARD_NUMBERS = new Set([
  "OP01-016",
  "OP01-120",
  "OP02-013",
  "OP03-122",
  "OP04-083",
  "EB01-006",
  "OP05-069",
  "OP05-074",
  "OP05-119",
  "OP06-118",
  "OP06-119",
  "OP07-051",
  "OP08-118",
]);

/** Pseudo-group used in the sync set picker for protected cards whose real set is hidden by a block toggle. */
export const PROTECTED_GROUP_CODE = "PROTECTED";
export const PROTECTED_GROUP_LABEL = "Protected older cards";

/** What "Only special sets" keeps when importing rares, by card number. */
export const SPECIAL_SETS = ["PRB02", "EB01", "EB02", "EB03", "EB05"];

/** The rarities Missing Playables imports, in the order every page lists them. L is a leader. */
export const TRACKED_RARITIES = ["L", "C", "UC", "R", "SR", "SEC"] as const;
export type Rarity = (typeof TRACKED_RARITIES)[number];

/** TCGplayer's rarity for Treasure Rares. They're alt arts here, with their card's own rarity (scripts/fetch-cards.ts). */
export const TREASURE_RARITY = "TR";
export const PROMO_RARITY = "PR";
export const DON_RARITY = "DON!!";
/** The set of TCGplayer's promotion cards: P-001 and the like, plus special versions of cards from other sets. */
export const PROMO_SET = "PROMO";

/** Every rarity in data/cards.json. */
export const CARD_RARITIES: readonly string[] = [...TRACKED_RARITIES, PROMO_RARITY, DON_RARITY];

/** DON!! cards have no number of their own, so they get one from their TCGplayer product. */
export const donNumber = (productId: number): string => `DON-${productId}`;

export const isDonNumber = (cardNumber: string): boolean => setPrefixFromCardNumber(cardNumber) === "DON";

/** Promos (P-001) and DON!! cards, which aren't part of a set's playsets or Missing Playables imports. */
export const isPromoOrDonNumber = (cardNumber: string): boolean =>
  isDonNumber(cardNumber) || setPrefixFromCardNumber(cardNumber) === "P";

/** True if a card belongs in data/cards.json: one of its rarities, and not ST15-20. */
export function isTrackedCard(card: { cardNumber: string; rarity: string }): boolean {
  return CARD_RARITIES.includes(card.rarity) && !isAlwaysExcludedCardNumber(card.cardNumber);
}

const block1Set = new Set(BLOCK_1_SETS.map(normalizeSetId));
const block2Set = new Set(BLOCK_2_SETS.map(normalizeSetId));
const alwaysExcludedSet = new Set(ALWAYS_EXCLUDED_SETS.map(normalizeSetId));

export function blockForSetCode(setCode: string): Block | null {
  const normalized = normalizeSetId(setCode);
  if (block1Set.has(normalized)) return "block1";
  if (block2Set.has(normalized)) return "block2";
  return null;
}

/** True if this card number's set prefix is ST15-20 — always excluded, regardless of block settings. */
export function isAlwaysExcludedCardNumber(cardNumber: string): boolean {
  return alwaysExcludedSet.has(setPrefixFromCardNumber(cardNumber));
}

export function isProtectedCardNumber(cardNumber: string): boolean {
  return PROTECTED_CARD_NUMBERS.has(cardNumber);
}

/**
 * Classifies a card number for block-aware display: the set code to group
 * or show it under, the special protected-group code (its block is
 * hidden, but it's on the never-exclude list), or null if it should be
 * hidden entirely. Purely a display-time filter over catalog data.
 */
export function classifyCardNumberForBlocks(cardNumber: string, settings: BlockSettings): string | null {
  const setCode = setPrefixFromCardNumber(cardNumber);
  const block = blockForSetCode(setCode);
  const blockHidden =
    (block === "block1" && settings.excludeBlock1) || (block === "block2" && settings.excludeBlock2);
  if (!blockHidden) return setCode;
  return isProtectedCardNumber(cardNumber) ? PROTECTED_GROUP_CODE : null;
}
