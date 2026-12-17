import type { ReactNode } from "react";

/** One labeled number. Goes inside a <dl>. */
export function Figure({
  label,
  value,
  detail,
  tone = "",
}: {
  label: string;
  value: string;
  detail: ReactNode;
  tone?: string;
}) {
  return (
    <div className="flex flex-col rounded-lg border border-line bg-surface p-3 sm:p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className={`text-2xl font-black sm:text-3xl ${tone}`}>{value}</dd>
      <dd className="text-xs text-muted">{detail}</dd>
    </div>
  );
}
