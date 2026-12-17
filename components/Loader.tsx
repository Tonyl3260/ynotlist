/** Shown while the app, a page or its data loads: a playset filling up, card by card. */
export function Loader() {
  return (
    <div role="status" aria-label="Loading" className="loader">
      {Array.from({ length: 4 }, (_, i) => (
        <span key={i} style={{ animationDelay: `${i * 140}ms` }} />
      ))}
    </div>
  );
}
