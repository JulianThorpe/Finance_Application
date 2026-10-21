import { act, renderHook } from '@testing-library/react';
import { vi, type Mock } from 'vitest';
import { useAccounts } from './useAccounts';
import { subscribeAccounts } from '../data/accounts';

const auth = { user: { uid: 'u' } };
vi.mock('../auth/useAuth', () => ({ useAuth: () => auth }));
vi.mock('../data/accounts', () => ({ subscribeAccounts: vi.fn() }));

test('reports whether the account list has been confirmed by the server', () => {
  let emit: (a: unknown[], meta: { fromCache: boolean; hasPendingWrites: boolean }) => void = () => {};
  (subscribeAccounts as Mock).mockImplementation((_u, cb) => { emit = cb; return () => {}; });
  const { result } = renderHook(() => useAccounts());
  expect(result.current.synced).toBe(false);
  act(() => emit([], { fromCache: true, hasPendingWrites: false }));
  expect(result.current.loading).toBe(false);
  expect(result.current.synced).toBe(false);
  act(() => emit([], { fromCache: false, hasPendingWrites: true }));
  expect(result.current.synced).toBe(true);
});
