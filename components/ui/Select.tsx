"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Floating } from "./Floating";
import { Icon, type IconName } from "./icons";

export interface SelectOption {
  value: string;
  label: string;
  /** Shown before the label, e.g. a color dot. */
  mark?: ReactNode;
}

interface SelectProps {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  align?: "start" | "end";
  /** Shows this and the label on the button instead of the choice. Only the icon on phones. */
  icon?: IconName;
  className?: string;
}

/** Dropdown with the usual listbox keys: arrows, Home/End, type to jump, Enter, Esc. */
export function Select({ label, value, options, onChange, align, icon, className = "" }: SelectProps) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const selected = options.find((o) => o.value === value) ?? options[0];

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={
          icon
            ? `btn btn-quiet shrink-0 max-sm:w-11 max-sm:px-0! ${className}`
            : `field flex items-center gap-2 rounded-full! px-4! text-left transition-colors duration-(--duration-press) hover:bg-hover! ${className}`
        }
      >
        {icon ? (
          <>
            <Icon name={icon} className="h-4 w-4" />
            <span className="max-sm:hidden">{label}</span>
          </>
        ) : (
          <>
            {selected?.mark}
            <span className="min-w-0 flex-1 truncate">{selected?.label}</span>
            <Icon name="chevron" className="h-4 w-4 text-muted" />
          </>
        )}
      </button>
      {open && (
        <Floating anchorRef={buttonRef} onClose={close} align={align}>
          <Listbox
            id={id}
            label={label}
            value={value}
            options={options}
            onPick={(next) => {
              setOpen(false);
              buttonRef.current?.focus();
              if (next !== null && next !== value) onChange(next);
            }}
          />
        </Floating>
      )}
    </>
  );
}

/** Dropdown of checkboxes: pick any number. Shows "All" until something's picked. */
export function MultiSelect({
  label,
  allLabel,
  value,
  options,
  onChange,
  align,
  searchPlaceholder,
  className = "",
}: {
  label: string;
  /** Shown on the button when nothing's picked. */
  allLabel: string;
  value: string[];
  options: SelectOption[];
  onChange: (value: string[]) => void;
  align?: "start" | "end";
  /** Adds a search box above the options, for a long list. */
  searchPlaceholder?: string;
  className?: string;
}) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const summary =
    value.length === 0
      ? allLabel
      : value.length === 1
        ? (options.find((o) => o.value === value[0])?.label ?? allLabel)
        : `${value.length} picked`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${summary}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`field flex items-center gap-2 px-4! text-left transition-colors duration-(--duration-press) hover:bg-hover! ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <Icon name="chevron" className="h-4 w-4 text-muted" />
      </button>
      {open && (
        // A phone scrolls the page to show the search box, which shouldn't close this.
        <Floating anchorRef={buttonRef} onClose={close} align={align} followsAnchor={!!searchPlaceholder}>
          <MultiListbox
            id={id}
            label={label}
            value={value}
            options={options}
            searchPlaceholder={searchPlaceholder}
            onToggle={(picked) => onChange(value.includes(picked) ? value.filter((v) => v !== picked) : [...value, picked])}
            onClose={close}
          />
        </Floating>
      )}
    </>
  );
}

function MultiListbox({
  id,
  label,
  value,
  options: allOptions,
  searchPlaceholder,
  onToggle,
  onClose,
}: {
  id: string;
  label: string;
  value: string[];
  options: SelectOption[];
  searchPlaceholder?: string;
  onToggle: (value: string) => void;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
  const typed = useRef({ text: "", at: 0 });

  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const options = allOptions.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));

  useEffect(() => {
    // On a touch screen, the keyboard would cover the list before it's been seen.
    const startsInSearch = inputRef.current && window.matchMedia("(pointer: fine)").matches;
    (startsInSearch ? inputRef.current : listRef.current)?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);

  function handleKeyDown(e: React.KeyboardEvent) {
    const last = Math.max(0, options.length - 1);
    const isTyping = e.target === inputRef.current;
    // Those keys move or type in the search box. "Enter" and the arrows still work on the list.
    if (isTyping && (e.key === "Home" || e.key === "End" || e.key.length === 1)) return;
    if (e.key === "ArrowDown") setIndex((i) => Math.min(last, i + 1));
    else if (e.key === "ArrowUp") setIndex((i) => Math.max(0, i - 1));
    else if (e.key === "Home") setIndex(0);
    else if (e.key === "End") setIndex(last);
    else if (e.key === "Enter" || e.key === " ") {
      if (options[index]) onToggle(options[index].value);
    } else if (e.key === "Escape" || e.key === "Tab") onClose();
    else if (e.key.length === 1) {
      const text = e.timeStamp - typed.current.at < 600 ? typed.current.text + e.key : e.key;
      typed.current = { text, at: e.timeStamp };
      const match = options.findIndex((o) => o.label.toLowerCase().startsWith(text.toLowerCase()));
      if (match >= 0) setIndex(match);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const list = (
    <ul
      ref={listRef}
      id={id}
      role="listbox"
      aria-multiselectable="true"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={`${id}-${index}`}
      onKeyDown={handleKeyDown}
      className="outline-none"
    >
      {options.map((o, i) => {
        const picked = value.includes(o.value);
        return (
          <li
            key={o.value}
            id={`${id}-${i}`}
            role="option"
            aria-selected={picked}
            onPointerMove={() => setIndex(i)}
            onClick={() => onToggle(o.value)}
            className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm touch:min-h-11 ${searchPlaceholder ? "scroll-mt-14" : ""} ${
              i === index ? "bg-hover" : ""
            }`}
          >
            {o.mark}
            <span className="flex-1 whitespace-nowrap">{o.label}</span>
            <Icon name="check" className={`h-4 w-4 ${picked ? "" : "invisible"}`} />
          </li>
        );
      })}
    </ul>
  );
  if (!searchPlaceholder) return list;
  return (
    <>
      <div className="sticky -top-1 z-10 -mx-1 -mt-1 bg-surface p-1.5">
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded="true"
          aria-controls={id}
          aria-activedescendant={options[index] ? `${id}-${index}` : undefined}
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="field bg-raised!"
        />
      </div>
      {/* Fills the panel, so it keeps its height and place as the search narrows the list. */}
      <div className="min-h-84">
        {list}
        {options.length === 0 && <p className="px-2.5 py-3 text-sm text-muted">Nothing matches.</p>}
      </div>
    </>
  );
}

