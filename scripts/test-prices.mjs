// Checks the price file rules in lib/price-history.ts. No network, emulator
// or data files. Run with: npm run test-prices
import { getEbayLink } from "../lib/ebay.ts";
import assert from "node:assert/strict";
import { addDays, keptDates, onlyDates, priceAt, withDate } from "../lib/price-history.ts";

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

const latest = "2026-06-30";
const days = Array.from({ length: 365 }, (_, i) => addDays(latest, -i)).reverse();
const kept = keptDates(days, latest);
const daily = kept.filter((d) => d > addDays(latest, -90));
assert.equal(daily.length, 90, "every day for 90 days");
const weekly = kept.filter((d) => d <= addDays(latest, -90));
assert.ok(weekly.length >= 39 && weekly.length <= 41, `then one a week (${weekly.length})`);
assert.deepEqual(keptDates(kept, latest), kept, "thinning again changes nothing");

// ---- eBay searches, for cards with no price ----
const ebayQuery = (name, cardNumber) => new URL(getEbayLink({ name, cardNumber }).url).searchParams.get("_nkw");
assert.equal(ebayQuery("Charlotte Pudding (SP)", "OP08-058"), "One Piece OP08-058 SP");
assert.equal(ebayQuery("Tony Tony.Chopper (Alternate Art) (Manga)", "EB01-006"), "One Piece EB01-006 manga");
assert.equal(ebayQuery("Usopp (3-on-3 Cup) [Winner]", "OP01-004"), "One Piece OP01-004 winner");
assert.equal(ebayQuery("Roronoa Zoro (CS 25-26 3rd Place)", "ST21-015"), "One Piece ST21-015 3rd place");
assert.equal(ebayQuery("Mr. 9 (Full Art)", "EB01-037"), "One Piece EB01-037");
assert.equal(ebayQuery("DON!! Card (Championship 2024 World Final)", "DON-1"), "One Piece DON Card Championship 2024 World Final");
assert.equal(ebayQuery("My own card", undefined), "One Piece My own card");
assert.equal(getEbayLink({ name: " " }), null);

console.log("All price history checks passed.");
