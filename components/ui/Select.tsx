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
  className = "",
}: {
  label: string;
  /** Shown on the button when nothing's picked. */
  allLabel: string;
  value: string[];
  options: SelectOption[];
  onChange: (value: string[]) => void;
  align?: "start" | "end";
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
        className={`field flex items-center gap-2 rounded-full! px-4! text-left transition-colors duration-(--duration-press) hover:bg-hover! ${className}`}
      >
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        <Icon name="chevron" className="h-4 w-4 text-muted" />
      </button>
      {open && (
        <Floating anchorRef={buttonRef} onClose={close} align={align}>
          <MultiListbox
            id={id}
            label={label}
            value={value}
            options={options}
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
  options,
  onToggle,
  onClose,
}: {
  id: string;
  label: string;
  value: string[];
  options: SelectOption[];
  onToggle: (value: string) => void;
  onClose: () => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useState(0);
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
    else if (e.key === "Enter" || e.key === " ") onToggle(options[index].value);
    else if (e.key === "Escape" || e.key === "Tab") onClose();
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
            className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm touch:min-h-11 ${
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
