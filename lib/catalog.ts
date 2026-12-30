import cardsData from "@/data/cards.json";
import setReleases from "@/data/set-releases.json";
import {
  CARD_RARITIES,
  DON_RARITY,
  classifyCardNumberForBlocks,
  isDonNumber,
  isPromoOrDonNumber,
  isProtectedCardNumber,
  PROTECTED_GROUP_CODE,
  PROTECTED_GROUP_LABEL,
  PROMO_RARITY,
  PROMO_SET,
  rotationBlock,
  type BlockSettings,
  type HideableBlock,
} from "./blocks";
import { setPrefixFromCardNumber } from "./excluded-sets";
import {
  hasAltArtTag,
  hasChaseArtTag,
  isOwnSetRelease,
  pickBasePrinting,
  plainName,
  stripVersionTags,
  versionKey,
} from "./printings";
import { catalogSearch } from "./search";
import { countsTowardPlayset, remainingCopies, type Card, type CatalogCard } from "./types";

export const catalogCards = cardsData as CatalogCard[];

/** The unique ID of a printing: its TCGplayer productId (printingKey for a "no base version" sync row). */
export function catalogCardId(card: Pick<CatalogCard, "productId" | "printingKey">): string {
  return card.productId ? String(card.productId) : card.printingKey;
}

const catalogByNumber = new Map<string, CatalogCard[]>();
for (const c of catalogCards) {
  const group = catalogByNumber.get(c.cardNumber);
  if (group) group.push(c);
  else catalogByNumber.set(c.cardNumber, [c]);
}

const catalogByProductId = new Map(catalogCards.filter((c) => c.productId).map((c) => [c.productId, c]));
const catalogByPrintingKey = new Map(catalogCards.map((c) => [c.printingKey, c]));

function uniqueSorted(values: (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => !!v))].sort();
}

export const catalogSets = uniqueSorted(catalogCards.map((c) => c.set));
export const catalogRarities: string[] = CARD_RARITIES.filter((r) => catalogCards.some((c) => c.rarity === r));

/** A card's colors. Only leaders can have two, saved as "Black Yellow". */
export const colorsOf = (card: Pick<CatalogCard, "color"> | null): string[] => card?.color?.split(" ").filter(Boolean) ?? [];

/** The six single colors. A two-color leader is found under both of its colors. */
export const catalogColors = uniqueSorted(catalogCards.flatMap(colorsOf));

/**
 * Individual subtype tokens split out of the raw "A / B" subTypes string,
 * for filter options. Best-effort: a small number of real entries (e.g.
 * OP18-046) have multiple subtypes run together with no separator at all —
 * those show up as one odd combined token rather than being split
 * correctly, since there's no reliable way to un-mangle them. See
 * fetch-cards.ts for where this was first found.
 */
export function splitSubTypes(subTypes: string | null): string[] {
  if (!subTypes) return [];
  return subTypes
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);
}

export const catalogSubTypes = uniqueSorted(catalogCards.flatMap((c) => splitSubTypes(c.subTypes)));

/** Text made up of two or more of these names in a row, or null. Tries the names in order. */
function splitRunTogether(text: string, names: string[], isWhole = true): string[] | null {
  for (const name of names) {
    if (name === text) {
      if (isWhole) continue;
      return [name];
    }
    if (!text.startsWith(`${name} `)) continue;
    const rest = splitRunTogether(text.slice(name.length + 1), names, false);
    if (rest) return [name, ...rest];
  }
  return null;
}

// Longest first, so "New Giant Pirates" is tried before "Giant".
const LISTED = [...catalogSubTypes].sort((a, b) => b.length - a.length);
const TYPE_NAMES = LISTED.filter((name) => !splitRunTogether(name, LISTED));

/** Some cards' types come with nothing between them (splitSubTypes). These are the real ones, by that text. */
const RUN_TOGETHER = new Map(LISTED.map((text) => [text, splitRunTogether(text, TYPE_NAMES)]));

/** Each of a card's types by its exact name. */
export const typesOf = (subTypes: string | null): string[] => [
  ...new Set(splitSubTypes(subTypes).flatMap((t) => RUN_TOGETHER.get(t) ?? [t])),
];

/** Spelled "FILM" on some cards and "Film" on others. */
const typeKey = (type: string) => type.toLowerCase();

