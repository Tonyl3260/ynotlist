import type { ReactNode } from "react";

// --cols and --gap are also used by .tile to estimate its height offscreen.
const GRID =
  "card-grid [--cols:3] [--gap:0.5rem] sm:[--cols:4] sm:[--gap:0.75rem] md:[--cols:5] lg:[--cols:6] xl:[--cols:7] min-[85rem]:[--cols:8] min-[105rem]:[--cols:9]";

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className={GRID}>{children}</div>;
}

export function CardGridSkeleton() {
  return (
    <div role="status" aria-label="Loading cards" className={GRID}>
      {Array.from({ length: 18 }, (_, i) => (
        <div key={i} className="animate-skeleton overflow-hidden rounded-[0.625rem] bg-surface">
          <div className="aspect-[5/7] bg-raised" />
          <div className="h-20" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
      {/* An empty playset: four open slots. */}
      <div aria-hidden="true" className="mb-6 flex gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="aspect-[5/7] w-12 rounded-md border-2 border-dashed border-line-strong" />
        ))}
      </div>
      <h2 className="font-display text-2xl font-bold">{title}</h2>
      <p className="mt-2 text-muted">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
