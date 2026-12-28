"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveCatalogCard } from "@/lib/catalog";
import { getEbayLink } from "@/lib/ebay";
import { getTcgplayerLink } from "@/lib/tcgplayer";
import type { SealedProduct } from "@/lib/sealed";
import type { ExtraCard } from "@/lib/types";
import { Loader } from "./Loader";
import { MarketWatch } from "./MarketWatch";
import { PriceHistory } from "./PriceHistory";
import { SealedPopout } from "./SealedPopout";
import { Icon } from "./ui/icons";
import { Modal } from "./ui/Modal";

/** A card's price history on its own, for lists that don't open the card popout. Sealed products open theirs. */
export function PriceHistoryModal({
  productId,
  name,
  onClose,
}: {
  productId: number;
  /** Shown while the card is looked up. */
  name: string;
  onClose: () => void;
}) {
  const inCatalog = useMemo(() => resolveCatalogCard({ productId }), [productId]);
  // Cards the catalog leaves out, which the Portfolio can hold. Null until loaded.
  const [extras, setExtras] = useState<ExtraCard[] | null>(null);
  const [sealed, setSealed] = useState<SealedProduct | null>(null);
  useEffect(() => {
    if (inCatalog) return;
    Promise.all([import("@/data/extra-cards.json"), import("@/data/sealed.json")]).then(
      ([cards, products]) => {
        setSealed((products.default as SealedProduct[]).find((p) => p.productId === productId) ?? null);
        setExtras(cards.default as unknown as ExtraCard[]);
      },
      () => setExtras([])
    );
  }, [inCatalog, productId]);
  const card = inCatalog ?? extras?.find((c) => c.productId === productId) ?? null;
  const link = card && getTcgplayerLink(inCatalog, card);
  const ebay = card && getEbayLink(card);

  if (sealed) return <SealedPopout product={sealed} onClose={onClose} />;

  return (
    <Modal
      title={card?.name ?? name}
      description={card ? [card.cardNumber, card.set, card.rarity].filter(Boolean).join(" · ") : undefined}
      width="sm:max-w-4xl"
      onClose={onClose}
    >
      {card ? (
        <>
          <PriceHistory card={card} />
          <div className="mt-4 flex flex-wrap items-start gap-2">
            <MarketWatch showLabel card={{ ...card, productId }} catalogPrice={inCatalog?.marketPrice ?? null} />
            {link && (
              <a href={link.url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet">
                {link.label}
                <Icon name="external" className="h-4 w-4 text-muted" />
              </a>
            )}
            {ebay && (
              <a href={ebay.url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet">
                {ebay.label}
                <Icon name="external" className="h-4 w-4 text-muted" />
              </a>
            )}
          </div>
        </>
      ) : extras ? (
        <p className="py-12 text-center text-sm text-muted">This card isn&apos;t in the card data, so it has no prices.</p>
      ) : (
        <Loader />
      )}
    </Modal>
  );
}
