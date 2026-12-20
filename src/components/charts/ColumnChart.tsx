import { useState } from 'react';
import { niceScale, useWidth } from './useWidth';

export interface Column {
  label: string;
  fullLabel: string;
  value: number;
}

const HEIGHT = 180;
const PAD = { top: 20, right: 4, bottom: 24, left: 4 };

/**
 * Single-series columns: ≤24px wide, 4px rounded top, square at the baseline. The tallest column
 * carries the one direct label; every column has a hover/focus tooltip on its whole band.
 */
export function ColumnChart({
  columns,
  unit,
  ariaLabel,
  labelEvery = 1,
}: {
  columns: Column[];
  unit: (n: number) => string;
  ariaLabel: string;
  labelEvery?: number;
}) {
  const { ref, width } = useWidth<HTMLDivElement>(400);
  const [active, setActive] = useState<number | null>(null);
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / Math.max(1, columns.length);
  const barW = Math.min(24, Math.max(4, band * 0.62));
  const peak = Math.max(0, ...columns.map((c) => c.value));
  const { max } = niceScale(peak, 3);
  const peakIndex = peak > 0 ? columns.findIndex((c) => c.value === peak) : -1;
  const r = Math.min(4, barW / 2);

  const bar = (i: number, v: number) => {
    const h = (v / max) * plotH;
    const x0 = PAD.left + i * band + (band - barW) / 2;
    const y0 = PAD.top + plotH - h;
    if (h <= 0) return '';
    const rr = Math.min(r, h);
    return `M${x0},${PAD.top + plotH}V${y0 + rr}Q${x0},${y0} ${x0 + rr},${y0}H${x0 + barW - rr}Q${x0 + barW},${y0} ${x0 + barW},${y0 + rr}V${PAD.top + plotH}Z`;
  };

  const tip = active != null ? columns[active] : null;
  const tipX = active != null ? Math.min(Math.max(PAD.left + active * band + band / 2, 70), width - 70) : 0;

  return (
    <div ref={ref} className="relative w-full min-w-0 select-none overflow-hidden">
      <svg width={width} height={HEIGHT} role="img" aria-label={ariaLabel} className="block">
        <line x1={PAD.left} x2={PAD.left + plotW} y1={PAD.top + plotH} y2={PAD.top + plotH} stroke="#cbd5e1" />
        {columns.map((c, i) => {
          const cx = PAD.left + i * band + band / 2;
          const isActive = active === i;
          return (
            <g key={c.fullLabel}>
              <path
                d={bar(i, c.value)}
                fill="var(--color-brand)"
                fillOpacity={active == null || isActive ? 1 : 0.45}
              />
              {i === peakIndex && active == null && (
                <text x={cx} y={PAD.top + plotH - (c.value / max) * plotH - 6} textAnchor="middle" className="fill-ink text-[11px] font-semibold tabular">
                  {c.value}
                </text>
              )}
              {i % labelEvery === 0 && (
                <text x={cx} y={HEIGHT - 6} textAnchor="middle" className="fill-muted text-[11px]">
                  {c.label}
                </text>
              )}
              <rect
                x={PAD.left + i * band}
                y={PAD.top}
                width={band}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${c.fullLabel}: ${unit(c.value)}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="outline-none"
              />
            </g>
          );
        })}
      </svg>
      {tip && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: tipX }}
          role="status"
        >
          <p className="text-sm font-semibold text-ink tabular">{unit(tip.value)}</p>
          <p className="text-muted">{tip.fullLabel}</p>
        </div>
      )}
    </div>
  );
}
