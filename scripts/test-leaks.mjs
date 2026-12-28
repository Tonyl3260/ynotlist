// Checks when sets leave the Leaks page, which cards pair up, and how
// robots.txt files are read. No network or emulator. Run with: npm run test-leaks
import assert from "node:assert/strict";
import { catalogCards, releaseDateOf } from "../lib/catalog.ts";
import { findPairs, sortPairs, typesOf } from "../lib/leak-pairs.ts";
import { isRetired, settleReleased } from "../lib/leak-rules.ts";
import { isPlainAltArt } from "../lib/printings.ts";
import { isAllowed } from "./polite-fetch.ts";

// ---- Retiring sets ----
const number = (i) => `EB99-${String(i).padStart(3, "0")}`;
const leak = (i, extra = {}) => ({ cardNumber: number(i), name: `Card ${i}`, productId: i, subTypes: "Navy", revealedOn: "2027-01-02", isRevealDate: true, ...extra });
const set = (cards) => ({ code: "EB99", name: "Test", releasedOn: "2027-01-29", cards });
const catalogOf = (count, extra = {}) => Array.from({ length: count }, (_, i) => ({ cardNumber: number(i + 1), set: "EB99", subTypes: "Navy", ...extra }));
const ten = Array.from({ length: 10 }, (_, i) => leak(i + 1));

assert.equal(isRetired(set(ten), catalogOf(10), "2027-01-29"), false, "not on release day");
assert.equal(isRetired(set(ten), catalogOf(9), "2027-01-30"), true, "90% after it");
assert.equal(isRetired(set(ten), catalogOf(8), "2027-01-30"), false, "80% isn't enough");
assert.equal(isRetired(set(ten), [], "2027-06-30"), false, "never before the catalog has the set");
assert.equal(isRetired(set(ten), catalogOf(10, { set: "OP18" }), "2027-01-30"), false, "reprints in another set don't count");
assert.equal(isRetired(set(ten), catalogOf(9, { set: "OP99EB99" }), "2027-01-30"), true, "joint releases do");
assert.equal(isRetired(set([...ten, leak(1, { productId: 99, name: "Card 1 (Alternate Art)" })]), catalogOf(9), "2027-01-30"), true, "goes by number, not version");
assert.equal(isRetired(set([]), catalogOf(9), "2027-01-30"), true, "with no leaks, being out is enough");
const madeUp = [...ten.slice(0, 5), ...[6, 7, 8].map((i) => leak(i, { productId: null }))];
assert.equal(isRetired(set(madeUp), catalogOf(5), "2027-02-27"), false, "unlisted numbers count for 30 days");
assert.equal(isRetired(set(madeUp), catalogOf(5), "2027-02-28"), true, "then not anymore");

const state = (cards) => ({ sets: [set(cards)], waiting: [], reveals: {}, retired: {} });
const early = settleReleased(state(ten), catalogOf(9, { subTypes: null }), "2027-01-30");
assert.deepEqual([early.sets, early.retired], [[], { EB99: "2027-01-30" }]);
assert.deepEqual(early.reveals[number(1)], { revealedOn: "2027-01-02", subTypes: "Navy" }, "keeps the date, and types the catalog lacks");
assert.deepEqual(early.waiting.map((w) => w.card.cardNumber), [number(10)], "the last card waits");
assert.deepEqual(early.missing, []);
const known = settleReleased(state([leak(1), leak(2, { isRevealDate: undefined })]), catalogOf(2), "2027-01-30");
assert.deepEqual(known.reveals, { [number(1)]: { revealedOn: "2027-01-02" } }, "no listing dates, and no types the catalog has");
const showedUp = settleReleased(early, catalogOf(10), "2027-02-05");
assert.ok(showedUp.reveals[number(10)] && showedUp.waiting.length === 0, "a late card is kept too");
const never = settleReleased(early, catalogOf(9), "2027-02-28");
assert.deepEqual([never.missing.length, never.waiting.length], [1, 0], "missing after 30 days: reported and removed");
assert.deepEqual(settleReleased(never, catalogOf(9), "2027-03-01").missing, [], "reported once");
const waiting = state(ten);
assert.deepEqual(settleReleased(waiting, [], "2027-06-30").sets, waiting.sets, "nothing is lost if the catalog is behind");