/** Every type to filter by, once each. Leaves out typos in the data, like "?" and "2000". */
export const catalogTypes: string[] = [
  ...new Map(
    TYPE_NAMES.filter((name) => /[a-z]/i.test(name) && !name.includes("\\")).map((name) => [typeKey(name), name])
  ).values(),
].sort((a, b) => a.localeCompare(b));

/** Whether a card has any of these types. */
export function hasAnyType(card: Pick<CatalogCard, "subTypes">, types: string[]): boolean {
  const wanted = types.map(typeKey);
  return typesOf(card.subTypes).some((t) => wanted.includes(typeKey(t)));
}

export interface CatalogFilters {
  /** Leaves out the cards of these blocks (rotationBlock). */
  hideBlocks?: HideableBlock[];
  /** Leaves out alt arts. */
  hideAlts?: boolean;
  /** Shows only alt arts. */
  hideBase?: boolean;
  /** Shows only alt arts and SRs, in any version. */
  altsAndSr?: boolean;
  query: string;
  /** Any of these rarities match. */
  rarity: string[];
  /** Any of these sets match. */
  set: string[];
  /** Any of these colors match. */
  color: string[];
  /** Any of these types match. */
  subTypes: string[];
  /** Only chase cards (isChaseCard). */
  chaseOnly?: boolean;
}

export const EMPTY_CATALOG_FILTERS: CatalogFilters = { query: "", rarity: [], set: [], color: [], subTypes: [] };

/** Every SEC and promo, plus any alt art of another rarity. Leaves out regular commons, uncommons, rares, SRs, leaders and DON!! cards. */
export function isChaseCard(card: Pick<CatalogCard, "name" | "rarity" | "set">): boolean {
  return (
    card.rarity === "SEC" ||
    card.rarity === PROMO_RARITY ||
    card.set === PROMO_SET ||
    hasChaseArtTag(card.name)
  );
}

/** Extra words the search finds a card by: its set written like TCGplayer's titles, so a pasted one works, and its kind. */
function searchWords(c: CatalogCard): string {
  const kind = c.rarity === DON_RARITY ? "dons!!" : c.rarity === PROMO_RARITY ? "promos" : "";
  return `${c.set}: ${c.setName} (${c.set}) ${kind}`;
}

export function filterCatalog(cards: CatalogCard[], filters: CatalogFilters): CatalogCard[] {
  const matches = catalogSearch(filters.query);
  return cards.filter((c) => {
    if (filters.hideBlocks?.length) {
      const block = rotationBlock(c.cardNumber);
      if (block && filters.hideBlocks.includes(block)) return false;
    }
    if (filters.hideAlts && c.isAltArt) return false;
    if (filters.hideBase && !c.isAltArt) return false;
    if (filters.altsAndSr && !c.isAltArt && c.rarity !== "SR") return false;
    if (filters.chaseOnly && !isChaseCard(c)) return false;
    if (filters.rarity.length > 0 && !filters.rarity.includes(c.rarity)) return false;
    if (filters.set.length > 0 && !filters.set.includes(c.set)) return false;
    if (filters.color.length > 0 && !colorsOf(c).some((col) => filters.color.includes(col))) return false;
    if (filters.subTypes.length > 0 && !hasAnyType(c, filters.subTypes)) return false;
    return matches(c, c.name, c.cardNumber, searchWords(c), c.subTypes);
  });
}

/** How many copies of a given card the Playables sync wants you to own. */
export const TARGET_OWNED_COPIES = 4;

export function isLeaderNumber(cardNumber: string | undefined): boolean {
  return !!cardNumber && !!catalogByNumber.get(cardNumber)?.some((c) => c.rarity === "L" || c.isLeader);
}

/** Copies that make a full set of a card: one of a leader or a DON!! design, and four of anything else. */
export function targetCopies(cardNumber: string | undefined): number {
  return isLeaderNumber(cardNumber) || (cardNumber && isDonNumber(cardNumber)) ? 1 : TARGET_OWNED_COPIES;
}

type SavedPrinting = Pick<Card, "productId" | "printingKey" | "cardImageId" | "imageUrl" | "name" | "cardNumber">;

