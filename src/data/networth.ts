import { collection, doc, getDocs, onSnapshot, orderBy, query, writeBatch, type Firestore } from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import { historyCollection, type HistoryMeta } from './history';
import { localDate } from '../lib/dates';
import { calculateNetWorth, isLiability } from '../lib/networth';
import { combineHistories, roundCents } from '../lib/history';
import type { Account, BalanceSnapshot } from '../types/models';

// Firestore caps a batch at 500 writes.
const BATCH_LIMIT = 500;

// Net worth is recorded on its own, so removing an account later doesn't rewrite the past.
export function netWorthCollection(uid: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'networth');
}

export function subscribeNetWorth(
  uid: string, cb: (snapshots: BalanceSnapshot[], meta: HistoryMeta) => void,
  database: Firestore = defaultDb, onError?: (error: Error) => void,
): () => void {
  const q = query(netWorthCollection(uid, database), orderBy('date'));
  // Metadata changes too, so callers hear when cached data is confirmed by the server.
  return onSnapshot(q, { includeMetadataChanges: true }, (snap) => cb(
    snap.docs.map((d) => d.data() as BalanceSnapshot),
    { fromCache: snap.metadata.fromCache, hasPendingWrites: snap.metadata.hasPendingWrites },
  ), onError);
}

export async function saveNetWorth(uid: string, snapshots: BalanceSnapshot[], database: Firestore = defaultDb): Promise<void> {
  const commits = [];
  for (let i = 0; i < snapshots.length; i += BATCH_LIMIT) {
    const batch = writeBatch(database);
    snapshots.slice(i, i + BATCH_LIMIT).forEach((s) => batch.set(doc(netWorthCollection(uid, database), s.date), s));
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}

// One-off start for net worth history: rebuild past days from the account histories,
// then record today's live total. Accounts with no history count at their current
// balance from the day it was set, the same starting point their own chart uses.
export async function backfillNetWorth(uid: string, accounts: Account[], today: string, database: Firestore = defaultDb): Promise<void> {
  const active = accounts.filter((a) => !a.isArchived);
  const histories = await Promise.all(active.map(async (a) => {
    const snap = await getDocs(query(historyCollection(uid, a.id, database), orderBy('date')));
    const snapshots = snap.docs.map((d) => d.data() as BalanceSnapshot);
    if (snapshots.length === 0) snapshots.push({ date: localDate(a.updatedAt), balance: a.balance });
    return { liability: isLiability(a.type), snapshots };
  }));
  await saveNetWorth(uid, [
    ...combineHistories(histories, today),
    { date: today, balance: roundCents(calculateNetWorth(accounts)) },
  ], database);
}
