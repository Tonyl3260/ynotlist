/**
 * Lists the revealed cards of sets that aren't out yet, for the Leaks page.
 * Run daily by .github/workflows/update-leaks.yml, which publishes the file to
 * the public `leak-data` branch.
 *
 * Usage: tsx scripts/update-leaks.ts <folder>
 *
 * - TCGCSV (scripts/tcgcsv.ts) has each card's details, usually within a day or
 *   two of Bandai showing it in English.
 * - Bandai's page for the set has pictures, closer to release. It can also show
 *   cards TCGCSV doesn't have yet.
 *
 * If TCGCSV fails, nothing is written and the last list stays up. Bandai's
 * page only adds to it, so a problem there is skipped.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { addDays } from "../lib/price-history";
import { hasAltArtTag } from "../lib/printings";
import type { LeakedCard, LeaksFile, UpcomingSet } from "../lib/leaks";
import { fieldOf, listPrintings, loadUpcomingSets, type UpcomingTcgSet } from "./tcgcsv";

const BANDAI = "https://en.onepiece-cardgame.com";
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

async function toUpcoming(set: UpcomingTcgSet): Promise<UpcomingSet> {
  // "OP15EB04" holds cards of both.
  const codes = set.code.match(/(OP|EB|PRB|PEB|ST)\d{2}/g) ?? [set.code];
  const official = await officialCards(set.code, codes);
  const known = before?.sets.find((s) => s.code === set.code)?.cards ?? [];
  const products = new Map(set.products.map((p) => [p.productId, p]));

  const cards: LeakedCard[] = listPrintings({ ...set, prices: [], priceDate: today }).map((p) => {
    const product = products.get(p.productId)!;
    const isRegular = !hasAltArtTag(p.name);
    const old =
      known.find((c) => c.productId === p.productId) ??
      (isRegular ? known.find((c) => c.productId === null && c.cardNumber === p.cardNumber) : undefined);
    return {
      cardNumber: p.cardNumber,
      name: p.name,
      productId: p.productId,
      rarity: p.rarity,
      type: fieldOf(product, "CardType") ?? null,
      life: fieldOf(product, "Life") ?? null,
      ...p.details,
      imageUrl: (isRegular ? official.get(p.cardNumber)?.imageUrl : undefined) ?? old?.imageUrl ?? null,
      // Later edits on TCGplayer don't make a card new again.
      revealedOn: old?.revealedOn ?? product.modifiedOn?.slice(0, 10) ?? today,
    };
  });
  const listed = new Set(cards.map((c) => c.cardNumber));
  for (const [cardNumber, { imageUrl, name }] of official) {
    if (listed.has(cardNumber)) continue;
    cards.push({
      cardNumber,
      name: name ?? cardNumber,
      productId: null,
      rarity: null,
      type: null,
      color: null,
      cost: null,
      life: null,
      power: null,
      counter: null,
      attribute: null,
      subTypes: null,
      cardText: null,
      imageUrl,
      revealedOn: known.find((c) => c.cardNumber === cardNumber)?.revealedOn ?? today,
    });
  }
  if (cards.length === 0 && known.length > 0) throw new Error(`${set.code} had ${known.length} cards, and now none`);
  cards.sort((a, b) => b.revealedOn.localeCompare(a.revealedOn) || a.cardNumber.localeCompare(b.cardNumber));
  const isNew = cards.filter((c) => !known.some((k) => k.cardNumber === c.cardNumber)).length;
  console.log(`${set.code}: ${cards.length} cards, ${isNew} new, ${cards.filter((c) => c.imageUrl).length} with a picture`);
  return { code: set.code, name: set.name, releasedOn: set.releasedOn, cards };
}

async function main() {
  const sets: UpcomingSet[] = [];
  for (const set of await loadUpcomingSets(addDays(today, -KEEP_DAYS))) sets.push(await toUpcoming(set));
  sets.sort((a, b) => a.releasedOn.localeCompare(b.releasedOn) || a.code.localeCompare(b.code));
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
