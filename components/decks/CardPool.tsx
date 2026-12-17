"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { DON_RARITY } from "@/lib/blocks";
import { catalogRarities, catalogSets, colorsOf } from "@/lib/catalog";
import { cardsForLeader, maxCopies } from "@/lib/decks";
import { formatPrice } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CardArt } from "../CardArt";
import { ColorDot } from "../ColorDot";
import { Icon } from "../ui/icons";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";

// Leaders and DON!! cards are picked on their own.
const RARITY_OPTIONS = [
  { value: "", label: "All rarities" },
  ...catalogRarities.filter((r) => r !== "L" && r !== DON_RARITY).map((r) => ({ value: r, label: r })),
];

// Like CardGrid's, with room for the deck beside it.
const GRID =
  "card-grid [--cols:3] [--gap:0.5rem] sm:[--cols:4] sm:[--gap:0.75rem] md:[--cols:5] lg:[--cols:4] xl:[--cols:5] min-[85rem]:[--cols:6]";

/** The cards a leader can have, with buttons that put copies in the deck. */
export function CardPool({
  leader,
  counts,
  owned,
  onCount,
  onOpen,
}: {
  leader: CatalogCard | null;
  /** Card number -> copies in the deck. */
  counts: Record<string, number>;
  /** Card number -> copies owned. */
  owned: Map<string, number>;
  /** Keep it stable: tiles are memoized. */
  onCount: (cardNumber: string, count: number) => void;
  onOpen: (card: CatalogCard) => void;
}) {
  const [search, setSearch] = useState("");
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [pickedColor, setColor] = useState("");
  const [set, setSet] = useState("");
  const [rarity, setRarity] = useState("");
  const colors = colorsOf(leader);
  // Changing the leader can take the picked color away.
  const color = colors.includes(pickedColor) ? pickedColor : "";
  const query = useDeferredValue(search);

  const pool = useMemo(() => cardsForLeader(leader), [leader]);
  const setOptions = useMemo(() => {
    const inPool = new Set(pool.map((c) => c.set));
    return [
      { value: "", label: "All sets" },
      ...catalogSets.filter((s) => inPool.has(s)).map((s) => ({ value: s, label: s })),
    ];
  }, [pool]);
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return pool.filter((c) => {
      if (color && !colorsOf(c).includes(color)) return false;
      if (set && c.set !== set) return false;
      if (rarity && c.rarity !== rarity) return false;
      if (ownedOnly && !owned.get(c.cardNumber)) return false;
      if (words.length === 0) return true;
      const text = `${c.name} ${c.cardNumber} ${c.subTypes ?? ""} ${c.cardText ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [pool, query, color, set, rarity, ownedOnly, owned]);
  const limit = useProgressiveList(shown.length, JSON.stringify([query, color, set, rarity, ownedOnly]));

  return (
    <section aria-label="Cards to add">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-sm">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, number, type or text"
            aria-label="Search by name, number, type or card text"
            className="field pl-9!"
          />
        </div>
        {/* With one color, every card shown already has it. */}
        {colors.length > 1 && (
          <Select
            label="Color"
            value={color}
            options={[
              { value: "", label: "All colors" },
              ...colors.map((c) => ({ value: c, label: c, mark: <ColorDot color={c} /> })),
            ]}
            onChange={setColor}
            active={!!color}
            className="w-36! shrink-0"
          />
        )}
        <Select
          label="Set"
          value={set}
          options={setOptions}
          onChange={setSet}
          active={!!set}
          className="w-32! shrink-0"
        />
        <Select
          label="Rarity"
          value={rarity}
          options={RARITY_OPTIONS}
          onChange={setRarity}
          active={!!rarity}
          className="w-34! shrink-0"
        />
        <Switch
          label="Only cards I own"
          checked={ownedOnly}
          onToggle={() => setOwnedOnly(!ownedOnly)}
          stateText={ownedOnly ? "On" : "Off"}
        />
      </div>
      {shown.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted">
          No cards match. Clear the search, or change the filters above.
        </p>
      ) : (
        <div className={GRID}>
          {shown.slice(0, limit).map((c) => (
            <PoolTile
              key={c.cardNumber}
              card={c}
              count={counts[c.cardNumber] ?? 0}
              owned={owned.get(c.cardNumber) ?? 0}
              onCount={onCount}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </section>
  );
}

const STEP =
  "press flex h-8 flex-1 items-center justify-center rounded-md bg-raised hover:bg-hover disabled:opacity-40 touch:h-11";

const PoolTile = memo(function PoolTile({
  card,
  count,
  owned,
  onCount,
  onOpen,
}: {
  card: CatalogCard;
  count: number;
  owned: number;
  onCount: (cardNumber: string, count: number) => void;
  onOpen: (card: CatalogCard) => void;
}) {
  return (
    <article className={`tile [--tile-text:6.75rem] touch:[--tile-text:7.5rem] ${count > 0 ? "ring-2 ring-straw" : ""}`}>
      <CardArt src={card.imageUrl} />
      <div className="flex flex-1 flex-col p-2 touch:p-1.5">
        <button
          type="button"
          onClick={() => onOpen(card)}
          title={card.name}
          className="tile-open block w-full truncate text-left text-[0.8125rem] font-semibold leading-5"
        >
          {card.name}
        </button>
        <span className="truncate text-xs text-muted">{card.cardNumber}</span>
        <span className="truncate text-xs">
          {owned > 0 ? (
            <span className="font-semibold text-sea">Own {owned}</span>
          ) : (
            <span className="text-muted">{formatPrice(card)}</span>
          )}
        </span>
        <div className="relative z-10 mt-auto flex items-center gap-1 pt-1.5">
          <button
            type="button"
            onClick={() => onCount(card.cardNumber, count - 1)}
            disabled={count === 0}
            aria-label={`Take out one ${card.name}`}
            className={STEP}
          >
            <Icon name="minus" className="h-3.5 w-3.5" />
          </button>
          <span
            aria-label={`${count} in the deck`}
            className={`w-6 text-center font-display text-lg font-bold ${count > 0 ? "text-straw" : "text-muted"}`}
          >
            {count}
          </span>
          <button
            type="button"
            onClick={() => onCount(card.cardNumber, count + 1)}
            disabled={count >= maxCopies(card)}
            aria-label={`Add one ${card.name}`}
            className={STEP}
          >
            <Icon name="plus" className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
});