/**
 * Matches a card saved without a productId, by card number, name and
 * version tags, plus the release set if its printingKey has one. Returns
 * null unless exactly one printing fits. Names are compared loosely because
 * older cards were saved with another source's spelling.
 *
 * A pasted card's name was typed by hand, so "Marco" could be a photo of
 * the Alternate Art: an untagged name only counts if the number has a
 * single printing, besides promos.
 */
function matchLegacyPrinting(card: SavedPrinting): CatalogCard | null {
  if (!card.name || !card.cardNumber) return null;
  const sameNumber = catalogByNumber.get(card.cardNumber) ?? [];
  const version = versionKey(card.name);
  const isPasted = !card.imageUrl && !card.cardImageId;
  if (isPasted && sameNumber.filter((c) => c.set !== PROMO_SET).length > 1 && version === "") return null;
  const savedSet = card.printingKey?.split("~~")[1];
  const matches = sameNumber.filter(
    (c) =>
      versionKey(c.name) === version &&
      plainName(c.name) === plainName(card.name!) &&
      (!savedSet || c.set === savedSet)
  );
  return matches.length === 1 ? matches[0] : null;
}

/**
 * Finds the exact catalog printing for a saved card — the single source
 * used for price, price date, and other printing-specific detail
 * (cost/power/etc). Never used for owned counts, which stay keyed by card
 * number across every printing (see computeOwnedByCardNumber).
 *
 * Uses the saved productId, then printingKey. Older cards fall back to an
 * unambiguous match (matchLegacyPrinting). Never falls back to "the" card
 * number's base printing: different printings can have very different prices.
 */
export function resolveCatalogCard(card: SavedPrinting): CatalogCard | null {
  let match = resolvedPrintings.get(card);
  if (match === undefined) {
    match = findPrinting(card);
    resolvedPrintings.set(card, match);
  }
  return match;
}

// Saved cards are replaced, never mutated, when they change, so a result
// stays right for as long as its card object exists.
const resolvedPrintings = new WeakMap<SavedPrinting, CatalogCard | null>();

function findPrinting(card: SavedPrinting): CatalogCard | null {
  if (card.productId) {
    const exact = catalogByProductId.get(card.productId);
    if (exact) return exact;
  }
  if (card.printingKey) {
    const exact = catalogByPrintingKey.get(card.printingKey);
    if (exact) return exact;
  }
  return matchLegacyPrinting(card);
}

/** True if two saved cards are the same version, so their copies can be counted together. */
export function isSameVersion(a: Card, b: Card): boolean {
  const printing = resolveCatalogCard(a);
  return printing === resolveCatalogCard(b) && (printing !== null || a.name === b.name);
}

/** True for alt art, SP and the like. A plain reprint isn't one. */
export function isAltVersion(card: SavedPrinting): boolean {
  return resolveCatalogCard(card)?.isAltArt ?? hasAltArtTag(card.name ?? "");
}

/** isChaseCard for a saved card. One with no catalog match goes by its name and number. */
export function isChaseVersion(card: SavedPrinting): boolean {
  const printing = resolveCatalogCard(card);
  if (printing) return isChaseCard(printing) || printing.isAltArt;
  return hasChaseArtTag(card.name ?? "") || !!card.cardNumber?.startsWith("P-");
}

/** hasBase is false when the number has no base printing — sync never adds those. */
export type CanonicalCard = CatalogCard & { hasBase: boolean };
export type PlayableCard = CanonicalCard & { owned: number; copiesWanted: number };

/** The base printing of a card number, or null if it has none. */
export function findBasePrinting(cardNumber: string | undefined): CatalogCard | null {
  return cardNumber ? pickBasePrinting(catalogByNumber.get(cardNumber) ?? []) : null;
}

/** Every printing of a card number (regular, alt arts, SPs, reprints): base first, then cheapest. */
export function getCardVersions(cardNumber: string | undefined): CatalogCard[] {
  if (!cardNumber) return [];
  const versions = [...(catalogByNumber.get(cardNumber) ?? [])];
  const base = pickBasePrinting(versions);
  const rank = (c: CatalogCard) => (c === base ? -1 : (c.marketPrice ?? Number.MAX_VALUE));
  return versions.sort((a, b) => rank(a) - rank(b));
}

/** True for a card number the catalog has. */
export function isCatalogNumber(cardNumber: string | undefined): boolean {
  return !!cardNumber && catalogByNumber.has(cardNumber);
}

