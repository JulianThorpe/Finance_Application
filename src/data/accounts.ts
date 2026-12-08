import {
  collection, doc, getDocs, onSnapshot, query, orderBy, increment, writeBatch,
  type Firestore, type WriteBatch,
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import { historyCollection, snapshotRef, type HistoryMeta } from './history';
import { localDate, localToday } from '../lib/dates';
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

// The balance an account held before a change, and when it was last written.
export type PriorBalance = Pick<Account, 'balance' | 'updatedAt'>;

// Accounts that predate history, or whose chart was never opened, have no snapshot of the
// balance they held before this change. That balance was in effect at the end of the day it
// was last written, so record it there; same-day changes simply overwrite today's snapshot.
function setPriorSnapshot(batch: WriteBatch, uid: string, id: string, prior: PriorBalance, today: string, database: Firestore) {
  const date = localDate(prior.updatedAt);
  if (date < today) batch.set(snapshotRef(uid, id, date, database), { date, balance: prior.balance });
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

export async function updateAccount(
  uid: string, id: string, patch: Partial<AccountInput>,
  database: Firestore = defaultDb, today = localToday(), prior?: PriorBalance,
): Promise<void> {
  const batch = writeBatch(database);
  batch.update(accountRef(uid, id, database), { ...patch, updatedAt: Date.now() });
  if (patch.balance !== undefined) {
    if (prior) setPriorSnapshot(batch, uid, id, prior, today, database);
    batch.set(snapshotRef(uid, id, today, database), { date: today, balance: patch.balance });
  }
  await batch.commit();
}

// Atomic increments so offline/multi-device payments add up rather than overwrite.
// The snapshot uses the balance the caller sees, since the incremented result isn't known yet.
// Firestore adds decimals in floating point, so 0.10 + 0.20 is stored as 0.30000000000000004;
// the amount is rounded to cents here and stored totals are rounded back on read.
export async function recordStatementPayment(
  uid: string, id: string, amount: number, current: PriorBalance,
  database: Firestore = defaultDb, today = localToday(),
): Promise<void> {
  const cents = roundCents(amount);
  const batch = writeBatch(database);
  batch.update(accountRef(uid, id, database), {
    statementPaid: increment(cents), balance: increment(-cents), updatedAt: Date.now(),
  });
  setPriorSnapshot(batch, uid, id, current, today, database);
  batch.set(snapshotRef(uid, id, today, database), { date: today, balance: roundCents(current.balance - cents) });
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

// Increments can leave float noise in stored totals (see recordStatementPayment), so money
// fields are rounded to whole cents on the way in. Missing and null fields are left as they are.
export function normalizeAccount(id: string, data: Omit<Account, 'id'>): Account {
  const cents = (n: number | null | undefined) => (typeof n === 'number' ? roundCents(n) : n);
  return {
    ...data, id, balance: roundCents(data.balance),
    statementAmount: cents(data.statementAmount), statementPaid: cents(data.statementPaid),
  };
}

export function subscribeAccounts(
  uid: string, cb: (accounts: Account[], meta: HistoryMeta) => void, database: Firestore = defaultDb,
): () => void {
  const q = query(accountsCollection(uid, database), orderBy('name'));
  // Metadata changes too, so callers hear when cached data is confirmed by the server.
  return onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
    cb(
      snap.docs.map((d) => normalizeAccount(d.id, d.data() as Omit<Account, 'id'>)),
      { fromCache: snap.metadata.fromCache, hasPendingWrites: snap.metadata.hasPendingWrites },
    );
  });
}
