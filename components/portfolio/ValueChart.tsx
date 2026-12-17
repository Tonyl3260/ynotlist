"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import type { RangeView } from "@/lib/portfolio";
import { formatDate, type Amounts } from "@/lib/use-amounts";

const HEIGHT = 240;
const TOP = 12;
const BOTTOM = 24;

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
  const gradientId = useId();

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
  const lineOf = (segment: number[]) =>
    segment.map((i, at) => `${at === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(points[i].value).toFixed(1)}`).join("");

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
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-straw)" stopOpacity="0.28" />
              <stop offset="1" stopColor="var(--color-straw)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[low, high].map(
            (value, i) =>
              (i === 0 || high > low) && (
                <g key={i}>
                  <line x1={0} x2={width} y1={y(value)} y2={y(value)} stroke="var(--color-line)" />
                  {!amounts.hidden && (
                    <text
                      x={width}
                      y={y(value) + (i === 0 ? 14 : -5)}
                      textAnchor="end"
                      fontSize="11"
                      fill="var(--color-muted)"
                    >
                      {amounts.money(value)}
                    </text>
                  )}
                </g>
              )
          )}
          {segments.map((segment) => (
            <g key={segment[0]}>
              <path
                d={`${lineOf(segment)}L${x(segment[segment.length - 1])},${floor}L${x(segment[0])},${floor}Z`}
                fill={`url(#${gradientId})`}
              />
              <path
                d={lineOf(segment)}
                fill="none"
                stroke="var(--color-straw)"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {segment.length === 1 && (
                <circle cx={x(segment[0])} cy={y(points[segment[0]].value)} r="3" fill="var(--color-straw)" />
              )}
            </g>
          ))}
          <text x={0} y={HEIGHT - 6} fontSize="11" fill="var(--color-muted)">
            {formatDate(points[0].date)}
          </text>
          <text x={width} y={HEIGHT - 6} textAnchor="end" fontSize="11" fill="var(--color-muted)">
            {formatDate(points[last].date)}
          </text>
          {active !== null && (
            <g>
              <line x1={x(active)} x2={x(active)} y1={0} y2={floor} stroke="var(--color-line-strong)" />
              <circle
                cx={x(active)}
                cy={y(points[active].value)}
                r="5"
                fill="var(--color-straw)"
                stroke="var(--color-ink)"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>
      )}
      {active !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 w-32 rounded-lg border border-line-strong bg-raised px-2.5 py-1.5 text-center shadow-lg"
          style={{ left: Math.max(0, Math.min(x(active) - 64, width - 128)) }}
        >
          <p className="text-xs text-muted">{formatDate(points[active].date)}</p>
          <p className="text-sm font-bold">{amounts.money(points[active].value)}</p>
        </div>
      )}
    </div>
  );
}
