import type { Metadata } from "next";
import { LeaksPage } from "@/components/pages";

export const metadata: Metadata = { title: "Leaks" };

export default function Page() {
  return <LeaksPage />;
}
