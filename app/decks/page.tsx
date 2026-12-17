"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const DecksPage = dynamic(() => import("@/components/DecksPage"), { ssr: false, loading: Loader });

export default function DecksRoute() {
  return <DecksPage />;
}
