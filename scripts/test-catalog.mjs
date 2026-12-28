// Pure-logic tests for lib/catalog.ts and lib/excluded-sets.ts — no server,
// no emulator. Run with: npm run test-catalog
//
// NOTE: requires data/cards.json to be regenerated (npm run fetch-cards)
// against the current exclusion rules, or the exclusion-related assertions
// below will fail against stale data.
import assert from "node:assert/strict";
import {
  catalogRarities,
  catalogCards,
  computeOwnedByCardNumber,
  filterCatalog,
  groupCardsBySets,
  getCanonicalCards,
  getMissingPlayables,
  isAltVersion,
  isChaseCard,
  planBaseMerges,
  planPrintingReview,
  resolveCatalogCard,
  splitSubTypes,
  TARGET_OWNED_COPIES,
  targetCopies,
} from "../lib/catalog.ts";
import { isExcludedCard, isExcludedCardNumber } from "../lib/excluded-sets.ts";
import { classifyCardNumberForBlocks, isTrackedCard, PROTECTED_GROUP_CODE, REPRINTED_AS_BLOCK_4, rotationBlock, SPECIAL_SETS } from "../lib/blocks.ts";
import { movingCards } from "../lib/movers.ts";
import { artVersion, hasAltArtTag, hasVersionTag, pickBasePrinting, plainName, stripVersionTags, versionKey } from "../lib/printings.ts";
import { cardSearch } from "../lib/search.ts";
import { sortCards } from "../lib/sort.ts";
import { getTcgplayerLink } from "../lib/tcgplayer.ts";
import { listPrintings } from "./tcgcsv.ts";

// ============================================================
// lib/excluded-sets.ts
// ============================================================

// OP01-08 / ST01-20 are excluded by card NUMBER, regardless of release set
// (catches reprints in later products).
assert.equal(isExcludedCardNumber("OP01-120"), true, "OP01 card number excluded");
assert.equal(isExcludedCardNumber("ST15-002"), true, "ST15 card number excluded");
assert.equal(isExcludedCardNumber("OP09-004"), false, "OP09 card number NOT excluded");
assert.equal(isExcludedCardNumber("ST23-001"), false, "ST23 (outside 01-20) NOT excluded");
console.log("PASS: isExcludedCardNumber matches OP01-08/ST01-20 by number only");

// A reprint of an excluded number, listed under a non-excluded release set,
// is still excluded (this is the real PRB-01/ST-16 scenario).
assert.equal(isExcludedCard("PRB-01", "OP02-004"), true, "PRB-01 reprint of OP02-004 excluded by number");
assert.equal(isExcludedCard("ST-16", "ST11-004"), true, "ST-16 reprint of ST11-004 excluded by number");
console.log("PASS: reprints of excluded numbers are excluded regardless of release set");

// EB01/PRB01 are excluded by release set only — their own numbering
// (PRB01-xxx, P-xxx, EB01-xxx) isn't itself in the strict number list.
assert.equal(isExcludedCardNumber("PRB01-008"), false, "PRB01's own numbering isn't in the strict number list");
assert.equal(isExcludedCard("PRB-01", "PRB01-008"), true, "but PRB-01 release set is blanket-excluded");
assert.equal(isExcludedCard("EB-01", "EB01-006"), true, "EB-01 release set is blanket-excluded");
console.log("PASS: EB01/PRB01 excluded by release set even for their own numbering");

// A card NOT from any excluded release set or number passes.
assert.equal(isExcludedCard("OP-09", "OP09-004"), false, "OP09 card from OP09 release passes");
console.log("PASS: non-excluded cards pass");

// ============================================================
// lib/catalog.ts — getCanonicalCards
// ============================================================

