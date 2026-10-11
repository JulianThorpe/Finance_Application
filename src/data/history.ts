import { collection, doc, onSnapshot, orderBy, query, setDoc, type Firestore } from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import { localToday } from '../lib/dates';
import type { BalanceSnapshot } from '../types/models';

export function historyCollection(uid: string, accountId: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'accounts', accountId, 'history');
}

export function snapshotRef(uid: string, accountId: string, date: string, database: Firestore = defaultDb) {
  return doc(historyCollection(uid, accountId, database), date);
}

export interface HistoryMeta { fromCache: boolean; hasPendingWrites: boolean }

export function subscribeHistory(
  uid: string, accountId: string, cb: (snapshots: BalanceSnapshot[], meta: HistoryMeta) => void,
  database: Firestore = defaultDb, onError?: (error: Error) => void,
): () => void {
  const q = query(historyCollection(uid, accountId, database), orderBy('date'));
  return onSnapshot(q, (snap) => cb(
    snap.docs.map((d) => d.data() as BalanceSnapshot),
    { fromCache: snap.metadata.fromCache, hasPendingWrites: snap.metadata.hasPendingWrites },
  ), onError);
}

// Starting point for accounts created before history existed.
export async function seedSnapshot(uid: string, accountId: string, balance: number, today = localToday(), database: Firestore = defaultDb): Promise<void> {
  await setDoc(snapshotRef(uid, accountId, today, database), { date: today, balance });
}
