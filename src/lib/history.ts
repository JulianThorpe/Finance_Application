import type { BalanceSnapshot } from '../types/models';

export type Range = '1M' | '3M' | '1Y' | 'All';
export const RANGES: Range[] = ['1M', '3M', '1Y', 'All'];
export type Tone = 'good' | 'bad' | 'neutral';

export interface Summary {
  start: number;             // baseline balance
  end: number;               // latest balance
  delta: number;             // end − start (raw)
  pct: number | null;        // null when start is 0
  displayPct: number | null; // pct, negated for liabilities so paying down reads positive
  tone: Tone;
  since: string;             // date of first snapshot
  points: number;            // snapshot count
}

const MONTHS: Record<Exclude<Range, 'All'>, number> = { '1M': 1, '3M': 3, '1Y': 12 };
const pad = (n: number) => String(n).padStart(2, '0');

export function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

// Calendar-month subtraction, clamping to month end (31 Mar − 1M = 28/29 Feb).
export function rangeStart(range: Range, today: string): string | null {
  if (range === 'All') return null;
  const [y, m, d] = today.split('-').map(Number);
  const total = y * 12 + (m - 1) - MONTHS[range];
  const ty = Math.floor(total / 12);
  const tm = total % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${pad(tm + 1)}-${pad(Math.min(d, lastDay))}`;
}

// Snapshots must be sorted ascending by date.
export function baselineSnapshot(snapshots: BalanceSnapshot[], start: string | null): BalanceSnapshot | undefined {
  if (snapshots.length === 0) return undefined;
  if (start === null) return snapshots[0];
  let base: BalanceSnapshot | undefined;
  for (const s of snapshots) {
    if (s.date > start) break;
    base = s;
  }
  return base ?? snapshots[0];
}

export function summarize(snapshots: BalanceSnapshot[], range: Range, today: string, liability: boolean): Summary | null {
  const base = baselineSnapshot(snapshots, rangeStart(range, today));
  if (!base) return null;
  const end = snapshots[snapshots.length - 1].balance;
  const delta = roundCents(end - base.balance);
  const pct = base.balance === 0 ? null : (delta / base.balance) * 100;
  const displayPct = pct === null ? null : (liability ? -pct : pct) || 0; // `|| 0` drops -0
  const improved = liability ? delta < 0 : delta > 0;
  const tone: Tone = delta === 0 ? 'neutral' : improved ? 'good' : 'bad';
  return { start: base.balance, end, delta, pct, displayPct, tone, since: snapshots[0].date, points: snapshots.length };
}

// Points for a step-after line: baseline pinned at range start, each change, last value held to today.
export function stepSeries(snapshots: BalanceSnapshot[], range: Range, today: string): BalanceSnapshot[] {
  const start = rangeStart(range, today);
  const base = baselineSnapshot(snapshots, start);
  if (!base) return [];
  const points: BalanceSnapshot[] = [];
  if (start !== null && base.date <= start) points.push({ date: start, balance: base.balance });
  points.push(...snapshots.filter((s) => start === null || s.date > start));
  const last = points[points.length - 1];
  if (last.date < today) points.push({ date: today, balance: last.balance });
  return points;
}
