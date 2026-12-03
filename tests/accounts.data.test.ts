import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { accountsCollection, addAccount, updateAccount, deleteAccount, subscribeAccounts, recordStatementPayment } from '../src/data/accounts';
import { getDocs, doc, setDoc, writeBatch, disableNetwork, enableNetwork } from 'firebase/firestore';
import { subscribeHistory } from '../src/data/history';
import { historyCollection } from '../src/data/history';
import type { Account, BalanceSnapshot } from '../src/types/models';

const UID = 'user-1';
let testEnv: RulesTestEnvironment;
let db: Firestore;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-finance',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  // An authenticated context whose uid matches the data path, so the security
  // rules permit the CRUD operations we're exercising here.
  db = testEnv.authenticatedContext(UID).firestore() as unknown as Firestore;
});
afterAll(async () => { await testEnv.cleanup(); });
beforeEach(async () => { await testEnv.clearFirestore(); });

function waitFor<T>(fn: () => T | undefined, tries = 40): Promise<T> {
  return new Promise((resolve, reject) => {
    const tick = (n: number) => {
      const v = fn();
      if (v !== undefined) return resolve(v);
      if (n === 0) return reject(new Error('timeout'));
      setTimeout(() => tick(n - 1), 50);
    };
    tick(tries);
  });
}

describe('accounts data layer', () => {
  it('adds an account and streams it back', async () => {
    const id = await addAccount(UID, {
      name: 'Checking', type: 'checking', balance: 100, currency: 'USD', isArchived: false,
    }, db);
    let latest: Account[] = [];
    const unsub = subscribeAccounts(UID, (a) => { latest = a; }, db);
    const found = await waitFor(() => latest.find((a) => a.id === id));
    expect(found.name).toBe('Checking');
    expect(found.balance).toBe(100);
    unsub();
  });

  it('subscribeAccounts reports whether the list came from the server', async () => {
    await addAccount(UID, { name: 'Cash', type: 'cash', balance: 1, currency: 'AUD', isArchived: false }, db);
    let fromServer = false;
    const unsub = subscribeAccounts(UID, (_a, meta) => { if (!meta.fromCache) fromServer = true; }, db);
    await waitFor(() => (fromServer ? true : undefined));
    unsub();
  });

  it('updates and deletes an account', async () => {
    const id = await addAccount(UID, {
      name: 'Savings', type: 'savings', balance: 5, currency: 'USD', isArchived: false,
    }, db);
    let latest: Account[] = [];
    const unsub = subscribeAccounts(UID, (a) => { latest = a; }, db);
    await waitFor(() => latest.find((a) => a.id === id));
    await updateAccount(UID, id, { balance: 50 }, db);
    const afterUpdate = await waitFor(() => latest.find((a) => a.id === id && a.balance === 50));
    expect(afterUpdate.balance).toBe(50);
    await deleteAccount(UID, id, db);
    await waitFor(() => (latest.find((a) => a.id === id) ? undefined : true));
    unsub();
  });

  it('records a statement payment: adds to paid total and lowers the balance', async () => {
    const id = await addAccount(UID, {
      name: 'Visa', type: 'credit', balance: 1200, currency: 'AUD', isArchived: false,
      statementAmount: 800, statementPaid: 100, statementDueDate: '2026-10-12',
    }, db);
    let latest: Account[] = [];
    const unsub = subscribeAccounts(UID, (a) => { latest = a; }, db);
    await waitFor(() => latest.find((a) => a.id === id));
    await recordStatementPayment(UID, id, 200, { balance: 1200, updatedAt: Date.now() }, db);
    await recordStatementPayment(UID, id, 50.5, { balance: 1000, updatedAt: Date.now() }, db);
    const after = await waitFor(() => latest.find((a) => a.id === id && a.statementPaid === 350.5));
    expect(after.balance).toBe(949.5);
    expect(after.statementAmount).toBe(800);
    unsub();
  });

  it('paying 0.10 then 0.20 reads back as exactly 0.30 paid and 0.30 off the balance', async () => {
    const id = await addAccount(UID, {
      name: 'Visa', type: 'credit', balance: 1000, currency: 'AUD', isArchived: false,
      statementAmount: 800, statementPaid: 0, statementDueDate: '2026-10-12',
    }, db);
    let latest: Account[] = [];
    const unsub = subscribeAccounts(UID, (a) => { latest = a; }, db);
    await waitFor(() => latest.find((a) => a.id === id));
    await recordStatementPayment(UID, id, 0.1, { balance: 1000, updatedAt: Date.now() }, db);
    await recordStatementPayment(UID, id, 0.2, { balance: 999.9, updatedAt: Date.now() }, db);
    const after = await waitFor(() => latest.find((a) => a.id === id && a.balance < 999.85));
    expect(after.statementPaid).toBe(0.3);
    expect(after.balance).toBe(999.7);
    unsub();
  });

  it('a payment amount with sub-cent noise is rounded before it is added', async () => {
    const id = await addAccount(UID, {
      name: 'Visa', type: 'credit', balance: 100, currency: 'AUD', isArchived: false,
      statementAmount: 50, statementPaid: 0, statementDueDate: '2026-10-12',
    }, db);
    await recordStatementPayment(UID, id, 10.004, { balance: 100, updatedAt: Date.now() }, db);
    const raw = (await getDocs(accountsCollection(UID, db))).docs[0].data();
    expect(raw.statementPaid).toBe(10);
    expect(raw.balance).toBe(90);
  });
});

