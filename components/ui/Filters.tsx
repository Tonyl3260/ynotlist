"use client";

import { useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { Modal } from "./Modal";

interface FiltersButtonProps {
  activeCount: number;
  resultCount: number;
  onClear: () => void;
  children: ReactNode;
}

/** The "Filters" pill. Opens them in a panel on the right, or a bottom sheet on phones. */
export function FiltersButton({ activeCount, resultCount, onClear, children }: FiltersButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={activeCount > 0 ? `Filters, ${activeCount} on` : "Filters"}
        onClick={() => setOpen(true)}
        className="btn btn-quiet shrink-0 max-sm:min-w-11 max-sm:px-3!"
      >
        <Icon name="sliders" className="h-4 w-4" />
        <span className="max-sm:hidden">Filters</span>
        {activeCount > 0 && <span>{activeCount}</span>}
      </button>
      {open && (
        <Modal
          title="Filters"
          side
          width="sm:max-w-sm"
          onClose={() => setOpen(false)}
          footer={(close) => (
            <div className="flex justify-between gap-2">
              <button type="button" onClick={onClear} disabled={activeCount === 0} className="btn btn-bare">
                Clear all
              </button>
              <button type="button" onClick={close} className="btn btn-primary">
                Show {resultCount.toLocaleString("en-US")} card{resultCount === 1 ? "" : "s"}
              </button>
            </div>
          )}
        >
          <div className="space-y-6 pt-1">{children}</div>
        </Modal>
      )}
    </>
  );
}

export function FilterSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** Pills to pick one from. Pressing the picked one turns it off. */
export function FilterPills({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; mark?: ReactNode }[];
  onChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(value === o.value ? "" : o.value)}
          className={`btn ${value === o.value ? "btn-primary" : "btn-quiet"}`}
        >
          {o.mark}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export interface FilterChip {
  label: string;
  onRemove: () => void;
}

/** The filters that are on. Press one to remove it. */
export function FilterChips({ chips, onClear }: { chips: FilterChip[]; onClear: () => void }) {
  if (chips.length === 0) return null;
  return (
    <div role="group" aria-label="Filters that are on" className="mt-2 flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <button
          key={c.label}
          type="button"
          onClick={c.onRemove}
          aria-label={`Remove filter: ${c.label}`}
          className="btn btn-quiet min-h-8! gap-1.5! px-3! touch:min-h-11!"
        >
          {c.label}
          <Icon name="close" className="h-3.5 w-3.5 text-muted" />
        </button>
      ))}
      {chips.length > 1 && (
        <button type="button" onClick={onClear} className="btn btn-bare min-h-8! px-2! touch:min-h-11!">
          Clear all
        </button>
      )}
    </div>
  );
}
