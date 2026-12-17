"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const WantedPage = dynamic(() => import("@/components/WantedPage"), { ssr: false, loading: Loader });

export default function WishlistPage() {
  return <WantedPage view="aa_wishlist" />;
}
