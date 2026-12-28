import { cardSearch } from "./search";

/** Sealed products share one price file under this name (scripts/update-prices.ts). No card set is called that. */
export const SEALED_SET = "SEALED";

/** In the order they're listed. `one` names a single product. */
export const SEALED_KINDS = [
  { id: "box", label: "Booster boxes", one: "Booster box" },
  { id: "pack", label: "Booster packs", one: "Booster pack" },
  { id: "double", label: "Double packs", one: "Double pack" },
  { id: "illustration", label: "Illustration boxes", one: "Illustration box" },
  { id: "deck", label: "Starter decks", one: "Starter deck" },
  { id: "gift", label: "Gift sets & tins", one: "Gift set" },
  { id: "promo", label: "Promo packs", one: "Promo pack" },
  { id: "case", label: "Cases & displays", one: "Case" },
] as const;

export type SealedKind = (typeof SEALED_KINDS)[number]["id"];

/** A row of data/sealed.json, written by scripts/sealed-products.ts. */
export interface SealedProduct {
  productId: number;
  name: string;
  kind: SealedKind;
  /** "OP13", or null for products that don't belong to a booster or starter deck. */
  set: string | null;
  setName: string | null;
  /** YYYY-MM-DD, or null if TCGplayer doesn't say. */
  releasedOn: string | null;
  /** The release date, or a guess at it that's only good for sorting. */
  sortDate: string;
  /** Null while TCGplayer has no picture. */
  imageUrl: string | null;
  marketPrice: number | null;
  /** TCGplayer's lowest listing. */
  lowPrice: number | null;
  /** YYYY-MM-DD */
  priceDate: string;
}

/** The first one that fits is used. A case of boxes is a case, and a deck's bonus pack is a promo pack. */
const KIND_PATTERNS: [RegExp, SealedKind][] = [
  [/\b(Case|Display)\b/, "case"],
  [/\bIllustration Box\b/, "illustration"],
  [/\bDouble Pack Set\b/, "double"],
  [/\bTin Pack\b/, "gift"],
  [/\b(Bonus|Dash|Promo|Promotion|Revision|DON!! Card|Participation|Winner|Event|Judge|Tournament|Welcome) Pack\b/, "promo"],
  [/\b(Starter Decks?|Ultra Deck|Deck Set)\b/, "deck"],
  [/\bBooster Box\b|^Extra Booster\b.*\bBox\b/, "box"],
  [/\bBooster Pack\b|^Extra Booster\b.*\bPack\b/, "pack"],
  [/\b(Collection|Anniversary Set|Special Set|Special DON!! Set|Treasure Booster Set|Binder)\b/, "gift"],
  [/\bPack\b|\bKit\b/, "promo"],
];

/** Null for a name that fits none of them. */
export const sealedKind = (name: string): SealedKind | null =>
  KIND_PATTERNS.find(([pattern]) => pattern.test(name))?.[1] ?? null;

const kindLabel = ({ kind, name }: Pick<SealedProduct, "kind" | "name">): string =>
  kind === "case" && !/\bCase\b/.test(name) ? "Display" : SEALED_KINDS.find((k) => k.id === kind)!.one;

/** "Booster box · OP13" */
export const sealedDetails = (p: SealedProduct): string => [kindLabel(p), p.set].filter(Boolean).join(" · ");

export type SealedSort = "newest" | "oldest" | "price-desc" | "price-asc" | "change-desc" | "change-asc" | "name-asc";

export const SEALED_SORTS: { value: SealedSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "price-desc", label: "Price (high to low)" },
  { value: "price-asc", label: "Price (low to high)" },
  { value: "change-desc", label: "Price change: rising" },
  { value: "change-asc", label: "Price change: dropping" },
  { value: "name-asc", label: "Name (A–Z)" },
];

const KIND_ORDER = new Map<SealedKind, number>(SEALED_KINDS.map((k, i) => [k.id, i]));

/** Products of the picked kinds (all with none picked) that match the search. */
export function filterSealed(products: SealedProduct[], query: string, kinds: SealedKind[]): SealedProduct[] {
  const matches = cardSearch(query);
  return products.filter(
    (p) => (kinds.length === 0 || kinds.includes(p.kind)) && matches(p.name, p.set, p.setName, kindLabel(p))
  );
}

/** Products with no price, or no change to go by, are last either way. */
export function sortSealed(
  products: SealedProduct[],
  sort: SealedSort,
  priceOf: (p: SealedProduct) => number | null,
  changeOf: (p: SealedProduct) => number | null
): SealedProduct[] {
  const newest = (a: SealedProduct, b: SealedProduct) =>
    b.sortDate.localeCompare(a.sortDate) ||
    KIND_ORDER.get(a.kind)! - KIND_ORDER.get(b.kind)! ||
    a.name.localeCompare(b.name, "en", { numeric: true });
  const by = (valueOf: (p: SealedProduct) => number | null, direction: 1 | -1) => (a: SealedProduct, b: SealedProduct) => {
    const [x, y] = [valueOf(a), valueOf(b)];
    if (x === null || y === null) return Number(x === null) - Number(y === null) || newest(a, b);
    return (x - y) * direction || newest(a, b);
  };
  const compare = {
    newest,
    oldest: (a: SealedProduct, b: SealedProduct) => a.sortDate.localeCompare(b.sortDate) || newest(a, b),
    "price-desc": by(priceOf, -1),
    "price-asc": by(priceOf, 1),
    "change-desc": by(changeOf, -1),
    "change-asc": by(changeOf, 1),
    "name-asc": (a: SealedProduct, b: SealedProduct) => a.name.localeCompare(b.name, "en", { numeric: true }),
  }[sort];
  return [...products].sort(compare);
}

/**
 * An eBay search for a product. eBay looks for every word, and sellers name boosters and decks by their set's code
 * rather than its full name. Any one of the words in brackets is enough.
 */
export function sealedEbayLink(p: Pick<SealedProduct, "name" | "kind" | "set">): { url: string; label: "View on eBay" } {
  const code = p.set?.match(/^([A-Z]+)(\d+)/);
  const type = p.name.match(/\b(Sleeved )?Booster (Box|Pack)( Case)?\b/i)?.[0];
  const isDeck = p.kind === "deck" && !/\bSet of\b/.test(p.name);
  // "Romance Dawn - Booster Box (Wave 1 - Blue)": the two waves cost very different amounts.
  const wave = p.name.match(/\(Wave \d - (\w+)\)/)?.[1];
  const what =
    code && (type || isDeck) && !/\bSet of\b/.test(p.name)
      ? [`(${code[1]}${code[2]},${code[1]}-${code[2]})`, type ?? "Deck", wave].filter(Boolean).join(" ")
      : p.name
          .replace(/\(Sealed Promotional Bundle\)|\(Bundle\)|\bOne Piece\b( Card Game)?/gi, " ")
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim();
  return { url: `https://www.ebay.com/sch/i.html?${new URLSearchParams({ _nkw: `One Piece ${what}` })}`, label: "View on eBay" };
}
