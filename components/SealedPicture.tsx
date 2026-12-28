"use client";

import type { SealedProduct } from "@/lib/sealed";
import { CardArt } from "./CardArt";

/** A product's picture on white, like TCGplayer's own, in a square that fits both boxes and packs. */
export function SealedPicture({ product, alt }: { product: SealedProduct; alt?: string }) {
  return (
    <div className="square-art" role={alt ? "img" : undefined} aria-label={alt}>
      {product.imageUrl ? (
        <CardArt src={product.imageUrl} />
      ) : (
        <div className="tile-art flex items-center justify-center text-center text-sm text-muted">No picture yet</div>
      )}
    </div>
  );
}