const canonical = getCanonicalCards();
console.log("Canonical card count:", canonical.length);
assert.ok(canonical.length > 0, "should have canonical cards");
assert.ok(catalogCards.every(isTrackedCard), "only the catalog's rarities");
assert.equal(isTrackedCard({ cardNumber: "OP09-034", rarity: "R" }), true, "rares count in every set");
assert.equal(isTrackedCard({ cardNumber: "OP09-034", rarity: "UC" }), true);
assert.equal(isTrackedCard({ cardNumber: "OP09-034", rarity: "PR" }), true, "promos are in the catalog");
assert.equal(isTrackedCard({ cardNumber: "OP09-034", rarity: "TR" }), false, "Treasure Rares get their card's own rarity");
assert.equal(isTrackedCard({ cardNumber: "ST15-002", rarity: "SR" }), true, "ST15-20 are in the catalog");
assert.deepEqual(catalogRarities, ["L", "C", "UC", "R", "SR", "SEC", "PR", "DON!!"], "if any are missing, run: npm run fetch-cards");
assert.ok(canonical.some((c) => c.rarity === "L"), "leaders can be imported");
assert.ok(!canonical.some((c) => /^(P|DON)-/.test(c.cardNumber)), "promos and DON!! cards are never imported");
const rareSets = new Set(canonical.filter((c) => c.rarity === "R").map((c) => c.cardNumber.split("-")[0]));
for (const set of [...SPECIAL_SETS, "OP01", "OP09", "OP13"]) {
  assert.ok(rareSets.has(set), `rares from ${set} — if not, run: npm run fetch-cards`);
}
console.log("PASS: rares are tracked from every set");

const numbers = canonical.map((c) => c.cardNumber);
assert.equal(new Set(numbers).size, numbers.length, "no duplicate card numbers in canonical list");

// The sync target now includes every set — OP01-08, ST01-20, EB01, and
// PRB01 are no longer excluded from Playables sync eligibility (only the
// catalog-generation step ever filtered by set, and it only filters by
// rarity now too — see lib/excluded-sets.ts's module comment).
if (canonical.some((c) => isExcludedCardNumber(c.cardNumber))) {
  console.log("PASS: canonical list includes cards from the historically-excluded sets (OP01-08/ST01-20)");
} else {
  console.log(
    "NOTE: no canonical card happened to have an OP01-08/ST01-20 number in this data — not a failure, just nothing to exercise this case against."
  );
}

assert.ok(canonical.every((c) => !c.hasBase || !hasVersionTag(c.name)), "no tagged printing is ever picked as a base");
assert.ok(
  canonical.every((c) => c.hasBase || c.marketPrice === null),
  "numbers with no base version carry no price"
);
console.log("PASS: canonical entries are base printings; without one:", canonical.filter((c) => !c.hasBase).map((c) => c.cardNumber).join(", ") || "none");

// ============================================================
// Printing identity and base selection
// ============================================================

const keys = catalogCards.map((c) => c.printingKey);
assert.ok(keys.every(Boolean), "every card has a printingKey — if not, run: npm run fetch-cards");
assert.equal(new Set(keys).size, keys.length, "printingKey is unique");
console.log("PASS: printingKey is unique across the catalog");

for (const tagged of ["X (SP)", "X (012) (Parallel)", "X (Super Alternate Art)", "X (Full Art)", "X (Wanted Poster)", "X (SP) (Gold)", "X (Reprint)"]) {
  assert.equal(hasVersionTag(tagged), true, tagged);
}
for (const plain of ["Shanks (004)", "Enel (OP15-118)", "Mr.2.Bon.Kurei (Bentham)", "Law & Bepo"]) {
  assert.equal(hasVersionTag(plain), false, plain);
}
assert.equal(hasAltArtTag("X (Reprint)"), false, "a reprint isn't alt art");
assert.equal(stripVersionTags("Sabo (120) (SP)"), "Sabo (120)");
console.log("PASS: version tags are told apart from card numbers and character names");

const printing = (name, set) => ({ cardNumber: "OP15-001", name, set });
assert.equal(
  pickBasePrinting([printing("A", "OP18"), printing("A (001)", "OP15EB04"), printing("A (SP)", "OP15EB04")]).set,
  "OP15EB04",
  "the base is the untagged printing from the number's own set"
);
assert.equal(pickBasePrinting([printing("A", "OP18"), printing("A (SP)", "OP15")]), null, "no substitute from another set");
assert.equal(pickBasePrinting([printing("A", "OP15"), printing("A", "OP15EB04")]), null, "two candidates -> flagged, not guessed");
assert.equal(plainName("Sabo - PRB02-014 (Alternate Art)"), plainName("Sabo (014)"));
console.log("PASS: pickBasePrinting needs an untagged card from the number's own set");

