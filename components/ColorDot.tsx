/** The game's six card colors, tuned to read on dark surfaces. */
export const COLOR_HEX: Record<string, string> = {
  Red: "#d9453b",
  Green: "#3f9f63",
  Blue: "#3b83cf",
  Purple: "#8a5cc2",
  Black: "#4a4f55",
  Yellow: "#e8c23a",
};

export function ColorDot({ color }: { color: string }) {
  return (
    <span
      aria-hidden="true"
      className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/30"
      style={{ background: COLOR_HEX[color] }}
    />
  );
}
