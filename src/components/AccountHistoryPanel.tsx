import { useEffect, useRef, useState } from 'react';
import type { Account, BalanceSnapshot } from '../types/models';
import { subscribeHistory, seedSnapshot } from '../data/history';
import { stepSeries, summarize, type Range } from '../lib/history';
import { isLiability } from '../lib/networth';
import { formatShortDate, localDate } from '../lib/dates';
import { useToday } from '../hooks/useToday';
import BalanceChart from './BalanceChart';
import HistorySummary from './HistorySummary';
import { describeSummary } from '../lib/format';

export default function AccountHistoryPanel({ uid, account, today: todayOverride }: {
  uid: string; account: Account; today?: string;
}) {
  const liveToday = useToday();
  const today = todayOverride ?? liveToday;
  const [snapshots, setSnapshots] = useState<BalanceSnapshot[] | null>(null);
  const [failed, setFailed] = useState(false);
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
    setFailed(false);
    setSnapshots(s);
    if (s.length === 0 && !meta.fromCache && !meta.hasPendingWrites && !seeded.current) {
      seeded.current = true;
      seedSnapshot(uid, account.id, seed.current.balance, seed.current.date < today ? seed.current.date : today).catch(() => { seeded.current = false; });
    }
  }, undefined, () => setFailed(true)), [uid, account.id, today]);

  if (failed) return <p className="text-xs text-red-600">Couldn't load history. Check your connection and try again.</p>;

  const summary = snapshots && summarize(snapshots, range, today, isLiability(account.type), account.balance);
  if (!snapshots || !summary) return <p className="text-xs text-gray-500">Loading…</p>;
  const series = stepSeries(snapshots, range, today, account.balance);
  const { headline } = describeSummary(summary, range, account.currency);

  return (
    <div className="flex flex-col gap-2 rounded bg-gray-50 p-3">
      <HistorySummary summary={summary} range={range} onRange={setRange} currency={account.currency} />
      <BalanceChart series={series} tone={summary.tone} currency={account.currency}
                    label={`${account.name} balance ${headline}`} />
      {summary.points < 2 && (
        <p className="text-xs text-gray-500">
          Tracking since {formatShortDate(summary.since)} — the chart fills in as your balance changes.
        </p>
      )}
    </div>
  );
}
