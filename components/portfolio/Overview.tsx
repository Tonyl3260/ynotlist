import type { ReactNode } from "react";
import type { RangeView } from "@/lib/portfolio";
import { changeTone, formatDate, signedPercent, type Amounts } from "@/lib/use-amounts";
import { Icon } from "../ui/icons";
import { ValueChart } from "./ValueChart";

const items = (n: number) => `${n.toLocaleString("en-US")} item${n === 1 ? "" : "s"}`;

/** One panel: which portfolio, what it's worth, and its value over time. */
export function Overview({
  switcher,
  total,
  combined,
  view,
  rangeLabel,
  rangePicker,
  amounts,
  onToggleAmounts,
}: {
  /** Picks and manages portfolios. */
  switcher: ReactNode;
  total: number;
  combined: number;
  view: RangeView | null;
  rangeLabel: string;
  rangePicker: ReactNode;
  amounts: Amounts;
  onToggleAmounts: () => void;
}) {
  return (
    <section aria-label="Overview" className="rounded-lg border border-line bg-surface p-4 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        {switcher}
        <button
          type="button"
          onClick={onToggleAmounts}
          aria-pressed={amounts.hidden}
          aria-label="Hide dollar amounts"
          title={amounts.hidden ? "Show dollar amounts" : "Hide dollar amounts"}
          className="btn btn-bare btn-icon -mr-2 shrink-0"
        >
          <Icon name={amounts.hidden ? "eyeOff" : "eye"} />
        </button>
      </div>

      <dl className="mt-3 flex flex-wrap items-end gap-x-10 gap-y-3">
        <div>
          <dt className="text-sm text-muted">Total value</dt>
          <dd className="text-5xl font-black leading-tight tracking-tight sm:text-6xl">{amounts.money(total)}</dd>
          {/* The change belongs to this total, so it stays under it when "All portfolios" wraps below. */}
          <dd className="mt-1 min-h-6 text-sm">
            {view && (
              <>
                <span className={`font-bold ${changeTone(view.change)}`}>
                  {amounts.signed(view.change)}
                  {view.percent !== null && ` (${signedPercent(view.percent)})`}
                </span>{" "}
                <span className="text-muted">
                  {rangeLabel === "all time" ? `since ${formatDate(view.start)}` : `in ${rangeLabel}`}
                </span>
              </>
            )}
          </dd>
        </div>
        <div className="sm:pb-8">
          <dt className="text-sm text-muted">All portfolios</dt>
          <dd className="text-2xl font-bold">{amounts.money(combined)}</dd>
        </div>
      </dl>

      <div className="mt-4">
        {view ? (
          <ValueChart points={view.points} amounts={amounts} />
        ) : (
          <p className="flex min-h-60 items-center justify-center rounded-lg border border-dashed border-line px-6 text-center text-sm text-muted">
            The chart needs at least two days of prices for these cards.
          </p>
        )}
      </div>
      <div className="mt-4 flex justify-center">{rangePicker}</div>
      {view && (
        <p className="mt-4 text-sm text-muted">
          Shows the cards you have now at past prices, so adding or selling cards doesn&apos;t count as a gain or loss.
          {view.leftOut > 0 && ` ${items(view.leftOut)} left out, because they came out later or are missing prices in this range.`}
        </p>
      )}
    </section>
  );
}
