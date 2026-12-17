import { colorsOf } from "@/lib/catalog";
import type { CatalogCard } from "@/lib/types";
import { ColorDot } from "../ColorDot";

/** A dot for each of a card's colors. */
export function DeckColors({ card }: { card: CatalogCard | null }) {
  const colors = colorsOf(card);
  return (
    <span className="flex shrink-0 gap-0.5" title={colors.join(", ")}>
      {colors.map((c) => (
        <ColorDot key={c} color={c} />
      ))}
      <span className="sr-only">{colors.join(" and ")}</span>
    </span>
  );
}
