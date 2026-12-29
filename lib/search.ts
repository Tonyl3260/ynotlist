/**
 * How search works on every page: each word typed has to be in
 * one of the card's fields, in any order, so "nami op06" finds Nami by
 * number or set. Dashes are optional: "op06101" and "op-06" work too.
 * Every card matches an empty search.
 */
export function cardSearch(query: string): (...fields: (string | null | undefined)[]) => boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return (...fields) => {
    if (words.length === 0) return true;
    const text = fields.filter(Boolean).join(" ").toLowerCase();
    const noDashes = text.replaceAll("-", "");
    return words.every((w) => text.includes(w) || noDashes.includes(w.replaceAll("-", "")));
  };
}

/** What a word like "sr" is checked against. A pasted card only has a name. */
interface SearchedCard {
  name?: string;
  rarity?: string;
  isLeader?: boolean;
}

const hasTag = (tag: RegExp) => (c: SearchedCard) =>
  (c.name?.match(/\([^()]*\)/g) ?? []).some((group) => tag.test(group));
const hasRarity = (rarity: string) => (c: SearchedCard) => c.rarity === rarity;
const isLeader = (c: SearchedCard) => c.rarity === "L" || !!c.isLeader;

/** Words that pick a rarity or version instead of being looked for in the text. No card's name has one as a whole word. */
const KINDS = new Map<string, (card: SearchedCard) => boolean>([
  ["leader", isLeader],
  ["leaders", isLeader],
  ["sec", hasRarity("SEC")],
  ["sr", hasRarity("SR")],
  ["rare", hasRarity("R")],
  ["uc", hasRarity("UC")],
  ["uncommon", hasRarity("UC")],
  ["common", hasRarity("C")],
  ["pr", hasRarity("PR")],
  ["sp", hasTag(/\bSP\b/)],
  ["tr", hasTag(/\bTR\b/)],
  ["manga", hasTag(/\bManga\b/i)],
  // Some sets call their alt arts "Parallel".
  ["alt", hasTag(/\b(?:Alternate\s*Art|Alt\s*Art|Parallel)\b/i)],
]);

/** Longer ways to write some of those words. In brackets they're left alone, so a pasted title still works. */
const PHRASES: [RegExp, string][] = [
  [/(?<!\S)secret rares?(?!\S)/g, "sec"],
  [/(?<!\S)super rares?(?!\S)/g, "sr"],
  [/(?<!\S)treasure rares?(?!\S)/g, "tr"],
  [/(?<!\S)(?:aa|alt(?:ernate|ernative)?(?:[ -]arts?)?)(?!\S)/g, "alt"],
];

/**
 * cardSearch for catalog cards, where a rarity or version can be typed too:
 * "luffy sr", "nami leader", "zoro sp", "ace alt". `asText` lists such words
 * to look for in the text as usual.
 */
export function catalogSearch(
  query: string,
  asText: string[] = []
): (card: SearchedCard, ...fields: (string | null | undefined)[]) => boolean {
  const words = PHRASES.reduce((text, [phrase, word]) => text.replace(phrase, word), query.toLowerCase()).split(/\s+/);
  const kinds: ((card: SearchedCard) => boolean)[] = [];
  const rest = words.filter((word) => {
    const kind = asText.includes(word) ? undefined : KINDS.get(word);
    if (kind) kinds.push(kind);
    return !kind;
  });
  const matches = cardSearch(rest.join(" "));
  return (card, ...fields) => kinds.every((isKind) => isKind(card)) && matches(...fields);
}
