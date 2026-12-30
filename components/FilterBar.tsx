"use client";

import type { ReactNode } from "react";
import { HIDEABLE_BLOCKS, type HideableBlock } from "@/lib/blocks";
import { catalogColors, catalogSets } from "@/lib/catalog";
import { NO_FILTERS, type ListFilters } from "@/lib/collection-context";
import { isDateAddedSort, type SortOption } from "@/lib/sort";
import { ColorDot } from "./ColorDot";
import { FilterChips, FiltersButton, FilterSection, MultiFilterPills, type FilterChip } from "./ui/Filters";
import { SearchBox } from "./ui/SearchBox";
import { MultiSelect, Select } from "./ui/Select";
import { Switch } from "./ui/Switch";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "newest", label: "Newest set first" },
  { value: "oldest", label: "Oldest set first" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "price-desc", label: "Price (high to low)" },
  { value: "price-asc", label: "Price (low to high)" },
];
const PRICE_CHANGE_SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "change-desc", label: "Price change: rising" },
  { value: "change-asc", label: "Price change: dropping" },
];
const DATE_ADDED_SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "added-desc", label: "Date added (newest first)" },
  { value: "added-asc", label: "Date added (oldest first)" },
];
const CUSTOM_SORT_OPTION: { value: SortOption; label: string } = { value: "custom", label: "My order" };
export const COLOR_OPTIONS = catalogColors.map((c) => ({ value: c, label: c, mark: <ColorDot color={c} /> }));
const BLOCK_OPTIONS = HIDEABLE_BLOCKS.map((b) => ({ value: b, label: `Block ${b}` }));

interface FilterBarProps {
  filters: ListFilters;
  rarities: string[];
  /** The sets to choose from. Every set if left out. */
  sets?: string[];
  onChange: (filters: ListFilters) => void;
  sort: SortOption;
  onSortChange: (sort: SortOption) => void;
  searchId?: string;
  /** Adds the switch that hides regular printings, leaving alt arts, promos and DON!! cards. */
  hasHideBase?: boolean;
  /** Adds sorting by how much a card's price rose or fell over the last week. */
  hasPriceChangeSort?: boolean;
  /** Adds sorting by when a card was put on the list. */
  hasDateAddedSort?: boolean;
  /** Adds "My order", for a page with its own drag order. */
  hasCustomSort?: boolean;
  /** A pill beside the Filters button. On phones, the buttons then get a row of their own under the search. */
  pill?: ReactNode;
  /** Extra controls at the end of the filters. */
  extra?: ReactNode;
  /** The extra controls that are on. "Clear all" turns them off too. */
  extraChips?: FilterChip[];
}

