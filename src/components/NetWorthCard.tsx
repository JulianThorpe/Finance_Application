import { useState } from 'react';
import type { Account, BalanceSnapshot } from '../types/models';
import { calculateNetWorth } from '../lib/networth';
import { roundCents, stepSeries, summarize, type Range } from '../lib/history';
import { useToday } from '../hooks/useToday';
import BalanceChart from './BalanceChart';
import HistorySummary from './HistorySummary';
import { describeSummary } from '../lib/format';

// `includesLongTerm` only changes the heading: the caller picks the matching accounts and history.
export default function NetWorthCard({ accounts, history, failed = false, today: todayOverride, includesLongTerm = false }: {
  accounts: Account[]; history: BalanceSnapshot[] | null; failed?: boolean; today?: string; includesLongTerm?: boolean;
}) {
  const liveToday = useToday();
  const today = todayOverride ?? liveToday;
  const [open, setOpen] = useState(true); // chart shows by default; the heading collapses it
  const [range, setRange] = useState<Range>('All');
  const total = calculateNetWorth(accounts);
  const currency = accounts[0]?.currency ?? 'AUD';
  // The live total is today's value; net worth rising is good, like any asset.
  const summary = history && summarize(history, range, today, false, roundCents(total));

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-white p-6 shadow">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="networth-history"
              className="flex items-center gap-1 self-start text-sm text-gray-500">
        {includesLongTerm ? 'Net worth (incl. long-term)' : 'Net worth'} <span aria-hidden="true" className="text-gray-400">{open ? '▾' : '▸'}</span>
      </button>
      <p className={`text-3xl font-bold ${total < 0 ? 'text-red-600' : 'text-gray-900'}`}>
        {currency} {total.toFixed(2)}
      </p>
      {failed && <p className="text-xs text-red-600">Couldn't load net worth history. Check your connection and try again.</p>}
      {summary && <HistorySummary summary={summary} range={range} onRange={setRange} currency={currency} />}
      <div id="networth-history" hidden={!open}>
        {open && history && summary && (
          <BalanceChart series={stepSeries(history, range, today, roundCents(total))} tone={summary.tone} currency={currency}
                        label={`Net worth ${describeSummary(summary, range, currency).headline}`} />
        )}
      </div>
    </div>
  );
}
