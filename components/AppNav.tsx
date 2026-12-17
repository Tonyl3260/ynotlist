"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`font-display font-black uppercase leading-none tracking-tight ${className}`}>
      Ynot<span className="text-straw">list</span>
    </span>
  );
}

/** Top bar on desktop, bottom tab bar on phones. Same pages everywhere. */
export function AppNav() {
  const pathname = usePathname();

  return (
    <>
      <header className="sticky top-0 z-30 hidden border-b border-line bg-ink sm:block">
        <div className="mx-auto flex h-14 max-w-[110rem] items-center gap-6 px-6 lg:px-8">
          <Link href="/" aria-label="Ynotlist home" className="hidden rounded-sm md:block">
            <Wordmark className="text-[1.75rem]" />
          </Link>
          <nav aria-label="Pages" className="flex h-full flex-1 gap-1">
            {PAGES.map((p) => {
              const isCurrent = pathname === p.href;
              return (
                <Link
                  key={p.href}
                  href={p.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`relative flex items-center whitespace-nowrap px-1.5 text-sm font-semibold lg:px-2.5 xl:px-3 transition-colors duration-100 ${
                    isCurrent
                      ? "text-straw after:absolute after:inset-x-1.5 after:bottom-0 lg:after:inset-x-2.5 after:h-[3px] after:bg-straw"
                      : "text-muted hover:text-text"
                  }`}
                >
                  <span className="lg:hidden">{p.shortLabel}</span>
                  <span className="hidden lg:inline">{p.label}</span>
                </Link>
              );
            })}
          </nav>
          <AccountMenu />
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
              className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[0.625rem] font-semibold tracking-tight active:bg-raised ${
                isCurrent
                  ? "text-straw after:absolute after:inset-x-3 after:top-0 after:h-[3px] after:bg-straw"
                  : "text-muted"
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