function Listbox({
  id,
  label,
  value,
  options,
  onPick,
}: {
  id: string;
  label: string;
  value: string;
  options: SelectOption[];
  /** null = closed without choosing. */
  onPick: (value: string | null) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      options.findIndex((o) => o.value === value)
    )
  );
  const typed = useRef({ text: "", at: 0 });

  useEffect(() => listRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    listRef.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [index]);

  function handleKeyDown(e: React.KeyboardEvent) {
    const last = options.length - 1;
    if (e.key === "ArrowDown") setIndex((i) => Math.min(last, i + 1));
    else if (e.key === "ArrowUp") setIndex((i) => Math.max(0, i - 1));
    else if (e.key === "Home") setIndex(0);
    else if (e.key === "End") setIndex(last);
    else if (e.key === "Enter" || e.key === " ") onPick(options[index].value);
    else if (e.key === "Escape" || e.key === "Tab") onPick(null);
    else if (e.key.length === 1) {
      const text = e.timeStamp - typed.current.at < 600 ? typed.current.text + e.key : e.key;
      typed.current = { text, at: e.timeStamp };
      const match = options.findIndex((o) => o.label.toLowerCase().startsWith(text.toLowerCase()));
      if (match >= 0) setIndex(match);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <ul
      ref={listRef}
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={`${id}-${index}`}
      onKeyDown={handleKeyDown}
      className="outline-none"
    >
      {options.map((o, i) => (
        <li
          key={o.value}
          id={`${id}-${i}`}
          role="option"
          aria-selected={o.value === value}
          onPointerMove={() => setIndex(i)}
          onClick={() => onPick(o.value)}
          className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm touch:min-h-11 ${
            i === index ? "bg-hover" : ""
          }`}
        >
          {o.mark}
          <span className="flex-1 whitespace-nowrap">{o.label}</span>
          <Icon name="check" className={`h-4 w-4 ${o.value === value ? "" : "invisible"}`} />
        </li>
      ))}
    </ul>
  );
}
