"use client";

import { useMemo, useState } from "react";
import { rotationBlock } from "@/lib/blocks";
import { catalogCardId, colorsOf } from "@/lib/catalog";
import { findPairs, sortPairs, typesOf, type PairSort } from "@/lib/leak-pairs";
import type { LeakedCard } from "@/lib/leaks";
import type { CatalogCard } from "@/lib/types";
import type { PriceChange } from "@/lib/use-price-changes";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CardArt } from "./CardArt";
import { COLOR_OPTIONS } from "./FilterBar";
import { TileInfo, TilePrice } from "./TileInfo";
import { FilterChips, FilterPills, FiltersButton, FilterSection, MultiFilterPills, TogglePill, type FilterChip } from "./ui/Filters";
import { PillTabs, type PillTab } from "./ui/PillTabs";
import { Select } from "./ui/Select";

export interface CardPrices {
  /** Today's price, or the catalog's until today's has loaded. */
  priceOf: (card: CatalogCard) => number | null;
  /** Over the last 7 days. */
  changeOf: (productId: number | null) => PriceChange | null;
}

type View = "recommended" | "alts";
const VIEWS: PillTab<View>[] = [
  { value: "recommended", label: "Recommended" },
  { value: "alts", label: "AA & SP" },
];
const SORTS: { value: PairSort; label: string }[] = [
  { value: "newest", label: "Newest release" },
  { value: "price", label: "Highest price" },
  { value: "shared", label: "Most shared types" },
];

/** Every released card that shares a type with a leaked one, regular versions or alt arts. */
export function LeakPairs({ card, prices, onOpen }: { card: LeakedCard; prices: CardPrices; onOpen: (card: CatalogCard) => void }) {
  const { priceOf, changeOf } = prices;
  const [view, setView] = useState<View>("recommended");
  const [sort, setSort] = useState<PairSort>("newest");
  const [type, setType] = useState("");
  // Starts on the card's own, because a deck only holds its leader's colors. None picked means any.
  const [colors, setColors] = useState(() => colorsOf(card));
  const [hideBlock1, setHideBlock1] = useState(false);
  const pairs = useMemo(() => findPairs(card), [card]);
  const sorted = useMemo(() => sortPairs(pairs[view], sort, priceOf), [pairs, view, sort, priceOf]);
  const types = typesOf(card.subTypes);
  const shown = sorted.filter(
    ({ card: c }) =>
      (!type || typesOf(c.subTypes).includes(type)) &&
      (colors.length === 0 || colorsOf(c).some((color) => colors.includes(color))) &&
      !(hideBlock1 && rotationBlock(c.cardNumber) === "1")
  );
  const { count, sentinel } = useProgressiveList(shown.length, JSON.stringify([view, sort, type, colors, hideBlock1]));

  const chips: FilterChip[] = colors.map((c) => ({ label: c, onRemove: () => setColors(colors.filter((v) => v !== c)) }));
  if (type) chips.push({ label: type, onRemove: () => setType("") });
  if (hideBlock1) chips.push({ label: "Block 1 hidden", onRemove: () => setHideBlock1(false) });
  function clear() {
    setColors([]);
    setType("");
    setHideBlock1(false);
  }

  if (types.length === 0) {
    return (
      <section aria-labelledby="pairs-title">
        <h3 id="pairs-title" className="text-lg font-bold">
          Pairs
        </h3>
        <p className="mt-1 text-sm text-muted">Types not revealed yet</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="pairs-title">
      <div className="flex items-baseline gap-2">
        <h3 id="pairs-title" className="text-lg font-bold">
          Pairs
        </h3>
        <p role="status" className="text-sm text-muted">
          {shown.length} {shown.length === 1 ? "card" : "cards"}, {SORTS.find((s) => s.value === sort)!.label.toLowerCase()} first
        </p>
      </div>
      {/* Stays in reach while the cards scroll. On phones it runs to the popout's edges. */}
      <div className="sticky top-0 z-20 bg-surface py-2 max-md:-mx-5 max-md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <PillTabs label="Which versions" value={view} options={VIEWS} onChange={setView} className="max-sm:flex-1" />
          <div className="ml-auto flex gap-2">
            <Select label="Sort by" value={sort} options={SORTS} onChange={(v) => setSort(v as PairSort)} align="end" icon="sort" />
            <FiltersButton activeCount={chips.length} onClear={clear}>
              {types.length > 1 && (
                <FilterSection title="Type">
                  <FilterPills
                    label="Type"
                    value={type}
                    options={[{ value: "", label: "All types" }, ...types.map((t) => ({ value: t, label: t }))]}
                    onChange={setType}
                  />
                </FilterSection>
              )}
              <FilterSection title="Color">
                <MultiFilterPills label="Color" value={colors} options={COLOR_OPTIONS} onChange={setColors} />
              </FilterSection>
              <FilterSection title="Blocks">
                <TogglePill label="Hide Block 1" on={hideBlock1} onToggle={() => setHideBlock1(!hideBlock1)} />
                <p className="mt-2 text-xs text-muted">Block 1 cards reprinted in PRB02 count as Block 4, so they stay.</p>
              </FilterSection>
            </FiltersButton>
          </div>
        </div>
        <FilterChips chips={chips} onClear={clear} />
      </div>
      {shown.length === 0 ? (
        <div className="py-12 text-center">
          <p className="font-semibold">
            {pairs[view].length > 0
              ? "No cards match these filters"
              : `No released ${view === "alts" ? "alt art or SP" : "card"} shares a type with it yet`}
          </p>
          {pairs[view].length > 0 && (
            <button type="button" onClick={clear} className="btn btn-quiet mt-4">
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <ul className="card-grid mt-1 [--cols:3] [--gap:0.375rem] sm:[--gap:0.75rem] lg:[--cols:4]">
          {shown.slice(0, count).map(({ card: c }) => (
            <li key={catalogCardId(c)} className="grid">
              <PairTile card={c} price={priceOf(c)} change={changeOf(c.productId)} onOpen={() => onOpen(c)} />
            </li>
          ))}
        </ul>
      )}
      {sentinel}
    </section>
  );
}

function PairTile({
  card,
  price,
  change,
  onOpen,
}: {
  card: CatalogCard;
  price: number | null;
  change: PriceChange | null;
  onOpen: () => void;
}) {
  return (
    <article className="tile min-w-0" data-number={card.cardNumber}>
      <CardArt src={card.imageUrl} />
      <TileInfo name={card.name} number={card.cardNumber} printing={card} onOpen={onOpen} />
      <TilePrice price={price} change={change} link={null} name={card.name} />
    </article>
  );
}