/**
 * Cards worth tracking as playables (everything but promos and DON!!), one
 * per card number. Each is the number's base printing (pickBasePrinting). Numbers
 * without one are still returned, with hasBase false and no price or image,
 * so the sync preview can show them as "No base version".
 */
export function getCanonicalCards(): CanonicalCard[] {
  const playable = [...catalogByNumber].filter(([number]) => !isPromoOrDonNumber(number));
  return playable.map(([, printings]) => {
    const base = pickBasePrinting(printings);
    if (base) return { ...base, hasBase: true };
    const name = stripVersionTags(printings[0].name);
    return {
      ...printings[0],
      name,
      productId: null,
      marketPrice: null,
      lowPrice: null,
      imageUrl: "",
      hasBase: false,
    };
  });
}

/** Base printings that match the search (lib/search.ts). Empty for an empty search. */
export function searchBaseCards(query: string): CanonicalCard[] {
  if (!query.trim()) return [];
  const matches = catalogSearch(query);
  return getCanonicalCards().filter((c) => c.hasBase && matches(c, c.name, c.cardNumber, c.set));
}

/** Every version that matches the search, newest sets first. Finds the same cards as Discover. */
export const searchAllVersions = (query: string): CatalogCard[] =>
  filterCatalog(catalogCards, { ...EMPTY_CATALOG_FILTERS, query }).sort(
    (a, b) => compareBySetRecency(a, b) || a.cardNumber.localeCompare(b.cardNumber)
  );

export interface PrintingReview {
  /** Printing is already right; only its ID gets saved. */
  confirmed: { card: Card; to: CatalogCard }[];
  /** Couldn't be matched safely. The user picks from options (may be empty). */
  unclear: { card: Card; options: CatalogCard[] }[];
}

const isActivePlayable = (card: Pick<Card, "section" | "status">) =>
  card.section === "playables" && card.status === "active";

/**
 * Plans which saved cards get a printing ID, matched by name and set.
 * Writes nothing — the Review printings dialog applies it. Cards without a
 * number are skipped, and so are Playset cards that planBaseMerges moves
 * to the base printing anyway.
 */
export function planPrintingReview(userCards: Card[]): PrintingReview {
  const review: PrintingReview = { confirmed: [], unclear: [] };
  for (const card of userCards) {
    if (card.productId || !card.cardNumber) continue;
    const to = resolveCatalogCard(card);
    if (isActivePlayable(card)) {
      const base = findBasePrinting(card.cardNumber);
      if (base && to !== base) continue;
    }
    if (to) review.confirmed.push({ card, to });
    else review.unclear.push({ card, options: catalogByNumber.get(card.cardNumber) ?? [] });
  }
  return review;
}

export interface BaseMerge {
  /** The base printing, or the version the user chose instead. */
  base: CatalogCard;
  /** Every Playset entry for this number, including `keep`. */
  cards: Card[];
  /** The entry that becomes the base. Null if enough copies are already owned, so none is needed. */
  keep: Card | null;
  copiesWanted: number;
  copiesAcquired: number;
  notes: string;
}

export interface BaseMergePlan {
  merges: BaseMerge[];
  /** Entries whose number has no base printing. Left alone. */
  noBase: Card[];
}

/**
 * Plans how Playset gets down to one entry per card number, always
 * the base printing. Writes nothing — the user approves the list first. Only
 * looks at active Playset; numbers outside the catalog are skipped.
 *
 * A single entry keeps its counts. Duplicates each counted the same need, so
 * theirs is worked out again the way sync does it: the target minus every
 * copy owned. Copies recorded on the entries are added up, never dropped.
 */