// ============================================================
// TCGCSV products and TCGplayer links
// ============================================================

assert.equal(versionKey("Enel (OP15-118)"), "");
assert.equal(versionKey("Jack (Parallel) - Two Legends (OP08)"), "parallel");
assert.equal(versionKey("Loki (Alternate Art) (Gold)"), versionKey("Loki (Gold) (Alternate Art)"));

const product = (productId, name, rarity = "SR") => ({
  productId,
  name,
  url: "u" + productId,
  imageUrl: `https://img/${productId}_200w.jpg`,
  extendedData: rarity ? [{ name: "Number", value: "X-001" }, { name: "Rarity", value: rarity }] : [],
});
const listed = listPrintings(
  {
    code: "OP99",
    name: "Test",
    products: [product(1, "Marco"), product(2, "Marco (SP)"), product(3, "Marco (TR)", "TR"), product(4, "Booster Box", null)],
    prices: [
      { productId: 1, marketPrice: 4, lowPrice: 2, subTypeName: "Foil" },
      { productId: 1, marketPrice: 3, lowPrice: 1, subTypeName: "Normal" },
    ],
    priceDate: "2026-01-01",
  },
  ["SR", "SEC"]
);
assert.deepEqual(listed.map((p) => [p.productId, p.marketPrice, p.lowPrice]), [[1, 3, 1], [2, null, null]]);
assert.equal(listed[0].imageUrl, "https://img/1_400w.jpg");
const treasures = listPrintings(
  { code: "OP99", name: "Test", products: [product(1, "Marco (TR)", "TR"), product(2, "Marco", "TR")], prices: [], priceDate: "2026-01-01" },
  ["TR"]
);
assert.deepEqual(treasures.map((p) => p.name), ["Marco (TR)", "Marco (TR)"], "always tagged, so never taken for the base");
const namiTr = catalogCards.find((c) => c.productId === 541664);
assert.deepEqual([namiTr?.cardNumber, namiTr?.set, namiTr?.rarity, namiTr?.isAltArt], ["ST01-007", "OP06", "C", true], "Nami (TR) is an alt art — if it's missing, run: npm run fetch-cards");
console.log("PASS: listPrintings keeps SR/SEC products, with the cheaper price row or none");

const productIds = catalogCards.map((c) => c.productId);
assert.ok(productIds.every(Boolean), "every card has a productId — if not, run: npm run fetch-cards");
assert.equal(new Set(productIds).size, productIds.length, "productId is unique");
const findCard = (cardNumber, name) => catalogCards.find((c) => c.cardNumber === cardNumber && c.name === name);
const byId = (productId) => catalogCards.find((c) => c.productId === productId);
const marco = byId(653589);
const marcoAlt = byId(653586);
assert.equal(marco.cardNumber, "PRB02-008");
assert.equal(marcoAlt.cardNumber, "PRB02-008");
const lawIds = ["Law & Bepo", "Law & Bepo (SP)"].map((name) => findCard("ST24-004", name).productId);
assert.ok(lawIds.every(Boolean), "both Law & Bepo printings are matched");
assert.notEqual(lawIds[0], lawIds[1]);
console.log(`PASS: Marco and Law & Bepo have the right products. Marco is $${marco.marketPrice} (expect about $4)`);

assert.match(getTcgplayerLink(marcoAlt, marcoAlt).url, /product\/653586/);
const searchLink = getTcgplayerLink({ ...marcoAlt, productId: null }, {});
assert.equal(searchLink.label, "Search TCGplayer");
assert.equal(new URL(searchLink.url).searchParams.get("q"), "PRB02-008 Alternate Art");
assert.equal(new URL(getTcgplayerLink(null, { name: "Marco" }).url).searchParams.get("q"), "Marco");
assert.equal(getTcgplayerLink(null, {}), null);
console.log("PASS: links are exact when matched, a search when not, and absent with nothing to search");

