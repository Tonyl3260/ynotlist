import { versionTags } from "./printings";
import type { CatalogCard } from "./types";

export interface TcgplayerLink {
  url: string;
  label: "View on TCGplayer" | "Search TCGplayer";
}

/**
 * The TCGplayer link for a card: the exact product page when its printing
 * is matched (TCGplayer finds it by productId alone), otherwise a search by number + version, or by name. Null
 * when there's neither a number nor a name to search for.
 */
export function getTcgplayerLink(
  printing: CatalogCard | null,
  card: { name?: string; cardNumber?: string }
): TcgplayerLink | null {
  if (printing?.productId) {
    return { url: `https://www.tcgplayer.com/product/${printing.productId}`, label: "View on TCGplayer" };
  }
  const name = (printing?.name ?? card.name ?? "").trim();
  const number = (printing?.cardNumber ?? card.cardNumber ?? "").trim();
  const query = number ? [number, ...versionTags(name)].join(" ") : name;
  if (!query) return null;
  const params = new URLSearchParams({ productLineName: "one-piece-card-game", q: query, view: "grid" });
  return { url: `https://www.tcgplayer.com/search/one-piece-card-game/product?${params}`, label: "Search TCGplayer" };
}

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** "$4.41" or "$2,350.00" */
export const formatMoney = (amount: number): string => money.format(amount);

/** "$4.41" or "No price". */
export function formatPrice(c: Pick<CatalogCard, "marketPrice">): string {
  return c.marketPrice === null ? "No price" : formatMoney(c.marketPrice);
}

/** Null if it isn't an amount, undefined if it's empty. */
export function parsePrice(text: string): number | null | undefined {
  const typed = text.replace(/[$,\s]/g, "");
  if (typed === "") return undefined;
  return /^\d{1,7}(\.\d{0,2})?$/.test(typed) ? Number(typed) : null;
}
