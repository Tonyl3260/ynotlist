"use client";

import type { ReactNode } from "react";
import { catalogColors, catalogSets } from "@/lib/catalog";
import { NO_FILTERS, type ListFilters } from "@/lib/collection-context";
import type { SortOption } from "@/lib/sort";
import { ColorDot } from "./ColorDot";
import { FilterChips, FilterPills, FiltersButton, FilterSection, type FilterChip } from "./ui/Filters";
import { SearchBox } from "./ui/SearchBox";
import { Select } from "./ui/Select";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "newest", label: "Newest set first" },
  { value: "oldest", label: "Oldest set first" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "price-desc", label: "Price (high to low)" },
  { value: "price-asc", label: "Price (low to high)" },
];
const COLOR_OPTIONS = catalogColors.map((c) => ({ value: c, label: c, mark: <ColorDot color={c} /> }));

interface FilterBarProps {
  filters: ListFilters;
  rarities: string[];
  /** The sets to choose from. Every set if left out. */
  sets?: string[];
  onChange: (filters: ListFilters) => void;
  sort: SortOption;
  onSortChange: (sort: SortOption) => void;
  resultCount: number;
  searchId?: string;
  /** The name of the filter for special versions only. No such filter if left out. */
  altsLabel?: string;
  /** Extra controls at the end of the filters. */
  extra?: ReactNode;
}

/** Search, sort and filters, in one row that stays under the nav. */
export function FilterBar({
  filters,
  rarities,
  sets = catalogSets,
  onChange,
  sort,
  onSortChange,
  resultCount,
  searchId,
  altsLabel,
  extra,
}: FilterBarProps) {
  const set = (patch: Partial<ListFilters>) => onChange({ ...filters, ...patch });
  const clear = () => onChange({ ...NO_FILTERS, search: filters.search });
  const chips: FilterChip[] = [];
  if (filters.rarity) chips.push({ label: filters.rarity, onRemove: () => set({ rarity: "" }) });
  if (filters.color) chips.push({ label: filters.color, onRemove: () => set({ color: "" }) });
  if (filters.set) chips.push({ label: filters.set, onRemove: () => set({ set: "" }) });
  if (altsLabel && filters.altsOnly) chips.push({ label: altsLabel, onRemove: () => set({ altsOnly: false }) });

  return (
    <div className="sticky top-12 z-20 -mx-3 mb-2 bg-ink px-3 py-2 sm:top-14 sm:-mx-6 sm:mb-3 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex items-center gap-2">
        <SearchBox
          id={searchId}
          value={filters.search}
          onChange={(search) => set({ search })}
          placeholder="Name, number or set"
          label="Search by name, number or set"
        />
        <Select
          label="Sort by"
          value={sort}
          options={SORT_OPTIONS}
          onChange={(value) => onSortChange(value as SortOption)}
          align="end"
          icon="sort"
        />
        <FiltersButton activeCount={chips.length} resultCount={resultCount} onClear={clear}>
          <FilterSection title="Rarity">
            <FilterPills
              label="Rarity"
              value={filters.rarity}
              options={rarities.map((r) => ({ value: r, label: r }))}
              onChange={(rarity) => set({ rarity })}
            />
          </FilterSection>
          <FilterSection title="Color">
            <FilterPills label="Color" value={filters.color} options={COLOR_OPTIONS} onChange={(color) => set({ color })} />
          </FilterSection>
          <FilterSection title="Set">
            <Select
              label="Set"
              value={filters.set}
              options={[
                { value: "", label: "All sets" },
                // Keeps the picked one, even once its last card is gone.
                ...catalogSets
                  .filter((s) => sets.includes(s) || s === filters.set)
                  .map((s) => ({ value: s, label: s })),
              ]}
              onChange={(value) => set({ set: value })}
            />
          </FilterSection>
          {altsLabel && (
            <FilterSection title="Version">
              <FilterPills
                label="Version"
                value={filters.altsOnly ? "alts" : ""}
                options={[{ value: "alts", label: altsLabel }]}
                onChange={(value) => set({ altsOnly: value !== "" })}
              />
            </FilterSection>
          )}
          {extra}
        </FiltersButton>
      </div>
      <FilterChips chips={chips} onClear={clear} />
    </div>
  );
}
