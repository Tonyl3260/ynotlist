import type { Metadata } from "next";
import { DecksPage } from "@/components/pages";

export const metadata: Metadata = { title: "Matchups" };

export default function Page() {
  return <DecksPage view="matchups" />;
}
