import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { BalanceSnapshot } from '../types/models';
import type { Tone } from '../lib/history';
import { formatShortDate } from '../lib/dates';

const W = 300;
const H = 120;
const PAD = 8;

const TONE_CLASSES: Record<Tone, { stroke: string; fill: string }> = {
  good: { stroke: 'stroke-green-600', fill: 'fill-green-600' },
  bad: { stroke: 'stroke-red-600', fill: 'fill-red-600' },
  neutral: { stroke: 'stroke-gray-500', fill: 'fill-gray-500' },
};

const time = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export default function BalanceChart({ series, tone, currency, label }: {
  series: BalanceSnapshot[]; tone: Tone; currency: string; label: string;
}) {
  const [active, setActive] = useState<number | null>(null);
  if (series.length === 0) return null;

  const t0 = time(series[0].date);
  const span = time(series[series.length - 1].date) - t0;
  // A single day of history spans the full width as a flat line.
  const xs = series.map((p) => (span === 0 ? 0 : ((time(p.date) - t0) / span) * W));
  const balances = series.map((p) => p.balance);
  const min = Math.min(...balances);
  const max = Math.max(...balances);
  const y = (b: number) => (max === min ? H / 2 : H - PAD - ((b - min) / (max - min)) * (H - 2 * PAD));

  let line = `M ${xs[0]} ${y(balances[0])}`;
  for (let i = 1; i < series.length; i++) line += ` H ${xs[i]} V ${y(balances[i])}`;
  if (span === 0) line += ` H ${W}`;
  const area = `${line} V ${H} H ${xs[0]} Z`;

  function onMove(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let i = 0;
    while (i + 1 < xs.length && xs[i + 1] <= x) i++; // step-after: value holds until next change
    setActive(i);
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const last = series.length - 1;
    if (e.key === 'ArrowRight') setActive((i) => (i === null ? 0 : Math.min(i + 1, last)));
    else if (e.key === 'ArrowLeft') setActive((i) => (i === null ? last : Math.max(i - 1, 0)));
    else if (e.key === 'Escape') setActive(null);
    else return;
    e.preventDefault();
  }

  const c = TONE_CLASSES[tone];
  const money = (b: number) => `${currency} ${b.toFixed(2)}`;
  const activeX = active === null ? 0 : (xs[active] / W) * 100;

  return (
    <div className="text-xs text-gray-500">
      <p>{money(max)}</p>
      <div data-testid="chart-area" tabIndex={0} aria-label={`${label}. Use left and right arrow keys to read values.`}
           className="relative h-28 w-full touch-pan-y rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
           onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setActive(null)}
           onKeyDown={onKey} onBlur={() => setActive(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={label}>
          <path d={area} className={c.fill} fillOpacity={0.1} stroke="none" />
          <path d={line} className={c.stroke} fill="none" strokeWidth={2} vectorEffect="non-scaling-stroke" />
        </svg>
        {active !== null && (
          <>
            <span className="pointer-events-none absolute inset-y-0 w-px bg-gray-400" style={{ left: `${activeX}%` }} />
            <span aria-hidden="true"
                  className="pointer-events-none absolute top-0 whitespace-nowrap rounded bg-gray-900 px-2 py-1 text-white"
                  style={activeX > 50 ? { right: `${100 - activeX}%` } : { left: `${activeX}%` }}>
              {formatShortDate(series[active].date)} · {money(series[active].balance)}
            </span>
          </>
        )}
        {/* Persistent live region: announces only when the selected point changes. */}
        <span role="status" className="sr-only">
          {active !== null && `${formatShortDate(series[active].date)} · ${money(series[active].balance)}`}
        </span>
      </div>
      {max !== min && <p>{money(min)}</p>}
      <div className="mt-1 flex justify-between">
        <span>{formatShortDate(series[0].date)}</span>
        {series.length > 1 && <span>{formatShortDate(series[series.length - 1].date)}</span>}
      </div>
    </div>
  );
}
