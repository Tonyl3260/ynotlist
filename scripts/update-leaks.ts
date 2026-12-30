/**
 * Lists the revealed cards of the sets in data/leak-sets.json, for the Leaks
 * page. Run every hour by .github/workflows/update-leaks.yml, which
 * publishes the list and its pictures to the public `leak-data` branch.
 *
 * Usage: tsx scripts/update-leaks.ts <folder>
 *
 * - The set's `reveals` page (optcg.gg's spoilers, which has no feed or API)
 *   has a picture of each card and the day it was shown, often the same day.
 *   Each picture is downloaded once and saved small.
 * - TCGCSV (scripts/tcgcsv.ts) has each card's details, usually within a day or
 *   two of Bandai showing it in English. Asked at most once a day: their rule.
 * - Bandai's page for the set has pictures, closer to release. It can also show
 *   cards the others don't have yet.
 * - data/leak-text.json has text typed from the picture, for cards none of
 *   them have text for yet. Theirs is used once they do. One with a `name` and
 *   `revealedOn` is a whole card, for a reveal all of them missed.
 *
 * Sites are read by scripts/polite-fetch.ts, one request per page. If any of
 * them fails or refuses, nothing is written: the last list stays up, and the
 * run fails with the reason. Only a missing picture is skipped, and tried
 * again next time.
 *
 * Once a set is out and in the catalog, it retires (lib/leak-rules.ts): it
 * leaves the list, isn't checked again, and what's worth keeping goes to
 * reveals.json for Discover.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import catalogData from "../data/cards.json";
import leakSets from "../data/leak-sets.json";
import leakText from "../data/leak-text.json";
import { setCodes, settleReleased, sharesSet, type Reveals, type WaitingCard } from "../lib/leak-rules";
import { hasAltArtTag } from "../lib/printings";
import type { LeakedCard, LeaksFile, UpcomingSet } from "../lib/leaks";
import type { CatalogCard } from "../lib/types";
import { BlockedError, politeFetch } from "./polite-fetch";
import { fieldOf, listPrintings, listTcgGroups, loadProducts, type TcgGroup } from "./tcgcsv";

const BANDAI = "https://en.onepiece-cardgame.com";
const IMAGE_HOST = "https://image.optcg.gg/";
/** Enough for the popout on a sharp screen. */
const IMAGE_WIDTH = 640;
/** After this many refused pictures, no more are asked for. A single one can just be missing. */
const MAX_REFUSALS = 2;

interface SetConfig {
  name: string;
  /** YYYY-MM-DD */
  releasedOn: string;
  /** The page its reveals are on, or null to not check it. */
  reveals: string | null;
}

const folder = process.argv[2];
if (!folder) throw new Error("Usage: tsx scripts/update-leaks.ts <folder>");
const path = join(folder, "leaks.json");
const revealsPath = join(folder, "reveals.json");
const now = new Date().toISOString();
const today = now.slice(0, 10);
const readJson = <T,>(file: string): T | null => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null);
const before = readJson<LeaksFile>(path);
const config = leakSets as Record<string, SetConfig>;
const catalog = catalogData as CatalogCard[];

/** Shows at the top of the run's page on GitHub, not only in its log. */
function report(level: "notice" | "warning" | "error", message: string) {
  console.log(process.env.GITHUB_ACTIONS ? `::${level}::${message}` : `${level}: ${message}`);
}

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
  const res = await politeFetch(url);
  // Not up yet.
  if (res.status === 404) return new Map<string, { imageUrl: string; name: string | null }>();
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return readOfficialCards(await res.text(), codes);
}

/** What can be missing from one source and filled in from another. */
type Facts = Pick<
  LeakedCard,
  "rarity" | "type" | "color" | "cost" | "life" | "power" | "counter" | "attribute" | "subTypes" | "cardText"
>;

