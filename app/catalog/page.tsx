"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const CatalogPageContent = dynamic(() => import("@/components/CatalogPageContent"), { ssr: false, loading: Loader });

/** Discover moved to "/". This keeps the old address working. */
export default function CatalogPage() {
  return <CatalogPageContent />;
}
