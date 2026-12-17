"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const CollectionPage = dynamic(() => import("@/components/CollectionPage"), { ssr: false, loading: Loader });

export default function WishlistPage() {
  return <CollectionPage key="aa_wishlist" tab="aa_wishlist" />;
}