// The original bug: ST24-004's SP and regular SR share card_image_id.
const lawSp = catalogCards.find((c) => c.cardNumber === "ST24-004" && c.name === "Law & Bepo (SP)");
const lawBase = canonical.find((c) => c.cardNumber === "ST24-004");
assert.ok(lawSp, "the SP is in the catalog");
assert.equal(lawBase.name, "Law & Bepo");
assert.equal(lawBase.set, "ST24");
console.log("PASS: sync picks the regular Law & Bepo");

const savedSp = { id: "a", status: "active", cardNumber: "ST24-004", name: lawSp.name, imageUrl: lawSp.imageUrl, cardImageId: "ST24-004", copiesWanted: 4, copiesAcquired: 0 };
assert.equal(resolveCatalogCard(savedSp).printingKey, lawSp.printingKey, "an older saved SP still resolves to the SP");
const review = planPrintingReview([
  { ...savedSp, section: "playables", source: "sync" },
  { ...savedSp, id: "b", section: "aa_wishlist" },
  { ...savedSp, id: "c", section: "aa_wishlist", name: "Renamed by hand" },
  { ...savedSp, id: "d", section: "aa_wishlist", printingKey: lawSp.printingKey },
  { id: "e", section: "aa_wishlist", status: "active", imageBase64: "x", cardNumber: "ST24-004", copiesWanted: 1, copiesAcquired: 0 },
]);
assert.deepEqual(review.confirmed.map((s) => [s.card.id, s.to.name]), [["b", "Law & Bepo (SP)"], ["d", "Law & Bepo (SP)"]], "a wishlisted SP stays an SP; a saved printingKey gets its productId");
assert.deepEqual(review.unclear.map((s) => s.card.id), ["c", "e"], "a name mismatch and a pasted card are listed, not guessed");
console.log("PASS: planPrintingReview confirms and flags the right cards, and leaves base merges to planBaseMerges");

// The Sabo bug: optcgapi had no base, only a stale row mislabeled "(SP)".
const sabos = catalogCards.filter((c) => c.cardNumber === "OP13-120");
assert.deepEqual(sabos.map((c) => c.productId).sort(), [657410, 657411, 657412, 657413, 657414], "all 5 versions, no bogus SP");
const saboBase = canonical.find((c) => c.cardNumber === "OP13-120");
assert.equal(saboBase.productId, 657410);
console.log(`PASS: Sabo OP13-120 has 5 versions and its base is 657410 at $${saboBase.marketPrice} (expect about $1.21)`);

const playable = (id, fields) => ({ id, section: "playables", status: "active", copiesWanted: 4, copiesAcquired: 0, imageUrl: "x", ...fields });
const staleSabo = { cardNumber: "OP13-120", name: "Sabo (120) (SP)", printingKey: "OP13-120~~OP13~~Sabo (120) (SP)" };
const parallelSabo = { cardNumber: "OP13-120", name: "Sabo (120) (Parallel)", productId: 657413 };
const summary = (plan) => plan.merges.map((m) => [m.base.productId, m.cards.map((c) => c.id), m.keep?.id ?? null, m.copiesWanted, m.copiesAcquired]);
const merge = (...cards) => summary(planBaseMerges(cards));

assert.deepEqual(merge(playable("a", staleSabo), playable("b", parallelSabo)), [[657410, ["a", "b"], "a", 4, 0]], "duplicates become one, not 4 + 4");
assert.deepEqual(
  merge(playable("a", { ...staleSabo, copiesAcquired: 1 }), playable("b", parallelSabo), { ...playable("c", parallelSabo), status: "completed", copiesWanted: 2, copiesAcquired: 2 }),
  [[657410, ["a", "b"], "a", 2, 1]],
  "owned copies are kept: 2 completed + 1 recorded leaves 1 needed"
);
assert.deepEqual(
  merge(playable("a", staleSabo), playable("b", parallelSabo), { ...playable("c", parallelSabo), status: "completed", copiesAcquired: 4 }),
  [[657410, ["a", "b"], null, 0, 0]],
  "nothing is kept when 4 are already owned"
);
assert.deepEqual(merge(playable("a", { ...parallelSabo, copiesWanted: 2 })), [[657410, ["a"], "a", 2, 0]], "a single wrong version keeps its counts");
assert.deepEqual(merge(playable("a", { ...staleSabo, productId: 657410 })), [], "a lone base entry is left alone");
assert.deepEqual(merge({ ...playable("a", staleSabo), section: "aa_wishlist" }, { ...playable("b", parallelSabo), section: "aa_wishlist" }), [], "Wishlist is never touched");
assert.deepEqual(merge(playable("a", { ...parallelSabo, chosenVersion: true })), [], "a version picked in the popout is kept");
assert.deepEqual(
  merge(playable("a", staleSabo), playable("b", { ...parallelSabo, chosenVersion: true })),
  [[657413, ["a", "b"], "b", 4, 0]],
  "duplicates merge into the picked version"
);
assert.equal(isAltVersion(parallelSabo), true);
assert.equal(isAltVersion({ cardNumber: "OP13-120", name: "Sabo (120)", productId: 657410 }), false);
assert.equal(merge(playable("a", { ...savedSp, id: "a" }))[0][0], lawBase.productId, "Law & Bepo (SP) moves to the regular version");
console.log("PASS: planBaseMerges leaves one base entry per number and keeps owned copies");

