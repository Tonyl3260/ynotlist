import { isDonNumber } from "./blocks";
import { stripVersionTags, versionTags } from "./printings";

/** What sellers put in a listing's title for each kind of version. The first that fits is used. */
const VERSION_WORDS: [RegExp, string][] = [
  [/manga/i, "manga"],
  [/serial/i, "serial"],
  [/\bgold\b/i, "gold"],
  [/\bsilver\b/i, "silver"],
  [/\bSP\b/, "SP"],
  [/\bTR\b/, "TR"],
  [/wanted poster/i, "wanted"],
  [/trophy/i, "trophy"],
  [/2nd place/i, "2nd place"],
  [/3rd place/i, "3rd place"],
  [/winner/i, "winner"],
  [/finalist/i, "finalist"],
  [/top player/i, "top player"],
  [/championship/i, "championship"],
  [/champion/i, "champion"],
  [/treasure cup/i, "treasure cup"],
  [/regional/i, "regional"],
  [/signature/i, "(signature,signed)"],
  [/\bred super alt/i, "red"],
  [/full art/i, "full art"],
  // Any one of the words in brackets.
  [/alt(?:ernate)? ?art|parallel/i, "(alt,alternate,parallel)"],
];

export interface EbayLink {
  url: string;
  label: "Sold on eBay";
}

/** An eBay search of listings that sold, newest first. */
export function ebaySoldSearch(query: string): EbayLink {
  const params = new URLSearchParams({ _nkw: query, LH_Sold: "1", LH_Complete: "1", _sop: "13" });
  return { url: `https://www.ebay.com/sch/i.html?${params}`, label: "Sold on eBay" };
}

/**
 * An eBay search for a card's past sales. eBay looks for every word, so it's kept to the number and one word for the version: the
 * full name of a prize card would find nothing. Null with nothing to search for.
 */
export function getEbayLink(card: { name?: string; cardNumber?: string }): EbayLink | null {
  const name = (card.name ?? "").trim();
  const number = (card.cardNumber ?? "").trim();
  // DON!! cards have no number of their own.
  const what = number && !isDonNumber(number) ? number : stripVersionTags(name).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (!what) return null;
  // Prize cards say how they were won in square brackets.
  const tags = [...versionTags(name), ...(name.match(/\[[^\]]*\]/g) ?? [])].join(" ");
  const version = VERSION_WORDS.find(([pattern]) => pattern.test(tags))?.[1];
  const query = ["One Piece", what, !what.toLowerCase().includes(version ?? "") && version].filter(Boolean).join(" ");
  return ebaySoldSearch(query);
}
