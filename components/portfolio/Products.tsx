"use client";

import { useMemo, useState } from "react";
import { CONDITIONS, percentOf, plainTitle, versionOf, type Holding, type ValueChange } from "@/lib/portfolio";
import { OWNED_PLACES } from "@/lib/collection-context";
import { changeTone, formatDate, signedPercent, type Amounts } from "@/lib/use-amounts";
import { canMoveToCollection } from "@/lib/use-portfolio";
import { useProgressiveList } from "@/lib/use-progressive-list";
import { Icon } from "../ui/icons";
import { Menu } from "../ui/Menu";
import { Select } from "../ui/Select";

type Sort = "value" | "gain" | "loss" | "name";
const SORTS: { value: Sort; label: string }[] = [
  { value: "value", label: "Highest value" },
  { value: "gain", label: "Biggest gain" },
  { value: "loss", label: "Biggest loss" },
  { value: "name", label: "Name" },
];

interface ProductsProps {
  holdings: Holding[];
  priceOf: (h: Holding) => number | null;
  changes: Map<string, ValueChange>;
  rangeLabel: string;
  amounts: Amounts;
  onPrices: (h: Holding) => void;
  onEdit: (h: Holding) => void;
  onMove: (h: Holding) => void;
  onRemove: (h: Holding) => void;
}

export function Products(props: ProductsProps) {
  const { holdings, priceOf, changes, rangeLabel } = props;
  const [sort, setSort] = useState<Sort>("value");

  const rows = useMemo(() => {
    const numberFor = (h: Holding): number | null => {
      if (sort === "value") {
        const price = priceOf(h);
        return price === null ? null : price * h.quantity;
      }
      const change = changes.get(h.key)?.amount;
      if (change === undefined) return null;
      return sort === "loss" ? -change : change;
    };
    return holdings
      .map((h) => ({ h, by: sort === "name" ? null : numberFor(h) }))
      .sort(
        (a, b) =>
          // Unknown amounts go last, whichever way it's sorted.
          (b.by ?? -Infinity) - (a.by ?? -Infinity) || a.h.name.localeCompare(b.h.name)
      )
      .map(({ h }) => h);
  }, [holdings, priceOf, changes, sort]);
  const { count, sentinel } = useProgressiveList(rows.length, sort);

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <Select
          label="Sort"
          value={sort}
          options={SORTS}
          onChange={(v) => setSort(v as Sort)}
          className="w-44! shrink-0"
        />
        <p className="text-sm text-muted">
          Change is over {rangeLabel === "all time" ? "all time" : `the last ${rangeLabel}`}, or since a newer
          card&apos;s first price.
        </p>
      </div>
      <ul className="divide-y divide-line rounded-lg border border-line bg-surface px-3 sm:px-4">
        {rows.slice(0, count).map((h) => (
          <ProductRow key={h.key} holding={h} {...props} />
        ))}
      </ul>
      {sentinel}
    </div>
  );
}

function ProductRow({
  holding: h,
  priceOf,
  changes,
  amounts,
  onPrices,
  onEdit,
  onMove,
  onRemove,
}: ProductsProps & { holding: Holding }) {
  const price = priceOf(h);
  const change = changes.get(h.key);
  const percent = change ? percentOf(change) : null;
  const paid = h.pricePaid;
  const profit = price !== null && paid !== undefined ? (price - paid) * h.quantity : null;
  const title = plainTitle(h.name);
  const { source } = h;
  const place = source.type === "card" && source.card.status !== "active" ? OWNED_PLACES[source.card.status] : null;
  const condition = CONDITIONS.find((c) => c.value === h.condition)?.label;

  return (
    <li className="flex items-start gap-3 py-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={h.imageUrl} alt="" loading="lazy" className="aspect-[5/7] w-14 shrink-0 rounded-md object-cover sm:w-16" />
      <div className="grid min-w-0 flex-1 gap-x-6 gap-y-2 lg:grid-cols-[minmax(0,1fr)_38rem] lg:items-center">
        <div className="min-w-0">
          <p className="truncate font-bold">{title}</p>
          <p className="truncate text-sm text-muted">
            {versionOf(h.name)}
            {h.cardNumber && ` · ${h.cardNumber}`}
          </p>
          <p className="truncate text-xs text-muted">
            {place && `${place} · `}
            Added {formatDate(h.addedOn)}
            {condition && ` · ${condition}`}
            {h.notes && ` · ${h.notes}`}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-x-3 gap-y-2 sm:grid-cols-5">
          <Cell label="Quantity" value={h.quantity.toLocaleString("en-US")} />
          <Cell label="Price each" value={price === null ? "No price" : amounts.money(price)} tone={price === null ? "text-muted" : ""} />
          <Cell label="Total" value={price === null ? "—" : amounts.money(price * h.quantity)} />
          <Cell
            label="Change"
            value={change ? amounts.signed(change.amount) : "—"}
            detail={percent === null ? undefined : signedPercent(percent)}
            tone={change ? changeTone(change.amount) : "text-muted"}
          />
          {profit !== null && paid !== undefined && (
            <Cell
              label="Profit"
              value={amounts.signed(profit)}
              detail={paid > 0 ? signedPercent(((price! - paid) / paid) * 100) : undefined}
              tone={changeTone(profit)}
            />
          )}
        </dl>
      </div>
      <Menu
        label={`Actions for ${h.name}`}
        className="btn btn-bare btn-icon shrink-0"
        items={[
          ...(h.productId !== null
            ? [
                {
                  label: "Price history",
                  icon: "chart" as const,
                  onSelect: () => onPrices(h),
                },
              ]
            : []),
          { label: "Edit", icon: "edit", onSelect: () => onEdit(h) },
          ...(canMoveToCollection(h)
            ? [{ label: "Move to Collection", icon: "move" as const, onSelect: () => onMove(h) }]
            : []),
          { label: "Remove", icon: "trash", danger: true, onSelect: () => onRemove(h) },
        ]}
      >
        <Icon name="more" className="h-4 w-4" />
      </Menu>
    </li>
  );
}

function Cell({ label, value, detail, tone = "" }: { label: string; value: string; detail?: string; tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`truncate text-sm font-semibold ${tone}`}>{value}</dd>
      {detail && <dd className={`text-xs ${tone}`}>{detail}</dd>}
    </div>
  );
}
