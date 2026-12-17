"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const CollectionPage = dynamic(() => import("@/components/CollectionPage"), { ssr: false, loading: Loader });

export default function CompletedPage() {
  return <CollectionPage key="completed" tab="completed" />;
}