async function history(id: string): Promise<BalanceSnapshot[]> {
  const snap = await getDocs(historyCollection(UID, id, db));
  return snap.docs.map((d) => d.data() as BalanceSnapshot).sort((a, b) => a.date.localeCompare(b.date));
}

const base = { name: 'Savings', type: 'savings' as const, balance: 100, currency: 'AUD', isArchived: false };

describe('balance history', () => {
  it("adding an account records today's snapshot", async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    expect(await history(id)).toEqual([{ date: '2026-10-01', balance: 100 }]);
  });

  it("a balance edit writes/overwrites today's snapshot", async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    await updateAccount(UID, id, { balance: 150 }, db, '2026-10-02');
    await updateAccount(UID, id, { balance: 175 }, db, '2026-10-02');
    expect(await history(id)).toEqual([
      { date: '2026-10-01', balance: 100 }, { date: '2026-10-02', balance: 175 },
    ]);
  });

  it('a non-balance edit writes no snapshot', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    await updateAccount(UID, id, { name: 'Renamed' }, db, '2026-10-02');
    expect(await history(id)).toHaveLength(1);
  });

  it('a payment snapshot is current balance minus payment, rounded to cents', async () => {
    const id = await addAccount(UID, { ...base, type: 'credit', balance: 1000.3 }, db, '2026-10-01');
    await recordStatementPayment(UID, id, 0.1, { balance: 1000.3, updatedAt: Date.now() }, db, '2026-10-03');
    expect((await history(id))[1]).toEqual({ date: '2026-10-03', balance: 1000.2 });
  });

  it('deleting an account removes all history, even past one batch', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    for (let chunk = 0; chunk < 2; chunk++) {
      const batch = writeBatch(db);
      for (let i = 0; i < 300; i++) {
        const date = `20${10 + chunk}-01-${String(i).padStart(3, '0')}`; // unique ids
        batch.set(doc(historyCollection(UID, id, db), date), { date, balance: i });
      }
      await batch.commit();
    }
    expect((await history(id)).length).toBe(601);
    await deleteAccount(UID, id, db);
    expect(await history(id)).toEqual([]);
  }, 30_000); // 600+ emulator writes can exceed the 5s default

  it('deleting offline removes the account from the local view immediately', async () => {
    const id = await addAccount(UID, base, db, '2026-10-01');
    let latest: Account[] = [];
    const unsubA = subscribeAccounts(UID, (a) => { latest = a; }, db);
    let hist: BalanceSnapshot[] = [];
    const unsubH = subscribeHistory(UID, id, (s) => { hist = s; }, db);
    await waitFor(() => latest.find((a) => a.id === id));
    await waitFor(() => (hist.length === 1 ? true : undefined));
    await disableNetwork(db);
    const pending = deleteAccount(UID, id, db);
    await waitFor(() => (latest.find((a) => a.id === id) ? undefined : true));
    await enableNetwork(db);
    await pending;
    unsubA(); unsubH();
  });

  // Accounts that predate history (or were never opened) must not lose the balance they had before an edit.
  const NINTH = new Date(2026, 9, 9, 12).getTime(); // local noon, 9 Oct
  async function legacyAccount(balance: number, type: Account['type'] = 'savings') {
    const ref = doc(accountsCollection(UID, db));
    await setDoc(ref, { ...base, type, balance, updatedAt: NINTH });
    return ref.id;
  }

  it('a balance edit records the previous balance on the day it was last set', async () => {
    const id = await legacyAccount(100);
    await updateAccount(UID, id, { balance: 150 }, db, '2026-10-11', { balance: 100, updatedAt: NINTH });
    expect(await history(id)).toEqual([
      { date: '2026-10-09', balance: 100 }, { date: '2026-10-11', balance: 150 },
    ]);
  });

  it('a same-day edit does not write a separate previous snapshot', async () => {
    const id = await legacyAccount(100);
    await updateAccount(UID, id, { balance: 150 }, db, '2026-10-09', { balance: 100, updatedAt: NINTH });
    expect(await history(id)).toEqual([{ date: '2026-10-09', balance: 150 }]);
  });

  it('a payment records the previous balance on the day it was last set', async () => {
    const id = await legacyAccount(1000, 'credit');
    await recordStatementPayment(UID, id, 50, { balance: 1000, updatedAt: NINTH }, db, '2026-10-11');
    expect(await history(id)).toEqual([
      { date: '2026-10-09', balance: 1000 }, { date: '2026-10-11', balance: 950 },
    ]);
  });
});
