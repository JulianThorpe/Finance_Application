import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi, type Mock } from 'vitest';
import Dashboard from './Dashboard';
import { useAccounts } from '../hooks/useAccounts';
import { addAccount, updateAccount } from '../data/accounts';
import { useNetWorthHistory } from '../hooks/useNetWorthHistory';
import { useLongTermHistories } from '../hooks/useLongTermHistories';
import type { Account, BalanceSnapshot } from '../types/models';

vi.mock('../auth/useAuth', () => ({ useAuth: () => ({ user: { uid: 'u' } }) }));
vi.mock('../hooks/useAccounts', () => ({ useAccounts: vi.fn() }));
vi.mock('../hooks/useNetWorthHistory', () => ({ useNetWorthHistory: vi.fn() }));
vi.mock('../hooks/useLongTermHistories', () => ({ useLongTermHistories: vi.fn() }));
vi.mock('../hooks/useToday', () => ({ useToday: () => '2026-11-23' }));
vi.mock('../data/accounts', () => ({ addAccount: vi.fn(), updateAccount: vi.fn(), deleteAccount: vi.fn(), recordStatementPayment: vi.fn() }));
vi.mock('./AccountHistoryPanel', () => ({ default: () => null }));

const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });
const acct = (o: Partial<Account>): Account =>
  ({ id: 'c', name: 'Checking', type: 'checking', balance: 1000, currency: 'AUD', isArchived: false, updatedAt: 0, ...o });
const superAcct = acct({ id: 's', name: 'Super', type: 'investment', balance: 50000, isLongTerm: true });

function setup(accounts: Account[]) {
  (useAccounts as Mock).mockReturnValue({ accounts, loading: false, synced: true });
  (useNetWorthHistory as Mock).mockReturnValue({ snapshots: [s('2026-11-01', 50500)], failed: false });
  (useLongTermHistories as Mock).mockReturnValue({ histories: [{ liability: false, snapshots: [s('2026-11-01', 50000)] }], failed: false });
  return render(<Dashboard />);
}

test('collapsed shows the everyday total and its own change', () => {
  setup([acct({}), superAcct]);
  expect(screen.getByText('AUD 1000.00', { selector: 'p.text-3xl' })).toBeInTheDocument();
  // Everyday history: 50,500 − 50,000 = 500 on 1 Nov, now 1,000.
  expect(screen.getByText('+100.0%')).toBeInTheDocument();
});

test('opening the section switches to the all-in total and history', async () => {
  setup([acct({}), superAcct]);
  await userEvent.click(screen.getByRole('button', { name: /long-term accounts/i }));
  expect(screen.getByRole('button', { name: /net worth \(incl\. long-term\)/i })).toBeInTheDocument();
  expect(screen.getByText('AUD 51000.00', { selector: 'p.text-3xl' })).toBeInTheDocument();
  expect(screen.getByText('+1.0%')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /long-term accounts/i }));
  expect(screen.getByText('AUD 1000.00', { selector: 'p.text-3xl' })).toBeInTheDocument();
});

test('the view drops back when the last long-term account goes', async () => {
  const { rerender } = setup([acct({}), superAcct]);
  await userEvent.click(screen.getByRole('button', { name: /long-term accounts/i }));
  (useAccounts as Mock).mockReturnValue({ accounts: [acct({})], loading: false, synced: true });
  rerender(<Dashboard />);
  expect(screen.queryByText(/incl\. long-term/i)).toBeNull();
  expect(screen.getByText('AUD 1000.00', { selector: 'p.text-3xl' })).toBeInTheDocument();
});

test('ticking long-term records the balance it held before, so the past drops it too', async () => {
  const checking = acct({ updatedAt: new Date(2026, 8, 1, 12).getTime() });
  setup([checking]);
  await userEvent.click(screen.getByRole('button', { name: 'Edit Checking' }));
  await userEvent.click(screen.getByRole('checkbox', { name: /long-term/i }));
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(updateAccount).toHaveBeenCalledWith('u', 'c', expect.objectContaining({ isLongTerm: true, balance: 1000 }), undefined, undefined, checking);
});

test('a new long-term account starts collapsed after the last one went', async () => {
  const { rerender } = setup([acct({}), superAcct]);
  await userEvent.click(screen.getByRole('button', { name: /long-term accounts/i }));
  (useAccounts as Mock).mockReturnValue({ accounts: [acct({})], loading: false, synced: true });
  rerender(<Dashboard />);
  (useAccounts as Mock).mockReturnValue({ accounts: [acct({}), superAcct], loading: false, synced: true });
  rerender(<Dashboard />);
  expect(screen.getByRole('button', { name: /long-term accounts/i })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.getByText('AUD 1000.00', { selector: 'p.text-3xl' })).toBeInTheDocument();
});

// Firestore applies a write locally at once but only resolves it once the server confirms,
// which never happens on a dropped connection. Saving must not wait for that.
test('saving an edit closes the form without waiting for the server', async () => {
  (updateAccount as Mock).mockReturnValueOnce(new Promise(() => {}));
  setup([acct({})]);
  await userEvent.click(screen.getByRole('button', { name: 'Edit Checking' }));
  const box = screen.getByLabelText(/balance/i);
  await userEvent.clear(box);
  await userEvent.type(box, '1200');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
  expect(screen.getByRole('button', { name: 'Edit Checking' })).toBeInTheDocument();
});

test('adding an account closes the form without waiting for the server', async () => {
  (addAccount as Mock).mockReturnValueOnce(new Promise(() => {}));
  setup([acct({})]);
  await userEvent.click(screen.getByRole('button', { name: /add account/i }));
  await userEvent.type(screen.getByLabelText(/name/i), 'Savings');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(screen.queryByRole('button', { name: /save/i })).toBeNull();
});

test('a save the server rejects still shows an error', async () => {
  (updateAccount as Mock).mockRejectedValueOnce(new Error('denied'));
  setup([acct({})]);
  await userEvent.click(screen.getByRole('button', { name: 'Edit Checking' }));
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/couldn't save/i);
});
