import { RANGES, type RangeId } from "@/lib/portfolio";
import { PillTabs } from "../ui/PillTabs";

export function RangePicker({
  value,
  starts,
  onChange,
}: {
  value: RangeId | null;
  /** Where each range starts. Null turns it off. */
  starts: Record<RangeId, string | null>;
  onChange: (range: RangeId) => void;
}) {
  return (
    <PillTabs
      label="Price range"
      value={value}
      options={RANGES.map(({ id, label }) => ({
        value: id,
        label: id,
        ariaLabel: label,
        disabled: !starts[id],
        title: starts[id] ? undefined : "Not enough price history yet",
      }))}
      onChange={onChange}
      className="w-full sm:w-auto"
    />
  );
}
