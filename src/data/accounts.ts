import {
  collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, increment,
  type Firestore,
} from 'firebase/firestore';
import { db as defaultDb } from '../firebase/config';
import type { Account } from '../types/models';

export type AccountInput = Omit<Account, 'id' | 'updatedAt'>;

export function accountsCollection(uid: string, database: Firestore = defaultDb) {
  return collection(database, 'users', uid, 'accounts');
}

export async function addAccount(uid: string, input: AccountInput, database: Firestore = defaultDb): Promise<string> {
  const ref = await addDoc(accountsCollection(uid, database), { ...input, updatedAt: Date.now() });
  return ref.id;
}

export async function updateAccount(uid: string, id: string, patch: Partial<AccountInput>, database: Firestore = defaultDb): Promise<void> {
  await updateDoc(doc(database, 'users', uid, 'accounts', id), { ...patch, updatedAt: Date.now() });
}

// Atomic increments so offline/multi-device payments add up rather than overwrite.
export async function recordStatementPayment(uid: string, id: string, amount: number, database: Firestore = defaultDb): Promise<void> {
  await updateDoc(doc(database, 'users', uid, 'accounts', id), {
    statementPaid: increment(amount), balance: increment(-amount), updatedAt: Date.now(),
  });
}

export async function deleteAccount(uid: string, id: string, database: Firestore = defaultDb): Promise<void> {
  await deleteDoc(doc(database, 'users', uid, 'accounts', id));
}

export function subscribeAccounts(uid: string, cb: (accounts: Account[]) => void, database: Firestore = defaultDb): () => void {
  const q = query(accountsCollection(uid, database), orderBy('name'));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) })));
  });
}
