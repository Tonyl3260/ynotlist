"use client";

import { PERIODS } from "@/lib/movers";
import { Select } from "./ui/Select";

/** How many days back Rising, Dropping and Search compare prices. */
export function PeriodSelect({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  return (
    <div className="w-44">
      <Select
        label="Time period"
        value={String(days)}
        options={PERIODS.map((d) => ({ value: String(d), label: `Last ${d} day${d === 1 ? "" : "s"}` }))}
        onChange={(value) => onChange(Number(value))}
      />
    </div>
  );
}
