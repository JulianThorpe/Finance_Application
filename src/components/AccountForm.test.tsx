import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import AccountForm from './AccountForm';
import type { Account } from '../types/models';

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

test('shows statement fields only for credit accounts', async () => {
  render(<AccountForm onSubmit={vi.fn()} />);
  expect(screen.queryByLabelText(/statement amount/i)).not.toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText(/type/i), 'credit');
  expect(screen.getByLabelText(/statement amount/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/due date/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/paid so far/i)).toBeInTheDocument();
});

test('submits statement values for a credit card', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByLabelText(/name/i), 'Visa');
  await userEvent.selectOptions(screen.getByLabelText(/type/i), 'credit');
  await userEvent.type(screen.getByLabelText(/statement amount/i), '800');
  await userEvent.type(screen.getByLabelText(/due date/i), '2026-10-12');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
    statementAmount: 800, statementPaid: 0, statementDueDate: '2026-10-12',
  }));
});

const visa: Account = {
  id: 'v', name: 'Visa', type: 'credit', balance: 1200, currency: 'AUD', isArchived: false, updatedAt: 0,
  statementAmount: 800, statementPaid: 450, statementDueDate: '2026-10-12',
};

test('changing the due date starts a new period with paid reset to 0', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm account={visa} onSubmit={onSubmit} />);
  expect(screen.getByLabelText(/paid so far/i)).toHaveValue(450);
  await userEvent.clear(screen.getByLabelText(/due date/i));
  await userEvent.type(screen.getByLabelText(/due date/i), '2026-11-12');
  await userEvent.clear(screen.getByLabelText(/statement amount/i));
  await userEvent.type(screen.getByLabelText(/statement amount/i), '650');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
    statementAmount: 650, statementPaid: 0, statementDueDate: '2026-11-12',
  }));
});

test('editing without touching the due date keeps the paid total', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm account={visa} onSubmit={onSubmit} />);
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ statementPaid: 450 }));
});

test('clears statement fields when the account is not credit', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm account={visa} onSubmit={onSubmit} />);
  await userEvent.selectOptions(screen.getByLabelText(/type/i), 'loan');
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
    statementAmount: null, statementPaid: null, statementDueDate: null,
  }));
});

test('raising paid so far lowers the balance by the difference', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm account={visa} onSubmit={onSubmit} />);
  await userEvent.clear(screen.getByLabelText(/paid so far/i));
  await userEvent.type(screen.getByLabelText(/paid so far/i), '650');
  expect(screen.getByLabelText(/balance/i)).toHaveValue(1000);
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ statementPaid: 650, balance: 1000 }));
});

test('lowering paid so far puts the difference back on the balance', async () => {
  render(<AccountForm account={visa} onSubmit={vi.fn()} />);
  await userEvent.clear(screen.getByLabelText(/paid so far/i));
  await userEvent.type(screen.getByLabelText(/paid so far/i), '400.5');
  expect(screen.getByLabelText(/balance/i)).toHaveValue(1249.5);
});

test('a due date change resets paid so far without changing the balance', async () => {
  render(<AccountForm account={visa} onSubmit={vi.fn()} />);
  await userEvent.clear(screen.getByLabelText(/due date/i));
  await userEvent.type(screen.getByLabelText(/due date/i), '2026-11-12');
  expect(screen.getByLabelText(/paid so far/i)).toHaveValue(0);
  expect(screen.getByLabelText(/balance/i)).toHaveValue(1200);
});

test('paid so far does not adjust the balance when adding a new card', async () => {
  render(<AccountForm onSubmit={vi.fn()} />);
  await userEvent.selectOptions(screen.getByLabelText(/type/i), 'credit');
  await userEvent.clear(screen.getByLabelText(/balance/i));
  await userEvent.type(screen.getByLabelText(/balance/i), '500');
  await userEvent.clear(screen.getByLabelText(/paid so far/i));
  await userEvent.type(screen.getByLabelText(/paid so far/i), '100');
  expect(screen.getByLabelText(/balance/i)).toHaveValue(500);
});

const base: Account = { id: 'a', name: 'Super', type: 'investment', balance: 1000, currency: 'AUD', isArchived: false, updatedAt: 0 };
const longTermBox = () => screen.getByRole('checkbox', { name: 'Long-term (e.g. super, HECS)' });

test('long-term box is unchecked for a new account and submits false', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByLabelText(/name/i), 'Wallet');
  expect(longTermBox()).not.toBeChecked();
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ isLongTerm: false }));
});

test('ticking long-term submits true', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByLabelText(/name/i), 'Super');
  await userEvent.click(longTermBox());
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ isLongTerm: true }));
});

test('editing a long-term account shows the box ticked', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm account={{ ...base, isLongTerm: true }} onSubmit={onSubmit} />);
  expect(longTermBox()).toBeChecked();
  await userEvent.click(longTermBox());
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ isLongTerm: false }));
});

test('editing an account without the flag shows it unticked', () => {
  render(<AccountForm account={base} onSubmit={vi.fn()} />);
  expect(longTermBox()).not.toBeChecked();
});

test('notes are saved trimmed, and an empty note saves as null', async () => {
  const onSubmit = vi.fn();
  render(<AccountForm onSubmit={onSubmit} />);
  await userEvent.type(screen.getByLabelText(/name/i), 'Visa');
  await userEvent.type(screen.getByLabelText('Notes'), "  last item paid for 'donkey kong'  ");
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ notes: "last item paid for 'donkey kong'" }));
  await userEvent.clear(screen.getByLabelText('Notes'));
  await userEvent.click(screen.getByRole('button', { name: /save/i }));
  expect(onSubmit).toHaveBeenLastCalledWith(expect.objectContaining({ notes: null }));
});

test('editing shows the saved note', () => {
  render(<AccountForm account={{ ...base, notes: 'with AustralianSuper' }} onSubmit={vi.fn()} />);
  expect(screen.getByLabelText('Notes')).toHaveValue('with AustralianSuper');
});
