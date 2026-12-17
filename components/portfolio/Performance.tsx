import { plainTitle, summarizePerformance, topMovers, valueBySet, versionOf, type Holding, type Mover } from "@/lib/portfolio";
import { changeTone, type Amounts } from "@/lib/use-amounts";
import { Figure } from "../Figure";

const items = (n: number) => `${n.toLocaleString("en-US")} item${n === 1 ? "" : "s"}`;

export function Performance({
  holdings,
  priceOf,
  total,
  unpriced,
  changes,
  rangeLabel,
  amounts,
}: {
  holdings: Holding[];
  priceOf: (h: Holding) => number | null;
  total: number;
  unpriced: number;
  changes: Map<string, number>;
  rangeLabel: string;
  amounts: Amounts;
}) {
  const { paid, profit, compared, notPaid, paidUnpriced } = summarizePerformance(holdings, priceOf);
  const { gainers, losers } = topMovers(holdings, changes);
  const sets = valueBySet(holdings, priceOf);
  const highest = sets[0]?.value || 1;
  const leftOut = [
    notPaid > 0 && `${items(notPaid)} with no price paid`,
    paidUnpriced > 0 && `${items(paidUnpriced)} with no market price`,
  ].filter(Boolean);
  const over = rangeLabel === "all time" ? "all time" : `the last ${rangeLabel}`;

  return (
    <div>
      <dl className="grid gap-2 sm:grid-cols-3 sm:gap-3">
        <Figure
          label="Total paid"
          value={amounts.money(paid)}
          detail={`for ${items(holdings.length - notPaid)} with a price paid`}
        />
        <Figure
          label="Current value"
          value={amounts.money(total)}
          detail={unpriced > 0 ? `${items(unpriced)} unpriced, not counted` : "at market price"}
          tone="text-straw"
        />
        <Figure
          label="Unrealized profit"
          value={compared > 0 ? amounts.signed(profit) : "—"}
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

      <h2 className="mt-8 font-display text-2xl font-bold">Value by set</h2>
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
                <span className="font-semibold">{amounts.money(s.value)}</span>
              </div>
              <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-r-full">
                <div className="h-full rounded-r-full bg-straw" style={{ width: `${(s.value / highest) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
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
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      {movers.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{empty}</p>
      ) : (
        <ol className="mt-3 divide-y divide-line border-y border-line">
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
              <span className={`font-semibold ${changeTone(m.change)}`}>{amounts.signed(m.change)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
