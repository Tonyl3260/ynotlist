/**
 * A one-player game for testing a deck's opening hands and first turns, on the Decks Mulligan tab.
 * No opponent and no combat. Every action returns a new state, so the screen can undo by keeping the old
 * ones, or a sentence saying why it can't be done.
 */

import { playKindOf, type CardPlay } from "./card-play";
import { getCardVersions } from "./catalog";

/** The same card lib/decks.ts's deckCard gives, without loading the database code that file needs. */
const deckCard = (number: string) => getCardVersions(number)[0] ?? null;

export const HAND_SIZE = 5;
export const MAX_CHARACTERS = 5;
export const DON_DECK_SIZE = 10;

export type TurnOrder = "first" | "second";

/** A card in play, in hand, in Life or in the trash. Cards still in the deck are only numbers. */
export interface GameCard {
  /** Unique in the game, so two copies can be told apart. */
  id: number;
  number: string;
  rested: boolean;
  /** DON!! attached to it. */
  don: number;
}

export interface GameState {
  order: TurnOrder;
  /** 0 while the opening hand is being kept or mulliganed. */
  turn: number;
  mulliganed: boolean;
  /** Life to deal once the hand is kept: the leader's. */
  lifeCount: number;
  /** Card numbers, the top first. */
  deck: string[];
  hand: GameCard[];
  /** Face down, the top first. */
  life: GameCard[];
  leader: GameCard;
  characters: GameCard[];
  stage: GameCard | null;
  /** The newest last. */
  trash: GameCard[];
  /** DON!! cards not yet in play. */
  donDeck: number;
  donActive: number;
  donRested: number;
  /** What happened, the newest last. */
  log: string[];
  nextId: number;
}

export type BoardAction = "rest" | "untap" | "trash" | "hand" | "don";

/** A result is the new state, or why the action can't be done. */
export type Result = GameState | string;

/** A card's name without the "(039)" that tells its printings apart. */
export function cardName(number: string): string {
  const name = deckCard(number)?.name ?? number;
  return name.replace(/\s*\(\d+\)$/, "");
}

