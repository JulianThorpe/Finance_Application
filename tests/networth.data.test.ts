import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDocs, setDoc, type Firestore } from 'firebase/firestore';
import { backfillNetWorth, netWorthCollection, saveNetWorth, subscribeNetWorth } from '../src/data/networth';
import type { Account, BalanceSnapshot } from '../src/types/models';

const UID = 'user-1';
const TODAY = '2026-10-13';
let testEnv: RulesTestEnvironment;
let db: Firestore;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-finance',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
  db = testEnv.authenticatedContext(UID).firestore() as unknown as Firestore;
});
afterAll(async () => { await testEnv.cleanup(); });
beforeEach(async () => { await testEnv.clearFirestore(); });

const acct = (o: Partial<Account>): Account => ({
  id: 'a', name: 'a', type: 'savings', balance: 0, currency: 'AUD', isArchived: false,
  updatedAt: new Date(2026, 9, 12, 9).getTime(), ...o,
});
const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });

async function stored(): Promise<BalanceSnapshot[]> {
  const snap = await getDocs(netWorthCollection(UID, db));
  return snap.docs.map((d) => d.data() as BalanceSnapshot).sort((a, b) => a.date.localeCompare(b.date));
}

async function putHistory(accountId: string, snapshots: BalanceSnapshot[]) {
  for (const h of snapshots) await setDoc(doc(db, 'users', UID, 'accounts', accountId, 'history', h.date), h);
}

describe('net worth history data', () => {
  it('saveNetWorth writes one document per date, last write wins', async () => {
    await saveNetWorth(UID, [s('2026-10-12', 100), s(TODAY, 150)], db);
    await saveNetWorth(UID, [s(TODAY, 175)], db);
    expect(await stored()).toEqual([s('2026-10-12', 100), s(TODAY, 175)]);
  });

  it('subscribeNetWorth delivers snapshots sorted by date', async () => {
    await saveNetWorth(UID, [s(TODAY, 2), s('2026-10-10', 1)], db);
    const got = await new Promise<BalanceSnapshot[]>((resolve) => {
      const unsub = subscribeNetWorth(UID, (snaps, meta) => {
        if (!meta.fromCache) { unsub(); resolve(snaps); }
      }, db);
    });
    expect(got).toEqual([s('2026-10-10', 1), s(TODAY, 2)]);
  });

  it('backfillNetWorth fills past days from account histories and records today', async () => {
    await putHistory('sav', [s('2026-10-10', 1000), s('2026-10-12', 1200)]);
    await putHistory('card', [s('2026-10-11', 300)]);
    const accounts = [acct({ id: 'sav', balance: 1250 }), acct({ id: 'card', type: 'credit', balance: 300 })];
    await backfillNetWorth(UID, accounts, TODAY, db);
    expect(await stored()).toEqual([
      s('2026-10-10', 1000), s('2026-10-11', 700), s('2026-10-12', 900), s(TODAY, 950),
    ]);
  });

  it('backfillNetWorth counts an account with no history at its balance from when it was last updated', async () => {
    await putHistory('sav', [s('2026-10-10', 1000)]);
    const accounts = [acct({ id: 'sav', balance: 1000 }), acct({ id: 'cash', balance: 50 })]; // cash updated 12 Oct
    await backfillNetWorth(UID, accounts, TODAY, db);
    expect(await stored()).toEqual([s('2026-10-10', 1000), s('2026-10-12', 1050), s(TODAY, 1050)]);
  });

  it('backfillNetWorth leaves out archived accounts', async () => {
    await putHistory('old', [s('2026-10-10', 500)]);
    await backfillNetWorth(UID, [acct({ id: 'old', balance: 500, isArchived: true })], TODAY, db);
    expect(await stored()).toEqual([s(TODAY, 0)]);
  });
});
