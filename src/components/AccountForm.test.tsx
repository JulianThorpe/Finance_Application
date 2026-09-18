import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import AccountForm from './AccountForm';

test('submits typed account values', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByLabelText(/name/i), 'Wallet');
  await userEvent.selectOptions(screen.getByLabelText(/type/i), 'cash');
  await userEvent.clear(screen.getByLabelText(/balance/i));
  await userEvent.type(screen.getByLabelText(/balance/i), '42');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(
    expect.objectContaining({ name: 'Wallet', type: 'cash', balance: 42, isArchived: false }),
  );
});
