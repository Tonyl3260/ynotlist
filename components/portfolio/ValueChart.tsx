"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { RangeView } from "@/lib/portfolio";
import { formatDate, type Amounts } from "@/lib/use-amounts";

const HEIGHT = 260;
const TOP = 20;
const BOTTOM = 36;

/** How many lines cross the chart, from the lowest value to the highest. */
const GRID_LINES = 4;

/** A smooth path through the points. It never goes above or below them, so it doesn't show prices that didn't happen. */
function smoothPath(points: { x: number; y: number }[]): string {
  const at = (n: number) => n.toFixed(1);
  const slopes = points.slice(1).map((p, i) => (p.y - points[i].y) / (p.x - points[i].x));
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i];
    const after = slopes[i] ?? before;
    // Flat where the line turns around.
    return !before || !after || before * after < 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points.reduce((path, p, i) => {
    if (i === 0) return `M${at(p.x)},${at(p.y)}`;
    const from = points[i - 1];
    const third = (p.x - from.x) / 3;
    return `${path}C${at(from.x + third)},${at(from.y + tangents[i - 1] * third)} ${at(p.x - third)},${at(p.y - tangents[i] * third)} ${at(p.x)},${at(p.y)}`;
  }, "");
}

/** A portfolio's value or a card's price over time. Hover, touch or the arrow keys show one date's value. */
export function ValueChart({
  points,
  amounts,
  label = "Value over time",
}: {
  points: RangeView["points"];
  amounts: Amounts;
  label?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const dotsId = useId();

  useLayoutEffect(() => {
    const box = boxRef.current!;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const last = points.length - 1;
  // The range can get shorter while a point is picked.
  const active = picked === null ? null : Math.min(picked, last);
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  // A flat line sits in the middle. Never goes below $0.
  const room = (high - low) * 0.1 || Math.max(high * 0.05, 1);
  const min = Math.max(0, low - room);
  const max = high + room;
  const startTime = Date.parse(points[0].date);
  const span = Date.parse(points[last].date) - startTime || 1;
  const x = (i: number) => ((Date.parse(points[i].date) - startTime) / span) * width;
  const y = (value: number) => TOP + (1 - (value - min) / (max - min)) * (HEIGHT - TOP - BOTTOM);
  const floor = HEIGHT - BOTTOM;

  const segments: number[][] = [];
  points.forEach((p, i) => {
    if (i === 0 || p.afterGap) segments.push([]);
    segments[segments.length - 1].push(i);
  });
  const lineOf = (segment: number[]) => smoothPath(segment.map((i) => ({ x: x(i), y: y(points[i].value) })));
  const gridValues =
    high > low ? Array.from({ length: GRID_LINES }, (_, i) => low + ((high - low) * i) / (GRID_LINES - 1)) : [low];

  function pickNearest(e: React.PointerEvent) {
    const target = e.clientX - boxRef.current!.getBoundingClientRect().left;
    let nearest = 0;
    for (let i = 1; i <= last; i++) if (Math.abs(x(i) - target) < Math.abs(x(nearest) - target)) nearest = i;
    setPicked(nearest);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    const from = active ?? last;
    if (e.key === "ArrowLeft") setPicked(Math.max(0, from - 1));
    else if (e.key === "ArrowRight") setPicked(Math.min(last, from + 1));
    else if (e.key === "Home") setPicked(0);
    else if (e.key === "End") setPicked(last);
    else if (e.key === "Escape") setPicked(null);
    else return;
    e.preventDefault();
  }

  const shown = active ?? last;
  return (
    <div
      ref={boxRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={last}
      aria-valuenow={shown}
      aria-valuetext={`${formatDate(points[shown].date)}: ${
        amounts.hidden ? "amount hidden" : amounts.money(points[shown].value)
      }`}
      onPointerMove={pickNearest}
      onPointerDown={pickNearest}
      onPointerLeave={() => setPicked(null)}
      onKeyDown={handleKeyDown}
      onBlur={() => setPicked(null)}
      // Dragging along the line works on phones, and the page still scrolls up and down.
      className="relative touch-pan-y select-none rounded-lg"
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true" className="block overflow-visible">
          <defs>
            <pattern id={dotsId} width="8" height="8" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="4" r="1" fill="var(--color-accent)" fillOpacity="0.35" />
            </pattern>
          </defs>
          {gridValues.map((value) => (
            <line key={value} x1={0} x2={width} y1={y(value)} y2={y(value)} stroke="var(--color-line)" />
          ))}
          {segments.map((segment) => (
            <g key={segment[0]}>
              <path
                d={`${lineOf(segment)}L${x(segment[segment.length - 1])},${floor}L${x(segment[0])},${floor}Z`}
                fill={`url(#${dotsId})`}
              />
              <path
                d={lineOf(segment)}
                fill="none"
                stroke="var(--color-accent)"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {segment.length === 1 && (
                <circle cx={x(segment[0])} cy={y(points[segment[0]].value)} r="3" fill="var(--color-accent)" />
              )}
            </g>
          ))}
          {!amounts.hidden &&
            [...new Set([low, high])].map((value) => (
              <text
                key={value}
                x={0}
                y={y(value) + (value === low ? 14 : -5)}
                fontSize="11"
                fill="var(--color-muted)"
              >
                {amounts.money(value)}
              </text>
            ))}
          <text x={0} y={HEIGHT - 6} fontSize="11" fill="var(--color-muted)">
            {formatDate(points[0].date)}
          </text>
          <text x={width} y={HEIGHT - 6} textAnchor="end" fontSize="11" fill="var(--color-muted)">
            {formatDate(points[last].date)}
          </text>
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={0} y2={floor} stroke="var(--color-line-strong)" />
          )}
          {/* On the latest price, until another date is picked. */}
          <circle
            cx={x(shown)}
            cy={y(points[shown].value)}
            r="5"
            fill="var(--color-accent)"
            stroke="var(--color-surface)"
            strokeWidth="2"
          />
        </svg>
      )}
      {active !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 w-32 rounded-lg border border-line bg-raised px-2.5 py-1.5 text-center"
          style={{ left: Math.max(0, Math.min(x(active) - 64, width - 128)) }}
        >
          <p className="text-xs text-muted">{formatDate(points[active].date)}</p>
          <p className="text-sm font-bold">{amounts.money(points[active].value)}</p>
        </div>
      )}
    </div>
  );
}
