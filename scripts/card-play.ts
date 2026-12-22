/**
 * Writes data/card-play.json: what the solo game on the Mulligan tab needs and data/cards.json doesn't have,
 * kept apart so only that tab downloads it.
 *
 * - types: card number -> C (Character), E (Event), S (Stage) or L (Leader)
 * - life: leader card number -> its Life
 *
 * optcgapi's rows come first. TCGCSV's cached products fill in the numbers optcgapi doesn't have yet, such
 * as promos and new starter decks. fetch-cards.ts calls this once both are up to date; to rebuild it from
 * the cached files alone, without fetching anything: npx tsx scripts/card-play.ts
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { normalizeSetId } from "../lib/excluded-sets";
import { isOwnSetRelease } from "../lib/printings";

export const CARD_PLAY_PATH = "data/card-play.json";
const CACHED_ROWS = ["data/raw-allSetCards.json", "data/raw-allSTCards.json"];
const TCGCSV_DIR = "data/tcgcsv";

/** The parts of an optcgapi row this uses. */
export interface PlayRow {
  card_set_id: string;
  set_id: string;
  card_type?: string | null;
  life?: string | number | null;
}

const TYPE_CODES: Record<string, string> = { Character: "C", Event: "E", Stage: "S", Leader: "L" };

/** TCGCSV's cached products, as rows like optcgapi's. */
function tcgcsvRows(): PlayRow[] {
  if (!existsSync(TCGCSV_DIR)) return [];
  return readdirSync(TCGCSV_DIR)
    .filter((name) => name.endsWith("-products.json"))
    .flatMap((name) => {
      const file = JSON.parse(readFileSync(`${TCGCSV_DIR}/${name}`, "utf8"));
      const products: { extendedData?: { name: string; value: string }[] }[] = file.results ?? file;
      return products.flatMap(({ extendedData = [] }) => {
        const field = (key: string) => extendedData.find((e) => e.name === key)?.value.trim();
        const number = field("Number");
        return number ? [{ card_set_id: number, set_id: "", card_type: field("CardType"), life: field("Life") }] : [];
      });
    });
}

export function writeCardPlay(rows: PlayRow[]): void {
  // A number's own set first, as fetch-cards.ts does for the other details, then TCGCSV for the rest.
  const isOwnSet = (r: PlayRow) => isOwnSetRelease({ cardNumber: r.card_set_id, set: normalizeSetId(r.set_id) });
  const types: Record<string, string> = {};
  const life: Record<string, number> = {};
  for (const r of [...rows.filter(isOwnSet), ...rows.filter((r) => !isOwnSet(r)), ...tcgcsvRows()]) {
    const type = TYPE_CODES[r.card_type ?? ""];
    if (type && !types[r.card_set_id]) types[r.card_set_id] = type;
    const value = Number(r.life);
    if (type === "L" && r.life !== null && r.life !== "" && Number.isInteger(value) && !(r.card_set_id in life)) {
      life[r.card_set_id] = value;
    }
  }
  const sorted = (o: Record<string, string | number>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(CARD_PLAY_PATH, JSON.stringify({ types: sorted(types), life: sorted(life) }) + "\n");
  console.log(`Wrote ${Object.keys(types).length} card types and ${Object.keys(life).length} leaders' Life to ${CARD_PLAY_PATH}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const missing = CACHED_ROWS.filter((path) => !existsSync(path));
  if (missing.length > 0) throw new Error(`Run npm run fetch-cards first: ${missing.join(", ")} not found`);
  writeCardPlay(CACHED_ROWS.flatMap((path) => JSON.parse(readFileSync(path, "utf8")) as PlayRow[]));
}
