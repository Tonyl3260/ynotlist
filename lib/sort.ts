import { compareBySetAge, compareBySetRecency } from "./catalog";

export type SortOption = "newest" | "oldest" | "name-asc" | "price-desc" | "price-asc";

/** Sorts cards for a page. Cards that tie keep their order, and ones with no price go last. */
export function sortCards<T extends { name?: string; cardNumber?: string }>(
  list: T[],
  sort: SortOption,
  priceOf: (card: T) => number | null
): T[] {
  const sorted = [...list];
  if (sort === "newest") return sorted.sort(compareBySetRecency);
  if (sort === "oldest") return sorted.sort(compareBySetAge);
  if (sort === "name-asc") return sorted.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  return sorted.sort((a, b) => {
    const priceA = priceOf(a);
    const priceB = priceOf(b);
    if (priceA === null || priceB === null) return Number(priceA === null) - Number(priceB === null);
    return sort === "price-desc" ? priceB - priceA : priceA - priceB;
  });
}
