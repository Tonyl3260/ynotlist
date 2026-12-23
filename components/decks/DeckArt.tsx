import { colorsOf } from "@/lib/catalog";
import { DECK_SIZE } from "@/lib/decks";
import type { CatalogCard } from "@/lib/types";
import { plainTitle } from "@/lib/portfolio";
import { COLOR_HEX } from "../ColorDot";

/** A leader's name without the "(039)" that tells its printings apart. */
export const leaderName = (card: CatalogCard): string => plainTitle(card.name).replace(/\s*\(\d+\)$/, "");

/** A strip of the leader's colors, one segment each. */
export function ColorStripe({ card, className = "" }: { card: CatalogCard | null; className?: string }) {
  const colors = colorsOf(card);
  return (
    <span aria-hidden="true" className={`flex h-1 ${className}`}>
      {(colors.length ? colors : [""]).map((c) => (
        <span key={c} className="flex-1" style={{ background: COLOR_HEX[c] ?? "var(--color-slot)" }} />
      ))}
    </span>
  );
}

/**
 * The top of the leader's art, behind a deck's name. It fades into the panel so text on it stays readable.
 * The crop skips the card's frame and the middle of the art, where store pictures carry a watermark.
 */
export function LeaderBanner({
  card,
  className = "h-28",
  children,
}: {
  card: CatalogCard | null;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`relative overflow-hidden bg-raised ${className}`}>
      {card && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={card.imageUrl}
          alt=""
          draggable={false}
          className="absolute inset-0 h-full w-full scale-[1.35] object-cover object-[50%_14%] opacity-85"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 bg-linear-to-t from-surface via-surface/60 to-transparent"
      />
      <ColorStripe card={card} className="absolute inset-x-0 top-0" />
      {children}
    </div>
  );
}

/**
 * How full the deck is, out of 50: copies owned, then copies still needed, then empty slots.
 * Too many cards turn the bar red.
 */
export function DeckMeter({ total, owned, className = "" }: { total: number; owned: number; className?: string }) {
  const over = total > DECK_SIZE;
  const scale = Math.max(total, DECK_SIZE);
  const pct = (n: number) => `${(n / scale) * 100}%`;
  return (
    <span
      role="img"
      aria-label={`${total} of ${DECK_SIZE} cards, ${owned} owned`}
      className={`flex h-1.5 overflow-hidden rounded-full bg-raised ${className}`}
    >
      {over ? (
        <span className="h-full w-full bg-loss" />
      ) : (
        <>
          <span className="h-full bg-gain transition-[width] duration-(--duration-move) ease-out" style={{ width: pct(owned) }} />
          <span
            className="h-full bg-line-strong transition-[width] duration-(--duration-move) ease-out"
            style={{ width: pct(total - owned) }}
          />
        </>
      )}
    </span>
  );
}
