/**
 * The one way to search cards, on every page: each word typed has to be in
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
