/** One icon set: 24px grid, 2px round strokes. Decorative — label the control. */
const PATHS = {
  catalog: "M5 2.75h3.75a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-3.75a1.5 1.5 0 0 1-1.5-1.5v-4.5a1.5 1.5 0 0 1 1.5-1.5zM15.25 2.75h3.75a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-3.75a1.5 1.5 0 0 1-1.5-1.5v-4.5a1.5 1.5 0 0 1 1.5-1.5zM5 13.75h3.75a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-3.75a1.5 1.5 0 0 1-1.5-1.5v-4.5a1.5 1.5 0 0 1 1.5-1.5zM15.25 13.75h3.75a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-3.75a1.5 1.5 0 0 1-1.5-1.5v-4.5a1.5 1.5 0 0 1 1.5-1.5z",
  bell: "M6 10a6 6 0 0 1 12 0v4l2 3H4l2-3zM10 20.500h4",
  deck: "M9.75 2.75h4.5A1.75 1.75 0 0 1 16 4.5v9a1.75 1.75 0 0 1-1.75 1.75h-4.5A1.75 1.75 0 0 1 8 13.5v-9a1.75 1.75 0 0 1 1.75-1.75zM5.5 6l-1.6.6A1.5 1.5 0 0 0 3 8.5l3.6 9.9a1.5 1.5 0 0 0 1.9.9l1.7-.6M18.5 6l1.6.6a1.5 1.5 0 0 1 .9 1.9l-3.6 9.9a1.5 1.5 0 0 1-1.9.9l-1.7-.6",
  heart: "M12 20s-7.5-4.6-9-9.2C1.9 7.4 4.1 4.5 7.2 4.5c2 0 3.700 1.100 4.800 3 1.100-1.900 2.800-3 4.800-3 3.100 0 5.300 2.900 4.200 6.300C19.500 15.400 12 20 12 20z",
  wishlist: "M6.75 2.25h10.5a2.25 2.25 0 0 1 2.25 2.25v15a2.25 2.25 0 0 1-2.25 2.25H6.75a2.25 2.25 0 0 1-2.25-2.25v-15a2.25 2.25 0 0 1 2.25-2.25zM12 16s-4-2.3-4-4.9a2.05 2.05 0 0 1 4-.7 2.05 2.05 0 0 1 4 .7C16 13.7 12 16 12 16z",
  missing: "M4.5 5.5v-1a2 2 0 0 1 2-2h1M10.75 2.5h2.5M16.5 2.5h1a2 2 0 0 1 2 2v1M19.5 9v1.25M19.5 13.75V15M19.5 18.5v1a2 2 0 0 1-2 2h-1M13.25 21.5h-2.5M7.5 21.5h-1a2 2 0 0 1-2-2v-1M4.5 15v-1.25M4.5 10.25V9M9 12h6M12 9v6",
  completed: "M5.5 5.25H15a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5.5a2 2 0 0 1-2-2v-12a2 2 0 0 1 2-2zM7.75 2.25H18.5a2 2 0 0 1 2 2v12.5M7.25 13.5l2.25 2.25 4-4.5",
  check: "M5 12.500l4.500 4.500L19 7.500",
  done: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 12.200l2.800 2.800L16 9.500",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4",
  close: "M6 6l12 12M18 6L6 18",
  chevron: "M7 10l5 5 5-5",
  grip: "M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  sliders: "M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5",
  sort: "M7 5v14M3.500 15.500L7 19l3.500-3.500M17 19V5M13.500 8.500L17 5l3.500 3.500",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  copy: "M10 9h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v1",
  plus: "M12 5v14M5 12h14",
  undo: "M9 14L4 9l5-5M4 9h10.500a5.500 5.500 0 0 1 0 11H11",
  refresh: "M20 11a8 8 0 0 0-14.500-4.500L4 8M4 4v4h4M4 13a8 8 0 0 0 14.500 4.500L20 16M20 20v-4h-4",
  minus: "M5 12h14",
  info: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11.500v4.500M12 8h.01",
  portfolio: "M3 2.75v16a2 2 0 0 0 2 2h16M7 14.75l4-4.5L14.25 13 20 6.75M15.75 6.75H20V11",
  move: "M5 12h14M13 6l6 6-6 6",
  incoming: "M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9",
  eye: "M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  eyeOff: "M4 4l16 16M9.900 5.800A9 9 0 0 1 12 5.500c6 0 9.500 6.500 9.500 6.500a16 16 0 0 1-3 3.700M6.200 7.500A16 16 0 0 0 2.500 12S6 18.500 12 18.500a9 9 0 0 0 4-.9M9.900 9.900a3 3 0 0 0 4.200 4.200",
  chart: "M4 20h16M7 16v-4M12 16V5M17 16V9",
  palette:
    "M12 3a9 9 0 1 0 0 18c1.500 0 2.100-1 1.700-2.300-.5-1.500.4-2.700 2-2.700H18a3 3 0 0 0 3-3.500C20.500 6.700 16.700 3 12 3zM7.500 12h.01M9.500 7.800h.01M14.500 7.800h.01",
  gear: "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  signOut: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  install: "M12 3.5v11M7.5 10l4.500 4.500L16.500 10M5 19.500h14",
  // Safari's Share button, and its Add to Home Screen row.
  share: "M12 14.500V3M8 6.500l4-3.500 4 3.500M8.500 9.500H7a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1.500",
  addSquare: "M6 3.500h12A2.500 2.500 0 0 1 20.500 6v12a2.500 2.500 0 0 1-2.500 2.500H6A2.500 2.500 0 0 1 3.500 18V6A2.500 2.500 0 0 1 6 3.500zM12 8v8M8 12h8",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  className = "h-5 w-5",
  filled = false,
}: {
  name: IconName;
  className?: string;
  filled?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={name === "more" || name === "grip" ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} pathLength={1} />
    </svg>
  );
}

/**
 * Two icons in one spot: `on` decides which shows, and they crossfade with a
 * little blur instead of popping. Nothing around them moves.
 */
export function IconSwap({
  on,
  off,
  isOn,
  className = "h-5 w-5",
}: {
  on: IconName;
  off: IconName;
  isOn: boolean;
  className?: string;
}) {
  return (
    <span className="icon-swap" aria-hidden="true">
      <span data-off={isOn ? "" : undefined}>
        <Icon name={off} className={className} />
      </span>
      <span data-off={isOn ? undefined : ""}>
        <Icon name={on} className={className} />
      </span>
    </span>
  );
}