// ============================================================
// lib/blocks.ts — classifyCardNumberForBlocks
// ============================================================

const BOTH_OFF = { excludeBlock1: false, excludeBlock2: false };
const BOTH_ON = { excludeBlock1: true, excludeBlock2: true };

// A card not in either block is never hidden or re-grouped, regardless of settings.
assert.equal(classifyCardNumberForBlocks("OP09-004", BOTH_ON), "OP09", "OP09 (no block) keeps its own code");
assert.equal(classifyCardNumberForBlocks("OP09-004", BOTH_OFF), "OP09", "OP09 (no block) unaffected by toggles");

// A Block 1 card shows under its own code when the block is off, is
// hidden (null) when on and not protected, and shows as the protected
// pseudo-group when on and protected.
assert.equal(classifyCardNumberForBlocks("OP01-050", BOTH_OFF), "OP01", "Block 1 card visible when block is off");
assert.equal(classifyCardNumberForBlocks("OP01-050", BOTH_ON), null, "non-protected Block 1 card hidden when block is on");
assert.equal(
  classifyCardNumberForBlocks("OP01-016", BOTH_ON),
  PROTECTED_GROUP_CODE,
  "protected Block 1 card regrouped as protected when block is on"
);
assert.equal(
  classifyCardNumberForBlocks("OP01-016", BOTH_OFF),
  "OP01",
  "protected card shows under its own code when its block is off"
);

// Same for Block 2.
assert.equal(classifyCardNumberForBlocks("EB01-050", BOTH_ON), null, "non-protected Block 2 (EB01) card hidden when block is on");
assert.equal(
  classifyCardNumberForBlocks("EB01-006", BOTH_ON),
  PROTECTED_GROUP_CODE,
  "protected Block 2 card regrouped as protected when block is on"
);
console.log("PASS: classifyCardNumberForBlocks hides/regroups by block + protected status correctly");

// Discover's "Hide blocks".
for (const [number, block] of Object.entries({
  "OP01-050": "1", "ST09-001": "1", "P-040": "1", "OP05-001": "2", "EB01-050": "2", "ST14-001": "2", "P-041": "2", "P-071": "3",
  "OP12-001": "3", "PRB02-008": "3", "ST28-001": "3", "OP15-001": "4", "EB04-001": "4", "ST29-001": "4", "P-119": "4",
  "OP16-001": "5", "ST30-001": "5", "OP19-001": "5", "P-120": "5", "OP17-118": null, "???": null, "DON-655110": null, "OP01-016": null, "OP13-118": null,
})) assert.equal(rotationBlock(number), block, `${number} is in block ${block}`);
const inPrb02 = new Set(catalogCards.filter((c) => c.set === "PRB02").map((c) => c.cardNumber));
assert.ok([...REPRINTED_AS_BLOCK_4].every((n) => inPrb02.has(n)), "every one listed really is in PRB02");
const withoutBlock1 = filterCatalog(catalogCards, { query: "", rarity: [], set: [], color: [], subTypes: [], hideBlocks: ["1"] });
const shownNumbers = new Set(withoutBlock1.map((c) => c.cardNumber));
assert.ok([...inPrb02].every((n) => shownNumbers.has(n)), "hiding Block 1 keeps every card reprinted in PRB02");
assert.ok(!shownNumbers.has("OP01-050"), "and hides the rest of it");
console.log("PASS: hiding a block follows Bandai's rotation, and keeps Block 1 cards reprinted in PRB02");


