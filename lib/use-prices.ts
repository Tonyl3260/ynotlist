"use client";

import { useEffect, useState } from "react";
import { catalogCards } from "./catalog";
import { priceAt, todayUtc, updatePrices, type SetPrices } from "./price-history";
import { SEALED_SET } from "./sealed";

/** Public, and only holds card prices. Written daily by .github/workflows/update-prices.yml. */
const PRICES_URL = "https://raw.githubusercontent.com/Tonyl3260/ynotlist/price-data/prices";

const requests = new Map<string, Promise<SetPrices | null>>();

/** One price file, loaded once per visit. Null if it doesn't exist yet. */
function loadFile(name: string): Promise<SetPrices | null> {
  let request = requests.get(name);
  if (!request) {
    request = fetch(`${PRICES_URL}/${encodeURIComponent(name)}.json`).then((res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Prices for ${name}: ${res.status}`);
      return res.json() as Promise<SetPrices>;
    });
    // So the next visit to the page tries again.
    request.catch(() => requests.delete(name));
    requests.set(name, request);
  }
  return request;
}

/**
 * Replaces the prices that come with the catalog, which are as old as the last
 * fetch-cards run, with the daily job's. Runs once, before anything shows (see
 * components/AppRoot.tsx), so every page has the same prices. If they don't
 * load within `wait` ms, this visit keeps the catalog's.
 */
export async function updateCatalogPrices(wait: number): Promise<void> {
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), wait));
  const latest = await Promise.race([loadFile("latest").catch(() => null), late]);
  if (latest) updatePrices(catalogCards, latest);
}

/** The single day of prices that comes with the catalog, for when a price file isn't there. */
const catalogPrices = (set?: string): SetPrices => oneDay(catalogCards.filter((c) => !set || c.set === set));

async function fallbackPrices(set: string): Promise<SetPrices> {
  if (set !== SEALED_SET) return catalogPrices(set);
  // Only the Sealed tab needs this file, so other pages never load it.
  return oneDay((await import("@/data/sealed.json")).default);
}

function oneDay(all: { productId: number | null; marketPrice: number | null; priceDate: string }[]): SetPrices {
  const cards = all.filter((c) => c.productId);
  const dates = [...new Set(cards.map((c) => c.priceDate))].sort();
  const prices: SetPrices["prices"] = {};
  for (const c of cards) {
    if (c.marketPrice === null) continue;
    prices[c.productId!] = dates.map((d) => (d === c.priceDate ? Math.round(c.marketPrice! * 100) : null));
  }
  return { dates, prices };
}

export interface PriceBook {
  /** Every date with prices in the loaded sets, oldest first. */
  dates: string[];
  /** In dollars, or null if there's none within 7 days before `date`. */
  priceAt: (item: { productId: number | null; set: string | null }, date: string) => number | null;
}

interface LoadedPrices {
  key: string;
  book: PriceBook;
  failed: boolean;
}

/** Price history for the given sets. `book` is null until it has loaded. */
export function usePriceBook(sets: string[]): { book: PriceBook | null; failed: boolean } {
  const key = [...new Set(sets)].sort().join(",");
  const [loaded, setLoaded] = useState<LoadedPrices | null>(null);

  useEffect(() => {
    let current = true;
    const codes = key ? key.split(",") : [];
    let failed = false;
    Promise.all(
      codes.map(async (code): Promise<[string, SetPrices]> => {
        const file = await loadFile(code).catch(() => {
          failed = true;
          return null;
        });
        return [code, file ?? (await fallbackPrices(code))];
      })
    ).then((entries) => {
      if (!current) return;
      const files = new Map(entries);
      const book: PriceBook = {
        dates: [...new Set(entries.flatMap(([, f]) => f.dates))].sort(),
        priceAt: ({ productId, set }, date) => {
          const file = set ? files.get(set) : undefined;
          return file && productId ? priceAt(file, productId, date) : null;
        },
      };
      setLoaded({ key, book, failed });
    });
    return () => {
      current = false;
    };
  }, [key]);

  return loaded?.key === key ? loaded : { book: null, failed: false };
}

/**
 * The last 7 days of prices for every card, or only the catalog's one day if
 * that doesn't load. Null until it has loaded.
 */
export function useLatestFile(): SetPrices | null {
  const [file, setFile] = useState<SetPrices | null>(null);
  useEffect(() => {
    let current = true;
    loadFile("latest")
      .catch(() => null)
      .then((latest) => {
        if (current) setFile(latest ?? catalogPrices());
      });
    return () => {
      current = false;
    };
  }, []);
  return file;
}

/** Today's price of any card, the same one the Portfolio uses. Null until it has loaded. */
export function useLatestPrices(): ((productId: number | null) => number | null) | null {
  const file = useLatestFile();
  if (!file) return null;
  const today = todayUtc();
  return (productId) => (productId ? priceAt(file, productId, today) : null);
}
