import { formatMoney } from "@/lib/tcgplayer";
import type { CatalogCard } from "@/lib/types";
import { Icon } from "./ui/icons";

interface PriceLinkProps {
  printing: Pick<CatalogCard, "marketPrice"> | null;
  link: { url: string; label: string } | null;
  cardName: string;
}

/** A card's market price, which opens it on TCGplayer, or a link to eBay when it has none. For the versions in the popout; tiles use TilePrice. */
export function PriceLink({ printing, link, cardName }: PriceLinkProps) {
  const price = printing?.marketPrice ?? null;
  const text = (
    <span className="min-w-0 truncate">
      {price === null ? (
        <span className="text-muted">{link?.label ?? "No price"}</span>
      ) : (
        <span className="font-semibold text-text">{formatMoney(price)}</span>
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
      className="relative z-10 -mr-1 flex min-h-6 items-center gap-1 rounded-full px-1 text-xs text-muted transition-colors duration-(--duration-press) hover:bg-hover hover:text-text touch:-ml-1 touch:mr-0 touch:min-h-11 touch:justify-between"
    >
      {text}
      <Icon name="external" className="h-3.5 w-3.5" />
    </a>
  );
}
