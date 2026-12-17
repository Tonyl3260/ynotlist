"use client";

import { useState, type ReactNode } from "react";
import { catalogColors, catalogSets } from "@/lib/catalog";
import { NO_FILTERS, type ListFilters } from "@/lib/collection-context";
import type { SortOption } from "@/lib/sort";
import { ColorDot } from "./ColorDot";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";
import { Select } from "./ui/Select";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "newest", label: "Newest set first" },
  { value: "oldest", label: "Oldest set first" },
  { value: "name-asc", label: "Name (A–Z)" },
  { value: "price-desc", label: "Price (high to low)" },
  { value: "price-asc", label: "Price (low to high)" },
];
const COLOR_OPTIONS = [
  { value: "", label: "All colors" },
  ...catalogColors.map((c) => ({ value: c, label: c, mark: <ColorDot color={c} /> })),
];

interface FilterBarProps {
  filters: ListFilters;
  rarities: string[];
  /** The sets to choose from. Every set if left out. */
  sets?: string[];
  onChange: (filters: ListFilters) => void;
  sort?: SortOption;
  onSortChange?: (sort: SortOption) => void;
  resultCount: number;
  /** Extra controls, e.g. the catalog's block switches. */
  extra?: ReactNode;
}

/** One row of controls that stays under the nav. On phones, everything but search moves into a sheet. */
export function FilterBar({ filters, rarities, sets = catalogSets, onChange, sort, onSortChange, resultCount, extra }: FilterBarProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const set = (patch: Partial<ListFilters>) => onChange({ ...filters, ...patch });
  const activeCount = [filters.rarity, filters.set, filters.color, filters.altsOnly].filter(Boolean).length;
  const clearButton = activeCount > 0 && (
    <button type="button" onClick={() => onChange({ ...NO_FILTERS, search: filters.search })} className="btn btn-bare">
      Clear filters
    </button>
  );

  function controls(stacked: boolean) {
    const size = (width: string) => (stacked ? "" : width);
    return (
      <>
        <div
          role="group"
          aria-label="Rarity"
          className={`flex rounded-lg border border-line-strong bg-surface p-0.5 ${stacked ? "w-full" : ""}`}
        >
          {["", ...rarities].map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={filters.rarity === r}
              onClick={() => set({ rarity: r })}
              className={`min-h-[1.875rem] flex-1 rounded-md px-3 text-sm max-sm:px-1.5 font-semibold transition duration-100 active:scale-95 touch:min-h-11 ${
                filters.rarity === r ? "bg-straw text-ink" : "text-muted hover:text-text"
              }`}
            >
              {r || "All"}
            </button>
          ))}
        </div>
        <Select
          label="Color"
          value={filters.color}
          options={COLOR_OPTIONS}
          onChange={(color) => set({ color })}
          active={!!filters.color}
          className={size("w-36!")}
        />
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
          active={!!filters.set}
          className={size("w-32!")}
        />
        {sort && onSortChange && (
          <Select
            label="Sort"
            value={sort}
            options={SORT_OPTIONS}
            onChange={(value) => onSortChange(value as SortOption)}
            className={size("w-48!")}
          />
        )}
      </>
    );
  }

  return (
    <div className="sticky top-0 z-20 -mx-3 mb-2 bg-ink px-3 py-2 sm:top-14 sm:-mx-6 sm:mb-3 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:min-w-56 sm:max-w-sm">
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
            placeholder="Name, number or set"
            aria-label="Search by name, number or set"
            className="field pl-9!"
          />
        </div>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className={`btn btn-quiet sm:hidden ${activeCount > 0 ? "text-straw!" : ""}`}
        >
          <Icon name="sliders" className="h-4 w-4" />
          Filters{activeCount > 0 && ` (${activeCount})`}
        </button>
        <div className="hidden flex-wrap items-center gap-2 sm:flex">
          {controls(false)}
          {clearButton}
        </div>
        {extra && <div className="ml-auto hidden sm:block">{extra}</div>}
      </div>

      {sheetOpen && (
        <Modal
          title="Filters"
          onClose={() => setSheetOpen(false)}
          footer={(close) => (
            <div className="flex justify-between gap-2">
              {clearButton || <span />}
              <button type="button" onClick={close} className="btn btn-primary">
                Show {resultCount} card{resultCount === 1 ? "" : "s"}
              </button>
            </div>
          )}
        >
          <div className="space-y-3">
            {controls(true)}
            {extra}
          </div>
        </Modal>
      )}
    </div>
  );
}
