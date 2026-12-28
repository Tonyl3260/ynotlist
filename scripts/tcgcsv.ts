/**
 * Downloads TCGplayer products and prices from TCGCSV
 * (tcgcsv.com), which decide what cards and versions exist. Only used by
 * scripts/fetch-cards.ts, update-prices.ts and update-leaks.ts, never by the app:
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
import { DON_RARITY, donNumber, PROMO_RARITY, PROMO_SET, TREASURE_RARITY } from "../lib/blocks";
import { normalizeSetId } from "../lib/excluded-sets";
import type { CatalogCard } from "../lib/types";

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
  /** "2026-12-23T14:43:02.977" */
  modifiedOn?: string;
  /** 0 while `imageUrl` has nothing at it. */
  imageCount?: number;
  /** The release date is only there for some products, and stays after the release. */
  presaleInfo?: { releasedOn: string | null };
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
  /** Added to each card's name, because demo deck cards are listed under the regular card's name. */
  tag?: string;
  products: Product[];
  prices: Price[];
  priceDate: string;
  /** "2024-05-03" */
  releasedOn: string;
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
 * Every other group (demo decks, learn-to-play decks) holds special versions
 * of these sets' cards, so its cards are promos. Release events are left out.
 */
const SET_CODE = /^(OP|EB|PRB|ST)\d{2}(EB\d{2})?$/;
/** The same, plus kinds of set that are announced but not out yet, like PEB01. */
const UPCOMING_CODE = /^(OP|EB|PRB|PEB|ST)\d{2}(EB\d{2})?$/;
/** "One Piece Promotion Cards", listed as OP-PR. */
const PROMO_GROUP = "OPPR";
/** "OP18: The Dominance of God Release Event Cards": stamped copies of a set's commons and uncommons. */
const RELEASE_EVENT = /\bRelease Event\b/i;

/**
 * "Starter Deck 2 Worst Generation (Super Pre-Release Edition)" ->
 * "Starter Deck 2 Worst Generation, Super Pre-Release Edition". No
 * parentheses, since it goes inside a pair of them.
 */
const eventTag = (setName: string) => setName.replace(/ Cards\b/, "").replace(/\s*\(([^()]*)\)/g, ", $1");

/** Every released group, except release events, with its products and prices. Several can have the code PROMO_SET. */
export async function loadTcgSets(): Promise<TcgSet[]> {
  const groups = await loadFile<Group>(`${ONE_PIECE}/groups`, "groups");
  const today = new Date().toISOString().slice(0, 10);
  const sets: TcgSet[] = [];
  for (const { groupId, name, abbreviation, publishedOn } of groups.results) {
    if (RELEASE_EVENT.test(name)) continue;
    const listedAs = normalizeSetId(abbreviation);
    const code = SET_CODE.test(listedAs) ? listedAs : PROMO_SET;
    if (publishedOn.slice(0, 10) > today) {
      console.log(`Skipped ${listedAs}: not out until ${publishedOn.slice(0, 10)}`);
      continue;
    }
    if (code !== PROMO_SET && sets.some((s) => s.code === code)) throw new Error(`TCGCSV lists ${code} twice`);
    const products = await loadFile<Product>(`${ONE_PIECE}/${groupId}/products`, `${groupId}-products`);
    const prices = await loadFile<Price>(`${ONE_PIECE}/${groupId}/prices`, `${groupId}-prices`);
    // "OP13: Carrying On His Will" -> "Carrying On His Will"
    const setName = name.replace(/^[^:]*:\s*/, "");
    sets.push({
      groupId,
      code,
      name: setName,
      ...(code === PROMO_SET && listedAs !== PROMO_GROUP && { tag: eventTag(setName) }),
      products: products.results,
      prices: prices.results,
      priceDate: prices.build.slice(0, 10),
      releasedOn: publishedOn.slice(0, 10),
    });
  }
  return sets;
}

export interface TcgGroup {
  groupId: number;
  code: string;
  name: string;
  /** YYYY-MM-DD */
  releasedOn: string;
}

