interface SwitchProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  /** Screen reader name, when the visible label isn't enough by itself. */
  ariaLabel?: string;
  title?: string;
  /** The word beside the switch that says which state it's in. */
  stateText: string;
  /** Fills the row: the label on the left, the switch on the right. */
  spread?: boolean;
}

export function Switch({ checked, onToggle, label, ariaLabel = label, title, stateText, spread }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      title={title}
      onClick={onToggle}
      className={`flex min-h-9 items-center gap-2 rounded-full px-2 text-sm hover:bg-raised touch:min-h-11 ${spread ? "w-full flex-row-reverse" : ""}`}
    >
      <span
        aria-hidden="true"
        className={`flex h-5 w-9 items-center rounded-full border p-0.5 transition-colors duration-(--duration-press) ${
          checked ? "border-text bg-text" : "border-line-strong bg-ink"
        }`}
      >
        <span
          className={`h-3.5 w-3.5 rounded-full transition-transform duration-(--duration-spring) ease-spring ${
            checked ? "translate-x-4 bg-ink" : "bg-muted"
          }`}
        />
      </span>
      <span className={`font-semibold ${spread ? "order-last mr-auto" : ""}`}>{label}</span>
      <span className={`${spread ? "" : "min-w-12 text-left"} ${checked ? "" : "text-muted"}`}>{stateText}</span>
    </button>
  );
}
