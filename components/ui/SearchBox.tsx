import { Icon } from "./icons";

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** For screen readers. */
  label: string;
  id?: string;
  autoFocus?: boolean;
  className?: string;
}

/** The app's one search box: a pill with the icon inside. Match cards with lib/search.ts. */
export function SearchBox({ value, onChange, placeholder, label, id, autoFocus, className = "" }: SearchBoxProps) {
  return (
    <div className={`relative min-w-0 flex-1 ${className}`}>
      <Icon
        name="search"
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
      />
      <input
        id={id}
        type="search"
        autoFocus={autoFocus}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="field pl-10!"
      />
    </div>
  );
}