/** Every booster and starter deck TCGCSV lists, out or not. */
export async function listTcgGroups(): Promise<TcgGroup[]> {
  const groups = await loadFile<Group>(`${ONE_PIECE}/groups`, "groups");
  return groups.results
    .filter((g) => UPCOMING_CODE.test(normalizeSetId(g.abbreviation)) && !RELEASE_EVENT.test(g.name))
    .map(({ groupId, name, abbreviation, publishedOn }) => ({
      groupId,
      code: normalizeSetId(abbreviation),
      name: name.replace(/^[^:]*:\s*/, ""),
      releasedOn: publishedOn.slice(0, 10),
    }));
}

/** The products listed so far in one group. */
export const loadProducts = async (groupId: number): Promise<Product[]> =>
  (await loadFile<Product>(`${ONE_PIECE}/${groupId}/products`, `${groupId}-products`)).results;

/** What every version of a card number shares. */
export type Details = Pick<CatalogCard, "color" | "cost" | "power" | "counter" | "attribute" | "subTypes"> & {
  cardText: string | null;
};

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
  isLeader: boolean;
  details: Details;
}

export const fieldOf = (p: Product, name: string) => p.extendedData.find((e) => e.name === name)?.value.trim();

/** Not the rarity: promo ones are listed as PR. */
const isDonCard = (p: Product): boolean => fieldOf(p, "CardType") === "DON!!";

/** Sealed products have no number or rarity, and DON!! cards have no number. */
export const isSingleCard = (p: Product): boolean =>
  !!fieldOf(p, "Rarity") && (!!fieldOf(p, "Number") || isDonCard(p));

/** Boxes, packs, decks and the like. A card has at least a rarity, a number or the DON!! type. */
export const isSealed = (p: Product): boolean => !fieldOf(p, "Rarity") && !fieldOf(p, "Number") && !isDonCard(p);

/** Written the way optcgapi does: "Blue;Black" -> "Blue Black", "A;B" -> "A / B", and text without HTML. */
function detailsOf(p: Product): Details {
  const list = (name: string, separator: string) =>
    fieldOf(p, name)?.split(";").map((v) => v.trim()).filter(Boolean).join(separator) || null;
  const text = fieldOf(p, "Description")
    ?.replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return {
    color: list("Color", " "),
    cost: fieldOf(p, "Cost") || null,
    power: fieldOf(p, "Power") || null,
    counter: Number(fieldOf(p, "Counterplus")) || null,
    attribute: list("Attribute", " / "),
    subTypes: list("Subtypes", " / "),
    cardText: text || null,
  };
}

/** Normal and Foil are separate price rows on one product; the cheaper one is used everywhere. */
export function lowestMarketPrice(rows: Price[]): Price | undefined {
  return rows.filter((row) => typeof row.marketPrice === "number").sort((a, b) => a.marketPrice! - b.marketPrice!)[0];
}

const TREASURE_TAG = "(TR)";

/** A set's cards, one per product, of the given rarities or of all. Sealed products drop out. */
export function listPrintings(set: Omit<TcgSet, "groupId">, rarities?: string[]): TcgPrinting[] {
  return set.products.flatMap((p) => {
    if (!isSingleCard(p)) return [];
    const isDon = isDonCard(p);
    const cardNumber = isDon ? donNumber(p.productId) : fieldOf(p, "Number")!;
    // One of a kind, like the oversized "1/1000".
    if (set.code === PROMO_SET && !isDon && !/^[A-Z]+\d*-\d+$/.test(cardNumber)) return [];
    // Special versions keep their card's rarity on TCGplayer, but they're promos here.
    const isPromo = set.code === PROMO_SET;
    const rarity = isDon ? DON_RARITY : isPromo ? PROMO_RARITY : fieldOf(p, "Rarity")!;
    if (rarities && !rarities.includes(rarity)) return [];
    // Without its tag, a Treasure Rare or a demo deck card would look like the regular card.
    const tags = [
      ...(rarity === TREASURE_RARITY && !p.name.includes(TREASURE_TAG) ? [TREASURE_TAG] : []),
      ...(set.tag ? [`(${set.tag})`] : []),
    ];
    const price = lowestMarketPrice(set.prices.filter((row) => row.productId === p.productId));
    return [
      {
        cardNumber,
        name: [p.name, ...tags].join(" "),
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
        isLeader: fieldOf(p, "CardType") === "Leader",
        details: detailsOf(p),
      },
    ];
  });
}
