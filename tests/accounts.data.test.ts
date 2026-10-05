import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { addAccount, updateAccount, deleteAccount, subscribeAccounts, recordStatementPayment } from '../src/data/accounts';
import type { Account } from '../src/types/models';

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
    await recordStatementPayment(UID, id, 200, db);
    await recordStatementPayment(UID, id, 50.5, db);
    const after = await waitFor(() => latest.find((a) => a.id === id && a.statementPaid === 350.5));
    expect(after.balance).toBe(949.5);
    expect(after.statementAmount).toBe(800);
    unsub();
  });
});
