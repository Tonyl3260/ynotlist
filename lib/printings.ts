/**
 * Printing identity, version tags and base selection. Shared by the app and
 * scripts/fetch-cards.ts, so it must not import data/cards.json.
 */
import { setPrefixFromCardNumber } from "./excluded-sets";

/**
 * The identity of a single printing: card number + release set + display
 * name, e.g. "OP13-120~~OP13~~Sabo (120)". Stored as a saved card's
 * printingKey. normalizedSetId is the release set
 * after normalizeSetId (so "OP-18" and "OP18" give the same key).
 */
export function buildPrintingKey(cardSetId: string, normalizedSetId: string, cardName: string): string {
  return `${cardSetId}~~${normalizedSetId}~~${cardName}`;
}

/**
 * Tags that mark a special printing. The list comes from the SR/SEC names
 * in the real data — "Kentaro Yabuki" is a guest-artist variant of Nami
 * (EB05-055), "TR" is Treasure Rare. Matched as whole words inside a
 * parenthetical group, so a disambiguator like "(004)" or "(OP15-118)" and
 * a character name like "(Bentham)" never match.
 */
const ART_TAGS =
  "SP|TR|Alternate\\s*Art|Alt\\s*Art|Full\\s*Art|Manga|Wanted\\s*Poster|Parallel|Gold|Silver|Stamped|Signature|Kentaro\\s*Yabuki";
const REPRINT_TAGS = "Reprint|Dash\\s*Pack|Pirate\\s*Foil";

const ART_TAG_PATTERN = new RegExp(`\\([^()]*\\b(?:${ART_TAGS})\\b[^()]*\\)`, "i");
const VERSION_TAG_SOURCE = `\\([^()]*\\b(?:${ART_TAGS}|${REPRINT_TAGS})\\b[^()]*\\)`;
const VERSION_TAG_PATTERN = new RegExp(VERSION_TAG_SOURCE, "i");

/** True if the name carries any version tag, so it isn't a base printing. */
export function hasVersionTag(cardName: string): boolean {
  return VERSION_TAG_PATTERN.test(cardName);
}

/** Like hasVersionTag, but false for plain reprints, which use the normal art. */
export function hasAltArtTag(cardName: string): boolean {
  return ART_TAG_PATTERN.test(cardName);
}

/**
 * Tags whose cards have their own art but that the rest of the app counts as
 * regular printings. "Dash Pack" isn't here: most of those reuse the normal art.
 */
const EXTRA_CHASE_ART_PATTERN = /\([^()]*\b(?:Heroine\s*Leader|Pandaman\s*Art|Regionals)\b[^()]*\)/i;

/** Like hasAltArtTag, plus the versions above. Used by Discover's "Chase cards". */
export function hasChaseArtTag(cardName: string): boolean {
  return hasAltArtTag(cardName) || EXTRA_CHASE_ART_PATTERN.test(cardName);
}

/** The kinds of special version to filter by. */
export type ArtVersion = "AA" | "SP" | "Manga";

/**
 * Which kind a special version is, by its name. One with several tags goes by
 * the rarest, so "(Alternate Art) (Manga)" is Manga. AA is every other one:
 * parallels, full arts, Treasure Rares and the like.
 */
export function artVersion(cardName: string): ArtVersion {
  if (/\([^()]*\bManga\b[^()]*\)/i.test(cardName)) return "Manga";
  return /\([^()]*\bSP\b[^()]*\)/.test(cardName) ? "SP" : "AA";
}

/**
 * An alt art or SP, and nothing rarer: no mangas or Super Alternate Arts.
 * Some boosters call their alt arts "Parallel". In starter decks that's the
 * regular picture in foil or black and white, so those don't count.
 */
export function isPlainAltArt({ name, set }: { name: string; set: string }): boolean {
  if (/\([^()]*\b(?:Manga|Super[ -](?:Leader[ -])?Alt(?:ernate)?)\b[^()]*\)/i.test(name)) return false;
  if (/\([^()]*\bParallel\b[^()]*\)/i.test(name) && !set.startsWith("ST")) return true;
  return /\([^()]*\bSP\b[^()]*\)/.test(name) || /\([^()]*\b(?:Alternate\s*Art|Alt\s*Art)\b[^()]*\)/i.test(name);
}

/** "Sabo (120) (SP)" -> "Sabo (120)". */
export function stripVersionTags(cardName: string): string {
  return cardName.replace(new RegExp(VERSION_TAG_SOURCE, "gi"), "").replace(/\s+/g, " ").trim();
}

/**
 * The parenthetical tags in a card name, without the ones that only repeat
 * its number or set: "(004)", "(OP15-118)", "(OP08)".
 */
export function versionTags(cardName: string): string[] {
  return [...cardName.matchAll(/\(([^()]*)\)/g)]
    .map((m) => m[1].trim())
    .filter((tag) => tag && !/^(\d+|[A-Z]+\d*-\d+|[A-Z]+\d{2})$/i.test(tag));
}

/**
 * Comparable form of a name's version, e.g. "gold+sp"; "" is the regular
 * card. Unknown tags count too, so a variant not seen before ends up
 * unmatched instead of being taken for the regular card.
 */
export function versionKey(cardName: string): string {
  return versionTags(cardName)
    .map((tag) => tag.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())
    .sort()
    .join("+");
}

/**
 * A card name without its tags or repeated number, for comparing names from
 * different sources: "Sabo - PRB02-014 (Alternate Art)" -> "sabo".
 */
export function plainName(cardName: string): string {
  return cardName
    .replace(/\([^()]*\)/g, "")
    .replace(/ - [A-Z]+\d*-\d+/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

/** True if a printing came out in the set its card number belongs to ("OP15EB04" counts as both). */
export function isOwnSetRelease(card: { cardNumber: string; set: string }): boolean {
  const releaseSets: string[] = card.set.match(/[A-Z]+\d+/g) ?? [];
  return releaseSets.includes(setPrefixFromCardNumber(card.cardNumber));
}

/**
 * The base printing among printings of one card number: released in the
 * number's own set, with no version tag. Null unless exactly one fits —
 * another version is never used in its place.
 */
export function pickBasePrinting<T extends { cardNumber: string; set: string; name: string }>(
  printings: T[]
): T | null {
  const bases = printings.filter((c) => isOwnSetRelease(c) && !hasVersionTag(c.name));
  return bases.length === 1 ? bases[0] : null;
}
