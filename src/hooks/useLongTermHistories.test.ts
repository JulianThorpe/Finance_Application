import { act, renderHook } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { useLongTermHistories } from './useLongTermHistories';
import { subscribeHistory } from '../data/history';
import { localDate } from '../lib/dates';
import type { Account, BalanceSnapshot } from '../types/models';

vi.mock('../data/history', () => ({ subscribeHistory: vi.fn() }));

const META = { fromCache: false, hasPendingWrites: false };
const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });
const acct = (o: Partial<Account>): Account =>
  ({ id: 'a', name: 'a', type: 'investment', balance: 0, currency: 'AUD', isArchived: false, updatedAt: 0, isLongTerm: true, ...o });

let emit: Record<string, (snaps: BalanceSnapshot[]) => void>;
let fail: Record<string, (e: Error) => void>;
let unsubs: Record<string, Mock>;
beforeEach(() => {
  vi.clearAllMocks();
  emit = {}; fail = {}; unsubs = {};
  (subscribeHistory as Mock).mockImplementation((_u, id, cb, _db, onError) => {
    emit[id] = (snaps) => cb(snaps, META);
    fail[id] = onError;
    unsubs[id] = vi.fn();
    return unsubs[id];
  });
});

const setup = (accounts: Account[]) =>
  renderHook((p: { accounts: Account[] }) => useLongTermHistories('u', p.accounts), { initialProps: { accounts } });

test('empty list returns [] immediately', () => {
  expect(setup([]).result.current.histories).toEqual([]);
});

test('null until every account has reported', () => {
  const { result } = setup([acct({ id: 'super' }), acct({ id: 'hecs', type: 'loan' })]);
  act(() => emit.super([s('2026-10-01', 500)]));
  expect(result.current.histories).toBeNull();
  act(() => emit.hecs([s('2026-10-01', 200)]));
  expect(result.current.histories).toEqual([
    { liability: false, snapshots: [s('2026-10-01', 500)] },
    { liability: true, snapshots: [s('2026-10-01', 200)] },
  ]);
});

test('an empty history falls back to the current balance on the day it was set', () => {
  const updatedAt = new Date(2026, 9, 1, 12).getTime();
  const { result } = setup([acct({ id: 'super', balance: 500, updatedAt })]);
  act(() => emit.super([]));
  expect(result.current.histories).toEqual([{ liability: false, snapshots: [{ date: localDate(updatedAt), balance: 500 }] }]);
});

test('an error sets failed', () => {
  const { result } = setup([acct({ id: 'super' })]);
  act(() => fail.super(new Error('x')));
  expect(result.current.failed).toBe(true);
  act(() => emit.super([s('2026-10-01', 1)]));
  expect(result.current.failed).toBe(false);
});

test('unsubscribes accounts that leave the list', () => {
  const both = [acct({ id: 'super' }), acct({ id: 'hecs' })];
  const { rerender } = setup(both);
  const hecsUnsub = unsubs.hecs;
  rerender({ accounts: [both[0]] });
  expect(hecsUnsub).toHaveBeenCalled();
});
