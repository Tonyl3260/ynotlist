"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const CatalogPageContent = dynamic(() => import("@/components/CatalogPageContent"), { ssr: false, loading: Loader });

/** Discover is the landing page. */
export default function HomePage() {
  return <CatalogPageContent />;
}