// ============================================================
// lib/catalog.ts — computeOwnedByCardNumber
// ============================================================

const owned = computeOwnedByCardNumber([
  { cardNumber: "OP09-004", copiesAcquired: 2 },
  { cardNumber: "OP09-004", copiesAcquired: 1 },
  { cardNumber: "OP09-004", copiesAcquired: 1, excludeFromPlayset: true },
  { cardNumber: "OP10-005", copiesAcquired: 0 },
  { cardNumber: undefined, copiesAcquired: 99 },
]);
assert.equal(owned.get("OP09-004"), 3, "sums copies across cards with the same number, without excluded alts");
assert.equal(owned.get("OP10-005"), 0, "zero-acquired card still recorded");
assert.equal(owned.has(undefined), false, "cards with no cardNumber are ignored");
console.log("PASS: computeOwnedByCardNumber sums correctly and ignores numberless cards");

// ============================================================
// lib/catalog.ts — getMissingPlayables
// ============================================================

const allMissing = getMissingPlayables([]);
assert.equal(allMissing.length, canonical.length, "with no user cards, everything is missing");
assert.ok(
  allMissing.every((c) => c.copiesWanted === (c.rarity === "L" ? 1 : TARGET_OWNED_COPIES) && c.owned === 0),
  `every card wants the full ${TARGET_OWNED_COPIES} (leaders 1) when owned is 0`
);
console.log("PASS: empty user cards -> all canonical cards missing, wanting the full target");

const leader = canonical.find((c) => c.rarity === "L");
assert.equal(targetCopies(leader.cardNumber), 1);
assert.ok(
  !getMissingPlayables([
    { cardNumber: leader.cardNumber, section: "aa_wishlist", status: "completed", copiesAcquired: 1 },
  ]).some((c) => c.cardNumber === leader.cardNumber),
  "owning one copy of a leader is enough"
);
console.log("PASS: leaders want a single copy");

const target = canonical.find((c) => c.rarity !== "L");

// Owning some but fewer than the target: still eligible, but copiesWanted
// is the remaining deficit, not the full target again.
const partiallyOwned = getMissingPlayables([
  { cardNumber: target.cardNumber, section: "aa_wishlist", status: "completed", copiesAcquired: 2 },
]);
const partialEntry = partiallyOwned.find((c) => c.cardNumber === target.cardNumber);
assert.ok(partialEntry, "still eligible when owned < target");
assert.equal(partialEntry.copiesWanted, TARGET_OWNED_COPIES - 2, "copiesWanted is the remaining deficit");
console.log("PASS: owning some (but fewer than target) still adds the card with a topped-up copiesWanted");

// Owning the full target: excluded entirely.
const fullyOwned = getMissingPlayables([
  { cardNumber: target.cardNumber, section: "aa_wishlist", status: "completed", copiesAcquired: TARGET_OWNED_COPIES },
]);
assert.ok(!fullyOwned.some((c) => c.cardNumber === target.cardNumber), "owning the full target excludes the card");
console.log("PASS: owning the full target copies excludes the card");

// Already active in Playables: excluded (dedup guard), even if owned < target.
const alreadyQueued = getMissingPlayables([
  { cardNumber: target.cardNumber, section: "playables", status: "active", copiesAcquired: 0 },
]);
assert.ok(
  !alreadyQueued.some((c) => c.cardNumber === target.cardNumber),
  "existing active Playables card excludes its number even though owned is 0 (no duplicates)"
);
console.log("PASS: existing active Playables card excludes its number regardless of owned count");

// Owned count sums across sections, e.g. a partially-acquired Wishlist
// card plus a completed Rebuy card for the same number.
const summedAcrossSections = getMissingPlayables([
  { cardNumber: target.cardNumber, section: "aa_wishlist", status: "active", copiesAcquired: 1 },
  { cardNumber: target.cardNumber, section: "rebuy_dip", status: "completed", copiesAcquired: 1 },
]);
const summedEntry = summedAcrossSections.find((c) => c.cardNumber === target.cardNumber);
assert.ok(summedEntry, "still eligible");
assert.equal(summedEntry.copiesWanted, TARGET_OWNED_COPIES - 2, "owned sums across sections (1 + 1 = 2)");
console.log("PASS: owned copies sum across every section, not just one");

