import type { ReactNode } from "react";
import { YCard } from "./Logo";

// --cols and --gap are also used by .tile to estimate its height offscreen.
const GRID =
  "card-grid [--cols:3] [--gap:0.375rem] sm:[--gap:0.75rem] md:[--cols:4] lg:[--cols:5] xl:[--cols:6] min-[90rem]:[--cols:7] min-[112rem]:[--cols:8]";

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className={GRID}>{children}</div>;
}

export function CardGridSkeleton() {
  return (
    <div role="status" aria-label="Loading cards" className={GRID}>
      {Array.from({ length: 18 }, (_, i) => (
        <div key={i} className="animate-skeleton rounded-lg border border-line bg-surface p-1.5 sm:p-2.5">
          <div className="aspect-[5/7] rounded-md bg-raised" />
          <div className="h-40" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  action,
  icon,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  /** Defaults to the "nothing to show" card. Pass CardFan for a search with no matches. */
  icon?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      {icon ?? <YCard className="mb-5 h-24" />}
      <h2 className="text-xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
