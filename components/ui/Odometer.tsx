/**
 * A number whose changed digits roll to their new value, for totals, prices
 * and counts. Digits that stay the same don't move, and tabular numerals keep
 * the width steady. Screen readers get only the value.
 */
export function Odometer({ value }: { value: string }) {
  const chars = [...value];
  return (
    <>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true" className="odometer">
        {chars.map((char, i) => {
          // Keyed from the right, so the ones stay the ones when the number grows.
          const key = chars.length - i;
          const digit = char >= "0" && char <= "9" ? Number(char) : null;
          return digit === null ? (
            <span key={`c${key}`}>{char}</span>
          ) : (
            // The hidden digit gives it its width and keeps it on the text's baseline.
            <span key={`d${key}`} className="odometer-digit">
              <span className="invisible">{char}</span>
              <span className="odometer-clip">
                <span style={{ "--digit": digit } as React.CSSProperties}>
                  {"0123456789".split("").map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </span>
              </span>
            </span>
          );
        })}
      </span>
    </>
  );
}
