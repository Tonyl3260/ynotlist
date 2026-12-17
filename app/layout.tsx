import type { Metadata, Viewport } from "next";
import { Lato } from "next/font/google";
import { AppRoot } from "@/components/AppRoot";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const lato = Lato({ variable: "--font-lato", subsets: ["latin"], weight: ["400", "700", "900"] });

export const metadata: Metadata = {
  title: "Ynotlist",
  description: "Personal TCG wishlist tracker",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // THEME_SCRIPT sets data-theme before React loads, which React would warn about.
    <html lang="en" className={`${lato.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <AppRoot>{children}</AppRoot>
      </body>
    </html>
  );
}
