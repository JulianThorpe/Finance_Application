import { useEffect, useRef, useState } from 'react';
import type { Account, BalanceSnapshot } from '../types/models';
import { subscribeHistory, seedSnapshot } from '../data/history';
import { RANGES, stepSeries, summarize, type Range, type Tone } from '../lib/history';
import { isLiability } from '../lib/networth';
import { formatShortDate, localDate, localToday } from '../lib/dates';
import BalanceChart from './BalanceChart';

const TONE_TEXT: Record<Tone, string> = { good: 'text-green-700', bad: 'text-red-600', neutral: 'text-gray-500' };

function formatPct(p: number): string {
  const v = Math.abs(p) < 0.05 ? 0 : p; // avoid "+0.0%" / "-0.0%"
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

function formatDelta(d: number, currency: string): string {
  const sign = d > 0 ? '+' : d < 0 ? '-' : '';
  return `${sign}${currency} ${Math.abs(d).toFixed(2)}`;
}

export default function AccountHistoryPanel({ uid, account, today = localToday() }: {
  uid: string; account: Account; today?: string;
}) {
  const [snapshots, setSnapshots] = useState<BalanceSnapshot[] | null>(null);
  const [range, setRange] = useState<Range>('All');
  // Seed with the current balance on the day it was set, so the chart starts where it really began.
  const seed = useRef({ balance: account.balance, date: localDate(account.updatedAt) });
  const seeded = useRef(false);

  useEffect(() => {
    seed.current = { balance: account.balance, date: localDate(account.updatedAt) };
  }, [account.balance, account.updatedAt]);

  // Accounts with no history yet get their current balance as the starting point.
  // Only trust an empty result confirmed by the server with nothing pending locally:
  // an offline cache may just not hold the history, and a pending delete empties it on purpose.
  useEffect(() => subscribeHistory(uid, account.id, (s, meta) => {
    setSnapshots(s);
    if (s.length === 0 && !meta.fromCache && !meta.hasPendingWrites && !seeded.current) {
      seeded.current = true;
      seedSnapshot(uid, account.id, seed.current.balance, seed.current.date < today ? seed.current.date : today).catch(() => { seeded.current = false; });
    }
  }), [uid, account.id, today]);

  if (!snapshots || snapshots.length === 0) return <p className="text-xs text-gray-500">Loading…</p>;

  const summary = summarize(snapshots, range, today, isLiability(account.type))!;
  const series = stepSeries(snapshots, range, today);
  const period = range === 'All' ? `since ${formatShortDate(summary.since)}` : `over ${range}`;
  const tone = TONE_TEXT[summary.tone];
  const pctText = summary.displayPct === null ? null : formatPct(summary.displayPct);
  const deltaText = formatDelta(summary.delta, account.currency);

  return (
    <div className="flex flex-col gap-2 rounded bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">
          {pctText && <span className={`font-semibold ${tone}`}>{pctText}</span>}
          {pctText && ' · '}
          <span className={pctText ? 'text-gray-600' : `font-semibold ${tone}`}>{deltaText} {period}</span>
        </p>
        <div className="flex gap-1" role="group" aria-label="Chart range">
          {RANGES.map((r) => (
            <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}
                    className={`rounded px-2 py-0.5 text-xs ${range === r ? 'bg-blue-600 text-white' : 'border text-gray-700'}`}>
              {r}
            </button>
          ))}
        </div>
      </div>
      <BalanceChart series={series} tone={summary.tone} currency={account.currency}
                    label={`${account.name} balance ${pctText ?? deltaText} ${period}`} />
      {summary.points < 2 && (
        <p className="text-xs text-gray-500">
          Tracking since {formatShortDate(summary.since)} — the chart fills in as your balance changes.
        </p>
      )}
    </div>
  );
}
