import { act, renderHook } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { useNetWorthHistory } from './useNetWorthHistory';
import { backfillNetWorth, saveNetWorth, subscribeNetWorth } from '../data/networth';
import type { Account, BalanceSnapshot } from '../types/models';

vi.mock('../data/networth', () => ({
  subscribeNetWorth: vi.fn(),
  saveNetWorth: vi.fn(() => Promise.resolve()),
  backfillNetWorth: vi.fn(() => Promise.resolve()),
}));

const TODAY = '2026-10-13';
type Meta = { fromCache: boolean; hasPendingWrites: boolean };
const SERVER: Meta = { fromCache: false, hasPendingWrites: false };
const CACHE: Meta = { fromCache: true, hasPendingWrites: false };
const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });
const acct = (o: Partial<Account>): Account =>
  ({ id: 'a', name: 'a', type: 'savings', balance: 0, currency: 'AUD', isArchived: false, updatedAt: 0, ...o });

let emit: (snaps: BalanceSnapshot[], meta: Meta) => void;
let fail: (e: Error) => void;
beforeEach(() => {
  vi.clearAllMocks();
  (subscribeNetWorth as Mock).mockImplementation((_u, cb, _db, onError) => { emit = cb; fail = onError; return () => {}; });
});

function setup(accounts: Account[], synced = true) {
  return renderHook((p: { accounts: Account[]; synced: boolean }) => useNetWorthHistory('u', p.accounts, p.synced, TODAY),
    { initialProps: { accounts, synced } });
}

test('returns the stored history', () => {
  const { result } = setup([acct({ balance: 100 })]);
  expect(result.current.snapshots).toBeNull();
  act(() => emit([s('2026-10-10', 90), s(TODAY, 100)], SERVER));
  expect(result.current.snapshots).toEqual([s('2026-10-10', 90), s(TODAY, 100)]);
});

test('starts an empty history from the account histories', () => {
  const accounts = [acct({ balance: 100 })];
  setup(accounts);
  act(() => emit([], SERVER));
  expect(backfillNetWorth).toHaveBeenCalledWith('u', accounts, TODAY);
  expect(saveNetWorth).not.toHaveBeenCalled();
});

test("records today's total when it differs from the stored one", () => {
  setup([acct({ balance: 300 }), acct({ id: 'c', type: 'credit', balance: 100.1 })]);
  act(() => emit([s('2026-10-12', 150), s(TODAY, 150)], SERVER));
  expect(saveNetWorth).toHaveBeenCalledWith('u', [s(TODAY, 199.9)]);
});

test('records today when only earlier days are stored', () => {
  setup([acct({ balance: 150 })]);
  act(() => emit([s('2026-10-12', 150)], SERVER));
  expect(saveNetWorth).toHaveBeenCalledWith('u', [s(TODAY, 150)]);
});

test('does nothing when today already matches', () => {
  setup([acct({ balance: 150 })]);
  act(() => emit([s(TODAY, 150)], SERVER));
  expect(saveNetWorth).not.toHaveBeenCalled();
  expect(backfillNetWorth).not.toHaveBeenCalled();
});

test('records a later change, but not the same total twice', () => {
  const { rerender } = setup([acct({ balance: 150 })]);
  act(() => emit([s('2026-10-12', 100)], SERVER));
  act(() => emit([s('2026-10-12', 100), s(TODAY, 150)], SERVER)); // our write lands
  rerender({ accounts: [acct({ balance: 150 })], synced: true });
  expect(saveNetWorth).toHaveBeenCalledTimes(1);
  rerender({ accounts: [acct({ balance: 175 })], synced: true });
  expect(saveNetWorth).toHaveBeenLastCalledWith('u', [s(TODAY, 175)]);
  expect(saveNetWorth).toHaveBeenCalledTimes(2);
});

test('waits for net worth history confirmed by the server', () => {
  setup([acct({ balance: 150 })]);
  act(() => emit([], CACHE));
  expect(backfillNetWorth).not.toHaveBeenCalled();
});

test('waits for accounts confirmed by the server', () => {
  const { rerender } = setup([acct({ balance: 150 })], false);
  act(() => emit([s('2026-10-12', 100)], SERVER));
  expect(saveNetWorth).not.toHaveBeenCalled();
  rerender({ accounts: [acct({ balance: 150 })], synced: true });
  expect(saveNetWorth).toHaveBeenCalledWith('u', [s(TODAY, 150)]);
});

test('reports a failed subscription', () => {
  const { result } = setup([]);
  act(() => fail(new Error('denied')));
  expect(result.current.failed).toBe(true);
});

test('records a total again after another device changed it in between', () => {
  const { rerender } = setup([acct({ balance: 150 })]);
  act(() => emit([s(TODAY, 100)], SERVER));            // saves 150
  act(() => emit([s(TODAY, 150)], SERVER));            // our write lands
  act(() => emit([s(TODAY, 175)], SERVER));            // another device moved it to 175...
  rerender({ accounts: [acct({ balance: 175 })], synced: true }); // ...and its account change arrives
  expect(saveNetWorth).toHaveBeenCalledTimes(1);
  rerender({ accounts: [acct({ balance: 150 })], synced: true });
  expect(saveNetWorth).toHaveBeenCalledTimes(2);
  expect(saveNetWorth).toHaveBeenLastCalledWith('u', [s(TODAY, 150)]);
});
