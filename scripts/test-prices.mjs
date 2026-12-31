// Checks the price file rules in lib/price-history.ts. No network, emulator
// or data files. Run with: npm run test-prices
import { getEbayLink } from "../lib/ebay.ts";
import { splitLots } from "../lib/lots.ts";
import { filterSealed, sealedEbayLink, sealedKind, sortSealed } from "../lib/sealed.ts";
import assert from "node:assert/strict";
import { addDays, keptDates, onlyDates, priceAt, updatePrices, withDate } from "../lib/price-history.ts";

const empty = { dates: [], prices: {} };
let file = withDate(empty, "2026-01-01", new Map([[1, 250], [2, 100]]));
file = withDate(file, "2026-01-05", new Map([[2, 120]]));

assert.equal(priceAt(file, 1, "2025-12-31"), null, "nothing before the first price");
assert.equal(priceAt(file, 1, "2026-01-01"), 2.5);
assert.equal(priceAt(file, 1, "2026-01-08"), 2.5, "carried for 7 days, past a date with no price");
assert.equal(priceAt(file, 1, "2026-01-09"), null, "then missing");
assert.equal(priceAt(file, 2, "2026-01-04"), 1, "never uses a later price");
assert.equal(priceAt(file, 2, "2026-01-05"), 1.2);
assert.equal(priceAt(file, 3, "2026-01-05"), null, "unknown product");

const older = withDate(file, "2025-12-30", new Map([[1, 200]]));
assert.deepEqual(older.dates, ["2025-12-30", "2026-01-01", "2026-01-05"], "past dates slot in");
assert.deepEqual(older.prices[1], [200, 250, null]);
assert.deepEqual(onlyDates(older, ["2025-12-30"]), { dates: ["2025-12-30"], prices: { 1: [200] } });

const listed = (productId, priceDate = "2026-01-01") => ({ productId, marketPrice: 9, lowPrice: 8, priceDate });
const cards = [listed(1), listed(2), listed(3), listed(2, "2026-01-06"), listed(null)];
updatePrices(cards, {
  dates: ["2026-01-04", "2026-01-05"],
  prices: { 1: [250, null], 2: [100, 120] },
  low: { date: "2026-01-05", prices: { 1: 200, 2: 110 } },
});
assert.deepEqual(cards[0], { productId: 1, marketPrice: 2.5, lowPrice: null, priceDate: "2026-01-04" }, "its last price, without another day's low");
assert.deepEqual(cards[1], { productId: 2, marketPrice: 1.2, lowPrice: 1.1, priceDate: "2026-01-05" });
assert.deepEqual(cards[2], listed(3), "not in the file: unchanged");
assert.deepEqual(cards[3], listed(2, "2026-01-06"), "newer already: unchanged");
assert.deepEqual(cards[4], listed(null));

const latest = "2026-06-30";
const days = Array.from({ length: 365 }, (_, i) => addDays(latest, -i)).reverse();
const kept = keptDates(days, latest);
const daily = kept.filter((d) => d > addDays(latest, -90));
assert.equal(daily.length, 90, "every day for 90 days");
const weekly = kept.filter((d) => d <= addDays(latest, -90));
assert.ok(weekly.length >= 39 && weekly.length <= 41, `then one a week (${weekly.length})`);
assert.deepEqual(keptDates(kept, latest), kept, "thinning again changes nothing");

// ---- eBay searches ----
const ebayQuery = (name, cardNumber) => new URL(getEbayLink({ name, cardNumber }).url).searchParams.get("_nkw");
assert.equal(ebayQuery("Charlotte Pudding (SP)", "OP08-058"), "One Piece OP08-058 SP");
assert.equal(ebayQuery("Tony Tony.Chopper (Alternate Art) (Manga)", "EB01-006"), "One Piece EB01-006 manga");
assert.equal(ebayQuery("Usopp (3-on-3 Cup) [Winner]", "OP01-004"), "One Piece OP01-004 winner");
assert.equal(ebayQuery("Roronoa Zoro (CS 25-26 3rd Place)", "ST21-015"), "One Piece ST21-015 3rd place");
assert.equal(ebayQuery("Mr. 9 (Full Art)", "EB01-037"), "One Piece EB01-037 full art");
assert.equal(ebayQuery("Nami", "OP01-016"), "One Piece OP01-016");
assert.equal(ebayQuery("Monkey.D.Luffy (SP) (Gold)", "OP05-119"), "One Piece OP05-119 gold");
assert.equal(ebayQuery("Uta (Alternate Art)", "OP06-001"), "One Piece OP06-001 (alt,alternate,parallel)");
assert.equal(ebayQuery("DON!! Card (Championship 2024 World Final)", "DON-1"), "One Piece DON Card Championship 2024 World Final");
assert.equal(ebayQuery("My own card", undefined), "One Piece My own card");
assert.equal(getEbayLink({ name: " " }), null);

