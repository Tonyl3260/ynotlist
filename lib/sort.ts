import { compareBySetAge, compareBySetRecency } from "./catalog";

export type SortOption =
  | "newest"
  | "oldest"
  | "name-asc"
  | "price-desc"
  | "price-asc"
  /** Biggest rise first (percent change). */
  | "change-desc"
  /** Biggest drop first (percent change). */
  | "change-asc"
  /** Buylist only: when the card was put on the list. */
  | "added-desc"
  | "added-asc"
  /** Wishlist only: the user's own drag order. */
  | "custom";

export const isDateAddedSort = (sort: SortOption): boolean => sort === "added-desc" || sort === "added-asc";

/**
 * Sorts cards for a page. Cards that tie keep their order, and ones with no
 * price (or no change, or no position) go last. The sort is shared by more than one
 * page, so date added means newest set on a page without dates.
 */
export function sortCards<T extends { name?: string; cardNumber?: string }>(
  list: T[],
  sort: SortOption,
  priceOf: (card: T) => number | null,
  extra: {
    changeOf?: (card: T) => number | null;
    positionOf?: (card: T) => number | undefined;
    /** In milliseconds. Null for a card that's still saving, which counts as the newest. */
    addedAtOf?: (card: T) => number | null;
  } = {}
): T[] {
  const sorted = [...list];
  if (isDateAddedSort(sort)) {
    const { addedAtOf } = extra;
    if (!addedAtOf) return sorted.sort(compareBySetRecency);
    const timeOf = (card: T) => addedAtOf(card) ?? Number.MAX_SAFE_INTEGER;
    return sorted.sort((a, b) => (sort === "added-desc" ? timeOf(b) - timeOf(a) : timeOf(a) - timeOf(b)));
  }
  if (sort === "newest") return sorted.sort(compareBySetRecency);
  if (sort === "oldest") return sorted.sort(compareBySetAge);
  if (sort === "name-asc") return sorted.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  if (sort === "custom") {
    const { positionOf } = extra;
    if (!positionOf) return sorted;
    return sorted.sort((a, b) => {
      const posA = positionOf(a);
      const posB = positionOf(b);
      if (posA === undefined || posB === undefined) return Number(posA === undefined) - Number(posB === undefined);
      return posA - posB;
    });
  }
  if (sort === "change-desc" || sort === "change-asc") {
    const { changeOf } = extra;
    return sorted.sort((a, b) => {
      const changeA = changeOf?.(a) ?? null;
      const changeB = changeOf?.(b) ?? null;
      if (changeA === null || changeB === null) return Number(changeA === null) - Number(changeB === null);
      return sort === "change-desc" ? changeB - changeA : changeA - changeB;
    });
  }
  return sorted.sort((a, b) => {
    const priceA = priceOf(a);
    const priceB = priceOf(b);
    if (priceA === null || priceB === null) return Number(priceA === null) - Number(priceB === null);
    return sort === "price-desc" ? priceB - priceA : priceA - priceB;
  });
}
