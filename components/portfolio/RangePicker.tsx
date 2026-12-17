import { RANGES, type RangeId } from "@/lib/portfolio";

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
    <div role="group" aria-label="Price range" className="flex w-full gap-1 rounded-lg bg-surface p-1 sm:w-auto">
      {RANGES.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          aria-label={label}
          disabled={!starts[id]}
          title={starts[id] ? undefined : "Not enough price history yet"}
          onClick={() => onChange(id)}
          className={`btn min-h-8! flex-1 px-2.5! sm:flex-none touch:min-h-11! ${
            value === id ? "bg-hover text-straw" : "btn-bare"
          }`}
        >
          {id}
        </button>
      ))}
    </div>
  );
}
