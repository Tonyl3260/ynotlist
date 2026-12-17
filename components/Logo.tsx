/*
 * The pictures made of cards. Decorative: label whatever holds them. Outlines
 * use the page color, so they work in both themes. app/icon.svg is CardFan on
 * a dark tile, and apple-icon.png and favicon.ico are made from it: change
 * them together.
 */

const OUTLINE = { stroke: "var(--color-ink)", strokeWidth: 12, paintOrder: "stroke" } as const;

/** The logo: a hand of four cards. */
export function CardFan({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="22 92 256 144" className={`shrink-0 ${className}`} aria-hidden="true">
      <g {...OUTLINE} strokeWidth={7}>
        <rect x="48" y="121.5" width="68" height="99" rx="12" transform="rotate(-33 82 171)" fill="#dd453e" />
        <rect x="93" y="101.5" width="68" height="99" rx="12" transform="rotate(-11 127 151)" fill="#3c82d2" />
        <rect x="139" y="101.5" width="68" height="99" rx="12" transform="rotate(11 173 151)" fill="#8b5dc0" />
        <rect x="184" y="121.5" width="68" height="99" rx="12" transform="rotate(33 218 171)" fill="#e8c23a" />
      </g>
    </svg>
  );
}

/** A card with a Y on it, for pages with nothing to show. */
export function YCard({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="38 44 206 222" className={`shrink-0 ${className}`} aria-hidden="true">
      <rect x="66" y="72" width="126" height="178" rx="14" transform="rotate(-14 129 161)" fill="#6b7280" />
      <g transform="rotate(6 161 150)">
        <rect x="93" y="55" width="136" height="190" rx="14" fill="var(--color-accent)" {...OUTLINE} />
      </g>
      <path
        d="M136 103l28 43 35-37M164 146l-7 54"
        fill="none"
        stroke="var(--color-ink)"
        strokeWidth="24"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