/** Every copy, in a random order (Fisher–Yates, with crypto randomness). */
export function shuffle(cards: string[]): string[] {
  const out = [...cards];
  const random = new Uint32Array(out.length);
  crypto.getRandomValues(random);
  for (let i = out.length - 1; i > 0; i--) {
    const j = random[i] % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const copiesOf = (cards: Record<string, number>) =>
  Object.entries(cards).flatMap(([number, copies]) => Array<string>(copies).fill(number));

/** Takes cards from the top of the deck. */
function take(s: GameState, count: number): GameCard[] {
  const taken = s.deck.slice(0, count).map((number, i) => ({ id: s.nextId + i, number, rested: false, don: 0 }));
  s.deck = s.deck.slice(taken.length);
  s.nextId += taken.length;
  return taken;
}

const names = (cards: GameCard[]) => cards.map((c) => cardName(c.number)).join(", ");

/** Step 1: shuffle and draw 5. */
export function newGame(cards: Record<string, number>, leader: string, order: TurnOrder, lifeCount: number): GameState {
  const s: GameState = {
    order,
    turn: 0,
    mulliganed: false,
    lifeCount,
    deck: shuffle(copiesOf(cards)),
    hand: [],
    life: [],
    leader: { id: 0, number: leader, rested: false, don: 0 },
    characters: [],
    stage: null,
    trash: [],
    donDeck: DON_DECK_SIZE,
    donActive: 0,
    donRested: 0,
    log: [],
    nextId: 1,
  };
  s.hand = take(s, HAND_SIZE);
  s.log.push(`Shuffled ${s.deck.length + s.hand.length} cards and drew ${s.hand.length}, going ${order === "first" ? "1st" : "2nd"}.`);
  return s;
}

/** Steps 2 and 3: keep the hand, deal Life and start turn 1. */
export function keep(state: GameState): Result {
  if (state.turn > 0) return "The hand is already kept.";
  const s = structuredClone(state);
  s.log.push("Kept the hand.");
  return startGame(s);
}

/** Step 2, once: the hand goes back, the deck is shuffled, and 5 new cards are drawn and kept. */
export function mulligan(state: GameState): Result {
  if (state.turn > 0 || state.mulliganed) return "You can only mulligan once, before the game starts.";
  const s = structuredClone(state);
  s.deck = shuffle([...s.deck, ...s.hand.map((c) => c.number)]);
  s.hand = take(s, HAND_SIZE);
  s.mulliganed = true;
  s.log.push(`Mulliganed: shuffled the hand back and drew ${names(s.hand)}.`);
  return startGame(s);
}

function startGame(s: GameState): GameState {
  s.life = take(s, s.lifeCount);
  s.log.push(`Dealt ${s.life.length} Life face down from the top of the deck.`);
  return startTurn(s, 1);
}

/** Refresh (DON!! comes back and everything untaps), draw, then DON!!. */
function startTurn(s: GameState, turn: number): GameState {
  s.turn = turn;
  const inPlay = [s.leader, ...s.characters, ...(s.stage ? [s.stage] : [])];
  const returned = inPlay.reduce((sum, c) => sum + c.don, 0);
  for (const c of inPlay) {
    c.don = 0;
    c.rested = false;
  }
  s.donActive += s.donRested + returned;
  s.donRested = 0;

  const parts: string[] = [];
  // Going 1st, the first turn has no draw.
  if (!(s.order === "first" && turn === 1)) {
    const drawn = take(s, 1);
    s.hand.push(...drawn);
    parts.push(drawn.length ? `drew ${names(drawn)}` : "couldn't draw: the deck is empty");
  }
  const added = Math.min(s.order === "first" && turn === 1 ? 1 : 2, s.donDeck);
  s.donDeck -= added;
  s.donActive += added;
  parts.push(added ? `+${added} DON!!` : "no DON!! left to add");
  s.log.push(`Turn ${turn}: ${parts.join(", ")}.`);
  return s;
}

export function nextTurn(state: GameState): Result {
  if (state.turn === 0) return "Keep or mulligan the hand first.";
  return startTurn(structuredClone(state), state.turn + 1);
}

/** Draws 1 outside the draw step, for card effects. */
export function drawCard(state: GameState): Result {
  if (state.deck.length === 0) return "The deck is empty.";
  const s = structuredClone(state);
  const drawn = take(s, 1);
  s.hand.push(...drawn);
  s.log.push(`Drew ${names(drawn)}.`);
  return s;
}

/** The top Life card goes to the hand. */
export function takeDamage(state: GameState): Result {
  if (state.turn === 0) return "Keep or mulligan the hand first.";
  if (state.life.length === 0) return "No Life left. Taking damage now would lose the game.";
  const s = structuredClone(state);
  const [card, ...rest] = s.life;
  s.life = rest;
  s.hand.push(card);
  s.log.push(`Took damage: ${cardName(card.number)} went from Life to hand. ${rest.length} Life left.`);
  return s;
}

/** Plays a card from the hand, resting DON!! for its cost. */
export function playCard(state: GameState, id: number, play: CardPlay): Result {
  if (state.turn === 0) return "Keep or mulligan the hand first.";
  const index = state.hand.findIndex((c) => c.id === id);
  const card = state.hand[index];
  const info = card && deckCard(card.number);
  if (!card || !info) return "That card isn't in your hand.";
  const name = cardName(card.number);
  const cost = Number(info.cost) || 0;
  const kind = playKindOf(play, info);
  if (cost > state.donActive) {
    return `${name} costs ${cost}, and you have ${state.donActive} active DON!!${
      state.donRested ? ` (${state.donRested} rested)` : ""
    }.`;
  }
  if (kind === "character" && state.characters.length >= MAX_CHARACTERS) {
    return `Your Character area is full (${MAX_CHARACTERS}). Trash a Character first.`;
  }

  const s = structuredClone(state);
  const [played] = s.hand.splice(index, 1);
  s.donActive -= cost;
  s.donRested += cost;
  const paid = cost ? `, resting ${cost} DON!!` : "";
  if (kind === "character") {
    s.characters.push(played);
    s.log.push(`Played ${name}${paid}.`);
  } else if (kind === "stage") {
    // Only one Stage: a new one replaces the old.
    if (s.stage) {
      s.trash.push(leavePlay(s, s.stage));
      s.log.push(`Played the Stage ${name}${paid}, trashing ${cardName(state.stage!.number)}.`);
    } else s.log.push(`Played the Stage ${name}${paid}.`);
    s.stage = played;
  } else {
    s.trash.push(played);
    s.log.push(`Used the Event ${name}${paid}. It went to the trash.`);
  }
  return s;
}

/** A card leaving play: its DON!! go back to the cost area rested, and it's active again. */
function leavePlay(s: GameState, card: GameCard): GameCard {
  s.donRested += card.don;
  return { ...card, don: 0, rested: false };
}

/** Finds a card anywhere but the deck and Life. */
function locate(s: GameState, id: number) {
  if (s.leader.id === id) return { zone: "leader" as const, card: s.leader };
  if (s.stage?.id === id) return { zone: "stage" as const, card: s.stage };
  const character = s.characters.find((c) => c.id === id);
  if (character) return { zone: "characters" as const, card: character };
  const inHand = s.hand.find((c) => c.id === id);
  if (inHand) return { zone: "hand" as const, card: inHand };
  return null;
}

/** Which actions make sense for a card where it is now. */
export function actionsFor(state: GameState, id: number): BoardAction[] {
  const found = locate(state, id);
  if (!found) return [];
  if (found.zone === "hand") return ["trash"];
  const actions: BoardAction[] = [found.card.rested ? "untap" : "rest"];
  if (found.zone !== "stage") actions.push("don");
  if (found.zone !== "leader") actions.push("trash", "hand");
  return actions;
}

export function actOn(state: GameState, id: number, action: BoardAction): Result {
  const s = structuredClone(state);
  const found = locate(s, id);
  if (!found) return "That card isn't in play.";
  const { zone, card } = found;
  const name = zone === "leader" ? `your leader ${cardName(card.number)}` : cardName(card.number);

  if (action === "rest" || action === "untap") {
    if (zone === "hand") return "Only cards in play can be rested.";
    card.rested = action === "rest";
    s.log.push(`${action === "rest" ? "Rested" : "Untapped"} ${name}.`);
    return s;
  }
  if (action === "don") {
    if (zone === "hand" || zone === "stage") return "DON!! can only be attached to your leader or a Character.";
    if (s.donActive === 0) return "No active DON!! to attach.";
    s.donActive -= 1;
    card.don += 1;
    s.log.push(`Attached 1 DON!! to ${name} (${card.don} now).`);
    return s;
  }
  if (zone === "leader") return "Your leader stays in play.";

  // Trash or back to hand: take it out of its zone first.
  if (zone === "characters") s.characters = s.characters.filter((c) => c.id !== id);
  else if (zone === "stage") s.stage = null;
  else s.hand = s.hand.filter((c) => c.id !== id);
  const moved = zone === "hand" ? card : leavePlay(s, card);
  if (action === "trash") {
    s.trash.push(moved);
    s.log.push(`Trashed ${name}${zone === "hand" ? " from your hand" : ""}.`);
  } else {
    if (zone === "hand") return "It's already in your hand.";
    s.hand.push(moved);
    s.log.push(`Returned ${name} to your hand.`);
  }
  return s;
}
