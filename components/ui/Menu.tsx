"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Floating } from "./Floating";
import { Icon, type IconName } from "./icons";

export interface MenuItem {
  label: string;
  icon: IconName;
  danger?: boolean;
  /** Set on a list of choices: true marks the one picked. */
  checked?: boolean;
  onSelect: () => void;
}

interface MenuProps {
  label: string;
  items: MenuItem[];
  className: string;
  children: ReactNode;
}

/** A button that opens a short list of actions. */
export function Menu({ label, items, className, children }: MenuProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
        className={className}
      >
        {children}
      </button>
      {open && (
        <Floating anchorRef={buttonRef} onClose={close} align="end">
          <MenuList
            label={label}
            items={items}
            onDone={(item) => {
              setOpen(false);
              buttonRef.current?.focus();
              item?.onSelect();
            }}
          />
        </Floating>
      )}
    </>
  );
}

function MenuList({
  label,
  items,
  onDone,
}: {
  label: string;
  items: MenuItem[];
  onDone: (item: MenuItem | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current?.firstElementChild as HTMLElement | null)?.focus(), []);

  function handleKeyDown(e: React.KeyboardEvent) {
    const buttons = [...ref.current!.children] as HTMLElement[];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") buttons[(at + 1) % buttons.length].focus();
    else if (e.key === "ArrowUp") buttons[(at - 1 + buttons.length) % buttons.length].focus();
    else if (e.key === "Escape" || e.key === "Tab") onDone(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  return (
    <div ref={ref} role="menu" aria-label={label} onKeyDown={handleKeyDown}>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role={item.checked === undefined ? "menuitem" : "menuitemradio"}
          aria-checked={item.checked}
          onClick={() => onDone(item)}
          className={`flex min-h-9 w-full items-center gap-2.5 whitespace-nowrap rounded-md px-2.5 text-left text-sm outline-none hover:bg-hover focus:bg-hover touch:min-h-11 ${
            item.danger ? "text-loss" : ""
          }`}
        >
          <Icon name={item.icon} className="h-4 w-4" />
          <span className={item.checked ? "font-semibold" : ""}>{item.label}</span>
          {item.checked && <Icon name="check" className="ml-auto h-4 w-4 text-link" />}
        </button>
      ))}
    </div>
  );
}
