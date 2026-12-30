"use client";

import type { ReactNode } from "react";
import { HIDEABLE_BLOCKS } from "@/lib/blocks";
import { catalogColors, catalogSets, catalogTypes } from "@/lib/catalog";
import { NO_FILTERS, type ListFilters } from "@/lib/collection-context";
import { isDateAddedSort, type SortOption } from "@/lib/sort";
import { ColorDot } from "./ColorDot";
import { FilterChips, FiltersButton, FilterSection, MultiFilterPills, type FilterChip } from "./ui/Filters";
import { SearchBox } from "./ui/SearchBox";
import { MultiSelect, Select } from "./ui/Select";
import { PillTabs, type PillTab } from "./ui/PillTabs";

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
const TYPE_OPTIONS = catalogTypes.map((t) => ({ value: t, label: t }));
const BLOCK_OPTIONS = HIDEABLE_BLOCKS.map((b) => ({ value: b, label: `Block ${b}` }));

type Version = "all" | "alts" | "altsAndSr" | "base";
const VERSION_OPTIONS: PillTab<Version>[] = [
  { value: "all", label: "All" },
  { value: "alts", label: "Alt arts", title: "Shows only alt arts (AA, SP, Manga, TR and more)" },
  { value: "altsAndSr", label: "Alts + SR", title: "Shows alt arts (AA, SP, Manga, TR and more) and every SR" },
  { value: "base", label: "Base", title: "Leaves out alt arts (AA, SP, Manga, TR and more)" },
];

const selectedNote = (count: number) => count > 0 && `${count} selected`;

interface FilterBarProps {
  filters: ListFilters;
  rarities: string[];
  /** The sets to choose from. Every set if left out. */
  sets?: string[];
  onChange: (filters: ListFilters) => void;
  /** How many cards the filters leave. */
  resultCount: number;
  sort: SortOption;
  onSortChange: (sort: SortOption) => void;
  searchId?: string;
  /** Adds sorting by how much a card's price rose or fell over the last week. */
  hasPriceChangeSort?: boolean;
  /** Adds sorting by when a card was put on the list. */
  hasDateAddedSort?: boolean;
  /** Adds "My order", for a page with its own drag order. */
  hasCustomSort?: boolean;
  /** A pill beside the Filters button. On phones, the buttons then get a row of their own under the search. */
  pill?: ReactNode;
  /** Extra controls at the end of the filters: FilterSwitches or FilterSections. */
  extra?: ReactNode;
}

/** Search, sort and filters, in one row that stays under the nav. */
export function FilterBar({
  filters,
  rarities,
  sets = catalogSets,
  onChange,
  resultCount,
  sort,
  onSortChange,
  searchId,
  hasPriceChangeSort = false,
  hasDateAddedSort = false,
  hasCustomSort = false,
  pill,
  extra,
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
  };
  const version: Version = filters.hideBase ? "alts" : filters.altsAndSr ? "altsAndSr" : filters.hideAlts ? "base" : "all";
  const shownBlocks = HIDEABLE_BLOCKS.filter((b) => !filters.hideBlocks.includes(b));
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
  for (const t of filters.subTypes) {
    chips.push({ label: t, onRemove: () => set({ subTypes: filters.subTypes.filter((v) => v !== t) }) });
  }
  if (filters.hideAlts) {
    chips.push({ label: "Base only", onRemove: () => set({ hideAlts: false }) });
  }
  if (filters.altsAndSr) {
    chips.push({ label: "Alts + SR", onRemove: () => set({ altsAndSr: false }) });
  }
  if (filters.hideBase) {
    chips.push({ label: "Alt arts only", onRemove: () => set({ hideBase: false }) });
  }
  for (const b of filters.hideBlocks) {
    chips.push({
      label: `Block ${b} hidden`,
      onRemove: () => set({ hideBlocks: filters.hideBlocks.filter((v) => v !== b) }),
    });
  }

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
        <FiltersButton activeCount={chips.length} resultCount={resultCount} onClear={clear}>
          <FilterSection title="Rarity" note={selectedNote(filters.rarity.length)}>
            <MultiFilterPills
              label="Rarity"
              value={filters.rarity}
              options={rarities.map((r) => ({ value: r, label: r }))}
              onChange={(rarity) => set({ rarity })}
            />
          </FilterSection>
          <FilterSection title="Color" note={selectedNote(filters.color.length)}>
            <MultiFilterPills
              label="Color"
              value={filters.color}
              options={COLOR_OPTIONS}
              onChange={(color) => set({ color })}
            />
          </FilterSection>
          <FilterSection title="Version">
            <PillTabs
              label="Version"
              value={version}
              options={VERSION_OPTIONS}
              onChange={(v) => set({ hideBase: v === "alts", altsAndSr: v === "altsAndSr", hideAlts: v === "base" })}
              className="bg-raised [&_[data-picked]]:text-text"
            />
          </FilterSection>
          <FilterSection title="Set" note={selectedNote(filters.set.length)}>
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
              className="bg-raised!"
            />
          </FilterSection>
          <FilterSection title="Archetype" note={selectedNote(filters.subTypes.length)}>
            <MultiSelect
              label="Archetype"
              allLabel="All archetypes"
              value={filters.subTypes}
              options={TYPE_OPTIONS}
              onChange={(subTypes) => set({ subTypes })}
              searchPlaceholder="Search archetypes"
              className="bg-raised!"
            />
          </FilterSection>
          <FilterSection title="Blocks" note={`${shownBlocks.length} of ${HIDEABLE_BLOCKS.length} shown`}>
            <MultiFilterPills
              label="Blocks to show"
              value={shownBlocks}
              options={BLOCK_OPTIONS}
              onChange={(shown) => set({ hideBlocks: HIDEABLE_BLOCKS.filter((b) => !shown.includes(b)) })}
            />
            <p className="mt-2.5 text-xs text-muted">
              Cards with a manga rare always show. PRB02 reprints count as Block 4.
            </p>
          </FilterSection>
          {extra}
        </FiltersButton>
        {pill}
      </div>
      <FilterChips chips={chips} onClear={clear} />
    </div>
  );
}
