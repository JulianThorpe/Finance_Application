import { useEffect, useState } from 'react';
import { subscribeHistory } from '../data/history';
import { isLiability } from '../lib/networth';
import { localDate } from '../lib/dates';
import type { AccountHistory } from '../lib/history';
import type { Account, BalanceSnapshot } from '../types/models';

// Listens to each long-term account's balance history, so they can be taken out of the
// net worth history. Null until every account has reported, so a partial result never shows.
export function useLongTermHistories(uid: string, accounts: Account[]): {
  histories: AccountHistory[] | null; failed: boolean;
} {
  const [byId, setById] = useState<Record<string, BalanceSnapshot[]>>({});
  const [failed, setFailed] = useState(false);
  const ids = accounts.map((a) => a.id).join(',');

  useEffect(() => {
    if (!ids) return;
    const unsubs = ids.split(',').map((id) => subscribeHistory(uid, id, (snapshots) => {
      setFailed(false);
      setById((prev) => ({ ...prev, [id]: snapshots }));
    }, undefined, () => setFailed(true)));
    return () => unsubs.forEach((u) => u());
  }, [uid, ids]);

  if (accounts.some((a) => !byId[a.id])) return { histories: null, failed };
  // An account with no history yet counts at its current balance from the day it was set,
  // the same starting point its own chart and the net worth backfill use.
  return {
    histories: accounts.map((a) => ({
      liability: isLiability(a.type),
      snapshots: byId[a.id].length > 0 ? byId[a.id] : [{ date: localDate(a.updatedAt), balance: a.balance }],
    })),
    failed,
  };
}
