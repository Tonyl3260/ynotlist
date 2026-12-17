import type { ReactNode } from "react";

export interface Stat {
  value: string;
  label: string;
}

interface PageHeaderProps {
  title: string;
  /** Used on phones when the full title is too long. */
  shortTitle?: string;
  stats: Stat[];
  actions?: ReactNode;
}

/** Title, totals and the page's actions on one line (two on phones). */
export function PageHeader({ title, shortTitle = title, stats, actions }: PageHeaderProps) {
  return (
    <div className="flex min-h-13 flex-wrap items-center gap-x-5 gap-y-1 pb-1 pt-3">
      <h1 className="min-w-0 text-2xl font-black leading-tight [overflow-wrap:anywhere]">
        <span className="sm:hidden">{shortTitle}</span>
        <span className="hidden sm:inline">{title}</span>
      </h1>
      {actions && <div className="ml-auto flex items-center gap-2 sm:order-last">{actions}</div>}
      {stats.length > 0 && (
        <dl className="flex flex-wrap items-baseline gap-x-5 text-sm max-sm:w-full">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-row-reverse items-baseline gap-1.5">
              <dt className="text-muted">{s.label}</dt>
              <dd className="text-base font-bold">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
