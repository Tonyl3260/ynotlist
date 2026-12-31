/**
 * Saves each card's market price by date, in one file per set, plus one for
 * all sealed products (SEALED.json). Run daily by
 * .github/workflows/update-prices.yml, which publishes the files to the public
 * `price-data` branch.
 *
 * Usage: tsx scripts/update-prices.ts <folder> [--backfill]
 *
 * Writes only prices from TCGCSV. It has
 * no access to Firebase, so nothing about a user can end up in the files.
 *
 * Each date is saved once, so running it again the same day changes nothing.
 * Days missed since the last run come from TCGCSV's archive.
 *
 * --backfill gets all past prices from the archive: daily for 90 days, then
 * weekly back to February 8, 2024. Their rules allow downloading each
 * archive once, so dates that are already saved are skipped, and progress is
 * saved after each one. Needs 7-Zip (`7z`).
 *
 * An archive day that's missing or bad is skipped, and remembered in
 * skipped-days.json so it isn't downloaded again. If TCGCSV refuses requests,
 * the run stops and keeps what it saved. Every run ends with a summary.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  addDays,
  CARRY_DAYS,
  DAILY_DAYS,
  dateOfDay,
  dayNumber,
  keptDates,
  onlyDates,
  weekOf,
  withDate,
  type SetPrices,
} from "../lib/price-history";
import { SEALED_SET } from "../lib/sealed";
import {
  downloadPriceArchive,
  isSealed,
  isSingleCard,
  loadTcgSets,
  lowestMarketPrice,
  RefusedError,
  waitForPrices,
  type Price,
  type TcgSet,
} from "./tcgcsv";

const FIRST_ARCHIVE = "2024-02-08";
const ONE_PIECE_CATEGORY = "68";
const EMPTY: SetPrices = { dates: [], prices: {} };
/** How far back each run looks for missed days. A longer outage is filled from where it began. */
const MISSED_DAYS = 14;
/** Dates and reasons only. Delete a line from it to try that day again. */
const SKIPPED_FILE = "skipped-days.json";
/** A newer archive may just not be out yet, so it isn't remembered as missing. */
const ARCHIVE_DELAY_DAYS = 3;
/** Failed downloads in a row before the run stops: then it's the site or the network, not one day. */
const MAX_FAILURES = 3;

const folder = process.argv[2];
if (!folder || folder.startsWith("--")) throw new Error("Usage: tsx scripts/update-prices.ts <folder> [--backfill]");
const backfill = process.argv.includes("--backfill");

const files = new Map<string, SetPrices>();
mkdirSync(folder, { recursive: true });
for (const name of readdirSync(folder)) {
  if (name.endsWith(".json") && name !== "latest.json" && name !== SKIPPED_FILE) {
    files.set(name.slice(0, -".json".length), JSON.parse(readFileSync(join(folder, name), "utf8")));
  }
}

/** The newest day's lowest listings, for latest.json. */
const latestPath = join(folder, "latest.json");
let low: SetPrices["low"] = existsSync(latestPath) ? JSON.parse(readFileSync(latestPath, "utf8")).low : undefined;

/** Each product's lowest listing in cents, from the same price row as its market price. */
function lowestListings(sets: TcgSet[]): Record<string, number> {
  const lowest: Record<string, number> = {};
  for (const set of sets) {
    const rows = new Map<number, Price[]>();
    for (const row of set.prices) rows.set(row.productId, [...(rows.get(row.productId) ?? []), row]);
    for (const [productId, own] of rows) {
      const price = lowestMarketPrice(own);
      if (typeof price?.lowPrice === "number") lowest[productId] = Math.round(price.lowPrice * 100);
    }
  }
  return lowest;
}

/** Date -> why its archive can't be used. Archives never change, so there's no point in trying again. */
const skippedPath = join(folder, SKIPPED_FILE);
const skipped: Record<string, string> = existsSync(skippedPath) ? JSON.parse(readFileSync(skippedPath, "utf8")) : {};

