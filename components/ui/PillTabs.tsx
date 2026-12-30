"use client";

import { useLayoutEffect, useRef } from "react";

export interface PillTab<T extends string> {
  value: T;
  label: string;
  /** Screen reader name, when the visible label is short. */
  ariaLabel?: string;
  title?: string;
  disabled?: boolean;
}

interface PillTabsProps<T extends string> {
  label: string;
  value: T | null;
  options: PillTab<T>[];
  onChange: (value: T) => void;
  /** The ID of the panel these switch, which makes them real tabs: arrow keys move between them. */
  panelId?: string;
  className?: string;
}

/** A row of pills where one is picked. The highlight slides to it. */
export function PillTabs<T extends string>({
  label,
  value,
  options,
  onChange,
  panelId,
  className = "",
}: PillTabsProps<T>) {
  const listRef = useRef<HTMLDivElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);

  // Set on the element directly: the position depends on the labels' widths, and needs no render.
  useLayoutEffect(() => {
    const list = listRef.current!;
    const highlight = highlightRef.current!;
    const place = (slide: boolean) => {
      const picked = list.querySelector<HTMLElement>("[data-picked]");
      highlight.hidden = !picked;
      if (!picked) return;
      // Only slides between two picks, not into its first spot or when the page resizes.
      highlight.style.transition = slide ? "" : "none";
      highlight.style.width = `${picked.offsetWidth}px`;
      highlight.style.transform = `translateX(${picked.offsetLeft}px)`;
    };
    place(highlight.style.width !== "");
    let isFirst = true;
    const observer = new ResizeObserver(() => {
      // In a dialog, the first measure can come before it opens, when everything is 0 wide.
      if (!isFirst || highlight.offsetWidth === 0) place(false);
      isFirst = false;
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [value]);

  function handleKeyDown(e: React.KeyboardEvent) {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!panelId || by === 0) return;
    e.preventDefault();
    const next = (options.findIndex((o) => o.value === value) + by + options.length) % options.length;
    onChange(options[next].value);
    listRef.current!.querySelectorAll<HTMLElement>("button")[next].focus();
  }

  return (
    <div
      ref={listRef}
      role={panelId ? "tablist" : "group"}
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`pill-tabs ${className}`}
    >
      <span ref={highlightRef} aria-hidden="true" className="pill-tabs-highlight" />
      {options.map((o) => {
        const isPicked = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            {...(panelId
              ? {
                  id: `${panelId}-${o.value}`,
                  role: "tab",
                  "aria-selected": isPicked,
                  "aria-controls": panelId,
                  tabIndex: isPicked ? 0 : -1,
                }
              : { "aria-pressed": isPicked })}
            data-picked={isPicked ? "" : undefined}
            aria-label={o.ariaLabel}
            title={o.title}
            disabled={o.disabled}
            onClick={() => onChange(o.value)}
            className={`btn relative min-h-8! flex-1 px-2.5! sm:px-4! touch:min-h-11! ${
              isPicked ? "text-link" : "text-muted hover:text-text"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
