"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Floating } from "./Floating";
import { Icon } from "./icons";
import { Modal } from "./Modal";
import { Switch } from "./Switch";

interface FiltersButtonProps {
  activeCount: number;
  /** How many cards the filters leave, for the button that closes them. */
  resultCount: number;
  onClear: () => void;
  /** FilterSections and FilterSwitches. A line goes between them. */
  children: ReactNode;
}

const SECTIONS = "divide-y divide-line *:py-4";

/** The "Filters" pill. Opens them in a dropdown under it, or a bottom sheet on phones. */
export function FiltersButton({ activeCount, resultCount, onClear, children }: FiltersButtonProps) {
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
        <Floating anchorRef={buttonRef} onClose={close} align="end" followsAnchor maxHeight={760} className="flex w-104 flex-col overflow-hidden! p-0!">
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
            className="flex min-h-0 flex-col outline-none"
          >
            <header className="flex items-center justify-between border-b border-line py-2 pl-5 pr-3">
              <h2 className="text-lg font-bold">Filters</h2>
              <button type="button" onClick={backToButton} aria-label="Close" className="btn btn-bare btn-icon">
                <Icon name="close" />
              </button>
            </header>
            <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 ${SECTIONS}`}>{children}</div>
            <footer className="border-t border-line px-5 py-3">
              <FiltersFooter
                activeCount={activeCount}
                resultCount={resultCount}
                onClear={clearAll}
                onClose={backToButton}
              />
            </footer>
          </div>
        </Floating>
      )}
      {open === "sheet" && (
        <Modal
          title="Filters"
          onClose={close}
          footer={(closeSheet) => (
            <FiltersFooter
              activeCount={activeCount}
              resultCount={resultCount}
              onClear={onClear}
              onClose={closeSheet}
            />
          )}
        >
          <div className={`border-t border-line ${SECTIONS}`}>{children}</div>
        </Modal>
      )}
    </>
  );
}

function FiltersFooter({
  activeCount,
  resultCount,
  onClear,
  onClose,
}: Omit<FiltersButtonProps, "children"> & { onClose: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onClear}
        disabled={activeCount === 0}
        className="btn btn-bare -ml-2 px-2! underline underline-offset-4"
      >
        Clear all
      </button>
      <button type="button" onClick={onClose} className="btn btn-add min-h-11! flex-1 font-bold!">
        Show {resultCount.toLocaleString("en-US")} {resultCount === 1 ? "card" : "cards"}
      </button>
    </div>
  );
}

export function FilterSection({
  title,
  note,
  children,
}: {
  title: string;
  /** What's picked, at the end of the title's line: "2 selected". */
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-bold">{title}</h3>
        {note && <span className="text-xs text-link">{note}</span>}
      </div>
      {children}
    </section>
  );
}

/** An on/off row of its own in the Filters panel. */
export function FilterSwitch({
  label,
  title,
  checked,
  onToggle,
}: {
  label: string;
  title?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <div>
      <div className="-mx-2">
        <Switch label={label} title={title} checked={checked} onToggle={onToggle} spread />
      </div>
    </div>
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

const PickedCheck = () => <Icon name="check" className="h-3.5 w-3.5 text-link" />;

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
          className={`btn ${value === o.value ? "btn-picked" : "btn-quiet"}`}
        >
          {value === o.value && <PickedCheck />}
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
            className={`btn ${picked ? "btn-picked" : "btn-quiet"}`}
          >
            {picked && <PickedCheck />}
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
