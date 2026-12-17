import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Hanken_Grotesk } from "next/font/google";
import { AppRoot } from "@/components/AppRoot";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

const hanken = Hanken_Grotesk({ variable: "--font-hanken", subsets: ["latin"] });
const shoulders = Big_Shoulders({ variable: "--font-shoulders", subsets: ["latin"], adjustFontFallback: false });

export const metadata: Metadata = {
  title: "Ynotlist",
  description: "Personal TCG wishlist tracker",
};

export const viewport: Viewport = {
  themeColor: "#0b1517",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // THEME_SCRIPT sets data-theme before React loads, which React would warn about.
    <html lang="en" className={`${hanken.variable} ${shoulders.variable} antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <AppRoot>{children}</AppRoot>
      </body>
    </html>
  );
}