/** For the summary at the end. */
const savedNow: string[] = [];
const skippedNow: { date: string; reason: string }[] = [];
let stopReason = "";

const savedDates = () => new Set([...files.values()].flatMap((f) => f.dates));

/** One archive didn't download, e.g. a server error. */
class DownloadError extends Error {}
/** There's no point in trying more archives in this run. */
class StopError extends Error {}

type DayPrices = Map<string, Map<number, number>>;

/** One date's prices in cents, by set, with all sealed products as one. Nothing is saved yet. */
function collect(sets: TcgSet[], rowsOf: (set: TcgSet) => Price[]): DayPrices {
  const day: DayPrices = new Map();
  for (const set of sets) {
    const rows = new Map<number, Price[]>();
    for (const row of rowsOf(set)) rows.set(row.productId, [...(rows.get(row.productId) ?? []), row]);
    // Several groups share the promo set.
    const save = (code: string, products: TcgSet["products"]) => {
      const cents = day.get(code) ?? new Map<number, number>();
      for (const { productId } of products) {
        const price = lowestMarketPrice(rows.get(productId) ?? []);
        if (price) cents.set(productId, Math.round(price.marketPrice! * 100));
      }
      if (cents.size > 0) day.set(code, cents);
    };
    save(set.code, set.products.filter(isSingleCard));
    save(SEALED_SET, set.products.filter(isSealed));
  }
  return day;
}

const countPrices = (day: DayPrices) => [...day.values()].reduce((sum, cents) => sum + cents.size, 0);

/** What's saved for a date: how many prices, and in which sets. */
function savedOn(date: string): { count: number; sets: string[] } {
  let count = 0;
  const sets: string[] = [];
  for (const [code, { dates, prices }] of files) {
    const i = dates.indexOf(date);
    const priced = i < 0 ? 0 : Object.values(prices).filter((row) => row[i] !== null).length;
    if (priced > 0) sets.push(code);
    count += priced;
  }
  return { count, sets };
}

/** A day whose prices can't be used. Nothing from it is saved. */
class BadDayError extends Error {}

/**
 * Throws before anything is saved if a day looks incomplete, judged by the
 * closest day that's already there. Old archives (`isOld`) can hold far
 * fewer cards, since most sets weren't out yet.
 */
function checkComplete(date: string, day: DayPrices, isOld = false) {
  const fail = (reason: string) => {
    throw new BadDayError(`its prices look incomplete: ${reason}`);
  };
  const count = countPrices(day);
  if (count === 0) fail("no card has one");
  const distance = (d: string) => Math.abs(dayNumber(d) - dayNumber(date));
  const closest = [...savedDates()].sort((a, b) => distance(a) - distance(b))[0];
  if (!closest) return;
  const known = savedOn(closest);
  if (count < known.count * (isOld ? 0.5 : 0.9)) fail(`${count} prices, but ${closest} has ${known.count}`);
  // A set released in between can be missing from the earlier day.
  const gone = known.sets.filter((code) => !day.has(code));
  if (!isOld && date > closest && gone.length > 0) fail(`nothing for ${gone.join(", ")}`);
}

function store(date: string, day: DayPrices) {
  for (const [code, cents] of day) files.set(code, withDate(files.get(code) ?? EMPTY, date, cents));
  save();
  savedNow.push(date);
  console.log(`${date}: saved ${countPrices(day)} prices in ${day.size} sets`);
}

let reported = false;

/** Tells the workflow there's something to publish, even if a later step fails. */
function reportChange() {
  if (!reported && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "changed=true\n");
  reported = true;
}

function save() {
  const all = [...savedDates()].sort();
  const latest = all[all.length - 1];
  const recent = all.filter((d) => d >= addDays(latest, -CARRY_DAYS));
  const combined: SetPrices = { dates: recent, prices: {} };
  for (const [code, file] of files) {
    const thinned = onlyDates(file, keptDates(file.dates, latest));
    files.set(code, thinned);
    Object.assign(combined.prices, onlyDates(thinned, recent).prices);
    writeFileSync(join(folder, `${code}.json`), JSON.stringify(thinned));
  }
  if (low?.date === latest) combined.low = low;
  writeFileSync(latestPath, JSON.stringify(combined));
  reportChange();
}

