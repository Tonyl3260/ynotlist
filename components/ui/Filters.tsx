"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Floating } from "./Floating";
import { Icon } from "./icons";
import { Modal } from "./Modal";

interface FiltersButtonProps {
  activeCount: number;
  onClear: () => void;
  children: ReactNode;
}

/** The "Filters" pill. Opens them in a dropdown under it, or a bottom sheet on phones. */
export function FiltersButton({ activeCount, onClear, children }: FiltersButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<"dropdown" | "sheet" | null>(null);
  const close = useCallback(() => setOpen(null), []);

  useEffect(() => {
    if (open === "dropdown") panelRef.current?.focus({ preventScroll: true });
  }, [open]);

  function backToButton() {
    close();
    buttonRef.current?.focus();
  }
  function clearAll() {
    onClear();
    // "Clear all" turns off now, which would lose the keyboard's place.
    panelRef.current?.focus({ preventScroll: true });
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        aria-label={activeCount > 0 ? `Filters, ${activeCount} on` : "Filters"}
        onClick={() => setOpen(open ? null : window.matchMedia("(width < 40rem)").matches ? "sheet" : "dropdown")}
        className="btn btn-quiet shrink-0 max-sm:min-w-11 max-sm:px-3!"
      >
        <Icon name="sliders" className="h-4 w-4" />
        <span className="max-sm:hidden">Filters</span>
        {activeCount > 0 && <span>{activeCount}</span>}
      </button>
      {open === "dropdown" && (
        // Filtering can shorten the page and scroll it, which shouldn't close this.
        <Floating anchorRef={buttonRef} onClose={close} align="end" followsAnchor maxHeight={560} className="w-104">
          <div
            ref={panelRef}
            role="dialog"
            aria-label="Filters"
            tabIndex={-1}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              e.preventDefault();
              backToButton();
            }}
            className="outline-none"
          >
            <div className="space-y-5 p-3">{children}</div>
            <div className="sticky -bottom-1 -mx-1 -mb-1 border-t border-line bg-surface px-4 py-3">
              <FiltersFooter activeCount={activeCount} onClear={clearAll} />
            </div>
          </div>
        </Floating>
      )}
      {open === "sheet" && (
        <Modal title="Filters" onClose={close} footer={<FiltersFooter activeCount={activeCount} onClear={onClear} />}>
          <div className="space-y-6 pt-1">{children}</div>
        </Modal>
      )}
    </>
  );
}

function FiltersFooter({ activeCount, onClear }: Omit<FiltersButtonProps, "children">) {
  return (
    <button type="button" onClick={onClear} disabled={activeCount === 0} className="btn btn-bare">
      Clear all
    </button>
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

/** One on/off pill, for a filter that sits outside the Filters panel. Teal with a check when on. */
export function TogglePill({
  label,
  title,
  on,
  onToggle,
}: {
  label: string;
  title?: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      onClick={onToggle}
      className={`btn shrink-0 ${on ? "btn-add" : "btn-quiet"}`}
    >
      {on ? (
        <Icon name="done" className="h-4 w-4" />
      ) : (
        <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-line-strong" />
      )}
      {label}
    </button>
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

/** Pills to pick any number of. Pressing a picked one turns it off. */
export function MultiFilterPills({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string[];
  options: { value: string; label: string; mark?: ReactNode }[];
  onChange: (value: string[]) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const picked = value.includes(o.value);
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={picked}
            onClick={() => onChange(picked ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={`btn ${picked ? "btn-primary" : "btn-quiet"}`}
          >
            {o.mark}
            {o.label}
          </button>
        );
      })}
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
