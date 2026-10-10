import {
  collection, doc, getDocs, onSnapshot, query, orderBy, increment, writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import { historyCollection, snapshotRef } from './history';
import { localToday } from '../lib/dates';
import { roundCents } from '../lib/history';
import type { Account } from '../types/models';

export type AccountInput = Omit<Account, 'id' | 'updatedAt'>;

// Firestore caps a batch at 500 writes.
const BATCH_LIMIT = 500;

export function accountsCollection(uid: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'accounts');
}

function accountRef(uid: string, id: string, database: Firestore) {
  return doc(database, 'users', uid, 'accounts', id);
}

// Each balance change also writes that day's history snapshot in the same batch.
export async function addAccount(uid: string, input: AccountInput, database: Firestore = defaultDb, today = localToday()): Promise<string> {
  const ref = doc(accountsCollection(uid, database));
  const batch = writeBatch(database);
  batch.set(ref, { ...input, updatedAt: Date.now() });
  batch.set(snapshotRef(uid, ref.id, today, database), { date: today, balance: input.balance });
  await batch.commit();
  return ref.id;
}

export async function updateAccount(uid: string, id: string, patch: Partial<AccountInput>, database: Firestore = defaultDb, today = localToday()): Promise<void> {
  const batch = writeBatch(database);
  batch.update(accountRef(uid, id, database), { ...patch, updatedAt: Date.now() });
  if (patch.balance !== undefined) {
    batch.set(snapshotRef(uid, id, today, database), { date: today, balance: patch.balance });
  }
  await batch.commit();
}

// Atomic increments so offline/multi-device payments add up rather than overwrite.
// The snapshot uses the balance the caller sees, since the incremented result isn't known yet.
export async function recordStatementPayment(
  uid: string, id: string, amount: number, currentBalance: number,
  database: Firestore = defaultDb, today = localToday(),
): Promise<void> {
  const batch = writeBatch(database);
  batch.update(accountRef(uid, id, database), {
    statementPaid: increment(amount), balance: increment(-amount), updatedAt: Date.now(),
  });
  batch.set(snapshotRef(uid, id, today, database), { date: today, balance: roundCents(currentBalance - amount) });
  await batch.commit();
}

export async function deleteAccount(uid: string, id: string, database: Firestore = defaultDb): Promise<void> {
  // Firestore doesn't cascade deletes, so the account's history is removed too.
  // The account goes in the first batch and all batches are committed together:
  // commits only resolve on server ack, so awaiting each in turn would stall offline.
  const history = await getDocs(historyCollection(uid, id, database));
  const refs = [accountRef(uid, id, database), ...history.docs.map((d) => d.ref)];
  const commits = [];
  for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
    const batch = writeBatch(database);
    refs.slice(i, i + BATCH_LIMIT).forEach((r) => batch.delete(r));
    commits.push(batch.commit());
  }
  await Promise.all(commits);
}

export function subscribeAccounts(uid: string, cb: (accounts: Account[]) => void, database: Firestore = defaultDb): () => void {
  const q = query(accountsCollection(uid, database), orderBy('name'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) })));
  });
}
