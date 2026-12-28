import {
  percentOf,
  plainTitle,
  summarizePerformance,
  topMovers,
  valueBySet,
  versionOf,
  type Holding,
  type Mover,
  type ValueChange,
} from "@/lib/portfolio";
import { changeTone, signedPercent, type Amounts } from "@/lib/use-amounts";
import { Figure } from "../Figure";

const items = (n: number) => `${n.toLocaleString("en-US")} item${n === 1 ? "" : "s"}`;

/** What was paid and gained, the biggest movers, and each set's value. */
export function Performance({
  holdings,
  priceOf,
  changes,
  rangeLabel,
  amounts,
}: {
  holdings: Holding[];
  priceOf: (h: Holding) => number | null;
  changes: Map<string, ValueChange>;
  rangeLabel: string;
  amounts: Amounts;
}) {
  const { paid, profit, cost, compared, notPaid, paidUnpriced } = summarizePerformance(holdings, priceOf);
  const { gainers, losers } = topMovers(holdings, changes);
  const sets = valueBySet(holdings, priceOf, changes);
  const profitPercent = percentOf({ amount: profit, from: cost });
  const highest = sets[0]?.value || 1;
  const leftOut = [
    notPaid > 0 && `${items(notPaid)} with no price paid`,
    paidUnpriced > 0 && `${items(paidUnpriced)} with no market price`,
  ].filter(Boolean);
  const over = rangeLabel === "all time" ? "all time" : `the last ${rangeLabel}`;

  return (
    <div>
      <dl className="grid gap-2 sm:grid-cols-2 sm:gap-3">
        <Figure
          label="Total paid"
          value={amounts.money(paid)}
          detail={`for ${items(holdings.length - notPaid)} with a price paid`}
        />
        <Figure
          label="Unrealized profit"
          value={
            compared > 0
              ? `${amounts.signed(profit)}${profitPercent === null ? "" : ` (${signedPercent(profitPercent)})`}`
              : "—"
          }
          detail={
            compared === 0
              ? "Add what you paid to see this"
              : leftOut.length > 0
                ? `Left out: ${leftOut.join(", ")}`
                : "what it's worth now, minus what you paid"
          }
          tone={compared > 0 ? changeTone(profit) : "text-muted"}
        />
      </dl>

      <div className="mt-8 grid gap-8 md:grid-cols-2">
        <Movers title="Top gainers" movers={gainers} empty={`Nothing went up over ${over}.`} amounts={amounts} />
        <Movers title="Top losers" movers={losers} empty={`Nothing went down over ${over}.`} amounts={amounts} />
      </div>

      <h2 className="mt-8 text-xl font-bold">Value by set</h2>
      {sets.length > 0 && <p className="mt-1 text-sm text-muted">With each set&apos;s change over {over}.</p>}
      {sets.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No cards with a price yet.</p>
      ) : (
        <ul className="mt-3 grid gap-x-8 md:grid-cols-2">
          {sets.map((s) => (
            <li key={s.set} className="border-t border-line py-2.5 text-sm">
              <div className="mb-1.5 flex items-baseline gap-2">
                <span className="font-semibold">{s.set}</span>
                <span className="flex-1 text-muted">
                  {s.copies.toLocaleString("en-US")} {s.copies === 1 ? "copy" : "copies"}
                </span>
                <Percent change={s.change} />
                <span className="font-semibold">{amounts.money(s.value)}</span>
              </div>
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-r-full">
                <div className="h-full rounded-r-full bg-muted" style={{ width: `${(s.value / highest) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Percent({ change }: { change: ValueChange }) {
  const percent = percentOf(change);
  return percent === null ? null : (
    <span className={`text-xs ${changeTone(change.amount)}`}>{signedPercent(percent)}</span>
  );
}

function Movers({
  title,
  movers,
  empty,
  amounts,
}: {
  title: string;
  movers: Mover[];
  empty: string;
  amounts: Amounts;
}) {
  return (
    <section>
      <h2 className="text-xl font-bold">{title}</h2>
      {movers.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ol className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface px-3">
          {movers.map((m) => (
            <li key={m.productId} className="flex items-center gap-3 py-2 text-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.imageUrl} alt="" loading="lazy" className="aspect-[5/7] w-9 shrink-0 rounded-sm object-cover" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{plainTitle(m.name)}</span>
                <span className="block truncate text-xs text-muted">
                  {versionOf(m.name)}
                  {m.cardNumber && ` · ${m.cardNumber}`}
                </span>
              </span>
              <span className="text-right">
                <span className={`block font-semibold ${changeTone(m.change.amount)}`}>
                  {amounts.signed(m.change.amount)}
                </span>
                <Percent change={m.change} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
