/**
 * Builds the card catalog: data/cards.json, data/card-text.json and
 * data/cards.csv (scripts/catalog-files.ts says what goes in which),
 * data/card-play.json for the solo game (scripts/card-play.ts), and
 * data/set-releases.json, when each set came out. Sealed products go to
 * data/sealed.json (scripts/sealed-products.ts).
 *
 * - TCGCSV (scripts/tcgcsv.ts) decides which cards and versions exist, with
 *   their name, number, rarity, set, image, price and link.
 * - optcgapi.com only adds the details every version of a number shares:
 *   text, color, cost, power, counter, attribute, subtypes. Its version
 *   names, prices and image IDs are unreliable and never used.
 *
 * Keeps leaders (L), C, UC, R, SR, SEC, promos (PR) and DON!! cards (isTrackedCard in lib/blocks.ts).
 *
 * Cards left out of the catalog go to data/extra-cards.json, so the
 * Portfolio can still hold them.
 *
 * Usage: npm run fetch-cards
 *
 * The raw optcgapi responses are cached under data/raw-*.json and reused on
 * subsequent runs (the API owner asks people to limit calls) — delete those
 * files to force a refetch. TCGCSV files are cached under data/tcgcsv/ and
 * refresh by themselves, at most once a day.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { CARD_RARITIES, DON_RARITY, isPromoOrDonNumber, isTrackedCard, PROMO_RARITY, TREASURE_RARITY } from "../lib/blocks";
import { normalizeSetId } from "../lib/excluded-sets";
import { buildPrintingKey, hasAltArtTag, isOwnSetRelease, pickBasePrinting } from "../lib/printings";
import type { ExtraCard } from "../lib/types";
import { writeCardPlay } from "./card-play";
import { CARD_TEXT_PATH, CARDS_PATH, writeCatalog, type FullCatalogCard } from "./catalog-files";
import { writeSealed } from "./sealed-products";
import { listPrintings, loadTcgSets, type Details, type TcgSet } from "./tcgcsv";

const RARITIES = [...CARD_RARITIES];

// Every set is kept. The Block 1/2 switches (lib/blocks.ts) only change what's shown.

const SET_CARDS_URL = "https://optcgapi.com/api/allSetCards/";
const ST_CARDS_URL = "https://optcgapi.com/api/allSTCards/";

const RAW_SET_CARDS_PATH = "data/raw-allSetCards.json";
const RAW_ST_CARDS_PATH = "data/raw-allSTCards.json";
const OUTPUT_CSV_PATH = "data/cards.csv";
const EXTRA_CARDS_PATH = "data/extra-cards.json";
const SET_RELEASES_PATH = "data/set-releases.json";

/** The parts of an optcgapi row that are used. */
interface RawCard {
  card_set_id: string;
  set_id: string;
  card_text: string | null;
  card_color: string | null;
  card_cost: string | null;
  card_power: string | null;
  counter_amount: number | null;
  attribute: string | null;
  sub_types: string | null;
  card_type: string | null;
  life: string | null;
}