/** Search, sort and filters, in one row that stays under the nav. */
export function FilterBar({
  filters,
  rarities,
  sets = catalogSets,
  onChange,
  sort,
  onSortChange,
  searchId,
  hasHideBase = false,
  hasPriceChangeSort = false,
  hasDateAddedSort = false,
  hasCustomSort = false,
  pill,
  extra,
  extraChips = [],
}: FilterBarProps) {
  const sortOptions = [
    ...(hasCustomSort ? [CUSTOM_SORT_OPTION] : []),
    ...(hasDateAddedSort ? DATE_ADDED_SORT_OPTIONS : []),
    ...SORT_OPTIONS,
    ...(hasPriceChangeSort ? PRICE_CHANGE_SORT_OPTIONS : []),
  ];
  const set = (patch: Partial<ListFilters>) => onChange({ ...filters, ...patch });
  const clear = () => {
    // The Chase cards pill is beside Filters, not in it, so it stays.
    onChange({ ...NO_FILTERS, search: filters.search, chaseOnly: filters.chaseOnly });
    extraChips.forEach((c) => c.onRemove());
  };
  const chips: FilterChip[] = [];
  for (const r of filters.rarity) {
    chips.push({ label: r, onRemove: () => set({ rarity: filters.rarity.filter((v) => v !== r) }) });
  }
  for (const c of filters.color) {
    chips.push({ label: c, onRemove: () => set({ color: filters.color.filter((v) => v !== c) }) });
  }
  for (const s of filters.set) {
    chips.push({ label: s, onRemove: () => set({ set: filters.set.filter((v) => v !== s) }) });
  }
  if (filters.hideAlts) {
    chips.push({ label: "No alt arts", onRemove: () => set({ hideAlts: false }) });
  }
  if (hasHideBase && filters.hideBase) {
    chips.push({ label: "No base cards", onRemove: () => set({ hideBase: false }) });
  }
  for (const b of filters.hideBlocks) {
    chips.push({
      label: `Block ${b} hidden`,
      onRemove: () => set({ hideBlocks: filters.hideBlocks.filter((v) => v !== b) }),
    });
  }
  chips.push(...extraChips);

  return (
    <div className="sticky top-[calc(3rem+var(--safe-top))] z-20 -mx-3 mb-2 bg-ink px-3 py-2 sm:top-[calc(3.5rem+var(--safe-top))] sm:-mx-6 sm:mb-3 sm:px-6 lg:-mx-8 lg:px-8">
      <div className={`flex items-center gap-2 ${pill ? "max-sm:flex-wrap" : ""}`}>
        <SearchBox
          id={searchId}
          value={filters.search}
          onChange={(search) => set({ search })}
          placeholder="Name, number or set"
          label="Search by name, number or set"
          className={pill ? "max-sm:basis-full" : ""}
        />
        <Select
          label="Sort by"
          // Without dates, sortCards goes by newest set instead.
          value={isDateAddedSort(sort) && !hasDateAddedSort ? "newest" : sort}
          options={sortOptions}
          onChange={(value) => onSortChange(value as SortOption)}
          align="end"
          icon="sort"
        />
        <FiltersButton activeCount={chips.length} onClear={clear}>
          <FilterSection title="Rarity">
            <MultiFilterPills
              label="Rarity"
              value={filters.rarity}
              options={rarities.map((r) => ({ value: r, label: r }))}
              onChange={(rarity) => set({ rarity })}
            />
          </FilterSection>
          <FilterSection title="Color">
            <MultiFilterPills
              label="Color"
              value={filters.color}
              options={COLOR_OPTIONS}
              onChange={(color) => set({ color })}
            />
          </FilterSection>
          <FilterSection title="Set">
            <MultiSelect
              label="Set"
              allLabel="All sets"
              value={filters.set}
              options={
                // Keeps a picked one, even once its last card is gone.
                catalogSets
                  .filter((s) => sets.includes(s) || filters.set.includes(s))
                  .map((s) => ({ value: s, label: s }))
              }
              onChange={(value) => set({ set: value })}
            />
          </FilterSection>
          <FilterSection title="Hide blocks">
            <MultiFilterPills
              label="Hide blocks"
              value={filters.hideBlocks}
              options={BLOCK_OPTIONS}
              onChange={(hideBlocks) => set({ hideBlocks: hideBlocks as HideableBlock[] })}
            />
            <p className="mt-2 text-xs text-muted">
              Block 1 cards reprinted in PRB02 count as Block 4. Cards with a manga rare never rotate out, so they
              always show.
            </p>
          </FilterSection>
          <div className="-mx-2">
            <Switch
              label="Hide alt arts"
              title="Leaves out alt arts (AA, SP, Manga, TR and more)"
              checked={!!filters.hideAlts}
              // Hiding both would leave nothing, so turning one on turns the other off.
              onToggle={() => set({ hideAlts: !filters.hideAlts, ...(filters.hideAlts ? {} : { hideBase: false }) })}
              stateText={filters.hideAlts ? "On" : "Off"}
            />
          </div>
          {hasHideBase && (
            <div className="-mx-2">
              <Switch
                label="Hide base cards"
                title="Shows only alt arts (AA, SP, Manga, TR and more), promos and DON!! cards"
                checked={filters.hideBase}
                onToggle={() => set({ hideBase: !filters.hideBase, ...(filters.hideBase ? {} : { hideAlts: false }) })}
                stateText={filters.hideBase ? "On" : "Off"}
              />
            </div>
          )}
          {extra}
        </FiltersButton>
        {pill}
      </div>
      <FilterChips chips={chips} onClear={clear} />
    </div>
  );
}
