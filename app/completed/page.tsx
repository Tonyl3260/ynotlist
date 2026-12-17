"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const OwnedPage = dynamic(() => import("@/components/OwnedPage"), { ssr: false, loading: Loader });

export default function CompletedPage() {
  return <OwnedPage key="cards" initialView="cards" />;
}
