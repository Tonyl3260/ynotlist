import { formatMoney } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { changeTone, signedPercent } from "@/lib/use-amounts";

/** A card with how much its price changed, in Rising, Dropping and Search. Opens the card. */
export function PriceChangeRow({
  card,
  from,
  to,
  note = "No earlier price",
  onOpen,
}: {
  card: CatalogCard;
  /** In dollars, or null if there wasn't a price. */
  from: number | null;
  to: number | null;
  /** Why there's no change to show. */
  note?: string;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface p-2 pr-3 text-left text-sm transition-colors duration-(--duration-press) hover:bg-raised"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.imageUrl}
          alt=""
          loading="lazy"
          className="aspect-[5/7] w-11 shrink-0 rounded-sm bg-raised object-cover"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold">{card.name}</span>
          <span className="block truncate text-muted">
            {card.cardNumber} · {card.set} · {card.rarity}
          </span>
        </span>
        <span className="shrink-0 text-right">
          {from && to ? (
            <>
              <span className={`block text-xl font-bold leading-tight ${changeTone(to - from)}`}>
                {signedPercent((to / from - 1) * 100)}
              </span>
              <span className="block text-muted">
                {formatMoney(from)} to <span className="font-semibold text-text">{formatMoney(to)}</span>
              </span>
            </>
          ) : (
            <>
              <span className="block font-semibold">{to ? formatMoney(to) : "No price"}</span>
              {to && <span className="block text-muted">{note}</span>}
            </>
          )}
        </span>
      </button>
    </li>
  );
}