/** An entry in data/leak-text.json. */
type TypedCard = Partial<Facts> & {
  name?: string;
  /** YYYY-MM-DD */
  revealedOn?: string;
};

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

const spoilerPages = new Map<string, Map<string, Spoiler>>();

/** Every card on a reveals page. Sets share it, so it's asked for once. */
async function loadSpoilers(url: string): Promise<Map<string, Spoiler>> {
  let cards = spoilerPages.get(url);
  if (!cards) {
    const res = await politeFetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    cards = readSpoilers(await res.text());
    if (cards.size === 0) throw new Error(`${url}: no cards on it`);
    spoilerPages.set(url, cards);
  }
  return cards;
}

let refusals = 0;

/** A small copy in the saved folder, made the first time the picture is seen. Null if it can't be. */
async function savePicture(cardNumber: string, url: string): Promise<string | null> {
  // Named after theirs, so a better picture later gets a new address.
  const id = url.match(/([\w-]{8})\.\w+$/)?.[1];
  if (!id) return null;
  const file = `images/${cardNumber}-${id}.webp`;
  if (existsSync(join(folder, file))) return file;
  if (refusals >= MAX_REFUSALS) return null;
  try {
    const res = await politeFetch(url);
    if (!res.ok) throw new Error(String(res.status));
    const small = await sharp(Buffer.from(await res.arrayBuffer()))
      .resize({ width: IMAGE_WIDTH, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    mkdirSync(join(folder, "images"), { recursive: true });
    writeFileSync(join(folder, file), small);
    return file;
  } catch (err) {
    if (err instanceof BlockedError) refusals++;
    report("error", `${cardNumber}: no picture this time. ${err instanceof Error ? err.message : err}`);
    if (refusals === MAX_REFUSALS) report("error", `Stopped asking for pictures: ${new URL(url).host} keeps refusing them`);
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

/** Without when we found it, for telling whether anything changed. */
const contentOf = (card: LeakedCard) => JSON.stringify({ ...card, addedAt: undefined });

async function checkSet(set: UpcomingSet, revealsUrl: string, group: TcgGroup | undefined): Promise<UpcomingSet> {
  const codes = setCodes(set.code);
  const spoilers = await loadSpoilers(revealsUrl);
  const official = await officialCards(set.code, codes);
  const listedProducts = group ? await loadProducts(group.groupId) : [];
  const known = set.cards;
  const products = new Map(listedProducts.map((p) => [p.productId, p]));
  const typed: Record<string, TypedCard | undefined> = leakText;

  /** The regular version's picture. A full-size one if there is one, or else the small copy. */
  async function pictureOf(cardNumber: string, tcgplayer: string | null, old: LeakedCard | undefined) {
    const fullSize = official.get(cardNumber)?.imageUrl ?? tcgplayer;
    if (fullSize) return { imageUrl: fullSize };
    const spoiler = spoilers.get(cardNumber);
    const image = spoiler ? await savePicture(cardNumber, spoiler.imageUrl) : null;
    if (image) return { imageUrl: null, image };
    // From an earlier day.
    const hasOld = old?.image && existsSync(join(folder, old.image));
    return { imageUrl: old?.imageUrl ?? null, ...(hasOld ? { image: old.image } : {}) };
  }

  /** By product, or by number for cards TCGplayer doesn't have, so none is here twice. */
  const found = new Map<number | string, LeakedCard>();
  function add(card: LeakedCard, old: LeakedCard | undefined) {
    const next = { ...card, addedAt: old ? (old.addedAt ?? `${old.revealedOn}T00:00:00.000Z`) : now };
    // Unchanged cards stay exactly as they were saved.
    found.set(card.productId ?? card.cardNumber, old?.addedAt && contentOf(old) === contentOf(next) ? old : next);
  }

  for (const p of listPrintings({ ...set, products: listedProducts, prices: [], priceDate: today })) {
    const product = products.get(p.productId)!;
    const isRegular = !hasAltArtTag(p.name);
    const old =
      known.find((c) => c.productId === p.productId) ??
      (isRegular ? known.find((c) => c.productId === null && c.cardNumber === p.cardNumber) : undefined);
    const spoiler = isRegular ? spoilers.get(p.cardNumber) : undefined;
    const tcgplayer = product.imageCount ? p.imageUrl : null;
    const listed = { rarity: p.rarity, type: fieldOf(product, "CardType") ?? null, life: fieldOf(product, "Life") ?? null, ...p.details };
    add({
      cardNumber: p.cardNumber,
      name: p.name,
      productId: p.productId,
      ...fillFacts(listed, spoilers.get(p.cardNumber)?.facts, typed[p.cardNumber]),
      ...(isRegular ? await pictureOf(p.cardNumber, tcgplayer, old) : { imageUrl: tcgplayer ?? old?.imageUrl ?? null }),
      // Later edits on TCGplayer don't make a card new again.
      revealedOn: spoiler?.revealedOn ?? old?.revealedOn ?? product.modifiedOn?.slice(0, 10) ?? today,
      ...((spoiler || old?.isRevealDate) && { isRevealDate: true }),
    }, old);
  }

  // Shown, but not on TCGplayer yet.
  const listed = new Set([...found.values()].map((c) => c.cardNumber));
  const inSet = (cardNumber: string) => codes.includes(cardNumber.split("-")[0]);
  const typedCards = Object.keys(typed).filter((n) => typed[n]?.name);
  const shown = new Set([...official.keys(), ...spoilers.keys(), ...typedCards].filter(inSet));
  // Reveals pages can drop a set once it's out. Its cards stay until it retires.
  if (set.releasedOn < today) for (const c of known) if (c.productId === null) shown.add(c.cardNumber);
  for (const cardNumber of shown) {
    if (listed.has(cardNumber)) continue;
    const old = known.find((c) => c.productId === null && c.cardNumber === cardNumber);
    const spoiler = spoilers.get(cardNumber);
    add({
      cardNumber,
      name: spoiler?.name ?? official.get(cardNumber)?.name ?? typed[cardNumber]?.name ?? old?.name ?? cardNumber,
      productId: null,
      ...fillFacts(spoiler?.facts, typed[cardNumber], old),
      ...(await pictureOf(cardNumber, null, old)),
      revealedOn: spoiler?.revealedOn ?? typed[cardNumber]?.revealedOn ?? old?.revealedOn ?? today,
      ...((spoiler || typed[cardNumber]?.revealedOn || old?.isRevealDate) && { isRevealDate: true }),
    }, old);
  }

  const cards = [...found.values()];
  if (cards.length === 0 && known.length > 0) throw new Error(`${set.code} had ${known.length} cards, and now none`);
  cards.sort((a, b) => b.revealedOn.localeCompare(a.revealedOn) || a.cardNumber.localeCompare(b.cardNumber));
  const isNew = cards.filter((c) => c.addedAt === now).length;
  const same = cards.filter((c) => known.includes(c)).length;
  const numbers = new Set(cards.map((c) => c.cardNumber));
  const dropped = [...new Set(known.map((c) => c.cardNumber))].filter((n) => !numbers.has(n));
  console.log(`${set.code}: ${cards.length} cards: ${isNew} new, ${cards.length - isNew - same} changed, ${same} the same`);
  if (dropped.length > 0) console.log(`${set.code}: no longer listed anywhere: ${dropped.join(", ")}`);
  return { ...set, cards };
}

/** Pictures no card uses anymore. */
function removeOldPictures(sets: UpcomingSet[]) {
  const dir = join(folder, "images");
  if (!existsSync(dir)) return;
  const used = new Set(sets.flatMap((s) => s.cards).map((c) => c.image));
  for (const name of readdirSync(dir)) if (!used.has(`images/${name}`)) rmSync(join(dir, name));
}

const describe = ({ code, card }: WaitingCard) => `${card.cardNumber} ${card.name} (${code})`;

/** Points out what data/leak-sets.json is missing or has wrong. */
function compareWithTcgcsv(groups: TcgGroup[]) {
  for (const g of groups) {
    const code = Object.keys(config).find((c) => sharesSet(c, g.code));
    if (!code) {
      if (g.releasedOn > today) report("notice", `TCGplayer lists ${g.code} ${g.name}, out ${g.releasedOn}. To show its leaks, add it to data/leak-sets.json.`);
    } else if (config[code].releasedOn !== g.releasedOn) {
      report("notice", `data/leak-sets.json has ${code} out on ${config[code].releasedOn}, and TCGplayer has ${g.releasedOn}.`);
    }
  }
}

async function main() {
  const retiredBefore = before?.retired ?? {};
  const saved = before?.sets ?? [];
  const configured = Object.entries(config)
    .filter(([code]) => !retiredBefore[code])
    .map(([code, { name, releasedOn }]) => ({ code, name, releasedOn, cards: saved.find((s) => s.code === code)?.cards ?? [] }));
  const others = saved.filter((s) => !config[s.code]);

  const state = settleReleased(
    { sets: [...configured, ...others], waiting: before?.waiting ?? [], reveals: readJson<Reveals>(revealsPath) ?? {}, retired: retiredBefore },
    catalog,
    today
  );
  for (const code of Object.keys(state.retired)) {
    console.log(`${code}: ${retiredBefore[code] ? `skipped, retired on ${state.retired[code]}` : "retired: it's out, and its cards are on Discover"}`);
  }
  if (state.waiting.length > 0) console.log(`Not in the catalog yet, from retired sets: ${state.waiting.map(describe).join(", ")}`);
  if (state.missing.length > 0) {
    report("warning", `Leaked, but still not in the catalog 30 days after release, so removed. Worth a look: ${state.missing.map(describe).join(", ")}`);
  }

  const toCheck = state.sets.filter((s) => config[s.code]?.reveals);
  const groups = toCheck.length > 0 ? await listTcgGroups() : [];
  compareWithTcgcsv(groups);
  const sets: UpcomingSet[] = [];
  const taken = new Set<number>();
  for (const set of state.sets) {
    const reveals = config[set.code]?.reveals;
    if (!reveals) {
      console.log(`${set.code}: skipped, no reveals page in data/leak-sets.json`);
      sets.push(set);
      continue;
    }
    if (set.releasedOn < today) report("warning", `${set.code} is out, but too few of its cards are on Discover to retire it. Run npm run fetch-cards.`);
    // Two sets sold as one, like OP15 and EB04, are a single group. Its cards go to the first.
    const group = groups.find((g) => sharesSet(g.code, set.code) && !taken.has(g.groupId));
    if (group) taken.add(group.groupId);
    sets.push(await checkSet(set, reveals, group));
  }

  const listed = sets.filter((s) => s.cards.length > 0);
  listed.sort((a, b) => a.releasedOn.localeCompare(b.releasedOn) || a.code.localeCompare(b.code));
  removeOldPictures(listed);
  mkdirSync(folder, { recursive: true });
  const file: LeaksFile = { checkedAt: now, checkedOn: today, sets: listed, waiting: state.waiting, retired: state.retired };
  writeFileSync(path, JSON.stringify(file));
  writeFileSync(revealsPath, JSON.stringify(state.reveals));
  console.log(`Wrote ${listed.length} sets to ${path}, and ${Object.keys(state.reveals).length} released cards to ${revealsPath}`);
}

main().catch((err) => {
  console.error(err);
  const blocked = err instanceof BlockedError ? "The site doesn't want this check, so it stopped. " : "";
  report("error", `${blocked}${err instanceof Error ? err.message : err}. Nothing was changed: the last list stays up.`);
  process.exit(1);
});
