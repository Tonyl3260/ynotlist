/**
 * Lists the revealed cards of sets that aren't out yet, for the Leaks page.
 * Run daily by .github/workflows/update-leaks.yml, which publishes the list and
 * its pictures to the public `leak-data` branch.
 *
 * Usage: tsx scripts/update-leaks.ts <folder>
 *
 * - TCGCSV (scripts/tcgcsv.ts) has each card's details, usually within a day or
 *   two of Bandai showing it in English. TCGplayer's pictures come around release.
 * - optcg.gg's spoilers page has a picture of each card and the day it was
 *   shown, often the same day. Each picture is downloaded once and saved small.
 * - Bandai's page for the set has pictures, closer to release. It can also show
 *   cards the others don't have yet.
 * - data/leak-text.json has text typed from the picture, for cards none of
 *   them have text for yet. Theirs is used once they do.
 *
 * If TCGCSV fails, nothing is written and the last list stays up. The others
 * only add to it, so a problem there is skipped.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import leakText from "../data/leak-text.json";
import { addDays } from "../lib/price-history";
import { hasAltArtTag } from "../lib/printings";
import type { LeakedCard, LeaksFile, UpcomingSet } from "../lib/leaks";
import { fieldOf, listPrintings, loadUpcomingSets, type UpcomingTcgSet } from "./tcgcsv";

const BANDAI = "https://en.onepiece-cardgame.com";
const SPOILERS_URL = "https://www.optcg.gg/spoilers";
const IMAGE_HOST = "https://image.optcg.gg/";
/** Enough for the popout on a sharp screen. */
const IMAGE_WIDTH = 640;
/** A set stays listed this long after release. The page drops it once the catalog has it. */
const KEEP_DAYS = 60;

const folder = process.argv[2];
if (!folder) throw new Error("Usage: tsx scripts/update-leaks.ts <folder>");
const path = join(folder, "leaks.json");
const today = new Date().toISOString().slice(0, 10);
const before: LeaksFile | null = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;

/** What Bandai's page shows of a set's own cards, by number. Regular versions only. */
function readOfficialCards(html: string, codes: string[]): Map<string, { imageUrl: string; name: string | null }> {
  const cards = new Map<string, { imageUrl: string; name: string | null }>();
  for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) {
    // ".../OP18-021.webp", sometimes with a prefix. "_p1" and the like are alt arts.
    const src = tag.match(/\s(?:data-)?src="(\/[^"]*?((?:OP|EB|PRB|PEB|ST)\d{2}-\d{3})\.(?:webp|png|jpe?g))"/);
    if (!src || !codes.includes(src[2].split("-")[0])) continue;
    // "Card image of OP18-021 Franky"
    const name = tag.match(new RegExp(`\\salt="[^"]*${src[2]} ([^"]+)"`))?.[1].replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;/g, "'");
    const known = cards.get(src[2]);
    cards.set(src[2], { imageUrl: known?.imageUrl ?? BANDAI + src[1], name: known?.name ?? name?.trim() ?? null });
  }
  return cards;
}

async function officialCards(code: string, codes: string[]) {
  const url = `${BANDAI}/products/${code.toLowerCase()}.html`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(String(res.status));
    return readOfficialCards(await res.text(), codes);
  } catch (err) {
    console.log(`${code}: skipped ${url} (${err instanceof Error ? err.message : err})`);
    return new Map<string, { imageUrl: string; name: string | null }>();
  }
}

/** What can be missing from one source and filled in from another. */
type Facts = Pick<
  LeakedCard,
  "rarity" | "type" | "color" | "cost" | "life" | "power" | "counter" | "attribute" | "subTypes" | "cardText"
>;

interface Spoiler {
  name: string;
  imageUrl: string;
  /** YYYY-MM-DD */
  revealedOn: string;
  facts: Partial<Facts>;
}

/** As optcg.gg's page has it. */
interface RawSpoiler {
  card_code: string;
  name: string;
  rarity: string | null;
  image_url: string;
  revealed_at: string;
  details: {
    color: string | null;
    card_type: string | null;
    cost: number | null;
    life: number | null;
    power: number | null;
    attribute: string | null;
    counter: number | null;
    traits: string[] | null;
    effect: string | null;
  } | null;
}

/** The JSON array that starts at `start`. */
function arrayAt(text: string, start: number): string {
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) return text.slice(start, i + 1);
  }
  throw new Error("the list has no end");
}

/** Written the way TCGplayer's details are. */
const tidy = (text: string | null | undefined) => text?.replace(/[‘’]/g, "'").replace(/\u2212/g, "-").replace(/\s+/g, " ").trim() || null;

