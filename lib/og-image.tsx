import { ImageResponse } from "next/og";

/*
 * The picture shown when a Ynotlist link is shared: the logo, the name and
 * what it's for. Nothing about whoever shared it. Used by
 * app/opengraph-image.tsx and app/twitter-image.tsx.
 */

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_ALT = "Ynotlist: your One Piece TCG collection, buylist and decks";

const CARDS = [
  { x: 48, y: 121.5, turn: -33, cx: 82, cy: 171, fill: "#dd453e" },
  { x: 93, y: 101.5, turn: -11, cx: 127, cy: 151, fill: "#3c82d2" },
  { x: 139, y: 101.5, turn: 11, cx: 173, cy: 151, fill: "#8b5dc0" },
  { x: 184, y: 121.5, turn: 33, cx: 218, cy: 171, fill: "#e8c23a" },
];

export function ogImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#0a0a0a",
          color: "#fafafa",
        }}
      >
        <svg width="512" height="288" viewBox="22 92 256 144">
          {CARDS.map((c) => (
            <rect
              key={c.fill}
              x={c.x}
              y={c.y}
              width="68"
              height="99"
              rx="12"
              fill={c.fill}
              stroke="#0a0a0a"
              strokeWidth="7"
              transform={`rotate(${c.turn} ${c.cx} ${c.cy})`}
            />
          ))}
        </svg>
        <div style={{ display: "flex", marginTop: 28, fontSize: 104, fontWeight: 900, letterSpacing: -3 }}>
          Ynot<span style={{ color: "#14c8b8" }}>list</span>
        </div>
        <div style={{ marginTop: 12, fontSize: 36, color: "#a3a3a3" }}>
          Your One Piece TCG collection, buylist and decks, with prices
        </div>
      </div>
    ),
    OG_SIZE
  );
}
