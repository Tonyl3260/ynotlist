"use client";

import { useMemo, useState } from "react";
import { rotationBlock } from "@/lib/blocks";
import { catalogCardId, colorsOf, typesOf } from "@/lib/catalog";
import { findPairs, fitsType, sortPairs, type PairSort } from "@/lib/leak-pairs";
import type { LeakedCard } from "@/lib/leaks";
import type { CatalogCard } from "@/lib/types";
import type { PriceChange } from "@/lib/use-price-changes";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { CardArt } from "./CardArt";
import { COLOR_OPTIONS } from "./FilterBar";
import { TileInfo, TilePrice } from "./TileInfo";
import { FilterChips, FiltersButton, FilterSection, MultiFilterPills, TogglePill, type FilterChip } from "./ui/Filters";
import { Select } from "./ui/Select";

export interface CardPrices {
  /** Today's price, or the catalog's until today's has loaded. */
  priceOf: (card: CatalogCard) => number | null;
  /** Over the last 7 days. */
  changeOf: (productId: number | null) => PriceChange | null;
}

const SORTS: { value: PairSort; label: string }[] = [
  { value: "newest", label: "Newest release" },
  { value: "price", label: "Highest price" },
  { value: "shared", label: "Most shared types" },
];

/** Every released card of a leaked one's types, in its regular version or as alt arts. */
export function LeakPairs({ card, prices, onOpen }: { card: LeakedCard; prices: CardPrices; onOpen: (card: CatalogCard) => void }) {
  const { priceOf, changeOf } = prices;
  const [showAlts, setShowAlts] = useState(false);
  const [sort, setSort] = useState<PairSort>("newest");
  const types = typesOf(card.subTypes);
  // Never empty: turning the last one off turns them all back on.
  const [pickedTypes, setPickedTypes] = useState(types);
  // Starts on the card's own, because a deck only holds its leader's colors. None picked means any.
  const [colors, setColors] = useState(() => colorsOf(card));
  const [hideBlock1, setHideBlock1] = useState(false);
  const allPairs = useMemo(() => findPairs(card), [card]);
  const pairs = showAlts ? allPairs.alts : allPairs.recommended;
  const sorted = useMemo(() => sortPairs(pairs, sort, priceOf), [pairs, sort, priceOf]);
  const shown = sorted.filter(({ card: c }) => {
    const own = typesOf(c.subTypes);
    return (
      pickedTypes.some((t) => fitsType(own, t)) &&
      (colors.length === 0 || colorsOf(c).some((color) => colors.includes(color))) &&
      !(hideBlock1 && rotationBlock(c.cardNumber) === "1")
    );
  });
  const { count, sentinel } = useProgressiveList(shown.length, JSON.stringify([showAlts, sort, pickedTypes, colors, hideBlock1]));

  const chips: FilterChip[] = colors.map((c) => ({ label: c, onRemove: () => setColors(colors.filter((v) => v !== c)) }));
  if (hideBlock1) chips.push({ label: "Block 1 hidden", onRemove: () => setHideBlock1(false) });
  function clear() {
    setColors([]);
    setHideBlock1(false);
  }

  if (types.length === 0) return <p className="text-sm text-muted">Types not revealed yet, so there are no pairs to show.</p>;
  return (
    <section aria-label="Pairs">
      <MultiFilterPills
        label="Types"
        value={pickedTypes}
        options={types.map((t) => ({ value: t, label: t }))}
        onChange={(picked) => setPickedTypes(picked.length > 0 ? picked : types)}
      />
      <p role="status" className="sr-only">
        {shown.length} {shown.length === 1 ? "card" : "cards"}, {SORTS.find((s) => s.value === sort)!.label.toLowerCase()} first
      </p>
      {/* Stays in reach while the cards scroll. On phones it runs to the popout's edges. */}
      <div className="sticky top-0 z-20 bg-surface py-2 max-md:-mx-5 max-md:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <TogglePill label="AA & SP" on={showAlts} onToggle={() => setShowAlts(!showAlts)} />
          <div className="ml-auto flex gap-2">
            <Select label="Sort by" value={sort} options={SORTS} onChange={(v) => setSort(v as PairSort)} align="end" icon="sort" />
            <FiltersButton activeCount={chips.length} resultCount={shown.length} onClear={clear}>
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
            {pairs.length > 0
              ? "No cards match these filters"
              : `No released ${showAlts ? "alt art or SP" : "card"} shares a type with it yet`}
          </p>
          {pairs.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clear();
                setPickedTypes(types);
              }}
              className="btn btn-quiet mt-4"
            >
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