/** Every card on optcg.gg's spoilers page, by number. The page carries its data as JSON inside scripts. */
function readSpoilers(html: string): Map<string, Spoiler> {
  const data = [...html.matchAll(/self\.__next_f\.push\((\[1,"[\s\S]*?"\])\)<\/script>/g)].map((m) => JSON.parse(m[1])[1]).join("");
  const start = data.indexOf('"sets":[{"setCode"');
  if (start < 0) throw new Error("the page has changed: no list of cards on it");
  const sets = JSON.parse(arrayAt(data, start + '"sets":'.length)) as { spoilers: RawSpoiler[] }[];
  const cards = new Map<string, Spoiler>();
  // Oldest first, so a card's first picture counts if another version follows.
  const all = sets.flatMap((s) => s.spoilers).sort((a, b) => a.revealed_at.localeCompare(b.revealed_at));
  for (const c of all) {
    const isUsable = /^[A-Z]+\d{2}-\d{3}$/.test(c.card_code) && c.image_url?.startsWith(IMAGE_HOST) && /^\d{4}-\d{2}-\d{2}$/.test(c.revealed_at);
    if (!isUsable || cards.has(c.card_code)) continue;
    const d = c.details;
    const number = (value: number | null | undefined) => (value === null || value === undefined ? null : String(value));
    cards.set(c.card_code, {
      name: tidy(c.name) ?? c.card_code,
      imageUrl: c.image_url,
      revealedOn: c.revealed_at,
      facts: {
        rarity: c.rarity,
        type: d?.card_type,
        color: d?.color,
        cost: number(d?.cost),
        life: number(d?.life),
        power: number(d?.power),
        counter: d?.counter || null,
        attribute: d?.attribute?.split("/").join(" / "),
        subTypes: d?.traits?.join(" / ") || null,
        cardText: tidy(d?.effect),
      },
    });
  }
  return cards;
}

