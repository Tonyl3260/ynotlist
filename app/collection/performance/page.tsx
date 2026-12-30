import type { Metadata } from "next";
import { OwnedPage } from "@/components/pages";

export const metadata: Metadata = { title: "Performance" };

export default function Page() {
  return <OwnedPage view="performance" />;
}
