import type { ReactNode } from "react";
import { AccountMenu } from "./AccountMenu";

export interface Stat {
  value: string;
  label: string;
  tone?: "straw" | "sea";
}

interface PageHeaderProps {
  title: string;
  /** Used on phones when the full title is too long. */
  shortTitle?: string;
  stats: Stat[];
  actions?: ReactNode;
}

const TONES = { straw: "text-straw", sea: "text-sea", plain: "text-text" };

/** Title, totals and the page's actions on one line (two on phones). */
export function PageHeader({ title, shortTitle = title, stats, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pb-2 pt-2 sm:pb-2 sm:pt-4">
      <h1 className="font-display text-[1.75rem] font-extrabold leading-none sm:text-4xl">
        <span className="sm:hidden">{shortTitle}</span>
        <span className="hidden sm:inline">{title}</span>
      </h1>
      <div className="ml-auto flex items-center gap-1 sm:order-last sm:gap-2">
        {actions}
        <AccountMenu className="ml-1 sm:hidden" />
      </div>
      <dl className="flex w-full flex-wrap items-baseline gap-x-5 text-sm sm:w-auto">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-row-reverse items-baseline gap-1.5">
            <dt className="text-muted">{s.label}</dt>
            <dd className={`font-display text-xl font-bold sm:text-2xl ${TONES[s.tone ?? "plain"]}`}>{s.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
