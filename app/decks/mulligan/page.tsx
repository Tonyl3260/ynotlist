import type { Metadata } from "next";
import { DecksPage } from "@/components/pages";

export const metadata: Metadata = { title: "Mulligan" };

export default function Page() {
  return <DecksPage view="mulligan" />;
}
