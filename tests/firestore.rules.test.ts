import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-finance',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(async () => { await testEnv.cleanup(); });
beforeEach(async () => { await testEnv.clearFirestore(); });

describe('firestore rules', () => {
  it('denies unauthenticated reads', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'users/alice/accounts/a1')));
  });

  it('allows a user to write their own account', async () => {
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'users/alice/accounts/a1'), { name: 'Checking' }));
  });

  it('denies reading another user\'s data', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/bob/accounts/b1'), { name: 'Secret' });
    });
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(db, 'users/bob/accounts/b1')));
  });

  it('denies writing another user\'s data', async () => {
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(db, 'users/bob/accounts/b1'), { name: 'Hijack' }));
  });

  it("denies reading or writing another user's balance history", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/bob/accounts/b1/history/2026-10-01'), { date: '2026-10-01', balance: 1 });
    });
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(db, 'users/bob/accounts/b1/history/2026-10-01')));
    await assertFails(setDoc(doc(db, 'users/bob/accounts/b1/history/2026-10-02'), { date: '2026-10-02', balance: 2 }));
  });

  it('allows a user to write their own balance history', async () => {
    const db = testEnv.authenticatedContext('alice').firestore();
    await assertSucceeds(setDoc(doc(db, 'users/alice/accounts/a1/history/2026-10-01'), { date: '2026-10-01', balance: 1 }));
  });

  it("allows only the owner to read or write net worth history", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'users/bob/networth/2026-10-01'), { date: '2026-10-01', balance: 1 });
    });
    const alice = testEnv.authenticatedContext('alice').firestore();
    await assertFails(getDoc(doc(alice, 'users/bob/networth/2026-10-01')));
    await assertFails(setDoc(doc(alice, 'users/bob/networth/2026-10-02'), { date: '2026-10-02', balance: 2 }));
    await assertSucceeds(setDoc(doc(alice, 'users/alice/networth/2026-10-01'), { date: '2026-10-01', balance: 1 }));
  });
});
