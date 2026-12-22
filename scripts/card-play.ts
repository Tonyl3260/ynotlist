/**
 * Writes data/card-play.json: what the solo game on the Mulligan tab needs and data/cards.json doesn't have,
 * kept apart so only that tab downloads it.
 *
 * - types: card number -> C (Character), E (Event), S (Stage) or L (Leader)
 * - life: leader card number -> its Life
 * - subtypes: card number -> its types, only for the cards whose subTypes in data/cards.json don't split
 *   cleanly on " / " (see splitTypes)
 * - triggerMain: card numbers whose [Trigger] is "Activate this card's [Main] effect."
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

/** The parts of an optcgapi row this uses. TCGCSV's products are read into the same shape. */
export interface PlayRow {
  card_set_id: string;
  set_id: string;
  card_type?: string | null;
  life?: string | number | null;
  sub_types?: string | null;
  card_text?: string | null;
}

const TYPE_CODES: Record<string, string> = { Character: "C", Event: "E", Stage: "S", Leader: "L" };
const TRIGGER_MAIN = /\[Trigger\]\s*Activate this card's \[Main\] effect/i;

/** TCGCSV's cached products. Their subtypes are separated by ";", so they're joined the way optcgapi does. */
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
        if (!number) return [];
        const subtypes = field("Subtypes")
          ?.split(";")
          .map((s) => s.trim())
          .filter(Boolean)
          .join(" / ");
        return [
          {
            card_set_id: number,
            set_id: "",
            card_type: field("CardType"),
            life: field("Life"),
            sub_types: subtypes || null,
            card_text: field("Description")?.replace(/<[^>]+>/g, "") ?? null,
          },
        ];
      });
    });
}

const segments = (subTypes: string) =>
  subTypes
    .split(" / ")
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * A card's types. optcgapi separates them with " / ", but on some cards they're run together with no
 * separator ("Former Baroque Works Cross Guild"). A part that can be split into two or more types seen on
 * their own elsewhere is split; anything else is kept whole, so "Former Baroque Works" stays one type.
 */
export function splitTypes(subTypes: string, known: Set<string>): string[] {
  return segments(subTypes).flatMap((part) => {
    const words = part.split(/\s+/);
    // best[i]: the fewest known types the first i words split into, with the split.
    const best: (string[] | null)[] = [[]];
    for (let end = 1; end <= words.length; end++) {
      best[end] = null;
      for (let start = 0; start < end; start++) {
        const type = words.slice(start, end).join(" ");
        const before = best[start];
        if (before && known.has(type) && (!best[end] || before.length + 1 < best[end]!.length)) {
          best[end] = [...before, type];
        }
      }
    }
    const split = best[words.length];
    return split && split.length > 1 ? split : [part];
  });
}

export function writeCardPlay(rows: PlayRow[]): void {
  // A number's own set first, as fetch-cards.ts does for the other details, then TCGCSV for the rest.
  const isOwnSet = (r: PlayRow) => isOwnSetRelease({ cardNumber: r.card_set_id, set: normalizeSetId(r.set_id) });
  const ordered = [...rows.filter(isOwnSet), ...rows.filter((r) => !isOwnSet(r)), ...tcgcsvRows()];
  const types: Record<string, string> = {};
  const life: Record<string, number> = {};
  const subTypes = new Map<string, string>();
  const texts = new Map<string, string>();
  for (const r of ordered) {
    const number = r.card_set_id;
    const type = TYPE_CODES[r.card_type ?? ""];
    if (type && !types[number]) types[number] = type;
    const value = Number(r.life);
    if (type === "L" && r.life !== null && r.life !== "" && Number.isInteger(value) && !(number in life)) {
      life[number] = value;
    }
    if (r.sub_types && !subTypes.has(number)) subTypes.set(number, r.sub_types);
    if (r.card_text && !texts.has(number)) texts.set(number, r.card_text);
  }

  // Types seen as a part of their own, on a card with more than one: those are surely whole types.
  const known = new Set(
    ordered.flatMap((r) => (r.sub_types && segments(r.sub_types).length > 1 ? segments(r.sub_types) : []))
  );
  const subtypes: Record<string, string[]> = {};
  for (const [number, value] of subTypes) {
    const split = splitTypes(value, known);
    if (split.join(" / ") !== segments(value).join(" / ")) subtypes[number] = split;
  }
  const triggerMain = [...texts].filter(([, text]) => TRIGGER_MAIN.test(text)).map(([number]) => number);

  const sorted = <T>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(
    CARD_PLAY_PATH,
    JSON.stringify({ types: sorted(types), life: sorted(life), subtypes: sorted(subtypes), triggerMain: triggerMain.sort() }) +
      "\n"
  );
  console.log(
    `Wrote ${Object.keys(types).length} card types, ${Object.keys(life).length} leaders' Life, ` +
      `${Object.keys(subtypes).length} split subtypes and ${triggerMain.length} Main triggers to ${CARD_PLAY_PATH}`
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const missing = CACHED_ROWS.filter((path) => !existsSync(path));
  if (missing.length > 0) throw new Error(`Run npm run fetch-cards first: ${missing.join(", ")} not found`);
  writeCardPlay(CACHED_ROWS.flatMap((path) => JSON.parse(readFileSync(path, "utf8")) as PlayRow[]));
}
