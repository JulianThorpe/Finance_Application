import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import AccountHistoryPanel from './AccountHistoryPanel';
import { subscribeHistory, seedSnapshot } from '../data/history';
import { formatShortDate } from '../lib/dates';
import type { Account, BalanceSnapshot } from '../types/models';

vi.mock('../data/history', () => ({ subscribeHistory: vi.fn(), seedSnapshot: vi.fn(() => Promise.resolve()) }));

const TODAY = '2026-10-10';
const acct = (over: Partial<Account> = {}): Account => ({
  id: 'a1', name: 'Savings', type: 'savings', balance: 1210, currency: 'AUD', isArchived: false, updatedAt: new Date(2026, 9, 10, 9).getTime(), ...over,
});
type Meta = { fromCache: boolean; hasPendingWrites: boolean };
const SERVER: Meta = { fromCache: false, hasPendingWrites: false };
function withHistory(h: BalanceSnapshot[], meta: Meta = SERVER) {
  (subscribeHistory as Mock).mockImplementation((_u, _id, cb: (s: BalanceSnapshot[], m: Meta) => void) => { cb(h, meta); return () => {}; });
}
const s = (date: string, balance: number) => ({ date, balance });

beforeEach(() => vi.clearAllMocks());

test('asset growth: green positive %, switches range', async () => {
  withHistory([s('2026-07-01', 1000), s('2026-09-01', 1100), s('2026-10-05', 1210)]);
  render(<AccountHistoryPanel uid="u" account={acct()} today={TODAY} />);
  expect(screen.getByText('+21.0%')).toHaveClass('text-green-700');
  expect(screen.getByText(`+AUD 210.00 since ${formatShortDate('2026-07-01')}`)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  await userEvent.click(screen.getByRole('button', { name: '1M' }));
  expect(screen.getByText('+10.0%')).toBeInTheDocument();
  expect(screen.getByText(/over 1M/)).toBeInTheDocument();
});

test('credit card paid down: green positive % with negative dollar change', () => {
  withHistory([s('2026-08-01', 1000), s('2026-10-01', 800)]);
  render(<AccountHistoryPanel uid="u" account={acct({ type: 'credit', balance: 800 })} today={TODAY} />);
  expect(screen.getByText('+20.0%')).toHaveClass('text-green-700');
  expect(screen.getByText(/-AUD 200\.00/)).toBeInTheDocument();
});

test('credit card balance grows: red negative %', () => {
  withHistory([s('2026-08-01', 800), s('2026-10-01', 1000)]);
  render(<AccountHistoryPanel uid="u" account={acct({ type: 'credit', balance: 1000 })} today={TODAY} />);
  expect(screen.getByText('-25.0%')).toHaveClass('text-red-600');
});

test('asset decline: red negative %', () => {
  withHistory([s('2026-08-01', 1000), s('2026-10-01', 900)]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 900 })} today={TODAY} />);
  expect(screen.getByText('-10.0%')).toHaveClass('text-red-600');
});

test('zero baseline: dollar change only, still toned', () => {
  withHistory([s('2026-08-01', 0), s('2026-10-01', 150)]);
  render(<AccountHistoryPanel uid="u" account={acct({ type: 'credit', balance: 150 })} today={TODAY} />);
  expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  expect(screen.getByText(/\+AUD 150\.00/)).toHaveClass('text-red-600');
});

test('single snapshot shows tracking message', () => {
  withHistory([s('2026-10-10', 500)]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 500 })} today={TODAY} />);
  const line = screen.getByText(new RegExp(`tracking since ${formatShortDate('2026-10-10')}`, 'i'));
  expect(line).toHaveTextContent(`Tracking since ${formatShortDate('2026-10-10')}. The chart fills in as your balance changes.`);
  expect(line.textContent).not.toMatch(/[–—]/);
});

test('empty history seeds today from the current balance once', () => {
  withHistory([]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 42 })} today={TODAY} />);
  expect(seedSnapshot).toHaveBeenCalledTimes(1);
  expect(seedSnapshot).toHaveBeenCalledWith('u', 'a1', 42, TODAY);
});

test('does not seed from an offline cache or while local deletes are pending', () => {
  withHistory([], { fromCache: true, hasPendingWrites: false });
  const { unmount } = render(<AccountHistoryPanel uid="u" account={acct()} today={TODAY} />);
  unmount();
  withHistory([], { fromCache: false, hasPendingWrites: true });
  render(<AccountHistoryPanel uid="u" account={acct()} today={TODAY} />);
  expect(seedSnapshot).not.toHaveBeenCalled();
});

test('seeds on the day the current balance was last set, not today', () => {
  withHistory([]);
  const updatedAt = new Date(2026, 9, 3, 9).getTime(); // 3 Oct, local
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 42, updatedAt })} today={TODAY} />);
  expect(seedSnapshot).toHaveBeenCalledWith('u', 'a1', 42, '2026-10-03');
});

test('headline follows the live account balance', () => {
  withHistory([s('2026-10-01', 1000)]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 1100 })} today={TODAY} />);
  expect(screen.getByText('+10.0%')).toBeInTheDocument();
});

test('shows an error instead of loading forever when history fails to load', () => {
  (subscribeHistory as Mock).mockImplementation((_u, _id, _cb, _db, onError: (e: Error) => void) => { onError(new Error('denied')); return () => {}; });
  render(<AccountHistoryPanel uid="u" account={acct()} today={TODAY} />);
  expect(screen.getByText(/couldn't load history/i)).toBeInTheDocument();
  expect(screen.queryByText(/loading/i)).not.toBeInTheDocument();
});

test('a tiny move reads <0.1% rather than 0.0%', () => {
  withHistory([s('2026-08-01', 100000), s('2026-10-01', 100020)]);
  render(<AccountHistoryPanel uid="u" account={acct({ balance: 100020 })} today={TODAY} />);
  expect(screen.getByText('+<0.1%')).toHaveClass('text-green-700');
});
