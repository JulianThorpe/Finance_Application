import type { BalanceSnapshot } from '../types/models';

export type Range = '1W' | '1M' | '3M' | '1Y' | 'All';
export const RANGES: Range[] = ['1W', '1M', '3M', '1Y', 'All'];
export type Tone = 'good' | 'bad' | 'neutral';

export interface Summary {
  start: number;             // baseline balance
  end: number;               // latest balance
  delta: number;             // end − start (raw)
  pct: number | null;        // change relative to |start|; null when start is 0
  displayPct: number | null; // pct, negated for liabilities so paying down reads positive
  tone: Tone;
  since: string;             // date of first snapshot
  points: number;            // snapshot count
  available: Range[];        // ranges the history reaches back to; longer ones would just repeat All
}

const MONTHS: Record<Exclude<Range, 'All' | '1W'>, number> = { '1M': 1, '3M': 3, '1Y': 12 };
const pad = (n: number) => String(n).padStart(2, '0');

export function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

// Calendar-month subtraction, clamping to month end (31 Mar − 1M = 28/29 Feb).
export function rangeStart(range: Range, today: string): string | null {
  if (range === 'All') return null;
  const [y, m, d] = today.split('-').map(Number);
  if (range === '1W') return new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10);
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

// Snapshots dated after today (another device's clock or time zone) are ignored, and the
// live balance, when given, is today's value so the headline matches the account row.
function upToToday(snapshots: BalanceSnapshot[], today: string, current?: number): BalanceSnapshot[] {
  const hist = snapshots.filter((s) => s.date <= today);
  if (current === undefined) return hist;
  if (hist.length > 0 && hist[hist.length - 1].date === today) hist.pop();
  return [...hist, { date: today, balance: current }];
}

export function summarize(snapshots: BalanceSnapshot[], range: Range, today: string, liability: boolean, current?: number): Summary | null {
  const recorded = snapshots.filter((s) => s.date <= today);
  if (recorded.length === 0) return null;
  const hist = upToToday(snapshots, today, current);
  const base = baselineSnapshot(hist, rangeStart(range, today))!;
  const end = hist[hist.length - 1].balance;
  const delta = roundCents(end - base.balance);
  // Divide by the magnitude so a negative balance moving toward zero still reads as an increase.
  const pct = base.balance === 0 ? null : (delta / Math.abs(base.balance)) * 100;
  const displayPct = pct === null ? null : (liability ? -pct : pct) || 0; // `|| 0` drops -0
  const improved = liability ? delta < 0 : delta > 0;
  const tone: Tone = delta === 0 ? 'neutral' : improved ? 'good' : 'bad';
  const since = hist[0].date;
  const available = RANGES.filter((r) => r === 'All' || since <= rangeStart(r, today)!);
  return { start: base.balance, end, delta, pct, displayPct, tone, since, points: recorded.length, available };
}

// Points for a step-after line: baseline pinned at range start, each change, last value held to today.
export function stepSeries(snapshots: BalanceSnapshot[], range: Range, today: string, current?: number): BalanceSnapshot[] {
  if (!snapshots.some((s) => s.date <= today)) return [];
  const hist = upToToday(snapshots, today, current);
  const start = rangeStart(range, today);
  const base = baselineSnapshot(hist, start)!;
  const points: BalanceSnapshot[] = [];
  if (start !== null && base.date <= start) points.push({ date: start, balance: base.balance });
  points.push(...hist.filter((s) => start === null || s.date > start));
  const last = points[points.length - 1];
  if (last.date < today) points.push({ date: today, balance: last.balance });
  return points;
}

export interface AccountHistory { liability: boolean; snapshots: BalanceSnapshot[] }

// Signed sum of the accounts as of `date`; an account counts as 0 until its first snapshot.
function contributionAt(accounts: AccountHistory[], date: string): number {
  return accounts.reduce((sum, a) => {
    const value = baselineSnapshot(a.snapshots.filter((s) => s.date <= date), date)?.balance ?? 0;
    return sum + (a.liability ? -value : value);
  }, 0);
}

// Net worth on each date any account changed, before `before`. Snapshots must be sorted
// ascending by date; an account counts as 0 until its first snapshot.
export function combineHistories(accounts: AccountHistory[], before: string): BalanceSnapshot[] {
  const dates = [...new Set(accounts.flatMap((a) => a.snapshots.map((s) => s.date)))]
    .filter((d) => d < before)
    .sort();
  return dates.map((date) => ({ date, balance: roundCents(contributionAt(accounts, date)) }));
}

// A net worth history with some accounts taken out: the total as of each date, less those
// accounts as of the same date. Starts where the total does; snapshots must be sorted.
export function subtractHistories(total: BalanceSnapshot[], accounts: AccountHistory[]): BalanceSnapshot[] {
  if (total.length === 0 || accounts.length === 0) return total;
  const start = total[0].date;
  const dates = [...new Set([...total, ...accounts.flatMap((a) => a.snapshots)].map((s) => s.date))]
    .filter((d) => d >= start)
    .sort();
  return dates.map((date) => ({
    date,
    balance: roundCents(contributionAt([{ liability: false, snapshots: total }], date) - contributionAt(accounts, date)),
  }));
}
