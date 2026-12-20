import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { compactEuro, niceScale, useWidth } from './useWidth';

export interface TrendPoint {
  key: string;
  label: string;
  fullLabel: string;
  value: number;
  secondary?: string;
}

const HEIGHT = 240;
const PAD = { top: 16, right: 12, bottom: 28, left: 48 };

/**
 * Single-series area + 2px line with a crosshair tooltip. Arrow keys move the readout for keyboard
 * users. Values are also reachable through the table view the page renders beside it.
 */
export function TrendChart({
  points,
  formatValue,
  ariaLabel,
}: {
  points: TrendPoint[];
  formatValue: (n: number) => string;
  ariaLabel: string;
}) {
  const { ref, width } = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const gradientId = useId();

  const plotW = Math.max(10, width - PAD.left - PAD.right);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const { max, step } = niceScale(Math.max(0, ...points.map((p) => p.value)));
  const n = points.length;
  const x = (i: number) => PAD.left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const area = n > 0 ? `${line}L${x(n - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z` : '';

  const ticks: number[] = [];
  for (let t = 0; t <= max + 1e-9; t += step) ticks.push(t);

  // Thin the x labels so they never collide (~64px apart), always keeping the last one.
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 64))));
  const showLabel = (i: number) => (n - 1 - i) % every === 0;

  function onMove(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left - PAD.left;
    const i = n <= 1 ? 0 : Math.round((px / plotW) * (n - 1));
    setActive(Math.min(n - 1, Math.max(0, i)));
  }

  function onKey(event: KeyboardEvent<SVGSVGElement>) {
    if (n === 0) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      setActive((cur) => Math.min(n - 1, Math.max(0, (cur ?? n - 1) + (cur == null ? 0 : delta))));
    }
  }

  const point = active != null ? points[active] : null;
  const tipLeft = active != null ? Math.min(Math.max(x(active), 80), width - 80) : 0;

  return (
    <div ref={ref} className="relative w-full min-w-0 select-none overflow-hidden">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={ariaLabel}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((cur) => cur ?? (n > 0 ? n - 1 : null))}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded-lg"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-brand)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-brand)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.left} x2={PAD.left + plotW} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeDasharray={t === 0 ? undefined : '2 4'} />
            <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted text-[11px] tabular">
              {compactEuro(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          showLabel(i) ? (
            <text key={p.key} x={x(i)} y={HEIGHT - 8} textAnchor={i === n - 1 && n > 1 ? 'end' : 'middle'} className="fill-muted text-[11px]">
              {p.label}
            </text>
          ) : null,
        )}
        {n > 0 && <path d={area} fill={`url(#${gradientId})`} />}
        {n > 0 && <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />}
        {active != null && point && (
          <g pointerEvents="none">
            <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--color-ink)" strokeOpacity={0.25} />
            <circle cx={x(active)} cy={y(point.value)} r={5} fill="var(--color-brand)" stroke="white" strokeWidth={2} />
          </g>
        )}
      </svg>
      {point && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg"
          style={{ left: tipLeft }}
          role="status"
        >
          <p className="text-sm font-semibold text-ink tabular">{formatValue(point.value)}</p>
          {point.secondary && <p className="text-muted">{point.secondary}</p>}
          <p className="text-muted">{point.fullLabel}</p>
        </div>
      )}
    </div>
  );
}