// ---- Sealed products ----
for (const [name, kind] of [
  ["Carrying On His Will Booster Box", "box"],
  ["Extra Booster: Anime 25th Collection Box", "box"],
  ["Extra Booster: Anime 25th Collection Pack", "pack"],
  ["Extra Booster: Anime 25th Collection Box Case", "case"],
  ["Romance Dawn - Booster Box (Wave 1 - Blue)", "box"],
  ["Double Pack Set Volume 7", "double"],
  ["Double Pack Set Volume 7 Display", "case"],
  ["One Piece Card Game Illustration Box Vol. 9", "illustration"],
  ["One Piece Card Game Illustration Box Vol. 9 Case", "case"],
  ["Starter Deck 29: Egghead", "deck"],
  ["Starter Deck 29: Egghead Bonus Pack", "promo"],
  ["Ultra Deck: The Three Captains", "deck"],
  ["Beginners Deck Party [ST-23] - [ST-28] Winner Pack", "promo"],
  ["One Piece Tin Pack Set Vol. 2 -Sabo-", "gift"],
  ["Gift Collection 2023 Promotion Pack", "promo"],
  ["Treasure Booster Set", "gift"],
  ["Something new", null],
]) {
  assert.equal(sealedKind(name), kind, name);
}
const sealedQuery = (p) => new URL(sealedEbayLink(p).url).searchParams.get("_nkw");
assert.equal(sealedQuery({ name: "Carrying On His Will Booster Box Case", kind: "case", set: "OP13" }), "One Piece (OP13,OP-13) Booster Box Case");
assert.equal(sealedQuery({ name: "Romance Dawn - Booster Box (Wave 1 - Blue)", kind: "box", set: "OP01" }), "One Piece (OP01,OP-01) Booster Box Blue");
assert.equal(sealedQuery({ name: "Starter Deck 29: Egghead", kind: "deck", set: "ST29" }), "One Piece (ST29,ST-29) Deck");
assert.equal(sealedQuery({ name: "Double Pack Set Vol. 8", kind: "double", set: "OP12" }), "One Piece Double Pack Set Vol 8");
assert.equal(sealedQuery({ name: "One Piece Card Game Illustration Box Vol. 9", kind: "illustration", set: null }), "One Piece Illustration Box Vol 9");
const product = (productId, name, kind, sortDate, marketPrice) => ({ productId, name, kind, sortDate, marketPrice, set: null, setName: null });
const products = [
  product(1, "A Case", "case", "2026-01-01", 900),
  product(2, "A Box", "box", "2026-01-01", null),
  product(3, "B Box", "box", "2025-01-01", 100),
];
const order = (sort) => sortSealed(products, sort, (p) => p.marketPrice, () => null).map((p) => p.productId);
assert.deepEqual(order("newest"), [2, 1, 3], "boxes before cases on the same day");
assert.deepEqual(order("oldest"), [3, 2, 1]);
assert.deepEqual(order("price-desc"), [1, 3, 2], "no price is last");
assert.deepEqual(order("price-asc"), [3, 1, 2], "either way");
assert.deepEqual(filterSealed(products, "box", ["box", "case"]).map((p) => p.productId), [2, 3]);

// ---- Splitting a card's copies between Collection and Sell ----
const lot = (id, quantity) => ({ id, quantity, addedOn: "2026-01-01", pricePaid: 5 });
const split = (copiesAcquired, lots, moving) => {
  const { kept, moved } = splitLots({ copiesAcquired, lots }, moving);
  return [kept, moved].map((list) => list.map((l) => l.quantity));
};
assert.deepEqual(split(4, undefined, 2), [[], []]);
assert.deepEqual(split(4, [lot("a", 2)], 2), [[2], []], "copies without details go first");
assert.deepEqual(split(4, [lot("a", 2)], 3), [[1], [1]]);
assert.deepEqual(split(4, [lot("a", 2), lot("b", 2)], 3), [[1], [1, 2]], "then the newest lots");
assert.deepEqual(split(4, [lot("a", 2), lot("b", 2)], 4), [[], [2, 2]]);
const halves = splitLots({ copiesAcquired: 2, lots: [lot("a", 2)] }, 1);
assert.notEqual(halves.kept[0].id, halves.moved[0].id, "each half has its own ID");
assert.equal(halves.moved[0].pricePaid, 5);

console.log("All price history checks passed.");
