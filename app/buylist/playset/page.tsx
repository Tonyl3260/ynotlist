import type { Metadata } from "next";
import { WantedPage } from "@/components/pages";

export const metadata: Metadata = { title: "Playset" };

export default function Page() {
  return <WantedPage view="playables" />;
}
