"use client";

import { PROTECTED_GROUP_CODE } from "@/lib/blocks";

export interface SetChecklistItem {
  setCode: string;
  setName: string;
  /** Right-hand text, e.g. "12 cards". */
  detail: string;
}

interface SetChecklistProps {
  items: SetChecklistItem[];
  checked: Set<string>;
  onChange: (checked: Set<string>) => void;
}

export function toggled(set: Set<string>, value: string): Set<string> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

/** The list of sets to import from. */
export function SetChecklist({ items, checked, onChange }: SetChecklistProps) {
  return (
    <div>
      <div className="-mx-2 flex items-center">
        <button
          type="button"
          onClick={() => onChange(new Set([...checked, ...items.map((i) => i.setCode)]))}
          className="btn btn-bare px-2!"
        >
          Select all
        </button>
        <button type="button" onClick={() => onChange(new Set())} className="btn btn-bare px-2!">
          Select none
        </button>
        <span className="ml-auto px-2 text-sm text-muted">
          {items.filter((i) => checked.has(i.setCode)).length} of {items.length} sets
        </span>
      </div>
      <ul className="mt-1 divide-y divide-line rounded-lg border border-line">
        {items.map((s) => (
          <li key={s.setCode}>
            <label className="flex min-h-11 items-center gap-3 px-3 text-sm hover:bg-raised touch:min-h-12">
              <input
                type="checkbox"
                checked={checked.has(s.setCode)}
                onChange={() => onChange(toggled(checked, s.setCode))}
                className="h-[1.125rem] w-[1.125rem] shrink-0"
                aria-label={`Include ${s.setCode === PROTECTED_GROUP_CODE ? s.setName : `${s.setCode} ${s.setName}`}`}
              />
              {s.setCode !== PROTECTED_GROUP_CODE && <span className="w-12 shrink-0 font-semibold">{s.setCode}</span>}
              <span className="min-w-0 flex-1 py-1.5 sm:flex sm:gap-3">
                <span
                  className={`block truncate sm:flex-1 ${
                    s.setCode === PROTECTED_GROUP_CODE ? "font-semibold text-straw" : ""
                  }`}
                >
                  {s.setName}
                </span>
                <span className="block text-muted max-sm:text-xs">{s.detail}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
