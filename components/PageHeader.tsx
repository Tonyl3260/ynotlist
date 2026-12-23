import type { ReactNode } from "react";
import { Odometer } from "./ui/Odometer";

export interface Stat {
  value: string;
  label: string;
}

interface PageHeaderProps {
  title: string;
  /** A small button right after the title, like a pen to rename. */
  titleAction?: ReactNode;
  /** Makes the title a button, like the pen next to it. */
  onTitleClick?: () => void;
  titleClickLabel?: string;
  stats: Stat[];
  actions?: ReactNode;
}

/** Title, totals and the page's actions on one line (two on phones). */
export function PageHeader({ title, titleAction, onTitleClick, titleClickLabel, stats, actions }: PageHeaderProps) {
  return (
    <div className="flex min-h-13 flex-wrap items-center gap-x-5 gap-y-1 pb-1 pt-3">
      {titleAction ? (
        <div className="flex min-w-0 items-center gap-1">
          <h1 className="min-w-0 text-2xl font-black leading-tight [overflow-wrap:anywhere]">
            {onTitleClick ? (
              <button
                type="button"
                onClick={onTitleClick}
                aria-label={titleClickLabel}
                className="cursor-text rounded-sm text-left hover:underline hover:decoration-faint hover:underline-offset-4"
              >
                {title}
              </button>
            ) : (
              title
            )}
          </h1>
          {titleAction}
        </div>
      ) : (
        <h1 className="min-w-0 text-2xl font-black leading-tight [overflow-wrap:anywhere]">{title}</h1>
      )}
      {actions && <div className="ml-auto flex items-center gap-2 sm:order-last">{actions}</div>}
      {stats.length > 0 && (
        <dl className="flex flex-wrap items-baseline gap-x-5 text-sm max-sm:w-full">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-row-reverse items-baseline gap-1.5">
              <dt className="text-muted">{s.label}</dt>
              <dd className="text-base font-bold">
                <Odometer value={s.value} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