// ---- Pairs ----
const priceOf = (c) => c.marketPrice;
const moria = { cardNumber: "EB06-043", subTypes: "The Seven Warlords of the Sea / Thriller Bark Pirates" };
const sharedWith = (c, leaked) => typesOf(c.subTypes).filter((t) => typesOf(leaked.subTypes).includes(t)).length;
const pairs = findPairs(moria);
const cardsBy = (view, sort) => sortPairs(pairs[view], sort, priceOf).map((p) => p.card);
const [recommended, alts] = [cardsBy("recommended", "shared"), cardsBy("alts", "price")];
for (const type of typesOf(moria.subTypes)) {
  const numbers = new Set(catalogCards.filter((c) => typesOf(c.subTypes).includes(type) && !c.isAltArt && c.set !== "PROMO").map((c) => c.cardNumber));
  const paired = new Set(recommended.map((c) => c.cardNumber));
  const left = [...numbers].filter((n) => !paired.has(n) && !n.startsWith("P-"));
  assert.ok(numbers.size > 20 && left.length <= 2, `every ${type} card (${numbers.size}), missing ${left}`);
}
assert.deepEqual(typesOf("Straw Hat Crew Water Seven / Film"), ["Straw Hat Crew", "Water Seven", "Film"], "types run together");
assert.deepEqual(typesOf("Giant New Giant Pirates Elbaph"), ["Giant", "New Giant Pirates", "Elbaph"]);
assert.deepEqual(typesOf("Animal Straw Hat Crew Water Seven"), ["Animal", "Straw Hat Crew", "Water Seven"]);
assert.deepEqual(typesOf("Fake Straw Hat Crew"), ["Fake Straw Hat Crew"], "real names stay whole");
assert.ok([...recommended, ...alts].every((c) => sharedWith(c, moria) > 0), "every pair shares a type");
assert.ok(recommended.every((c) => !c.isAltArt), "regular versions only");
assert.equal(new Set(recommended.map((c) => c.cardNumber)).size, recommended.length, "each card once");
for (let i = 1; i < recommended.length; i++) assert.ok(sharedWith(recommended[i - 1], moria) >= sharedWith(recommended[i], moria), "most shared first");
assert.ok(alts.every((c, i) => i === 0 || (alts[i - 1].marketPrice ?? -1) >= (c.marketPrice ?? -1)), "highest price first");
for (const view of ["recommended", "alts"]) {
  const dates = cardsBy(view, "newest").map(releaseDateOf);
  assert.ok(dates.length > 20 && dates.every((d, i) => d && (i === 0 || dates[i - 1] >= d)), `${view}: newest release first`);
}
assert.equal(releaseDateOf({ set: "OP14EB04" }), "2026-01-16");
assert.ok(alts.every((c) => c.set !== "PROMO" && !/manga|super alt/i.test(c.name)), "no prize cards or mangas");
for (const tag of ["SP", "Alternate Art", "Parallel", "SP) (Gold", "Super Rare Alternate Art"]) assert.ok(isPlainAltArt({ name: `Nami (${tag})`, set: "OP09" }), tag);
for (const tag of ["Manga", "Alternate Art) (Manga", "Super Alternate Art", "Red Super Alternate Art", "Super Leader Alternate Art", "Holy Knights of God Super-Alt Art", "Full Art", "TR", "016"])
  assert.ok(!isPlainAltArt({ name: `Nami (${tag})`, set: "OP09" }), tag);
assert.ok(!isPlainAltArt({ name: "Nami (Parallel)", set: "ST38" }), "starter deck foils");
const released = catalogCards.find((c) => c.subTypes?.includes("Thriller Bark Pirates"));
assert.ok(!Object.values(findPairs(released)).flat().some((p) => p.card.cardNumber === released.cardNumber), "never itself");
assert.deepEqual(findPairs({ cardNumber: "X", subTypes: "Thriller Bark" }), { recommended: [], alts: [] }, "exact names only");
assert.deepEqual(findPairs({ cardNumber: "X", subTypes: null }), { recommended: [], alts: [] });

// ---- robots.txt ----
const site = "User-agent: BadBot\nDisallow: /\n\nUser-agent: *\nAllow: /cards/public\nDisallow: /cards # private\nDisallow: /*.json$\n";
assert.equal(isAllowed("User-Agent: *\nAllow: /\n", "/spoilers"), true);
assert.equal(isAllowed("", "/spoilers"), true);
assert.equal(isAllowed("User-agent: *\nDisallow:\n", "/spoilers"), true);
assert.equal(isAllowed("User-agent: *\nDisallow: /\n", "/spoilers"), false);
assert.equal(isAllowed(site, "/spoilers"), true, "another bot's rules don't apply");
assert.equal(isAllowed(site, "/cards/1"), false);
assert.equal(isAllowed(site, "/cards/public/1"), true, "the longest rule wins");
assert.equal(isAllowed(site, "/list.json"), false);
assert.equal(isAllowed(site, "/list.json5"), true);
assert.equal(isAllowed("User-agent: a\nUser-agent: OnePieceCardCatalog\nDisallow: /x\n\nUser-agent: *\nDisallow: /", "/y"), true, "our own group replaces *");

console.log(`Gecko Moria: ${recommended.length} pairs, ${alts.length} alt arts`);
console.log("All leak checks passed.");