// Cards with no cardNumber are ignored safely.
const afterNoNumber = getMissingPlayables([{ cardNumber: undefined, section: "playables", status: "active", copiesAcquired: 1 }]);
assert.equal(afterNoNumber.length, canonical.length, "card with no number has no effect");
console.log("PASS: user card with no cardNumber is safely ignored");

// ============================================================
// lib/catalog.ts — splitSubTypes / subtype filtering
// ============================================================

assert.deepEqual(splitSubTypes("Straw Hat Crew / Supernovas"), ["Straw Hat Crew", "Supernovas"]);
assert.deepEqual(splitSubTypes("Land of Wano"), ["Land of Wano"], "single subtype, no slash");
assert.deepEqual(splitSubTypes(null), [], "null subTypes -> empty array");
assert.deepEqual(splitSubTypes(""), [], "empty string -> empty array");
console.log("PASS: splitSubTypes handles well-formed multi/single/empty subtype strings");

const subtypeFixtures = [
  { cardNumber: "X-001", name: "A", set: "OP09", setName: "", rarity: "R", color: null, cost: null, power: null, counter: null, attribute: null, subTypes: "Straw Hat Crew / Supernovas", cardText: null, marketPrice: null, priceDate: "", imageUrl: "", isAltArt: false },
  { cardNumber: "X-002", name: "B", set: "OP09", setName: "", rarity: "R", color: null, cost: null, power: null, counter: null, attribute: null, subTypes: "Animal Kingdom Pirates", cardText: null, marketPrice: null, priceDate: "", imageUrl: "", isAltArt: false },
];
const matchedOne = filterCatalog(subtypeFixtures, { query: "", rarity: "", set: "", color: "", subTypes: ["Supernovas"] });
assert.deepEqual(matchedOne.map((c) => c.cardNumber), ["X-001"], "subtype filter matches a card containing that token");
const matchedEither = filterCatalog(subtypeFixtures, { query: "", rarity: "", set: "", color: "", subTypes: ["Supernovas", "Animal Kingdom Pirates"] });
assert.equal(matchedEither.length, 2, "multiple selected subtypes OR together, not AND");
console.log("PASS: subtype filter matches by token and multiple selections OR together");

const nami = ["O-Nami (SP)", "OP06-101", "OP07"];
for (const query of ["nami op06", "OP06 nami", "op07 nami", "op06101", "op-06", "", "  "]) {
  assert.ok(cardSearch(query)(...nami), `"${query}" finds it`);
}
assert.ok(!cardSearch("nami op05")(...nami), "every word has to match");
assert.ok(!cardSearch("nami")(undefined, null), "missing fields don't match");
console.log("PASS: search matches every word in any order, with or without dashes");

// lib/movers.ts — one odd sale of an expensive card isn't a rise
const risingWith = (pricesFromEnd) => {
  const end = "2026-12-16";
  const priceAt = (card, date) => {
    if (card !== catalogCards[0]) return null;
    const daysAgo = (Date.parse(end) - Date.parse(date)) / 86_400_000;
    return pricesFromEnd[Math.min(daysAgo, pricesFromEnd.length - 1)];
  };
  return movingCards(priceAt, end, 7, "rising").length;
};
assert.equal(risingWith([7000, 7000, 7000, 5625]), 0, "an expensive card with one price change is left out");
assert.equal(risingWith([7000, 7000, 6200, 5625]), 1, "an expensive card with two price changes counts");
assert.equal(risingWith([70, 70, 70, 56]), 1, "one change is enough for a cheaper card");
console.log("PASS: expensive cards need more than one price change to be rising");

assert.equal(artVersion("Sabo (120) (Alternate Art)"), "AA");
assert.equal(artVersion("Nami (Full Art)"), "AA", "other special versions are AA");
assert.equal(artVersion("Monkey.D.Luffy (119) (SP) (Gold)"), "SP");
assert.equal(artVersion("Sabo (Alternate Art) (Manga)"), "Manga", "the rarest tag wins");
console.log("PASS: special versions are split into AA, SP and Manga");

