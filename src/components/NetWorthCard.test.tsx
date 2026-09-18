import { render, screen } from '@testing-library/react';
import NetWorthCard from './NetWorthCard';
import type { Account } from '../types/models';

const a = (o: Partial<Account>): Account =>
  ({ id: 'x', name: 'x', type: 'checking', balance: 0, currency: 'USD', isArchived: false, updatedAt: 0, ...o });

test('shows net worth total', () => {
  render(<NetWorthCard accounts={[a({ balance: 300 }), a({ balance: 100, type: 'credit' })]} />);
  expect(screen.getByText(/200\.00/)).toBeInTheDocument();
});
