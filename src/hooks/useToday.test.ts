import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { useToday } from './useToday';

afterEach(() => vi.useRealTimers());

test('rolls over at local midnight', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 9, 10, 23, 59));
  const { result } = renderHook(() => useToday());
  expect(result.current).toBe('2026-10-10');
  act(() => { vi.advanceTimersByTime(2 * 60 * 1000); });
  expect(result.current).toBe('2026-10-11');
});

test('refreshes when the app returns to the foreground', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 10, 12));
  const { result } = renderHook(() => useToday());
  vi.setSystemTime(new Date(2026, 9, 12, 8));
  act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(result.current).toBe('2026-10-12');
});