export function planBaseMerges(userCards: Card[]): BaseMergePlan {
  const plan: BaseMergePlan = { merges: [], noBase: [] };
  const byNumber = new Map<string, Card[]>();
  for (const card of userCards) {
    if (!isActivePlayable(card) || !card.cardNumber || !catalogByNumber.has(card.cardNumber)) continue;
    byNumber.set(card.cardNumber, [...(byNumber.get(card.cardNumber) ?? []), card]);
  }

  const owned = computeOwnedByCardNumber(userCards);
  for (const [cardNumber, cards] of byNumber) {
    // A version the user picked in the popout is kept instead of the base.
    const chosen = cards.find((c) => c.chosenVersion && resolveCatalogCard(c));
    const base = chosen ? resolveCatalogCard(chosen) : findBasePrinting(cardNumber);
    if (!base) {
      plan.noBase.push(...cards);
      continue;
    }
    const alreadyBase = chosen ?? cards.find((c) => resolveCatalogCard(c) === base);
    if (cards.length === 1 && alreadyBase) continue;

    const copiesAcquired = cards.reduce((sum, c) => sum + c.copiesAcquired, 0);
    const needed =
      cards.length === 1
        ? remainingCopies(cards[0])
        : Math.max(0, targetCopies(cardNumber) - (owned.get(cardNumber) ?? 0));
    plan.merges.push({
      base,
      cards,
      keep: needed === 0 && copiesAcquired === 0 ? null : (alreadyBase ?? cards[0]),
      copiesWanted: copiesAcquired + needed,
      copiesAcquired,
      notes: [...new Set(cards.map((c) => c.notes?.trim()).filter(Boolean))].join("\n"),
    });
  }
  return plan;
}

/** Total acquired copies per card number, across every one of the user's cards (any section/status). */
export function computeOwnedByCardNumber(
  userCards: (Pick<Card, "cardNumber" | "copiesAcquired" | "excludeFromPlayset"> & { status?: Card["status"] })[]
): Map<string, number> {
  const owned = new Map<string, number>();
  for (const c of userCards) {
    // Copies on a list are wanted, not owned.
    if (!c.cardNumber || c.excludeFromPlayset || !countsTowardPlayset(c.status)) continue;
    owned.set(c.cardNumber, (owned.get(c.cardNumber) ?? 0) + c.copiesAcquired);
  }
  return owned;
}

export interface SetProgress {
  setCode: string;
  setName: string;
  /** Card numbers in the set that count toward playsets (everything but leaders). */
  cards: number;
  /** How many of those you own a full playset of. */
  playsets: number;
  /** Copies owned, up to a playset of each card. */
  copies: number;
}

/**
 * Playset progress for every set in the catalog, by the set in the card
 * number. Same order as the set pickers, with all starter decks as one "ST" entry.
 */
export function summarizeSetProgress(userCards: Card[]): SetProgress[] {
  const owned = computeOwnedByCardNumber(userCards);
  const bySet = new Map<string, SetProgress>();
  for (const [cardNumber, printings] of catalogByNumber) {
    if (isLeaderNumber(cardNumber) || isPromoOrDonNumber(cardNumber)) continue;
    const prefix = setPrefixFromCardNumber(cardNumber);
    const isStarter = prefix.startsWith("ST");
    const setCode = isStarter ? "ST" : prefix;
    let set = bySet.get(setCode);
    if (!set) bySet.set(setCode, (set = { setCode, setName: isStarter ? "Starter decks" : "", cards: 0, playsets: 0, copies: 0 }));
    // A reprint carries another set's name, so only take one released in this set.
    set.setName ||= printings.find(isOwnSetRelease)?.setName ?? "";
    const copies = Math.min(TARGET_OWNED_COPIES, owned.get(cardNumber) ?? 0);
    set.cards++;
    set.copies += copies;
    if (copies === TARGET_OWNED_COPIES) set.playsets++;
  }
  return [...bySet.values()].sort((a, b) => compareSetCodes(a.setCode, b.setCode));
}

/**
 * Canonical cards eligible to add to Playset: owned fewer
 * than targetCopies (including 0 owned), and not already tracked by
 * an existing active Playset entry (so re-running this is a
 * no-op for cards it already added, and it never duplicates or touches a
 * card you added by hand in any other section).
 */
export function getMissingPlayables(
  userCards: Pick<Card, "cardNumber" | "section" | "status" | "copiesAcquired" | "excludeFromPlayset">[]
): PlayableCard[] {
  const owned = computeOwnedByCardNumber(userCards);
  const alreadyInPlayables = new Set(
    userCards
      .filter((c) => c.status === "active" && c.section === "playables" && c.cardNumber)
      .map((c) => c.cardNumber!)
  );

  return getCanonicalCards()
    .filter((c) => !alreadyInPlayables.has(c.cardNumber))
    .map((c) => ({ ...c, owned: owned.get(c.cardNumber) ?? 0 }))
    .map((c) => ({ ...c, copiesWanted: targetCopies(c.cardNumber) - c.owned }))
    .filter((c) => c.copiesWanted > 0);
}

