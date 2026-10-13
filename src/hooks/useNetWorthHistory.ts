import { useEffect, useRef, useState } from 'react';
import { backfillNetWorth, saveNetWorth, subscribeNetWorth } from '../data/networth';
import { calculateNetWorth } from '../lib/networth';
import { roundCents } from '../lib/history';
import type { Account, BalanceSnapshot } from '../types/models';

// Listens to the stored net worth history and keeps today's total in it up to date.
// Writes wait until both the accounts and the history are confirmed by the server,
// so a device that was offline never records a stale total or restarts the history.
export function useNetWorthHistory(uid: string, accounts: Account[], accountsSynced: boolean, today: string): {
  snapshots: BalanceSnapshot[] | null; failed: boolean;
} {
  const [history, setHistory] = useState<{ snapshots: BalanceSnapshot[]; fromServer: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const backfilling = useRef(false);
  const lastTotal = useRef<number | null>(null);
  const total = roundCents(calculateNetWorth(accounts));

  useEffect(() => subscribeNetWorth(uid, (snapshots, meta) => {
    setFailed(false);
    setHistory({ snapshots, fromServer: !meta.fromCache });
  }, undefined, () => setFailed(true)), [uid]);

  useEffect(() => {
    if (!accountsSynced || !history?.fromServer) return;
    if (history.snapshots.length === 0) {
      if (backfilling.current) return;
      backfilling.current = true;
      backfillNetWorth(uid, accounts, today).catch(() => {}).finally(() => { backfilling.current = false; });
      return;
    }
    // Write when this device's total moves, on its first synced look, or when today has no
    // entry. A stored total changing on its own is another device's write: leave it alone,
    // even if our accounts haven't caught up yet.
    const stored = history.snapshots.find((s) => s.date === today)?.balance;
    const moved = lastTotal.current !== total;
    lastTotal.current = total;
    if (stored === total || (stored !== undefined && !moved)) return;
    saveNetWorth(uid, [{ date: today, balance: total }]).catch(() => { lastTotal.current = null; });
  }, [uid, accounts, accountsSynced, history, today, total]);

  return { snapshots: history?.snapshots ?? null, failed };
}
