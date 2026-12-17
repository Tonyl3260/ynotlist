"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const SharePage = dynamic(() => import("@/components/SharePage"), { ssr: false, loading: Loader });

export default function ShareRoute() {
  return <SharePage />;
}
