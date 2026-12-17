const MAX_PIPS = 8;

/** Counts every version of the card number. */
export const playsetLabel = (owned: number, total: number) => `${owned}/${total} playset owned`;
/** Counts one exact version, as on the Wishlist. */
export const versionLabel = (owned: number, total: number) => `${owned}/${total} of this version owned`;

interface PlaysetMeterProps {
  owned: number;
  total: number;
  /** For screen readers. Defaults to the playset wording. */
  label?: string;
  /** Plays the "playset complete" fill, one pip after another. */
  celebrate?: boolean;
  className?: string;
}

/**
 * One pip per copy, filled for each one owned — the mark that runs through
 * the whole app. Past 8 copies it becomes a single proportional bar.
 */
export function PlaysetMeter({
  owned,
  total,
  label = playsetLabel(owned, total),
  celebrate = false,
  className = "",
}: PlaysetMeterProps) {
  const filled = Math.min(owned, total);

  if (total > MAX_PIPS) {
    return (
      <div role="img" aria-label={label} className={`h-1.5 overflow-hidden bg-slot ${className}`}>
        <div className="h-full origin-left bg-sea" style={{ transform: `scaleX(${filled / total})` }} />
      </div>
    );
  }
  return (
    <div role="img" aria-label={label} className={`flex h-1.5 gap-0.5 ${className}`}>
      {Array.from({ length: total }, (_, i) => (
        // Color only, no transform: there are thousands of these in a long list.
        <span
          key={i}
          className={`flex-1 origin-left transition-colors duration-200 ${i < filled ? "bg-sea" : "bg-slot"}`}
          style={celebrate ? { animation: `pip-land 260ms var(--ease-out) ${120 + i * 70}ms backwards` } : undefined}
        />
      ))}
    </div>
  );
}
