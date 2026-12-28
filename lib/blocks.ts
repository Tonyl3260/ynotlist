/**
 * "Block" grouping for the Exclude Block 1 / Exclude Block 2 toggles.
 * Display-time only — never changes saved cards, owned counts, or what
 * scripts/fetch-cards.ts writes to data/cards.json. Matched by card-number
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

/**
 * Pseudo-group for protected cards: in the import's set picker when a block toggle hides their
 * real set, and in Remove sets when they're all that's left of it.
 */
export const PROTECTED_GROUP_CODE = "PROTECTED";
export const PROTECTED_GROUP_LABEL = "Manga rares from Block 1 and 2";

/** What "Only special sets" keeps when importing rares, by card number. */
export const SPECIAL_SETS = ["PRB02", "EB01", "EB02", "EB03", "EB05"];

/** The rarities Playset imports, in the order every page lists them. L is a leader. */
export const TRACKED_RARITIES = ["L", "C", "UC", "R", "SR", "SEC"] as const;
export type Rarity = (typeof TRACKED_RARITIES)[number];

/** TCGplayer's rarity for Treasure Rares. They're alt arts here, with their card's own rarity (scripts/fetch-cards.ts). */
export const TREASURE_RARITY = "TR";
export const PROMO_RARITY = "PR";
export const DON_RARITY = "DON!!";
/** The set of promotion cards: P-001 and the like, plus special and demo deck versions of cards from other sets. */
export const PROMO_SET = "PROMO";

/** Every rarity in data/cards.json. */
export const CARD_RARITIES: readonly string[] = [...TRACKED_RARITIES, PROMO_RARITY, DON_RARITY];

/** DON!! cards have no number of their own, so they get one from their TCGplayer product. */
export const donNumber = (productId: number): string => `DON-${productId}`;

export const isDonNumber = (cardNumber: string): boolean => setPrefixFromCardNumber(cardNumber) === "DON";

/** Promos (P-001) and DON!! cards, which aren't part of a set's playsets or Playset imports. */
export const isPromoOrDonNumber = (cardNumber: string): boolean =>
  isDonNumber(cardNumber) || setPrefixFromCardNumber(cardNumber) === "P";

/** True if a card belongs in data/cards.json: it has one of its rarities. */
export function isTrackedCard(card: { rarity: string }): boolean {
  return CARD_RARITIES.includes(card.rarity);
}

const block1Set = new Set(BLOCK_1_SETS.map(normalizeSetId));
const block2Set = new Set(BLOCK_2_SETS.map(normalizeSetId));

export function blockForSetCode(setCode: string): Block | null {
  const normalized = normalizeSetId(setCode);
  if (block1Set.has(normalized)) return "block1";
  if (block2Set.has(normalized)) return "block2";
  return null;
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

/*
 * The "Hide blocks" filter on Discover, Buylist and Collection. These follow the block icon printed on the
 * cards (en.onepiece-cardgame.com/cardlist) and Bandai's exceptions for
 * tournaments (en.onepiece-cardgame.com/rules/blockicon-card).
 */

export const HIDEABLE_BLOCKS = ["1", "2", "3", "4", "5"] as const;
export type HideableBlock = (typeof HIDEABLE_BLOCKS)[number];

const starterDecks = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => `ST${String(from + i).padStart(2, "0")}`);

/**
 * By the set in the card number. Any other set is Block 5: OP16 to OP18, EB05,
 * ST30 and up, and new ones. List Block 5's sets here once Block 6 begins.
 */
const SETS_BY_BLOCK: Record<Exclude<HideableBlock, "5">, string[]> = {
  "1": BLOCK_1_SETS,
  "2": BLOCK_2_SETS,
  "3": ["OP09", "OP10", "OP11", "OP12", "EB02", "PRB01", "PRB02", ...starterDecks(15, 28)],
  "4": ["OP13", "OP14", "OP15", "EB03", "EB04", "ST29"],
};
const blockBySet = new Map(
  Object.entries(SETS_BY_BLOCK).flatMap(([block, sets]) => sets.map((set) => [set, block as HideableBlock] as const))
);

/** The last promo (P-040) of each block. */
const LAST_PROMO: Record<HideableBlock, number> = { "1": 40, "2": 76, "3": 100, "4": 119, "5": Infinity };
/** Printed as Block 3, though their numbers fall among Block 2's. */
const BLOCK_3_PROMOS = new Set(["P-071", "P-072"]);

/** Block 1 cards reprinted in PRB02. They didn't rotate out: they count as Block 4, in every printing. */
export const REPRINTED_AS_BLOCK_4 = new Set([
  "OP01-039",
  "OP01-055",
  "OP02-005",
  "OP02-068",
  "OP03-008",
  "OP03-044",
  "OP03-048",
  "OP03-072",
  "OP03-097",
  "OP04-016",
  "OP04-077",
  "OP04-096",
  "ST01-011",
  "ST02-007",
  "ST06-008",
]);

/** Block X: cards with a manga rare never rotate out, in any printing. */
const NEVER_ROTATES = new Set([
  ...PROTECTED_CARD_NUMBERS,
  "EB02-061",
  "OP09-004",
  "OP09-051",
  "OP09-093",
  "OP09-118",
  "OP09-119",
  "OP10-119",
  "OP11-118",
  "OP12-118",
  "EB03-061",
  "EB04-044",
  "EB04-061",
  "OP13-118",
  "OP13-119",
  "OP13-120",
  "OP14-119",
  "OP15-118",
  "EB05-014",
  "OP16-063",
  "OP16-065",
  "OP16-073",
  "OP17-005",
  "OP17-022",
  "OP17-062",
  "OP17-112",
  "OP17-118",
  "OP18-031",
  "OP18-065",
]);

/** The block a card rotates out with, or null for one that can't be hidden: DON!! cards, Block X, and numbers of no set. */
export function rotationBlock(cardNumber: string): HideableBlock | null {
  if (NEVER_ROTATES.has(cardNumber)) return null;
  if (REPRINTED_AS_BLOCK_4.has(cardNumber)) return "4";
  const set = setPrefixFromCardNumber(cardNumber);
  if (set === "P") {
    if (BLOCK_3_PROMOS.has(cardNumber)) return "3";
    const number = Number(cardNumber.split("-")[1]);
    return HIDEABLE_BLOCKS.find((block) => number <= LAST_PROMO[block]) ?? null;
  }
  return blockBySet.get(set) ?? (/^(OP|EB|PRB|ST)\d/.test(set) ? "5" : null);
}
