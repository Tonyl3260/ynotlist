"use client";

import { useRef, useState } from "react";

interface QuantityInputProps {
  value: number;
  min: number;
  max?: number;
  /** Called once per edit, with an in-range value that differs from `value`. */
  onCommit: (value: number) => void;
  /** Read by screen readers, e.g. "Copies needed". */
  label: string;
  className?: string;
}

/**
 * The number box used for every quantity. A text input rather than
 * type="number", so there are no browser arrows and scrolling can't change
 * it. Saves on Enter or blur; Esc or an empty box restores the old number.
 */
export function QuantityInput({ value, min, max = Infinity, onCommit, label, className = "" }: QuantityInputProps) {
  // Text being typed; null when not editing, so outside changes show through.
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const justFocused = useRef(false);

  function handleBlur() {
    const typed = cancelled.current ? "" : (draft ?? "");
    cancelled.current = false;
    justFocused.current = false;
    setDraft(null);
    if (typed === "") return;
    const next = Math.min(max, Math.max(min, Number(typed)));
    if (next !== value) onCommit(next);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" && e.key !== "Escape") return;
    // Keep Enter from submitting a form and Esc from closing a popout,
    // whose listener sits on document (hence the native stop).
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopImmediatePropagation();
    cancelled.current = e.key === "Escape";
    e.currentTarget.blur();
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={6}
      value={draft ?? String(value)}
      aria-label={label}
      onFocus={(e) => {
        setDraft(String(value));
        justFocused.current = true;
        e.currentTarget.select();
      }}
      onClick={(e) => {
        e.stopPropagation();
        // The click that focuses the box drops the selection, so redo it once.
        if (justFocused.current) e.currentTarget.select();
        justFocused.current = false;
      }}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={`text-center ${className}`}
    />
  );
}