/** Null if the file isn't a list of prices. */
function readRows(path: string): Price[] | null {
  try {
    const body = JSON.parse(readFileSync(path, "utf8"));
    const rows = Array.isArray(body) ? body : body.results;
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

/** One Piece prices from one day's archive, by TCGplayer group. Null if there's no archive for that day. */
async function readArchive(date: string): Promise<Map<string, Price[]> | null> {
  const temp = mkdtempSync(join(tmpdir(), "ynotlist-prices-"));
  try {
    const archive = join(temp, "prices.7z");
    const isFound = await downloadPriceArchive(date, archive).catch((err) => {
      if (err instanceof RefusedError) throw err;
      throw new DownloadError(`its download failed: ${err instanceof Error ? err.message : err}`);
    });
    if (!isFound) return null;
    const out = join(temp, "out");
    const { status, error, stderr } = spawnSync(
      "7z",
      ["x", "-y", `-o${out}`, archive, `${date}/${ONE_PIECE_CATEGORY}`],
      { encoding: "utf8" }
    );
    if (error) throw new Error(`7-Zip didn't start. Is 7z installed? ${error.message}`);
    if (status !== 0) throw new BadDayError(`its archive can't be opened: ${stderr.trim().split("\n")[0].slice(0, 120)}`);
    const category = join(out, date, ONE_PIECE_CATEGORY);
    if (!existsSync(category)) throw new BadDayError("its archive has no One Piece prices");
    const byGroup = new Map<string, Price[]>();
    for (const group of readdirSync(category)) {
      const rows = readRows(join(category, group, "prices"));
      if (!rows) throw new BadDayError("its archive isn't in the expected format");
      byGroup.set(group, rows);
    }
    return byGroup;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

function skip(date: string, reason: string, remember: boolean) {
  console.log(`${date}: skipped, ${reason}`);
  skippedNow.push({ date, reason });
  if (!remember) return;
  skipped[date] = reason;
  const sorted = Object.fromEntries(Object.entries(skipped).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(skippedPath, JSON.stringify(sorted, null, 2));
  reportChange();
}

let failuresInARow = 0;

/**
 * Saves one past day, or skips it if its archive is missing or bad. Throws
 * only if the rest can't be downloaded either. True if it was saved.
 */
async function addFromArchive(sets: TcgSet[], date: string, isOld: boolean): Promise<boolean> {
  if (skipped[date]) return false;
  let byGroup: Map<string, Price[]> | null;
  try {
    byGroup = await readArchive(date);
    failuresInARow = 0;
    if (!byGroup) {
      const isFinal = date <= addDays(new Date().toISOString().slice(0, 10), -ARCHIVE_DELAY_DAYS);
      skip(date, "TCGCSV has no archive for it", isFinal);
      return false;
    }
    const day = collect(sets, (set) => byGroup!.get(String(set.groupId)) ?? []);
    checkComplete(date, day, isOld);
    store(date, day);
    return true;
  } catch (err) {
    if (err instanceof BadDayError) {
      failuresInARow = 0;
      skip(date, err.message, true);
      return false;
    }
    if (!(err instanceof DownloadError)) throw err;
    // Could work next time, so it isn't remembered.
    skip(date, err.message, false);
    if (++failuresInARow >= MAX_FAILURES) throw new StopError(`${MAX_FAILURES} downloads in a row failed`);
    return false;
  }
}

/** Everything from the archive, until it's done or TCGCSV can't be reached. What's saved by then is kept. */
async function addPastDays(work: () => Promise<void>) {
  try {
    await work();
  } catch (err) {
    if (!(err instanceof RefusedError || err instanceof StopError)) throw err;
    stopReason = err.message;
  }
}

async function backfillFrom(sets: TcgSet[], latest: string) {
  const dailyFrom = addDays(latest, 1 - DAILY_DAYS);
  const saved = savedDates();

  // Newest first, so the shorter ranges work even if this stops partway.
  for (let date = addDays(latest, -1); date >= dailyFrom; date = addDays(date, -1)) {
    if (!saved.has(date)) await addFromArchive(sets, date, true);
  }
  const savedWeeks = new Set([...saved].map(weekOf));
  for (let week = weekOf(dailyFrom); week >= weekOf(FIRST_ARCHIVE); week--) {
    if (savedWeeks.has(week)) continue;
    // The first day of the week, or the next one if that archive is missing or bad.
    for (let day = week * 7; day < week * 7 + 3; day++) {
      const date = dateOfDay(day);
      if (date < FIRST_ARCHIVE) continue;
      if (date >= dailyFrom || (await addFromArchive(sets, date, true))) break;
    }
  }
}

async function main() {
  const latest = await waitForPrices();
  const before = [...savedDates()].sort();
  const newest = before.at(-1);

  // Days between two saved ones, or since the last run. On the first run there are none.
  const missed: string[] = [];
  if (newest) {
    const lookBack = newest < addDays(latest, -MISSED_DAYS) ? newest : addDays(latest, -MISSED_DAYS);
    // Not before the first saved day, or past what's kept daily.
    const start = [before[0], addDays(latest, 1 - DAILY_DAYS), lookBack].sort().at(-1)!;
    for (let date = start; date < latest; date = addDays(date, 1)) if (!before.includes(date) && !skipped[date]) missed.push(date);
  }
  if (before.includes(latest) && missed.length === 0 && !backfill) {
    console.log(`Prices for ${latest} are already saved: ${summary(latest)}. Nothing to do.`);
    return;
  }

  const sets = await loadTcgSets();
  if (!before.includes(latest)) {
    const day = collect(sets, (set) => set.prices);
    checkComplete(latest, day);
    low = { date: latest, prices: lowestListings(sets) };
    store(latest, day);
  }
  // Today's are safe by now, so a bad archive can't hold them up.
  await addPastDays(async () => {
    for (const date of missed) await addFromArchive(sets, date, false);
    if (backfill) await backfillFrom(sets, latest);
  });
}

/** Days saved, days skipped and why, and the oldest date. In the log, and on the run's page on GitHub. */
function printSummary() {
  const all = [...savedDates()].sort();
  const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  const known = Object.keys(skipped).length - skippedNow.filter((s) => skipped[s.date]).length;
  const lines = [
    `Saved in this run: ${days(savedNow.length)}`,
    `Skipped in this run: ${days(skippedNow.length)}`,
    ...skippedNow.map(({ date, reason }) => `  - ${date}: ${reason}${skipped[date] ? "" : " (will be tried again)"}`),
    `Skipped before and not downloaded again: ${days(known)}`,
    `Oldest date saved: ${all[0] ?? "none"}`,
    `Newest date saved: ${all.at(-1) ?? "none"}`,
    `Saved in all: ${days(all.length)}`,
  ];
  if (stopReason) {
    lines.unshift(
      `STOPPED EARLY: ${stopReason}. Everything saved so far is kept. ` +
        "Wait at least an hour, then run it again and it continues from here."
    );
  }
  console.log(`\nSummary\n${lines.join("\n")}`);
  if (!process.env.GITHUB_ACTIONS) return;
  if (stopReason) console.log(`::warning::${lines[0]}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    const list = lines.map((l) => (l.startsWith("  ") ? l : `- ${l}`)).join("\n");
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Card prices\n\n${list}\n`);
  }
}

function summary(date: string): string {
  const { count, sets } = savedOn(date);
  return `${count} prices in ${sets.length} sets`;
}

main().then(printSummary, (err) => {
  console.error(err);
  printSummary();
  // Shown at the top of the run on GitHub.
  const message = err instanceof Error ? err.message : String(err);
  const notSaved = err instanceof BadDayError ? "Today's prices weren't saved: " : "";
  if (process.env.GITHUB_ACTIONS) console.log(`::error::${notSaved}${message}`);
  process.exit(1);
});
