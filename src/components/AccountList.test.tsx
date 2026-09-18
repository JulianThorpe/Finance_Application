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