export interface MissingPlayablesSetSummary {
  setCode: string;
  setName: string;
  cardsMissing: number;
  copiesNeeded: number;
  estimatedCost: number;
  missingPriceCount: number;
}

/** When each set came out, by the code in card numbers: "EB01" -> "2024-05-03". Written by scripts/fetch-cards.ts. */
const RELEASED: Record<string, string | undefined> = setReleases;

/** When a printing came out, by its own set and not its number's: an SP of an OP07 card in OP09 has OP09's date. Empty for promos. */
export const releaseDateOf = (card: Pick<CatalogCard, "set">): string => {
  // A joint release like "OP15EB04" has one date for both.
  const code = card.set.match(/[A-Z]+\d{2}/)?.[0];
  return (code && RELEASED[code]) || "";
};

// Sets out on the same day (a booster and its starter decks) go OP, EB, PRB,
// then ST. Codes with no release (DON!!, promos) come after every set.
const SET_GROUP_ORDER = ["OP", "EB", "PRB", "ST"];

function setGroupRank(setCode: string): number {
  const rank = SET_GROUP_ORDER.findIndex((g) => setCode.startsWith(g));
  return rank === -1 ? SET_GROUP_ORDER.length : rank;
}

function setCodeNumber(setCode: string): number {
  const match = setCode.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Sets by release date, newest first, or oldest first with `oldest`: EB01
 * (May 2024) comes between OP07 and OP06, not after every OP set. Codes with
 * no release date go last either way.
 */
export function compareSetCodes(codeA: string, codeB: string, oldest = false): number {
  const [dateA, dateB] = [RELEASED[codeA], RELEASED[codeB]];
  if (dateA !== dateB) {
    if (!dateA) return 1;
    if (!dateB) return -1;
    return oldest ? dateA.localeCompare(dateB) : dateB.localeCompare(dateA);
  }
  const byNumber = setCodeNumber(codeB) - setCodeNumber(codeA);
  return setGroupRank(codeA) - setGroupRank(codeB) || (oldest ? -byNumber : byNumber);
}

/**
 * Newest set first, by when the set in the card's own number came out (not
 * when it was added to any list), the same order as the set pickers. Cards
 * with no cardNumber sort last.
 */
export function compareBySetRecency(a: Pick<Card, "cardNumber">, b: Pick<Card, "cardNumber">): number {
  if (!a.cardNumber && !b.cardNumber) return 0;
  if (!a.cardNumber) return 1;
  if (!b.cardNumber) return -1;
  return compareSetCodes(setPrefixFromCardNumber(a.cardNumber), setPrefixFromCardNumber(b.cardNumber));
}

/** Oldest set first: OP01 and the first starter decks. Cards with no number still last. */
export function compareBySetAge(a: Pick<Card, "cardNumber">, b: Pick<Card, "cardNumber">): number {
  if (!a.cardNumber || !b.cardNumber) return compareBySetRecency(a, b);
  return compareSetCodes(setPrefixFromCardNumber(a.cardNumber), setPrefixFromCardNumber(b.cardNumber), true);
}

/**
 * Groups missing playables by the set implied by the card's own number
 * (setPrefixFromCardNumber) — not its release set — so a card is counted
 * under exactly one set bucket even if its canonical printing happens to
 * come from a differently-set row. Newest release first (compareSetCodes),
 * with the PROTECTED_GROUP_CODE pseudo-group last.
 *
 * A block set to excludeBlock=true drops its cards from this summary
 * entirely, except protected numbers, which get pulled into the
 * PROTECTED_GROUP_CODE group instead of disappearing.
 */
export function summarizeMissingPlayablesBySets(
  missing: PlayableCard[],
  settings: BlockSettings
): MissingPlayablesSetSummary[] {
  const bySet = new Map<string, PlayableCard[]>();
  for (const c of missing) {
    const code = classifyCardNumberForBlocks(c.cardNumber, settings);
    if (code === null) continue;
    if (!bySet.has(code)) bySet.set(code, []);
    bySet.get(code)!.push(c);
  }
  return [...bySet.entries()]
    .map(([setCode, cards]) => {
      // Cards with no base version can't be added, so they don't count.
      const addable = cards.filter((c) => c.hasBase);
      // A base printing can come from another product, so prefer the name
      // of a card released in this set.
      const named = cards.find(isOwnSetRelease) ?? cards[0];
      return {
        setCode,
        setName: setCode === PROTECTED_GROUP_CODE ? PROTECTED_GROUP_LABEL : named.setName,
        cardsMissing: addable.length,
        copiesNeeded: addable.reduce((sum, c) => sum + c.copiesWanted, 0),
        estimatedCost: addable.reduce((sum, c) => sum + (c.marketPrice ?? 0) * c.copiesWanted, 0),
        missingPriceCount: addable.filter((c) => c.marketPrice === null).length,
      };
    })
    .sort((a, b) => {
      if (a.setCode === PROTECTED_GROUP_CODE) return 1;
      if (b.setCode === PROTECTED_GROUP_CODE) return -1;
      return compareSetCodes(a.setCode, b.setCode);
    });
}

/**
 * Missing playables belonging to one of the given group codes (real set
 * codes and/or the PROTECTED_GROUP_CODE sentinel), honoring the same
 * block-hiding/protected rules as summarizeMissingPlayablesBySets.
 */
export function filterMissingPlayablesBySets(
  missing: PlayableCard[],
  setCodes: Set<string>,
  settings: BlockSettings
): PlayableCard[] {
  return missing.filter((c) => {
    const code = classifyCardNumberForBlocks(c.cardNumber, settings);
    return code !== null && setCodes.has(code);
  });
}

export interface SetGroup {
  setCode: string;
  setName: string;
  cards: Card[];
  /** The same cards split by rarity, in CARD_RARITIES order, then any the catalog doesn't know ("Other"). */
  rarities: { rarity: string; cards: Card[] }[];
}

/**
 * Groups saved cards by the set in their card number, then by rarity (same
 * set order as summarizeMissingPlayablesBySets), for "Remove sets". All
 * starter decks are one "ST" group. Cards with no number are left out — they can be removed from their own tile.
 *
 * Block 1 and 2 sets with nothing but protected cards (the manga rares, which
 * don't rotate) share one group, last, instead of a nearly empty one each.
 * That goes by `allCards`, so filtering doesn't move a card to another group.
 */
export function groupCardsBySets(userCards: Card[], allCards = userCards): SetGroup[] {
  const codeOf = (cardNumber: string) => {
    const prefix = setPrefixFromCardNumber(cardNumber);
    return prefix.startsWith("ST") ? "ST" : prefix;
  };
  const hasOtherCards = new Set(
    allCards.flatMap((c) => (c.cardNumber && !isProtectedCardNumber(c.cardNumber) ? codeOf(c.cardNumber) : []))
  );
  const bySet = new Map<string, Card[]>();
  for (const c of userCards) {
    if (!c.cardNumber) continue;
    const setCode = codeOf(c.cardNumber);
    const code = isProtectedCardNumber(c.cardNumber) && !hasOtherCards.has(setCode) ? PROTECTED_GROUP_CODE : setCode;
    bySet.set(code, [...(bySet.get(code) ?? []), c]);
  }
  const rarityOf = (c: Card) =>
    (resolveCatalogCard(c) ?? findBasePrinting(c.cardNumber) ?? catalogByNumber.get(c.cardNumber!)?.[0])?.rarity ?? "Other";
  return [...bySet.entries()]
    .map(([setCode, cards]) => ({
      setCode,
      // A reprint carries another set's name, so prefer a card released in this set.
      setName:
        setCode === PROTECTED_GROUP_CODE
          ? PROTECTED_GROUP_LABEL
          : setCode === "ST"
            ? "Starter decks"
            : ((catalogCards.find((c) => setPrefixFromCardNumber(c.cardNumber) === setCode && isOwnSetRelease(c)) ??
                resolveCatalogCard(cards[0]))?.setName ?? setCode),
      cards,
      rarities: [...CARD_RARITIES, "Other"].map((rarity) => ({ rarity, cards: cards.filter((c) => rarityOf(c) === rarity) })).filter(
        (g) => g.cards.length > 0
      ),
    }))
    .sort(
      (a, b) =>
        Number(a.setCode === PROTECTED_GROUP_CODE) - Number(b.setCode === PROTECTED_GROUP_CODE) ||
        compareSetCodes(a.setCode, b.setCode)
    );
}
