/**
 * Writes data/sealed.json: every released product that isn't a single card,
 * like booster boxes, packs, double packs, illustration boxes and starter
 * decks. Run by scripts/fetch-cards.ts.
 */
import { writeFileSync } from "node:fs";
import { PROMO_SET } from "../lib/blocks";
import { sealedKind, type SealedProduct } from "../lib/sealed";
import { fieldOf, isSealed, lowestMarketPrice, type TcgSet } from "./tcgcsv";

const SEALED_PATH = "data/sealed.json";
/** Groups that keep getting new products, so their own date says nothing about when one came out. */
const ONGOING_GROUP = /^One Piece (Promotion Cards|Collection Sets)$/;
const DAY_MS = 24 * 60 * 60 * 1000;

const dayOf = (date: string) => Date.parse(date) / DAY_MS;
/** "Illustration Box Vol. 5 Case" -> "Illustration Box Vol. 5" */
const baseName = (name: string) => name.replace(/ (Display Case|Display|Case|\[Set of \d+\])$/, "");

/**
 * Guesses when a product came out from its ID, since those count up: a set's
 * cards are listed around its release, so it's placed between the two sets
 * whose cards have the closest IDs.
 */
function dateGuesser(sets: TcgSet[]) {
  const known = sets
    .filter((s) => s.code !== PROMO_SET)
    .flatMap((s) => {
      const ids = s.products.filter((p) => fieldOf(p, "Rarity")).map((p) => p.productId).sort((a, b) => a - b);
      return ids.length > 0 ? [{ id: ids[ids.length >> 1], day: dayOf(s.releasedOn) }] : [];
    })
    .sort((a, b) => a.id - b.id);
  const today = Math.floor(Date.now() / DAY_MS);
  return (productId: number): string => {
    const next = known.findIndex((k) => k.id >= productId);
    let day = next < 0 ? today : known[Math.max(next, 0)].day;
    if (next > 0) {
      const [a, b] = [known[next - 1], known[next]];
      day = a.day + ((b.day - a.day) * (productId - a.id)) / (b.id - a.id);
    }
    return new Date(Math.min(Math.round(day), today) * DAY_MS).toISOString().slice(0, 10);
  };
}

export function listSealed(sets: TcgSet[]): { products: SealedProduct[]; unknown: string[] } {
  const guess = dateGuesser(sets);
  const unknown: string[] = [];
  const all = sets.flatMap((set) => set.products.filter(isSealed).map((p) => ({ p, set })));
  const ownDate = ({ p, set }: (typeof all)[number]) =>
    ONGOING_GROUP.test(set.name) ? (p.presaleInfo?.releasedOn?.slice(0, 10) ?? null) : set.releasedOn;
  const dated = all.flatMap((x) => {
    const date = ownDate(x);
    return date ? [{ name: x.p.name, date }] : [];
  });

  const products = all.map(({ p, set }): SealedProduct => {
    const kind = sealedKind(p.name);
    if (!kind) unknown.push(p.name);
    const base = baseName(p.name);
    // A case or bundle often has no date, but what's inside it does.
    const releasedOn =
      ownDate({ p, set }) ?? dated.find((d) => d.name === base || d.name.startsWith(`${base} `))?.date ?? null;
    const guessed = () => {
      // Some old packs were only listed years later, but say their year.
      const year = p.name.match(/\b20\d\d\b/)?.[0];
      return [guess(p.productId), ...(year ? [`${year}-12-31`] : [])].sort()[0];
    };
    const isPromo = set.code === PROMO_SET;
    const price = lowestMarketPrice(set.prices.filter((row) => row.productId === p.productId));
    return {
      productId: p.productId,
      name: p.name,
      kind: kind ?? "promo",
      set: isPromo ? null : set.code,
      setName: isPromo ? null : set.name,
      releasedOn,
      sortDate: releasedOn ?? guessed(),
      imageUrl: p.imageCount === 0 ? null : p.imageUrl.replace("_200w.", "_400w."),
      marketPrice: price?.marketPrice ?? null,
      lowPrice: price?.lowPrice ?? null,
      priceDate: set.priceDate,
    };
  });
  products.sort((a, b) => b.sortDate.localeCompare(a.sortDate) || a.productId - b.productId);
  return { products, unknown };
}

export function writeSealed(sets: TcgSet[]) {
  const { products, unknown } = listSealed(sets);
  if (products.length === 0) throw new Error("TCGCSV returned no sealed products");
  writeFileSync(SEALED_PATH, JSON.stringify(products, null, 1) + "\n");
  console.log(`Wrote ${products.length} sealed products to ${SEALED_PATH}`);
  if (unknown.length > 0) {
    console.log(`Listed as promo packs, because lib/sealed.ts has no kind for them:\n  ${unknown.join("\n  ")}`);
  }
}