/** Null if the page can't be read. */
async function loadSpoilers(): Promise<Map<string, Spoiler> | null> {
  try {
    const res = await fetch(SPOILERS_URL, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(String(res.status));
    const cards = readSpoilers(await res.text());
    if (cards.size === 0) throw new Error("no cards on it");
    return cards;
  } catch (err) {
    // A warning, because new pictures stop until it's fixed.
    const problem = `Skipped ${SPOILERS_URL} (${err instanceof Error ? err.message : err})`;
    console.log(process.env.GITHUB_ACTIONS ? `::warning::${problem}` : problem);
    return null;
  }
}

/** A small copy in the saved folder, made the first time the picture is seen. Null if it can't be. */
async function savePicture(cardNumber: string, url: string): Promise<string | null> {
  // Named after theirs, so a better picture later gets a new address.
  const id = url.match(/([\w-]{8})\.\w+$/)?.[1];
  if (!id) return null;
  const file = `images/${cardNumber}-${id}.webp`;
  if (existsSync(join(folder, file))) return file;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(String(res.status));
    const small = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize({ width: IMAGE_WIDTH, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    mkdirSync(join(folder, "images"), { recursive: true });
    writeFileSync(join(folder, file), small);
    return file;
  } catch (err) {
    console.log(`${cardNumber}: no picture from ${url} (${err instanceof Error ? err.message : err})`);
    return null;
  }
}

/** Fills in what's missing from each source in turn. */
function fillFacts(...sources: (Partial<Facts> | undefined)[]): Facts {
  const pick = <K extends keyof Facts>(key: K) => (sources.find((s) => s?.[key] != null)?.[key] ?? null) as Facts[K];
  return {
    rarity: pick("rarity"),
    type: pick("type"),
    color: pick("color"),
    cost: pick("cost"),
    life: pick("life"),
    power: pick("power"),
    counter: pick("counter"),
    attribute: pick("attribute"),
    subTypes: pick("subTypes"),
    cardText: pick("cardText"),
  };
}

async function toUpcoming(set: UpcomingTcgSet, spoilers: Map<string, Spoiler> | null): Promise<UpcomingSet> {
  // "OP15EB04" holds cards of both.
  const codes = set.code.match(/(OP|EB|PRB|PEB|ST)\d{2}/g) ?? [set.code];
  const official = await officialCards(set.code, codes);
  const known = before?.sets.find((s) => s.code === set.code)?.cards ?? [];
  const products = new Map(set.products.map((p) => [p.productId, p]));
  const typed: Record<string, Partial<Facts> | undefined> = leakText;

  /** The regular version's picture. A full-size one if there is one, or else the small copy. */
  async function pictureOf(cardNumber: string, tcgplayer: string | null, old: LeakedCard | undefined) {
    const fullSize = official.get(cardNumber)?.imageUrl ?? tcgplayer;
    if (fullSize) return { imageUrl: fullSize };
    const spoiler = spoilers?.get(cardNumber);
    const image = spoiler ? await savePicture(cardNumber, spoiler.imageUrl) : null;
    if (image) return { imageUrl: null, image };
    // From an earlier day.
    const hasOld = old?.image && existsSync(join(folder, old.image));
    return { imageUrl: old?.imageUrl ?? null, ...(hasOld ? { image: old.image } : {}) };
  }

  const cards: LeakedCard[] = [];
  for (const p of listPrintings({ ...set, prices: [], priceDate: today })) {
    const product = products.get(p.productId)!;
    const isRegular = !hasAltArtTag(p.name);
    const old =
      known.find((c) => c.productId === p.productId) ??
      (isRegular ? known.find((c) => c.productId === null && c.cardNumber === p.cardNumber) : undefined);
    const spoiler = isRegular ? spoilers?.get(p.cardNumber) : undefined;
    const tcgplayer = product.imageCount ? p.imageUrl : null;
    const listed = { rarity: p.rarity, type: fieldOf(product, "CardType") ?? null, life: fieldOf(product, "Life") ?? null, ...p.details };
    cards.push({
      cardNumber: p.cardNumber,
      name: p.name,
      productId: p.productId,
      ...fillFacts(listed, spoilers?.get(p.cardNumber)?.facts, typed[p.cardNumber]),
      ...(isRegular ? await pictureOf(p.cardNumber, tcgplayer, old) : { imageUrl: tcgplayer ?? old?.imageUrl ?? null }),
      // Later edits on TCGplayer don't make a card new again.
      revealedOn: spoiler?.revealedOn ?? old?.revealedOn ?? product.modifiedOn?.slice(0, 10) ?? today,
    });
  }

  // Shown, but not on TCGplayer yet.
  const listed = new Set(cards.map((c) => c.cardNumber));
  const inSet = (cardNumber: string) => codes.includes(cardNumber.split("-")[0]);
  const shown = new Set([...official.keys(), ...(spoilers?.keys() ?? [])].filter(inSet));
  // Cards only an unreadable page had stay listed.
  if (!spoilers) for (const c of known) if (c.productId === null) shown.add(c.cardNumber);
  for (const cardNumber of shown) {
    if (listed.has(cardNumber)) continue;
    const old = known.find((c) => c.productId === null && c.cardNumber === cardNumber);
    const spoiler = spoilers?.get(cardNumber);
    cards.push({
      cardNumber,
      name: spoiler?.name ?? official.get(cardNumber)?.name ?? old?.name ?? cardNumber,
      productId: null,
      ...fillFacts(spoiler?.facts, old, typed[cardNumber]),
      ...(await pictureOf(cardNumber, null, old)),
      revealedOn: spoiler?.revealedOn ?? old?.revealedOn ?? today,
    });
  }

  if (cards.length === 0 && known.length > 0) throw new Error(`${set.code} had ${known.length} cards, and now none`);
  cards.sort((a, b) => b.revealedOn.localeCompare(a.revealedOn) || a.cardNumber.localeCompare(b.cardNumber));
  const isNew = cards.filter((c) => !known.some((k) => k.cardNumber === c.cardNumber)).length;
  const withPicture = cards.filter((c) => c.imageUrl || c.image).length;
  console.log(`${set.code}: ${cards.length} cards, ${isNew} new, ${withPicture} with a picture, ${cards.filter((c) => c.cardText).length} with text`);
  return { code: set.code, name: set.name, releasedOn: set.releasedOn, cards };
}

/** Pictures no card uses anymore. */
function removeOldPictures(sets: UpcomingSet[]) {
  const dir = join(folder, "images");
  if (!existsSync(dir)) return;
  const used = new Set(sets.flatMap((s) => s.cards).map((c) => c.image));
  for (const name of readdirSync(dir)) if (!used.has(`images/${name}`)) rmSync(join(dir, name));
}

async function main() {
  const upcoming = await loadUpcomingSets(addDays(today, -KEEP_DAYS));
  const spoilers = await loadSpoilers();
  const sets: UpcomingSet[] = [];
  for (const set of upcoming) sets.push(await toUpcoming(set, spoilers));
  sets.sort((a, b) => a.releasedOn.localeCompare(b.releasedOn) || a.code.localeCompare(b.code));
  removeOldPictures(sets);
  mkdirSync(folder, { recursive: true });
  const file: LeaksFile = { checkedOn: today, sets };
  writeFileSync(path, JSON.stringify(file));
  console.log(`Wrote ${sets.length} sets to ${path}`);
}

main().catch((err) => {
  console.error(err);
  if (process.env.GITHUB_ACTIONS) console.log(`::error::${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
