import { formatMoney, type TcgplayerLink } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { Icon } from "./ui/icons";

interface PriceLinkProps {
  printing: Pick<CatalogCard, "marketPrice"> | null;
  link: TcgplayerLink | null;
  cardName: string;
  /** On phones, stacked above the price so both share one tap target. */
  cardNumber?: string;
}

/** A card's market price, which opens it on TCGplayer. Sits above the tile's own click area. */
export function PriceLink({ printing, link, cardName, cardNumber }: PriceLinkProps) {
  const price = printing?.marketPrice ?? null;
  const text = (
    <span className="min-w-0 truncate">
      {cardNumber && <span className="hidden truncate text-muted touch:block">{cardNumber}</span>}
      {price === null ? (
        <span className="text-muted">No price</span>
      ) : (
        <span className="font-semibold text-straw">{formatMoney(price)}</span>
      )}
    </span>
  );
  if (!link) return <span className="text-xs">{text}</span>;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${link.label}: ${cardName}`}
      title={link.label}
      className="relative z-10 -mr-1 flex min-h-6 items-center gap-1 rounded-md px-1 text-xs text-muted transition-colors duration-100 hover:bg-hover hover:text-text touch:-ml-1 touch:mr-0 touch:min-h-11 touch:justify-between"
    >
      {text}
      <Icon name="external" className="h-3.5 w-3.5" />
    </a>
  );
}
