import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import AccountList from './AccountList';
import type { Account } from '../types/models';

const accounts: Account[] = [
  { id: '1', name: 'Checking', type: 'checking', balance: 100, currency: 'USD', isArchived: false, updatedAt: 0 },
];

test('renders accounts and fires delete', async () => {
  const onDelete = vi.fn();
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={onDelete} />);
  expect(screen.getByText('Checking')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: /delete checking/i }));
  expect(onDelete).toHaveBeenCalledWith('1');
});

const visa = (over: Partial<Account> = {}): Account => ({
  id: 'v', name: 'Visa', type: 'credit', balance: 1200, currency: 'AUD', isArchived: false, updatedAt: 0,
  statementAmount: 800, statementPaid: 450, statementDueDate: '2026-10-12', ...over,
});
const TODAY = '2026-10-05';

test('shows statement progress for a credit card', () => {
  render(<AccountList accounts={[visa()]} onEdit={vi.fn()} onDelete={vi.fn()} onPayment={vi.fn()} today={TODAY} />);
  expect(screen.getByText(/paid AUD 450\.00 of 800\.00 · AUD 350\.00 left · due 12 Oct/i)).toBeInTheDocument();
  expect(screen.queryByText(/overdue/i)).not.toBeInTheDocument();
});

test('flags an overdue statement', () => {
  render(<AccountList accounts={[visa({ statementDueDate: '2026-10-01' })]} onEdit={vi.fn()} onDelete={vi.fn()} onPayment={vi.fn()} today={TODAY} />);
  expect(screen.getByText(/overdue/i)).toBeInTheDocument();
});

test('shows paid in full and hides the payment box', () => {
  render(<AccountList accounts={[visa({ statementPaid: 800 })]} onEdit={vi.fn()} onDelete={vi.fn()} onPayment={vi.fn()} today={TODAY} />);
  expect(screen.getByText(/statement paid/i)).toBeInTheDocument();
  expect(screen.queryByLabelText(/payment for visa/i)).not.toBeInTheDocument();
});

test('shows no statement line when none is set', () => {
  render(<AccountList accounts={[visa({ statementAmount: null })]} onEdit={vi.fn()} onDelete={vi.fn()} onPayment={vi.fn()} today={TODAY} />);
  expect(screen.queryByText(/left/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/payment for visa/i)).not.toBeInTheDocument();
});

test('adds a payment and clears the box', async () => {
  const onPayment = vi.fn();
  render(<AccountList accounts={[visa()]} onEdit={vi.fn()} onDelete={vi.fn()} onPayment={onPayment} today={TODAY} />);
  const box = screen.getByLabelText(/payment for visa/i);
  await userEvent.type(box, '200');
  await userEvent.click(screen.getByRole('button', { name: /add payment to visa/i }));
  expect(onPayment).toHaveBeenCalledWith('v', 200);
  expect(box).toHaveValue(null);
});

test('ignores a zero or empty payment', async () => {
  const onPayment = vi.fn();
  render(<AccountList accounts={[visa()]} onEdit={vi.fn()} onDelete={vi.fn()} onPayment={onPayment} today={TODAY} />);
  await userEvent.click(screen.getByRole('button', { name: /add payment to visa/i }));
  await userEvent.type(screen.getByLabelText(/payment for visa/i), '0');
  await userEvent.click(screen.getByRole('button', { name: /add payment to visa/i }));
  expect(onPayment).not.toHaveBeenCalled();
});

test('clicking an account name toggles its history dropdown', async () => {
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={vi.fn()}
                      renderHistory={(a) => <p>History for {a.name}</p>} />);
  const toggle = screen.getByRole('button', { name: 'Checking' });
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByText('History for Checking')).not.toBeInTheDocument();
  await userEvent.click(toggle);
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(screen.getByText('History for Checking')).toBeInTheDocument();
  await userEvent.click(toggle);
  expect(screen.queryByText('History for Checking')).not.toBeInTheDocument();
});

test('edit and delete do not toggle the dropdown', async () => {
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={vi.fn()}
                      renderHistory={(a) => <p>History for {a.name}</p>} />);
  await userEvent.click(screen.getByRole('button', { name: /edit checking/i }));
  await userEvent.click(screen.getByRole('button', { name: /delete checking/i }));
  expect(screen.queryByText('History for Checking')).not.toBeInTheDocument();
});

test('the dropdown region exists while collapsed so aria-controls resolves', () => {
  render(<AccountList accounts={accounts} onEdit={vi.fn()} onDelete={vi.fn()}
                      renderHistory={(a) => <p>History for {a.name}</p>} />);
  const id = screen.getByRole('button', { name: 'Checking' }).getAttribute('aria-controls')!;
  const region = document.getElementById(id);
  expect(region).not.toBeNull();
  expect(region).not.toBeVisible();
});

test('the account being edited shows its editor in place of its row', () => {
  const two: Account[] = [...accounts, { ...accounts[0], id: '2', name: 'Savings' }];
  render(<AccountList accounts={two} onEdit={vi.fn()} onDelete={vi.fn()} editingId="2"
                      renderEditor={(a) => <p>Editing {a.name}</p>} />);
  const items = screen.getAllByRole('listitem');
  expect(items[1]).toHaveTextContent('Editing Savings');
  expect(screen.queryByRole('button', { name: /edit savings/i })).not.toBeInTheDocument();
  expect(items[0]).not.toHaveTextContent('Editing');
  expect(screen.getByRole('button', { name: /edit checking/i })).toBeInTheDocument();
});
