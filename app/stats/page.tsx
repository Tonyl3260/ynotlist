import type { Metadata } from "next";
import { StatsPage } from "@/components/pages";

export const metadata: Metadata = { title: "Stats" };

export default function Page() {
  return <StatsPage />;
}
