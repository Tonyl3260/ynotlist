"use client";

import type { ReactNode } from "react";
import { catalogColors, catalogSets } from "@/lib/catalog";
import { NO_FILTERS, type ListFilters } from "@/lib/collection-context";
import type { ArtVersion } from "@/lib/printings";
import type { SortOption } from "@/lib/sort";
import { ColorDot } from "./ColorDot";
import { FilterChips, FilterPills, FiltersButton, FilterSection, MultiFilterPills, type FilterChip } from "./ui/Filters";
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
const CUSTOM_SORT_OPTION: { value: SortOption; label: string } = { value: "custom", label: "My order" };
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
  searchId?: string;
  /** Adds the filter for AA, SP and Manga versions. */
  hasVersions?: boolean;
  /** Adds sorting by how much a card's price rose or fell over the last week. */
  hasPriceChangeSort?: boolean;
  /** Adds "My order", for a page with its own drag order. */
  hasCustomSort?: boolean;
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
  searchId,
  hasVersions = false,
  hasPriceChangeSort = false,
  hasCustomSort = false,
  extra,
}: FilterBarProps) {
  const sortOptions = [
    ...(hasCustomSort ? [CUSTOM_SORT_OPTION] : []),
    ...SORT_OPTIONS,
    ...(hasPriceChangeSort ? PRICE_CHANGE_SORT_OPTIONS : []),
  ];
  const set = (patch: Partial<ListFilters>) => onChange({ ...filters, ...patch });
  const clear = () => onChange({ ...NO_FILTERS, search: filters.search });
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
  if (hasVersions && filters.version) {
    const { label } = VERSION_OPTIONS.find((o) => o.value === filters.version)!;
    chips.push({ label, onRemove: () => set({ version: "" }) });
  }
  if (hasVersions && filters.hideBase) {
    chips.push({ label: "No base cards", onRemove: () => set({ hideBase: false }) });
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
          {hasVersions && (
            <FilterSection title="Version">
              <FilterPills
                label="Version"
                value={filters.version}
                options={VERSION_OPTIONS}
                onChange={(version) => set({ version: version as ArtVersion | "" })}
              />
              <div className="-mx-2 mt-2">
                <Switch
                  label="Hide base cards"
                  title="Shows only alt arts (AA, SP, Manga, TR and more), promos and DON!! cards"
                  checked={filters.hideBase}
                  onToggle={() => set({ hideBase: !filters.hideBase })}
                  stateText={filters.hideBase ? "On" : "Off"}
                />
              </div>
            </FilterSection>
          )}
          {extra}
        </FiltersButton>
      </div>
      <FilterChips chips={chips} onClear={clear} />
    </div>
  );
}