// groupCardsBySets — older sets with only manga rares share one group
const savedAs = (cardNumber) => ({ id: cardNumber, cardNumber, section: "playables", status: "active" });
const groupsOf = (numbers, all = numbers) =>
  Object.fromEntries(groupCardsBySets(numbers.map(savedAs), all.map(savedAs)).map((g) => [g.setCode, g.cards.length]));
assert.deepEqual(groupsOf(["OP08-118", "OP05-069", "OP05-119", "OP09-118"]), { OP09: 1, [PROTECTED_GROUP_CODE]: 3 });
assert.deepEqual(groupsOf(["OP08-118", "OP05-069", "OP05-001"]), { OP05: 2, [PROTECTED_GROUP_CODE]: 1 }, "a set with other cards keeps its own group");
assert.deepEqual(groupsOf(["OP05-069"], ["OP05-069", "OP05-001"]), { OP05: 1 }, "filtering doesn't change a card's group");
console.log("PASS: older sets with only manga rares share one group");

// sortCards — date added, on the Buylist
const addedCards = [
  { name: "saving", cardNumber: "OP09-001", at: null },
  { name: "old", cardNumber: "OP10-001", at: 1 },
  { name: "new", cardNumber: "OP09-002", at: 3 },
  { name: "tie", cardNumber: "OP09-003", at: 3 },
];
const byDateAdded = (sort) => sortCards(addedCards, sort, () => null, { addedAtOf: (c) => c.at }).map((c) => c.name);
assert.deepEqual(byDateAdded("added-desc"), ["saving", "new", "tie", "old"]);
assert.deepEqual(byDateAdded("added-asc"), ["old", "new", "tie", "saving"]);
assert.deepEqual(
  sortCards(addedCards, "added-asc", () => null),
  sortCards(addedCards, "newest", () => null),
  "a page without dates goes by newest set"
);
console.log("PASS: cards sort by date added");

// isChaseCard — Discover's "Chase cards"
const chase = (name, rarity, set = "OP09") => isChaseCard({ name, rarity, set });
for (const rarity of ["SEC", "PR"]) assert.ok(chase("Sabo (120)", rarity), `every ${rarity} is a chase card`);
assert.ok(chase("Sabo (120) (Reprint)", "SEC"), "in any version");
assert.ok(chase("DON!! Card", "DON!!", "PROMO"), "anything in the promo set is a chase card");
for (const tag of ["Alternate Art", "Parallel", "Super Alternate Art", "Red Super Alternate Art", "Super Leader Alternate Art", "SP", "TR", "Wanted Poster", "Manga", "Full Art", "Heroine Leader", "Pandaman Art", "CS26-27 Regionals Season 2 Top 64"]) {
  for (const rarity of ["C", "UC", "R", "SR", "L"]) assert.ok(chase(`X (001) (${tag})`, rarity), `${tag} ${rarity} is a chase card`);
}
for (const name of ["X", "X (001)", "Nami (OP15-108)", "Mr.3 (Galdino)", "X (Reprint)", "X (Jolly Roger Foil)"]) {
  for (const rarity of ["C", "UC", "R", "SR", "L"]) assert.ok(!chase(name, rarity), `${name} ${rarity} isn't a chase card`);
}
const luffys = { query: "luffy", rarity: ["L"], set: [], color: ["Red"], subTypes: [] };
assert.deepEqual(
  filterCatalog(catalogCards, { ...luffys, chaseOnly: true }),
  filterCatalog(catalogCards, luffys).filter(isChaseCard),
  "works together with the search and other filters"
);
const allCards = { query: "", rarity: [], set: [], color: [], subTypes: [] };
assert.deepEqual(
  filterCatalog(catalogCards, { ...allCards, chaseOnly: true, chaseWithSr: true }),
  catalogCards.filter((c) => isChaseCard(c) || c.rarity === "SR"),
  "SRs can be added to the chase cards"
);
console.log("PASS: chase cards are SECs, promos and alt arts, with SRs if added");

console.log("\nAll catalog logic checks passed.");
