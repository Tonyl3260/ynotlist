/**
 * Card effects the solo game runs, set up by card number rather than read from the card text. Each is one
 * reusable kind of effect with its own settings. So far that's "look at the top X cards".
 */

import { typesOf, type CardPlay } from "./card-play";
import type { CatalogCard } from "./types";

/** When an effect happens: when the Character is played, when the Event is used, or when it's taken from Life. */
export type Timing = "onPlay" | "main" | "trigger";

export const TIMING_LABELS: Record<Timing, string> = { onPlay: "On Play", main: "Main", trigger: "Trigger" };

/**
 * Which cards can be picked. A card matches if it has one of `typeIs` exactly, or a type whose name includes
 * one of `typeIncludes` ("Former Baroque Works" includes "Baroque Works"), and isn't named one of `notNamed`.
 */
export interface CardFilter {
  typeIs?: string[];
  typeIncludes?: string[];
  notNamed?: string[];
}

export interface LookAtTop {
  kind: "lookAtTop";
  /** How many cards from the top. With fewer left, it's all of them. */
  lookCount: number;
  filter: CardFilter;
  /** Up to this many go to the hand. None is always allowed. */
  maxPicks: number;
  /** Where the others go. "bottom" and "top" are in an order the player picks. */
  rest: "bottom" | "top" | "trash";
}

export type Effect = LookAtTop;

export interface CardEffect {
  timing: Timing;
  effect: Effect;
}

const CROSS_GUILD_SEARCH: LookAtTop = {
  kind: "lookAtTop",
  lookCount: 4,
  filter: { typeIs: ["Cross Guild"] },
  maxPicks: 1,
  rest: "bottom",
};

/**
 * The effects, by card number. A card whose Trigger is "Activate this card's [Main] effect" in the card data
 * gets its Main as a Trigger too (see effectsFor), so that isn't listed here.
 */
export const CARD_EFFECTS: Record<string, CardEffect[]> = {
  // Mr.3(Galdino): [On Play] Look at 4; reveal up to 1 "Cross Guild" type card or card with a type
  // including "Baroque Works" other than [Mr.3(Galdino)], add it to your hand. The rest to the bottom in any order.
  "OP09-056": [
    {
      timing: "onPlay",
      effect: {
        kind: "lookAtTop",
        lookCount: 4,
        filter: { typeIs: ["Cross Guild"], typeIncludes: ["Baroque Works"], notNamed: ["Mr.3(Galdino)"] },
        maxPicks: 1,
        rest: "bottom",
      },
    },
  ],
  // Cross Guild: [Main] Look at 4; reveal up to 1 "Cross Guild" type card, add it to your hand. The rest to the
  // bottom in any order. [Trigger] Activate this card's [Main] effect.
  "OP09-057": [{ timing: "main", effect: CROSS_GUILD_SEARCH }],
};

/** A card's effects with a given timing, including a Trigger that runs its Main. */
export function effectsFor(play: CardPlay, number: string, timing: Timing): Effect[] {
  const listed = CARD_EFFECTS[number] ?? [];
  const own = listed.filter((e) => e.timing === timing).map((e) => e.effect);
  if (timing === "trigger" && play.triggerMain.includes(number)) {
    return [...own, ...listed.filter((e) => e.timing === "main").map((e) => e.effect)];
  }
  return own;
}

/**
 * A card's name for matching, without what TCGplayer adds to tell printings apart ("(056)", "(Reprint)",
 * " - OP09-056 (Alternate Art)") and without spaces, which it uses unevenly: "Mr.3 (Galdino)" on some
 * printings, "Mr.3(Galdino)" on others.
 */
export function nameKey(name: string): string {
  // Everything from " - OP09-056" or a "(056)" on is about the printing.
  let base = name.replace(/\s+-\s+[A-Z0-9]+-\d+.*$/, "").replace(/\s*\(\d{3,4}\).*$/, "");
  const TAG =
    /\s*\((Alternate Art|Reprint|Full Art|Parallel|Manga|SP|Gold|Foil|Jolly Roger Foil|Textured Foil|Pre-Release|Box Topper)\)\s*$/i;
  while (TAG.test(base)) base = base.replace(TAG, "");
  return base.replace(/\s+/g, "").toLowerCase();
}

/** Why a card can't be picked, or null when it can. */
export function whyNot(play: CardPlay, filter: CardFilter, card: CatalogCard | null): string | null {
  if (!card) return "Not in the card data";
  const key = nameKey(card.name);
  const excluded = filter.notNamed?.find((n) => nameKey(n) === key);
  if (excluded) return `Named ${excluded}`;
  const types = typesOf(play, card);
  const is = filter.typeIs ?? [];
  const includes = filter.typeIncludes ?? [];
  if (is.length === 0 && includes.length === 0) return null;
  if (types.some((t) => is.includes(t) || includes.some((part) => t.includes(part)))) return null;
  return types.length ? `Wrong type: ${types.join(", ")}` : "Has no type";
}

/** The filter in words, for the panel's heading. */
export function describeFilter(filter: CardFilter): string {
  const parts = [
    ...(filter.typeIs ?? []).map((t) => `"${t}" type`),
    ...(filter.typeIncludes ?? []).map((t) => `a type including "${t}"`),
  ];
  const what = parts.length ? `a card with ${parts.join(" or ")}` : "any card";
  return filter.notNamed?.length ? `${what}, other than ${filter.notNamed.join(" or ")}` : what;
}
