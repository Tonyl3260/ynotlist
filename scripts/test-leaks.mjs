// Checks when sets leave the Leaks page, which cards pair up, and how
// robots.txt files are read. No network or emulator. Run with: npm run test-leaks
import assert from "node:assert/strict";
import { catalogCards, splitSubTypes } from "../lib/catalog.ts";
import { findPairs } from "../lib/leak-pairs.ts";
import { isRetired, settleReleased } from "../lib/leak-rules.ts";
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
const sharedWith = (c, leaked) => splitSubTypes(c.subTypes).filter((t) => splitSubTypes(leaked.subTypes).includes(t)).length;
const { recommended, alts } = findPairs(moria, priceOf);
assert.equal(recommended.length, 12);
assert.equal(alts.length, 8);
assert.ok([...recommended, ...alts].every((c) => sharedWith(c, moria) > 0), "every pair shares a type");
assert.ok(recommended.every((c) => !c.isAltArt), "regular versions only");
assert.equal(new Set(recommended.map((c) => c.cardNumber)).size, 12, "each card once");
for (let i = 1; i < 12; i++) {
  const [a, b] = [recommended[i - 1], recommended[i]];
  const byShared = sharedWith(a, moria) - sharedWith(b, moria);
  assert.ok(byShared > 0 || (byShared === 0 && (a.marketPrice ?? -1) >= (b.marketPrice ?? -1)), "shared types, then price");
}
assert.ok(alts.every((c, i) => i === 0 || alts[i - 1].marketPrice >= c.marketPrice), "highest price first");
const released = catalogCards.find((c) => c.subTypes?.includes("Thriller Bark Pirates"));
assert.ok(![...Object.values(findPairs(released, priceOf))].flat().some((c) => c.cardNumber === released.cardNumber), "never itself");
assert.deepEqual(findPairs({ cardNumber: "X", subTypes: "Thriller Bark" }, priceOf), { recommended: [], alts: [] }, "exact names only");
assert.deepEqual(findPairs({ cardNumber: "X", subTypes: null }, priceOf), { recommended: [], alts: [] });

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

console.log("All leak checks passed.");
