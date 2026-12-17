import type { ReactNode } from "react";
import type { RangeView } from "@/lib/portfolio";
import { changeTone, formatDate, signedPercent, type Amounts } from "@/lib/use-amounts";
import { Icon } from "../ui/icons";
import { ValueChart } from "./ValueChart";

const items = (n: number) => `${n.toLocaleString("en-US")} item${n === 1 ? "" : "s"}`;

export function Overview({
  total,
  combined,
  view,
  rangeLabel,
  rangePicker,
  amounts,
  onToggleAmounts,
}: {
  total: number;
  combined: number;
  view: RangeView | null;
  rangeLabel: string;
  rangePicker: ReactNode;
  amounts: Amounts;
  onToggleAmounts: () => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <div className="flex items-center gap-1">
            <h2 className="text-sm text-muted">Total value</h2>
            <button
              type="button"
              onClick={onToggleAmounts}
              aria-pressed={amounts.hidden}
              aria-label="Hide dollar amounts"
              title={amounts.hidden ? "Show dollar amounts" : "Hide dollar amounts"}
              className="btn btn-bare btn-icon"
            >
              <Icon name={amounts.hidden ? "eyeOff" : "eye"} className="h-4 w-4" />
            </button>
          </div>
          <p className="font-display text-5xl font-extrabold leading-none text-straw sm:text-6xl">
            {amounts.money(total)}
          </p>
          <p className="mt-2 min-h-6 text-sm">
            {view && (
              <>
                <span className={`font-semibold ${changeTone(view.change)}`}>
                  {amounts.signed(view.change)}
                  {view.percent !== null && ` (${signedPercent(view.percent)})`}
                </span>{" "}
                <span className="text-muted">
                  {rangeLabel === "all time" ? `since ${formatDate(view.start)}` : `in ${rangeLabel}`}
                </span>
              </>
            )}
          </p>
        </div>
        <dl className="text-sm sm:text-right">
          <dt className="text-muted">Combined value</dt>
          <dd className="font-display text-2xl font-bold">{amounts.money(combined)}</dd>
          <dd className="text-xs text-muted">across all portfolios</dd>
        </dl>
      </div>

      <div className="mt-4">
        {view ? (
          <ValueChart points={view.points} amounts={amounts} />
        ) : (
          <p className="flex min-h-60 items-center justify-center rounded-lg border border-dashed border-line px-6 text-center text-sm text-muted">
            The chart needs at least two days of prices for these cards.
          </p>
        )}
      </div>
      <div className="mt-3 flex justify-center">{rangePicker}</div>
      {view && (
        <p className="mt-3 text-sm text-muted">
          Shows the cards you have now at past prices, so adding or selling cards doesn&apos;t count as a gain or loss.
          {view.leftOut > 0 && ` ${items(view.leftOut)} left out, because they came out later or are missing prices in this range.`}
        </p>
      )}
    </div>
  );
}
