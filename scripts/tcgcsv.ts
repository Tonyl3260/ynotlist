/**
 * Downloads TCGplayer products and prices from TCGCSV
 * (tcgcsv.com), which decide what cards and versions exist. Only used by
 * scripts/fetch-cards.ts and scripts/update-prices.ts, never by the app:
 * TCGCSV's rules forbid requests from user-facing pages.
 *
 * Their usage rules, and how this follows them:
 * - Updated once a day, so sync at most every 24 hours: cached files
 *   younger than that are reused without any request.
 * - Check last-updated.txt first: older files are still reused if TCGCSV
 *   hasn't rebuilt since.
 * - Custom User-Agent and at least 100ms between requests, one at a time.
 * - Only request the sets that are needed.
 * - Asking too fast gets an IP slowed down for 10 minutes, so a refusal stops
 *   the run (RefusedError) instead of being retried.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { normalizeSetId } from "../lib/excluded-sets";

const BASE_URL = "https://tcgcsv.com";
const ONE_PIECE = "tcgplayer/68";
const CACHE_DIR = "data/tcgcsv";
const USER_AGENT = "OnePieceCardCatalog/1.0.0";
const REQUEST_GAP_MS = 250;
/**
 * Archives are a few MB each, so they're spaced much further apart. At 2
 * seconds, TCGCSV refused more after about 70 of them. This is 50 in 10 minutes.
 */
const ARCHIVE_GAP_MS = 12_000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface Group {
  groupId: number;
  name: string;
  abbreviation: string;
  /** Release date. */
  publishedOn: string;
}

interface Product {
  productId: number;
  name: string;
  imageUrl: string;
  url: string;
  extendedData: { name: string; value: string }[];
}

export interface Price {
  productId: number;
  lowPrice: number | null;
  marketPrice: number | null;
  subTypeName: string;
}

interface CacheFile<T> {
  /** TCGCSV's last-updated.txt value when this was downloaded. */
  build: string;
  fetchedAt: string;
  results: T[];
}

export interface TcgSet {
  groupId: number;
  code: string;
  name: string;
  products: Product[];
  prices: Price[];
  priceDate: string;
}

/** TCGCSV is limiting or blocking requests. Asking again right away only makes it worse. */
export class RefusedError extends Error {}

function checkRefused(res: Response, what: string) {
  if (res.status !== 429 && res.status !== 403) return;
  const wait = res.headers.get("retry-after");
  throw new RefusedError(
    `TCGCSV refused ${what}: ${res.status} ${res.statusText}${wait ? ` (retry after: ${wait.slice(0, 40)})` : ""}`
  );
}

async function request(path: string): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, REQUEST_GAP_MS));
  const res = await fetch(`${BASE_URL}/${path}`, { headers: { "User-Agent": USER_AGENT } });
  checkRefused(res, path);
  if (!res.ok) throw new Error(`TCGCSV ${path}: ${res.status} ${res.statusText}`);
  return res.text();
}

/**
 * Saves one day's price archive to `path`. False if there's none for that
 * day. Their rules: never download the same archive twice.
 */
export async function downloadPriceArchive(date: string, path: string): Promise<boolean> {
  await new Promise((resolve) => setTimeout(resolve, ARCHIVE_GAP_MS));
  const url = `${BASE_URL}/archive/tcgplayer/prices-${date}.ppmd.7z`;
  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (res.status === 404) return false;
  checkRefused(res, `the archive for ${date}`);
  if (!res.ok) throw new Error(`TCGCSV archive ${date}: ${res.status} ${res.statusText}`);
  writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  return true;
}

// Asked for at most once per run, and only if some cached file is missing or old.
let currentBuild: string | null = null;
async function getCurrentBuild(): Promise<string> {
  currentBuild ??= (await request("last-updated.txt")).trim();
  return currentBuild;
}

const WAIT_MINUTES = 15;
const WAIT_TRIES = 5;

/**
 * The date of TCGCSV's newest prices. They come out around 20:00 UTC, so
 * after that it waits for today's, checking every 15 minutes for an hour.
 * Earlier in the day, yesterday's are the newest there can be.
 */
export async function waitForPrices(): Promise<string> {
  const expected = new Date(Date.now() - 20 * 60 * 60 * 1000).toISOString().slice(0, 10);
  let problem = "";
  for (let attempt = 1; attempt <= WAIT_TRIES; attempt++) {
    try {
      const build = (await request("last-updated.txt")).trim();
      const date = build.slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`last-updated.txt says "${build.slice(0, 40)}"`);
      if (date >= expected) {
        currentBuild = build;
        return date;
      }
      problem = `the newest are from ${date}`;
    } catch (err) {
      if (err instanceof RefusedError) throw err;
      problem = err instanceof Error ? err.message : String(err);
    }
    console.log(`Check ${attempt} of ${WAIT_TRIES}: prices for ${expected} aren't out (${problem})`);
    if (attempt < WAIT_TRIES) await new Promise((resolve) => setTimeout(resolve, WAIT_MINUTES * 60 * 1000));
  }
  throw new Error(
    `TCGCSV hasn't published prices for ${expected} after ${WAIT_TRIES} checks: ${problem}. ` +
      "Nothing was changed. The next run fills in this day."
  );
}

