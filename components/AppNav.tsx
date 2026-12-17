"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { AccountMenu } from "./AccountMenu";
import { Icon, type IconName } from "./ui/icons";

const PAGES: { href: string; label: string; shortLabel: string; icon: IconName }[] = [
  { href: "/catalog", label: "Discover", shortLabel: "Discover", icon: "catalog" },
  { href: "/portfolio", label: "Portfolio", shortLabel: "Portfolio", icon: "portfolio" },
  { href: "/", label: "Wishlist", shortLabel: "Wishlist", icon: "heart" },
  { href: "/missing", label: "Missing Playables", shortLabel: "Missing", icon: "target" },
  { href: "/completed", label: "Completed", shortLabel: "Completed", icon: "done" },
  { href: "/decks", label: "Deck Building", shortLabel: "Decks", icon: "deck" },
  { href: "/watch", label: "Market Watch", shortLabel: "Watch", icon: "eye" },
];

/** Discover's search box, which the search icon goes to. */
export const DISCOVER_SEARCH_ID = "discover-search";
const focusSearch = () => document.getElementById(DISCOVER_SEARCH_ID)?.focus({ preventScroll: true });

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
    if (wantsSearch.current && pathname === "/catalog") focusSearch();
    wantsSearch.current = false;
  }, [pathname]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-ink">
        <div className="mx-auto flex h-12 max-w-[110rem] items-center gap-4 px-3 sm:h-14 sm:px-6 lg:px-8">
          <div className="flex-1 sm:max-md:hidden">
            <Link href="/" aria-label="Ynotlist home" className="inline-flex min-h-11 items-center rounded-sm">
              <Wordmark className="text-xl" />
            </Link>
          </div>
          <nav aria-label="Pages" className="flex h-full gap-1 max-sm:hidden lg:gap-2">
            {PAGES.map((p) => {
              const isCurrent = pathname === p.href;
              return (
                <Link
                  key={p.href}
                  href={p.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`flex items-center whitespace-nowrap px-1.5 text-sm font-semibold transition-colors duration-150 lg:px-2 ${
                    isCurrent ? "text-link" : "text-muted hover:text-text"
                  }`}
                >
                  <span className="lg:hidden">{p.shortLabel}</span>
                  <span className="hidden lg:inline">{p.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="flex flex-1 items-center justify-end gap-2">
            <Link
              href="/catalog"
              aria-label="Search cards"
              title="Search cards"
              onClick={() => {
                if (pathname === "/catalog") focusSearch();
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
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-7 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {PAGES.map((p) => {
          const isCurrent = pathname === p.href;
          return (
            <Link
              key={p.href}
              href={p.href}
              aria-current={isCurrent ? "page" : undefined}
              className={`flex h-16 flex-col items-center justify-center gap-1 text-[0.625rem] font-semibold transition-colors duration-150 active:bg-raised ${
                isCurrent ? "text-link" : "text-muted"
              }`}
            >
              <Icon name={p.icon} className="h-6 w-6" />
              {p.shortLabel}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
