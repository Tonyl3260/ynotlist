"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { AccountMenu } from "./AccountMenu";
import { CardFan } from "./Logo";
import { Icon, type IconName } from "./ui/icons";

/** `shortLabel` is for phones and narrow windows. `alsoAt` is for tabs whose address isn't under the page's own. */
const PAGES: { href: string; label: string; shortLabel?: string; icon: IconName; alsoAt?: string[] }[] = [
  { href: "/", label: "Discover", icon: "catalog", alsoAt: ["/sealed", "/leaks"] },
  { href: "/collection", label: "Collection", icon: "completed" },
  { href: "/buylist", label: "Buylist", icon: "wishlist" },
  { href: "/decks", label: "Decks", icon: "deck" },
  { href: "/market-watch", label: "Market Watch", shortLabel: "Watch", icon: "eye" },
];

const isOn = (page: (typeof PAGES)[number], pathname: string) =>
  pathname === page.href || pathname.startsWith(`${page.href}/`) || !!page.alsoAt?.includes(pathname);

/** Discover's search box, which the search icon goes to. */
export const DISCOVER_SEARCH_ID = "discover-search";
const focusSearch = () => document.getElementById(DISCOVER_SEARCH_ID)?.focus({ preventScroll: true });

/** The logo with the name beside it. */
export function Brand() {
  return (
    <span className="flex items-center gap-2">
      <CardFan className="h-6 w-auto" />
      <Wordmark className="text-xl" />
    </span>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-black leading-none tracking-tight ${className}`}>
      Ynot<span className="text-link">list</span>
    </span>
  );
}

/** The bar on top, plus a tab bar at the bottom on phones. Same pages everywhere. */
export function AppNav() {
  const pathname = usePathname();
  const wantsSearch = useRef(false);

  // The search icon was pressed on another page, and Discover is open now.
  useEffect(() => {
    if (wantsSearch.current && pathname === "/") focusSearch();
    wantsSearch.current = false;
  }, [pathname]);

  return (
    <>
      <header className="sticky top-(--safe-top) z-30 border-b border-line bg-ink">
        <div className="mx-auto flex h-12 max-w-[110rem] items-center gap-4 px-3 sm:h-14 sm:px-6 lg:px-8">
          <div className="flex-1 sm:max-md:hidden">
            <Link href="/" aria-label="Ynotlist home" className="inline-flex min-h-11 items-center rounded-sm">
              <Brand />
            </Link>
          </div>
          <nav aria-label="Pages" className="flex h-full gap-1 max-sm:hidden lg:gap-2">
            {PAGES.map((p) => {
              const isCurrent = isOn(p, pathname);
              return (
                <Link
                  key={p.href}
                  href={p.href}
                  aria-current={isCurrent ? "page" : undefined}
                  // The bar under it says which page this is, not only the color.
                  className={`relative flex items-center gap-1.5 whitespace-nowrap px-1.5 text-sm font-semibold transition-colors duration-(--duration-press) after:absolute after:inset-x-1.5 after:bottom-0 after:h-0.5 after:rounded-full lg:px-2 ${
                    isCurrent ? "text-link after:bg-accent" : "text-muted hover:text-text"
                  }`}
                >
                  <Icon name={p.icon} className="h-5 w-5 max-xl:hidden" />
                  <span className="lg:hidden">{p.shortLabel ?? p.label}</span>
                  <span className="hidden lg:inline">{p.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-1 items-center justify-end gap-2">
            <Link
              href="/"
              aria-label="Search cards"
              title="Search cards"
              onClick={() => {
                if (pathname === "/") focusSearch();
                else wantsSearch.current = true;
              }}
              className="btn btn-bare btn-icon"
            >
              <Icon name="search" />
            </Link>
            <AccountMenu />
          </div>
        </div>
      </header>

      <nav
        aria-label="Pages"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {PAGES.map((p) => {
          const isCurrent = isOn(p, pathname);
          return (
            <Link
              key={p.href}
              href={p.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-[0.625rem] font-semibold transition-colors duration-(--duration-press) ${
                isCurrent ? "text-link" : "text-muted"
              }`}
            >
              {/* Filled behind the icon on the current page; pressing one fills it too. */}
              <span
                className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-(--duration-press) ${
                  isCurrent ? "bg-raised" : "[a:active>&]:bg-raised"
                }`}
              >
                <Icon name={p.icon} className="h-6 w-6" />
              </span>
              {p.shortLabel ?? p.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