// subTypes stays the raw string, not split into an array: the API's "A / B"
// separator is inconsistent (a handful of real entries have multiple
// subtypes run together with no separator at all, e.g. OP18-046), so
// splitting on "/" would silently mangle those.
async function fetchOrLoadCached(url: string, cachePath: string): Promise<RawCard[]> {
  if (existsSync(cachePath)) {
    console.log(`Using cached ${cachePath}`);
    return JSON.parse(readFileSync(cachePath, "utf8"));
  }
  console.log(`Fetching ${url} ...`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}`);
  }
  const data = (await res.json()) as RawCard[];
  mkdirSync(dirname(cachePath), { recursive: true });
  writeFileSync(cachePath, JSON.stringify(data, null, 2));
  console.log(`  saved ${data.length} cards to ${cachePath}`);
  return data;
}

/**
 * Details per card number. A number's rows should agree; where they don't
 * (reprints can have messier text), its own set's row is used first.
 */
function detailsByNumber(rows: RawCard[]): Map<string, Details> {
  const isOwnSet = (r: RawCard) => isOwnSetRelease({ cardNumber: r.card_set_id, set: normalizeSetId(r.set_id) });
  const details = new Map<string, Details>();
  for (const r of [...rows.filter(isOwnSet), ...rows.filter((r) => !isOwnSet(r))]) {
    const known = details.get(r.card_set_id);
    details.set(r.card_set_id, {
      color: known?.color ?? r.card_color,
      cost: known?.cost ?? r.card_cost,
      power: known?.power ?? r.card_power,
      counter: known?.counter ?? r.counter_amount,
      attribute: known?.attribute ?? r.attribute,
      subTypes: known?.subTypes ?? r.sub_types,
      cardText: known?.cardText ?? r.card_text,
    });
  }
  return details;
}

const CSV_COLUMNS = [
  "cardNumber",
  "name",
  "set",
  "rarity",
  "color",
  "cost",
  "power",
  "counter",
  "attribute",
  "subTypes",
  "cardText",
  "productId",
  "tcgplayerUrl",
  "marketPrice",
  "lowPrice",
  "priceDate",
  "imageUrl",
  "isAltArt",
] as const satisfies (keyof FullCatalogCard)[];

function csvField(value: string | number | boolean | null): string {
  const str = value === null ? "" : String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function printList(title: string, lines: string[]) {
  console.log(`\n${title}: ${lines.length === 0 ? "none" : lines.length}`);
  for (const line of lines) console.log(`  ${line}`);
}

/**
 * When each set came out, by the set code in card numbers, so sets can be
 * sorted by release (lib/catalog.ts) rather than by type and number. A joint
 * release like OP15-EB04 dates both codes; a code out in more than one keeps
 * the first date.
 */
function writeSetReleases(sets: TcgSet[]) {
  const releases = new Map<string, string>();
  for (const set of sets) {
    for (const code of set.code.match(/(OP|EB|PRB|ST)\d{2}/g) ?? []) {
      const known = releases.get(code);
      if (!known || set.releasedOn < known) releases.set(code, set.releasedOn);
    }
  }
  const inOrder = [...releases].sort(([a, dateA], [b, dateB]) => dateA.localeCompare(dateB) || a.localeCompare(b));
  writeFileSync(SET_RELEASES_PATH, JSON.stringify(Object.fromEntries(inOrder), null, 2) + "\n");
  console.log(`Wrote ${releases.size} release dates to ${SET_RELEASES_PATH}`);
}

async function main() {
  const tcgSets = await loadTcgSets();
  writeSetReleases(tcgSets);
  writeSealed(tcgSets);
  const rawRows = [
    ...(await fetchOrLoadCached(SET_CARDS_URL, RAW_SET_CARDS_PATH)),
    ...(await fetchOrLoadCached(ST_CARDS_URL, RAW_ST_CARDS_PATH)),
  ];
  const details = detailsByNumber(rawRows);
  writeCardPlay(rawRows);

  const printings = tcgSets.flatMap((set) => listPrintings(set, [...RARITIES, TREASURE_RARITY]));
  // A Treasure Rare is an alt art, so it gets its card's own rarity.
  const ownRarity = new Map(
    printings.filter((p) => ![TREASURE_RARITY, PROMO_RARITY].includes(p.rarity)).map((p) => [p.cardNumber, p.rarity])
  );
  const output: FullCatalogCard[] = printings
    .map((p) => (p.rarity === TREASURE_RARITY ? { ...p, rarity: ownRarity.get(p.cardNumber) ?? p.rarity } : p))
    .filter(isTrackedCard)
    .map(({ details: ownDetails, isLeader, ...p }) => ({
      ...p,
      // optcgapi has no promos, so those use TCGplayer's details.
      ...(details.get(p.cardNumber) ?? ownDetails),
      printingKey: buildPrintingKey(p.cardNumber, p.set, p.name),
      // Every DON!! card is its own card, so none is another one's alt art.
      isAltArt: p.rarity !== DON_RARITY && hasAltArtTag(p.name),
      ...(isLeader && p.rarity === PROMO_RARITY && { isLeader }),
    }))
    .sort(
      (a, b) =>
        a.set.localeCompare(b.set) ||
        a.cardNumber.localeCompare(b.cardNumber) ||
        a.printingKey.localeCompare(b.printingKey)
    );
  if (output.length === 0) throw new Error("TCGCSV returned no cards; data/cards.json was left as it was");

  writeCatalog(output);
  const csvRows = output.map((c) => CSV_COLUMNS.map((column) => csvField(c[column])).join(","));
  writeFileSync(OUTPUT_CSV_PATH, [CSV_COLUMNS.join(","), ...csvRows].join("\n") + "\n");
  console.log(`\nWrote ${output.length} cards to ${CARDS_PATH}, ${CARD_TEXT_PATH} and ${OUTPUT_CSV_PATH}`);

  const inCatalog = new Set(output.map((c) => c.productId));
  const extras: ExtraCard[] = tcgSets
    .flatMap((set) => listPrintings(set))
    .filter((p) => !inCatalog.has(p.productId))
    .map(({ cardNumber, name, set, rarity, productId, imageUrl }) => ({
      cardNumber,
      name,
      set,
      rarity,
      productId,
      imageUrl,
    }));
  writeFileSync(EXTRA_CARDS_PATH, JSON.stringify(extras, null, 2));
  console.log(`Wrote ${extras.length} cards that aren't in the catalog to ${EXTRA_CARDS_PATH}`);

  console.log("\nCards per set:");
  for (const set of [...new Set(output.map((c) => c.set))]) {
    const cards = output.filter((c) => c.set === set);
    const byRarity = RARITIES.map((r) => `${r}=${cards.filter((c) => c.rarity === r).length}`).join(" ");
    console.log(`  ${set}: ${cards.length} (${byRarity})`);
  }

  const byNumber = new Map<string, FullCatalogCard[]>();
  for (const c of output) byNumber.set(c.cardNumber, [...(byNumber.get(c.cardNumber) ?? []), c]);
  printList(
    "Card numbers with no base version",
    [...byNumber]
      .filter(([number, printings]) => !isPromoOrDonNumber(number) && !pickBasePrinting(printings))
      .map(([number, printings]) => `${number}: ${printings.map((c) => `${c.name} [${c.set}]`).join("; ")}`)
  );
  printList(
    "Card numbers with no details from optcgapi",
    [...byNumber.keys()].filter((n) => !isPromoOrDonNumber(n) && !details.has(n))
  );
  printList(
    "Cards with no market price",
    output.filter((c) => c.marketPrice === null).map((c) => `${c.cardNumber} ${c.name} [${c.set}]`)
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