async function loadFile<T>(path: string, cacheName: string): Promise<CacheFile<T>> {
  const cachePath = `${CACHE_DIR}/${cacheName}.json`;
  const cached: CacheFile<T> | null = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : null;
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < MAX_AGE_MS) return cached;

  const build = await getCurrentBuild();
  if (cached && cached.build === build) return cached;

  console.log(`Fetching TCGCSV ${path}`);
  const body = JSON.parse(await request(path)) as { success: boolean; errors: string[]; results: T[] };
  if (!body.success) throw new Error(`TCGCSV ${path}: ${body.errors.join("; ")}`);
  const file: CacheFile<T> = { build, fetchedAt: new Date().toISOString(), results: body.results };
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(cachePath, JSON.stringify(file));
  return file;
}

/**
 * Boosters and starter decks: "OP18", "EB05", "PRB02", "ST24", "OP15EB04".
 * Leaves out promos, demo decks and "RE"/"PRE"/"ANN" event cards.
 */
const SET_CODE = /^(OP|EB|PRB|ST)\d{2}(EB\d{2})?$/;

/** Every released booster and starter deck, with its products and prices. */
export async function loadTcgSets(): Promise<TcgSet[]> {
  const groups = await loadFile<Group>(`${ONE_PIECE}/groups`, "groups");
  const today = new Date().toISOString().slice(0, 10);
  const sets: TcgSet[] = [];
  for (const { groupId, name, abbreviation, publishedOn } of groups.results) {
    const code = normalizeSetId(abbreviation);
    if (!SET_CODE.test(code)) continue;
    if (publishedOn.slice(0, 10) > today) {
      console.log(`Skipped ${code}: not out until ${publishedOn.slice(0, 10)}`);
      continue;
    }
    if (sets.some((s) => s.code === code)) throw new Error(`TCGCSV lists ${code} twice`);
    const products = await loadFile<Product>(`${ONE_PIECE}/${groupId}/products`, `${groupId}-products`);
    const prices = await loadFile<Price>(`${ONE_PIECE}/${groupId}/prices`, `${groupId}-prices`);
    sets.push({
      groupId,
      code,
      // "OP13: Carrying On His Will" -> "Carrying On His Will"
      name: name.replace(/^[^:]*:\s*/, ""),
      products: products.results,
      prices: prices.results,
      priceDate: prices.build.slice(0, 10),
    });
  }
  return sets;
}

export interface TcgPrinting {
  cardNumber: string;
  name: string;
  set: string;
  setName: string;
  rarity: string;
  productId: number;
  tcgplayerUrl: string;
  marketPrice: number | null;
  lowPrice: number | null;
  priceDate: string;
  imageUrl: string;
}

const fieldOf = (p: Product, name: string) => p.extendedData.find((e) => e.name === name)?.value.trim();

/** Sealed products have no number or rarity. */
export const isSingleCard = (p: Product): boolean => !!fieldOf(p, "Number") && !!fieldOf(p, "Rarity");

/** Normal and Foil are separate price rows on one product; the cheaper one is used everywhere. */
export function lowestMarketPrice(rows: Price[]): Price | undefined {
  return rows.filter((row) => typeof row.marketPrice === "number").sort((a, b) => a.marketPrice! - b.marketPrice!)[0];
}

/** A set's cards, one per product, of the given rarities or of all. Sealed products drop out. */
export function listPrintings(set: Omit<TcgSet, "groupId">, rarities?: string[]): TcgPrinting[] {
  return set.products.flatMap((p) => {
    const cardNumber = fieldOf(p, "Number");
    const rarity = fieldOf(p, "Rarity");
    if (!cardNumber || !rarity || (rarities && !rarities.includes(rarity))) return [];
    const price = lowestMarketPrice(set.prices.filter((row) => row.productId === p.productId));
    return [
      {
        cardNumber,
        name: p.name,
        set: set.code,
        setName: set.name,
        rarity,
        productId: p.productId,
        tcgplayerUrl: p.url,
        marketPrice: price?.marketPrice ?? null,
        lowPrice: price?.lowPrice ?? null,
        priceDate: set.priceDate,
        // The listed image is 200px wide, too small for the popout.
        imageUrl: p.imageUrl.replace("_200w.", "_400w."),
      },
    ];
  });
}
