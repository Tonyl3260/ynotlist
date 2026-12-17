"use client";

import dynamic from "next/dynamic";
import { Loader } from "@/components/Loader";

// No SSR: see components/AppRoot.tsx.
const SettingsPage = dynamic(() => import("@/components/SettingsPage"), { ssr: false, loading: Loader });

export default function SettingsRoute() {
  return <SettingsPage />;
}
