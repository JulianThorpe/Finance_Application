import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NetWorthCard from './NetWorthCard';
import { formatShortDate } from '../lib/dates';
import type { Account, BalanceSnapshot } from '../types/models';

const a = (o: Partial<Account>): Account =>
  ({ id: 'x', name: 'x', type: 'checking', balance: 0, currency: 'AUD', isArchived: false, updatedAt: 0, ...o });
const s = (date: string, balance: number): BalanceSnapshot => ({ date, balance });
const TODAY = '2026-10-13';

test('shows net worth total', () => {
  render(<NetWorthCard accounts={[a({ balance: 300 }), a({ balance: 100, type: 'credit' })]} history={null} today={TODAY} />);
  expect(screen.getByText(/200\.00/)).toBeInTheDocument();
});

test('shows growth since tracking began, with range buttons', async () => {
  const history = [s('2026-08-01', 1000), s('2026-09-01', 1100), s('2026-10-10', 1150)];
  render(<NetWorthCard accounts={[a({ balance: 1200 })]} history={history} today={TODAY} />);
  expect(screen.getByText('+20.0%')).toHaveClass('text-green-700');
  expect(screen.getByText(`+AUD 200.00 since ${formatShortDate('2026-08-01')}`)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '1M' }));
  expect(screen.getByText('+9.1%')).toBeInTheDocument();
});

test('ranges older than the history are disabled', async () => {
  // Tracking began 20 Sep: a week back is covered, a month back is not.
  const history = [s('2026-09-20', 1000), s('2026-10-05', 1100)];
  render(<NetWorthCard accounts={[a({ balance: 1210 })]} history={history} today={TODAY} />);
  expect(screen.getByRole('button', { name: '1W' })).toBeEnabled();
  expect(screen.getByRole('button', { name: '1M' })).toBeDisabled();
  expect(screen.getByRole('button', { name: '1Y' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'All' })).toBeEnabled();
  expect(screen.getByText('+21.0%')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '1W' }));
  expect(screen.getByText('+10.0%')).toBeInTheDocument();
  expect(screen.getByText('+AUD 110.00 over 1W')).toBeInTheDocument();
});

test('a falling net worth is red and negative', () => {
  render(<NetWorthCard accounts={[a({ balance: 900 })]} history={[s('2026-10-10', 1000)]} today={TODAY} />);
  expect(screen.getByText('-10.0%')).toHaveClass('text-red-600');
});

test('paying down a card raises net worth', () => {
  const accounts = [a({ balance: 1000 }), a({ id: 'c', type: 'credit', balance: 300 })];
  render(<NetWorthCard accounts={accounts} history={[s('2026-10-10', 500)]} today={TODAY} />);
  expect(screen.getByText('+40.0%')).toHaveClass('text-green-700');
});

test('keeps removed accounts in past values', () => {
  // 10 Oct included an account since removed; today only the remaining one counts.
  render(<NetWorthCard accounts={[a({ balance: 1000 })]} history={[s('2026-10-10', 1500)]} today={TODAY} />);
  expect(screen.getByText(/-AUD 500\.00/)).toBeInTheDocument();
});

test('chart shows by default and the heading collapses it', async () => {
  render(<NetWorthCard accounts={[a({ balance: 1200 })]} history={[s('2026-10-01', 1000)]} today={TODAY} />);
  const toggle = screen.getByRole('button', { name: /net worth/i });
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByTestId('chart-area')).toBeInTheDocument();
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByTestId('chart-area')).not.toBeInTheDocument();
  await userEvent.click(toggle);
  expect(screen.getByTestId('chart-area')).toBeInTheDocument();
});

test('shows no change line while history loads', () => {
  render(<NetWorthCard accounts={[a({ balance: 100 })]} history={null} today={TODAY} />);
  expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  expect(screen.queryByRole('group', { name: /chart range/i })).not.toBeInTheDocument();
});

test('says so when history fails to load', () => {
  render(<NetWorthCard accounts={[a({ balance: 100 })]} history={null} failed today={TODAY} />);
  expect(screen.getByText(/couldn't load net worth history/i)).toBeInTheDocument();
});

test('labels the all-in view', () => {
  const { rerender } = render(<NetWorthCard accounts={[a({ balance: 1 })]} history={null} today={TODAY} includesLongTerm />);
  expect(screen.getByRole('button', { name: /net worth \(incl\. long-term\)/i })).toBeInTheDocument();
  rerender(<NetWorthCard accounts={[a({ balance: 1 })]} history={null} today={TODAY} />);
  expect(screen.getByRole('button', { name: /^net worth/i })).not.toHaveTextContent(/incl/);
});

test('keeps the chosen range when switching views', async () => {
  const everyday = [s('2026-08-01', 1000), s('2026-09-10', 1100)];
  const all = [s('2026-08-01', 51000), s('2026-09-10', 52100)];
  const { rerender } = render(<NetWorthCard accounts={[a({ balance: 1210 })]} history={everyday} today={TODAY} />);
  await userEvent.click(screen.getByRole('button', { name: '1M' }));
  expect(screen.getByText('+10.0%')).toBeInTheDocument();
  rerender(<NetWorthCard accounts={[a({ balance: 1210 }), a({ id: 's', balance: 51000, isLongTerm: true })]}
                         history={all} today={TODAY} includesLongTerm />);
  // Still 1M: 52,100 → 52,210, not the All range's 51,000 → 52,210.
  expect(screen.getByText('+0.2%')).toBeInTheDocument();
});
