/**
 * Saves each card's market price by date, in one file per set. Run daily by
 * .github/workflows/update-prices.yml, which publishes the files to the public
 * `price-data` branch.
 *
 * Usage: tsx scripts/update-prices.ts <folder> [--backfill]
 *
 * Writes only card prices from TCGCSV: singles, no sealed products. It has
 * no access to Firebase, so nothing about a user can end up in the files.
 *
 * Each date is saved once, so running it again the same day changes nothing.
 * Days missed since the last run come from TCGCSV's archive.
 *
 * --backfill gets all past prices from the archive: daily for 90 days, then
 * weekly back to February 8, 2024. Their rules allow downloading each
 * archive once, so dates that are already saved are skipped, and progress is
 * saved after each one. Needs 7-Zip (`7z`).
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
import {
  downloadPriceArchive,
  isSingleCard,
  loadTcgSets,
  lowestMarketPrice,
  waitForPrices,
  type Price,
  type TcgSet,
} from "./tcgcsv";

const FIRST_ARCHIVE = "2024-02-08";
const ONE_PIECE_CATEGORY = "68";
const EMPTY: SetPrices = { dates: [], prices: {} };
/** How far back each run looks for missed days. A longer outage is filled from where it began. */
const MISSED_DAYS = 14;

const folder = process.argv[2];
if (!folder || folder.startsWith("--")) throw new Error("Usage: tsx scripts/update-prices.ts <folder> [--backfill]");
const backfill = process.argv.includes("--backfill");

const files = new Map<string, SetPrices>();
mkdirSync(folder, { recursive: true });
for (const name of readdirSync(folder)) {
  if (name.endsWith(".json") && name !== "latest.json") {
    files.set(name.slice(0, -".json".length), JSON.parse(readFileSync(join(folder, name), "utf8")));
  }
}

const savedDates = () => new Set([...files.values()].flatMap((f) => f.dates));

type DayPrices = Map<string, Map<number, number>>;

/** One date's card prices in cents, by set. Nothing is saved yet. */
function collect(sets: TcgSet[], rowsOf: (set: TcgSet) => Price[]): DayPrices {
  const day: DayPrices = new Map();
  for (const set of sets) {
    const rows = new Map<number, Price[]>();
    for (const row of rowsOf(set)) rows.set(row.productId, [...(rows.get(row.productId) ?? []), row]);
    const cents = new Map<number, number>();
    for (const product of set.products) {
      if (!isSingleCard(product)) continue;
      const price = lowestMarketPrice(rows.get(product.productId) ?? []);
      if (price) cents.set(product.productId, Math.round(price.marketPrice! * 100));
    }
    if (cents.size > 0) day.set(set.code, cents);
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

/**
 * Stops before anything is saved if a day looks incomplete, judged by the
 * closest day that's already there. Old archives (`isOld`) can hold far
 * fewer cards, since most sets weren't out yet.
 */
function checkComplete(date: string, day: DayPrices, isOld = false) {
  const fail = (reason: string) => {
    throw new Error(`The prices for ${date} look incomplete: ${reason}. They weren't saved, and the old data was kept.`);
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
  console.log(`${date}: saved ${countPrices(day)} prices in ${day.size} sets`);
}

let reported = false;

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
  writeFileSync(join(folder, "latest.json"), JSON.stringify(combined));
  // Tells the workflow there's something to publish, even if a later step fails.
  if (!reported && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "changed=true\n");
  reported = true;
}

/** One Piece prices from one day's archive, by TCGplayer group. Null if there's no archive for that day. */
async function readArchive(date: string): Promise<Map<string, Price[]> | null> {
  const temp = mkdtempSync(join(tmpdir(), "ynotlist-prices-"));
  try {
    const archive = join(temp, "prices.7z");
    if (!(await downloadPriceArchive(date, archive))) return null;
    const out = join(temp, "out");
    const { status, error, stderr } = spawnSync(
      "7z",
      ["x", "-y", `-o${out}`, archive, `${date}/${ONE_PIECE_CATEGORY}`],
      { encoding: "utf8" }
    );
    if (error) throw new Error(`7-Zip didn't start. Is 7z installed? ${error.message}`);
    if (status !== 0) throw new Error(`7-Zip failed on ${date}: ${stderr}`);
    const category = join(out, date, ONE_PIECE_CATEGORY);
    if (!existsSync(category)) throw new Error(`The archive for ${date} has no One Piece folder`);
    const byGroup = new Map<string, Price[]>();
    for (const group of readdirSync(category)) {
      const body = JSON.parse(readFileSync(join(category, group, "prices"), "utf8"));
      const rows = Array.isArray(body) ? body : body.results;
      if (!Array.isArray(rows)) throw new Error(`The archive for ${date} isn't in the expected format`);
      byGroup.set(group, rows);
    }
    return byGroup;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

/** Saves one past day. False if TCGCSV has no archive for it. */
async function addFromArchive(sets: TcgSet[], date: string, isOld: boolean): Promise<boolean> {
  const byGroup = await readArchive(date);
  if (!byGroup) {
    console.log(`${date}: TCGCSV has no archive for this day`);
    return false;
  }
  const day = collect(sets, (set) => byGroup.get(String(set.groupId)) ?? []);
  checkComplete(date, day, isOld);
  store(date, day);
  return true;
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
    // The first day of the week, or the next one if that archive doesn't exist.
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
    for (let date = start; date < latest; date = addDays(date, 1)) if (!before.includes(date)) missed.push(date);
  }
  if (before.includes(latest) && missed.length === 0 && !backfill) {
    console.log(`Prices for ${latest} are already saved: ${summary(latest)}. Nothing to do.`);
    return;
  }

  const sets = await loadTcgSets();
  if (!before.includes(latest)) {
    const day = collect(sets, (set) => set.prices);
    checkComplete(latest, day);
    store(latest, day);
  }
  // Today's are safe by now, so a bad archive can't hold them up.
  for (const date of missed) await addFromArchive(sets, date, false);
  if (backfill) await backfillFrom(sets, latest);
  console.log(`Done. ${latest} has ${summary(latest)}; ${savedDates().size} dates are saved in all.`);
}

function summary(date: string): string {
  const { count, sets } = savedOn(date);
  return `${count} prices in ${sets.length} sets`;
}

main().catch((err) => {
  console.error(err);
  // Shown at the top of the run on GitHub.
  if (process.env.GITHUB_ACTIONS) console.log(`::error::${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
