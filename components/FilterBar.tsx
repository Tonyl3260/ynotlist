"use client";

import type { ReactNode } from "react";
import { catalogColors, catalogSets } from "@/lib/catalog";
import { NO_FILTERS, type ListFilters } from "@/lib/collection-context";
import type { ArtVersion } from "@/lib/printings";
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
const VERSION_OPTIONS: { value: ArtVersion; label: string }[] = [
  { value: "AA", label: "Alt art (AA)" },
  { value: "SP", label: "SP" },
  { value: "Manga", label: "Manga" },
];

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
  /** Adds the filter for AA, SP and Manga versions. */
  hasVersions?: boolean;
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
  hasVersions = false,
  extra,
}: FilterBarProps) {
  const set = (patch: Partial<ListFilters>) => onChange({ ...filters, ...patch });
  const clear = () => onChange({ ...NO_FILTERS, search: filters.search });
  const chips: FilterChip[] = [];
  if (filters.rarity) chips.push({ label: filters.rarity, onRemove: () => set({ rarity: "" }) });
  if (filters.color) chips.push({ label: filters.color, onRemove: () => set({ color: "" }) });
  if (filters.set) chips.push({ label: filters.set, onRemove: () => set({ set: "" }) });
  if (hasVersions && filters.version) {
    const { label } = VERSION_OPTIONS.find((o) => o.value === filters.version)!;
    chips.push({ label, onRemove: () => set({ version: "" }) });
  }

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
          {hasVersions && (
            <FilterSection title="Version">
              <FilterPills
                label="Version"
                value={filters.version}
                options={VERSION_OPTIONS}
                onChange={(version) => set({ version: version as ArtVersion | "" })}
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
