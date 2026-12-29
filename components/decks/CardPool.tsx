"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { DON_RARITY } from "@/lib/blocks";
import { cardTextOf, useCardTexts } from "@/lib/card-text";
import { catalogRarities, catalogSets, colorsOf } from "@/lib/catalog";
import { cardsForLeader, maxCopies } from "@/lib/decks";
import { catalogSearch } from "@/lib/search";
import { formatPrice } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CardArt } from "../CardArt";
import { ColorDot } from "../ColorDot";
import { FilterChips, FilterPills, FiltersButton, FilterSection, type FilterChip } from "../ui/Filters";
import { Icon } from "../ui/icons";
import { SearchBox } from "../ui/SearchBox";
import { Select } from "../ui/Select";
import { Switch } from "../ui/Switch";

// Leaders and DON!! cards are picked on their own.
const RARITY_OPTIONS = catalogRarities
  .filter((r) => r !== "L" && r !== DON_RARITY)
  .map((r) => ({ value: r, label: r }));

// Like CardGrid's, with room for the deck beside it.
const GRID =
  "card-grid [--cols:3] [--gap:0.375rem] sm:[--cols:4] sm:[--gap:0.75rem] md:[--cols:5] lg:[--cols:4] xl:[--cols:5] min-[85rem]:[--cols:6]";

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

  // Searching by rules text works once it has loaded; names and numbers work at once.
  const texts = useCardTexts();
  const pool = useMemo(() => cardsForLeader(leader), [leader]);
  const setOptions = useMemo(() => {
    const inPool = new Set(pool.map((c) => c.set));
    return [
      { value: "", label: "All sets" },
      ...catalogSets.filter((s) => inPool.has(s)).map((s) => ({ value: s, label: s })),
    ];
  }, [pool]);
  const shown = useMemo(() => {
    // Leaders are never in here, but many cards' text mentions them.
    const matches = catalogSearch(query, ["leader", "leaders"]);
    return pool.filter((c) => {
      if (color && !colorsOf(c).includes(color)) return false;
      if (set && c.set !== set) return false;
      if (rarity && c.rarity !== rarity) return false;
      if (ownedOnly && !owned.get(c.cardNumber)) return false;
      return matches(c, c.name, c.cardNumber, c.set, c.subTypes, texts && cardTextOf(texts, c));
    });
  }, [pool, query, color, set, rarity, ownedOnly, owned, texts]);
  const { count: limit, sentinel } = useProgressiveList(shown.length, JSON.stringify([query, color, set, rarity, ownedOnly]));

  const chips: FilterChip[] = [];
  if (color) chips.push({ label: color, onRemove: () => setColor("") });
  if (set) chips.push({ label: set, onRemove: () => setSet("") });
  if (rarity) chips.push({ label: rarity, onRemove: () => setRarity("") });
  if (ownedOnly) chips.push({ label: "Only cards I own", onRemove: () => setOwnedOnly(false) });
  function clearFilters() {
    setColor("");
    setSet("");
    setRarity("");
    setOwnedOnly(false);
  }

  return (
    <section aria-label="Cards to add">
      <div className="mb-3">
        <div className="flex items-center gap-2">
          <SearchBox
            value={search}
            onChange={setSearch}
            placeholder="Name, number, set, type or text"
            label="Search by name, number, type or card text"
          />
          <FiltersButton activeCount={chips.length} onClear={clearFilters}>
            {/* With one color, every card shown already has it. */}
            {colors.length > 1 && (
              <FilterSection title="Color">
                <FilterPills
                  label="Color"
                  value={color}
                  options={colors.map((c) => ({ value: c, label: c, mark: <ColorDot color={c} /> }))}
                  onChange={setColor}
                />
              </FilterSection>
            )}
            <FilterSection title="Rarity">
              <FilterPills label="Rarity" value={rarity} options={RARITY_OPTIONS} onChange={setRarity} />
            </FilterSection>
            <FilterSection title="Set">
              <Select label="Set" value={set} options={setOptions} onChange={setSet} />
            </FilterSection>
            <div className="-mx-2">
              <Switch
                label="Only cards I own"
                checked={ownedOnly}
                onToggle={() => setOwnedOnly(!ownedOnly)}
                stateText={ownedOnly ? "On" : "Off"}
              />
            </div>
          </FiltersButton>
        </div>
        <FilterChips chips={chips} onClear={clearFilters} />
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
      {sentinel}
    </section>
  );
}

const STEP =
  "press flex h-8 flex-1 items-center justify-center rounded-full bg-raised hover:bg-hover disabled:opacity-40 touch:h-11";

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
    <article className={`tile [--tile-text:7rem] touch:[--tile-text:8rem] ${count > 0 ? "border-text!" : ""}`}>
      <div className="relative">
        <CardArt src={card.imageUrl} />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute bottom-1.5 right-1.5 animate-pop-in rounded-full bg-text px-2 text-sm font-black leading-6 text-ink shadow-card"
          >
            ×{count}
          </span>
        )}
      </div>
      <div className="mt-2 flex flex-1 flex-col">
        <button
          type="button"
          onClick={() => onOpen(card)}
          title={card.name}
          className="tile-open block w-full truncate text-left text-sm font-bold leading-5 touch:text-xs"
        >
          {card.name}
        </button>
        <span className="truncate text-xs text-muted">{card.cardNumber}</span>
        <span className="truncate text-xs">
          {owned > 0 ? (
            <span className="font-semibold text-gain">Own {owned}</span>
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
            className={`w-6 text-center text-lg font-bold ${count > 0 ? "" : "text-muted"}`}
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
