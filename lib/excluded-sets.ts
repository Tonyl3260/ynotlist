/**
 * Historical set-exclusion rules — OP01-08/ST01-20 (STRICT_EXCLUDED_SETS)
 * and EB01/PRB01 (BLANKET_EXCLUDED_SETS). Not used by any current
 * production path: the catalog (scripts/fetch-cards.ts) only filters by
 * rarity, and the Playables sync (lib/catalog.ts's getCanonicalCards)
 * now includes every set too — OP01-08, EB01, PRB01, and every starter
 * deck are all sync-eligible. Kept as tested, documented helpers in case a
 * future exclusion rule is needed again. Deliberately has no dependency on
 * data/cards.json so both the pre-generation script and the app can import
 * it without pulling in the full card list.
 *
 * Two independent rules:
 *
 * - STRICT_EXCLUDED_SETS (OP01-08, ST01-20): matched by BOTH the card's own
 *   release set_id AND its card-number prefix (the number-prefix check is
 *   what catches reprints — confirmed in the real data, e.g. PRB-01
 *   reprints "OP01-006"/"OP02-004", and ST-16 reprints "ST11-004").
 *   Checked via isExcludedCardNumber.
 *
 * - BLANKET_EXCLUDED_SETS (EB01, PRB01): excluded by release set_id only.
 *   These products use their own numbering (PRB01-xxx, P-xxx, EB01-xxx)
 *   that the number-prefix rule wouldn't catch, so every card listed under
 *   these sets would be excluded regardless of its own number. Checked via
 *   isBlanketExcludedSet.
 */
export const STRICT_EXCLUDED_SETS = [
  "OP01",
  "OP02",
  "OP03",
  "OP04",
  "OP05",
  "OP06",
  "OP07",
  "OP08",
  ...Array.from({ length: 20 }, (_, i) => `ST${String(i + 1).padStart(2, "0")}`),
];

export const BLANKET_EXCLUDED_SETS = ["EB01", "PRB01"];

/** "OP-01" and "OP01" both normalize to "OP01" so either form matches. */
export function normalizeSetId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

/** "OP01-120" -> "OP01" (the set-prefix portion of a card number). */
export function setPrefixFromCardNumber(cardNumber: string): string {
  return normalizeSetId(cardNumber.split("-")[0] ?? cardNumber);
}

const strictSet = new Set(STRICT_EXCLUDED_SETS.map(normalizeSetId));
const blanketSet = new Set(BLANKET_EXCLUDED_SETS.map(normalizeSetId));

/** True if this card number's set prefix falls in the strict-excluded range. */
export function isExcludedCardNumber(cardNumber: string): boolean {
  return strictSet.has(setPrefixFromCardNumber(cardNumber));
}

/**
 * True if this card should be excluded, given both its release set_id and
 * its own card number (strict + blanket rules combined). Not used in
 * production — see the module doc comment above.
 */
export function isExcludedCard(releaseSetId: string, cardNumber: string): boolean {
  const normalizedRelease = normalizeSetId(releaseSetId);
  if (blanketSet.has(normalizedRelease)) return true;
  if (strictSet.has(normalizedRelease)) return true;
  return isExcludedCardNumber(cardNumber);
}

/**
 * True if this card's release product is blanket-excluded (EB01, PRB01) —
 * regardless of rarity or its own number. Not used in production — see the
 * module doc comment above.
 */
export function isBlanketExcludedSet(releaseSetId: string): boolean {
  return blanketSet.has(normalizeSetId(releaseSetId));
}
