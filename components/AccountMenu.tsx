"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth-context";
import { useMarketWatch } from "@/lib/market-watch-context";
import { useProfile } from "@/lib/profile-context";
import { useInstallWay } from "@/lib/pwa";
import { readTheme, setTheme, type Theme } from "@/lib/theme";
import { Avatar } from "./Avatar";
import { IosStepsDialog, useInstall } from "./InstallApp";
import { Floating } from "./ui/Floating";
import { Icon, type IconName } from "./ui/icons";

const THEMES: { value: Theme; label: string }[] = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "system", label: "System" },
];

/** When this version of the app was built, in the viewer's own time zone. */
const UPDATED = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(
  new Date(process.env.BUILD_TIME!)
);

const ROW =
  "flex min-h-9 w-full items-center gap-2.5 whitespace-nowrap rounded-md px-2.5 text-left text-sm outline-none hover:bg-hover focus:bg-hover touch:min-h-11";

/** The mouse moves focus too, so only one row is ever highlighted. */
function focusOnHover(e: React.PointerEvent<HTMLElement>) {
  if (e.pointerType === "mouse") e.currentTarget.focus({ preventScroll: true });
}

function UnreadCount({ count, className = "" }: { count: number; className?: string }) {
  return (
    <span
      className={`flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-danger px-1 text-[0.6875rem] font-bold leading-none text-white ${className}`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** The avatar and the menu it opens. */
export function AccountMenu() {
  const { displayName, photoUrl } = useProfile();
  const { unread } = useMarketWatch();
  const label = unread > 0 ? `Account, ${unread} unread notification${unread === 1 ? "" : "s"}` : "Account";
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [iosSteps, setIosSteps] = useState(false);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        onClick={() => setOpen((o) => !o)}
        // The ::after makes the tap area 44px without moving the menu off the avatar's edge.
        className="relative h-9 w-9 shrink-0 rounded-full after:absolute after:-inset-1 after:rounded-full *:transition-transform *:duration-(--duration-press) hover:*:scale-105 active:*:scale-95"
      >
        <Avatar name={displayName} photoUrl={photoUrl} />
        {unread > 0 && <UnreadCount count={unread} className="absolute -right-1.5 -top-1" />}
      </button>
      {open && (
        <Floating anchorRef={buttonRef} onClose={close} align="end" className="w-55">
          <AccountMenuPanel
            onDone={(action) => {
              setOpen(false);
              buttonRef.current?.focus();
              action?.();
            }}
            onIosSteps={() => setIosSteps(true)}
          />
        </Floating>
      )}
      {iosSteps && <IosStepsDialog onClose={() => setIosSteps(false)} />}
    </>
  );
}

function AccountMenuPanel({
  onDone,
  onIosSteps,
}: {
  onDone: (action?: () => void) => void;
  /** Opens the iPhone install steps, which outlive the menu. */
  onIosSteps: () => void;
}) {
  const { signOut } = useAuth();
  const installWay = useInstallWay();
  const install = useInstall();
  const { displayName, username, photoUrl } = useProfile();
  const { unread } = useMarketWatch();
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);
  const appearanceRef = useRef<HTMLButtonElement>(null);
  const [submenu, setSubmenu] = useState<"closed" | "open" | "open-focused">("closed");
  const closeSubmenu = useCallback(() => setSubmenu("closed"), []);
  // Phones have no room beside the menu, so the choices open inside it.
  const [inline] = useState(() => window.matchMedia("(width < 40rem)").matches);
  const isSubmenuOpen = submenu !== "closed";

  useEffect(() => menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus(), []);

  function handleKeyDown(e: React.KeyboardEvent) {
    const active = document.activeElement as HTMLElement;
    // Arrows stay within the list they're in: the menu, or the submenu beside it.
    const list = active.closest("[role=menu]") ?? menuRef.current!;
    const rows = [...list.querySelectorAll<HTMLElement>("[role^=menuitem]")].filter(
      (row) => row.closest("[role=menu]") === list
    );
    const at = rows.indexOf(active);
    if (e.key === "ArrowDown") rows[(at + 1) % rows.length].focus();
    else if (e.key === "ArrowUp") rows[at <= 0 ? rows.length - 1 : at - 1].focus();
    else if (e.key === "Home") rows[0].focus();
    else if (e.key === "End") rows[rows.length - 1].focus();
    else if (e.key === "ArrowRight" && active === appearanceRef.current) setSubmenu("open-focused");
    else if (e.key === "ArrowLeft" && isSubmenuOpen) {
      appearanceRef.current?.focus();
      closeSubmenu();
    } else if (e.key === "Escape" || e.key === "Tab") onDone();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  const themeChoices = isSubmenuOpen && (
    <ThemeChoices
      focusCurrent={submenu === "open-focused"}
      className={inline ? "pl-6.5" : ""}
      onPick={(theme, from) => onDone(() => setTheme(theme, from))}
    />
  );

  return (
    <div ref={menuRef} role="menu" aria-label="Account" onKeyDown={handleKeyDown}>
      <div role="presentation" className="flex items-center gap-2.5 px-2.5 py-2">
        <span className="h-9 w-9 shrink-0">
          <Avatar name={displayName} photoUrl={photoUrl} />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold">{displayName}</span>
          <span className="block truncate text-xs text-muted">@{username}</span>
        </span>
      </div>
      <Divider />
      <Row icon="bell" onSelect={() => onDone(() => router.push("/notifications"))}>
        <span className="flex-1">Notifications</span>
        {unread > 0 && <UnreadCount count={unread} />}
      </Row>
      <Row icon="chart" onSelect={() => onDone(() => router.push("/stats"))}>
        Stats
      </Row>
      <button
        ref={appearanceRef}
        type="button"
        role="menuitem"
        aria-haspopup="menu"
        aria-expanded={isSubmenuOpen}
        onPointerEnter={(e) => {
          focusOnHover(e);
          if (e.pointerType === "mouse" && !inline && !isSubmenuOpen) setSubmenu("open");
        }}
        onClick={(e) => {
          if (inline && isSubmenuOpen) closeSubmenu();
          // detail is 0 when Enter or Space did the clicking.
          else setSubmenu(e.detail === 0 ? "open-focused" : "open");
        }}
        className={`${ROW} ${isSubmenuOpen ? "bg-hover" : ""}`}
      >
        <Icon name="palette" className="h-4 w-4" />
        <span className="flex-1">Appearance</span>
        <Icon
          name="chevron"
          className={`h-4 w-4 text-muted transition-transform duration-(--duration-press) ${
            inline && isSubmenuOpen ? "" : "-rotate-90"
          }`}
        />
      </button>
      {themeChoices &&
        (inline ? (
          <div role="group" aria-label="Appearance">
            {themeChoices}
          </div>
        ) : (
          <Floating anchorRef={appearanceRef} onClose={closeSubmenu} align="side" className="w-36">
            <div role="menu" aria-label="Appearance">
              {themeChoices}
            </div>
          </Floating>
        ))}
      <Row icon="gear" onSelect={() => onDone(() => router.push("/settings"))}>
        Settings
      </Row>
      {installWay && (
        <Row icon="install" onSelect={() => onDone(installWay === "prompt" ? install : onIosSteps)}>
          Install app
        </Row>
      )}
      <Divider />
      <Row icon="signOut" danger onSelect={() => onDone(() => void signOut())}>
        Sign out
      </Row>
      <p role="presentation" className="px-2.5 pb-1 pt-1.5 text-xs text-muted">
        Updated {UPDATED}
      </p>
    </div>
  );
}

function Divider() {
  return <div role="separator" className="-mx-1 my-1 border-t border-line" />;
}

function Row({
  icon,
  danger = false,
  onSelect,
  children,
}: {
  icon: IconName;
  danger?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onPointerEnter={focusOnHover}
      onClick={onSelect}
      className={`${ROW} ${danger ? "text-loss" : ""}`}
    >
      <Icon name={icon} className="h-4 w-4" />
      {children}
    </button>
  );
}

function ThemeChoices({
  focusCurrent,
  className,
  onPick,
}: {
  focusCurrent: boolean;
  className: string;
  /** `from` is where it was picked, for the wipe. */
  onPick: (theme: Theme, from: { x: number; y: number }) => void;
}) {
  const currentRef = useRef<HTMLButtonElement>(null);
  const [current] = useState(readTheme);
  useEffect(() => {
    if (focusCurrent) currentRef.current?.focus();
  }, [focusCurrent]);

  return THEMES.map(({ value, label }) => (
    <div key={value} role="presentation" className={className}>
      <button
        ref={value === current ? currentRef : undefined}
        type="button"
        role="menuitemradio"
        aria-checked={value === current}
        onPointerEnter={focusOnHover}
        onClick={(e) => {
          // A key press has no pointer position, so the wipe starts from the row.
          const box = e.currentTarget.getBoundingClientRect();
          const from =
            e.detail === 0 ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : { x: e.clientX, y: e.clientY };
          onPick(value, from);
        }}
        className={ROW}
      >
        <span className="flex-1">{label}</span>
        {value === current && <Icon name="check" className="h-4 w-4" />}
      </button>
    </div>
  ));
}
