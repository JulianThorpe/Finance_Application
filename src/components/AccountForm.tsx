import { useState, type FormEvent } from 'react';
import type { Account, AccountType } from '../types/models';
import type { AccountInput } from '../data/accounts';

const TYPES: AccountType[] = ['checking', 'savings', 'credit', 'investment', 'cash', 'loan', 'other'];

export default function AccountForm({
  account, onSubmit, onCancel,
}: { account?: Account; onSubmit: (input: AccountInput) => void; onCancel?: () => void }) {
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'checking');
  const [balance, setBalance] = useState(String(account?.balance ?? 0));
  const [currency, setCurrency] = useState(account?.currency ?? 'AUD');
  const [notes, setNotes] = useState(account?.notes ?? '');
  const [longTerm, setLongTerm] = useState(account?.isLongTerm ?? false);
  const [stmtAmount, setStmtAmount] = useState(account?.statementAmount ? String(account.statementAmount) : '');
  const [stmtPaid, setStmtPaid] = useState(String(account?.statementPaid ?? 0));
  const [stmtDueDate, setStmtDueDate] = useState(account?.statementDueDate ?? '');

  // When editing, paid so far is money that left the card, so the balance moves
  // by the same difference. A new card's typed balance is taken as already current.
  function changePaid(value: string) {
    if (account) {
      const delta = (Number(value) || 0) - (Number(stmtPaid) || 0);
      setBalance(String(Math.round(((Number(balance) || 0) - delta) * 100) / 100));
    }
    setStmtPaid(value);
  }

  // A new due date means a new statement period, so the paid total starts over.
  function changeDueDate(value: string) {
    setStmtDueDate(value);
    setStmtPaid('0');
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = Math.abs(Number(stmtAmount) || 0);
    const hasStatement = type === 'credit' && amount > 0;
    onSubmit({
      name: name.trim(), type, balance: Math.abs(Number(balance) || 0), currency, isArchived: account?.isArchived ?? false, isLongTerm: longTerm,
      notes: notes.trim() || null,
      statementAmount: hasStatement ? amount : null,
      statementPaid: hasStatement ? Math.abs(Number(stmtPaid) || 0) : null,
      statementDueDate: hasStatement && stmtDueDate ? stmtDueDate : null,
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded border p-4">
      <label className="text-sm" htmlFor="name">Name</label>
      <input id="name" required value={name} onChange={(e) => setName(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="type">Type</label>
      <select id="type" value={type} onChange={(e) => setType(e.target.value as AccountType)} className="rounded border p-2">
        {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      <label className="text-sm" htmlFor="balance">Balance</label>
      <input id="balance" type="number" step="0.01" min="0" value={balance}
             onChange={(e) => setBalance(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="currency">Currency</label>
      <input id="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="rounded border p-2" />
      <label className="text-sm" htmlFor="notes">Notes</label>
      <textarea id="notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded border p-2" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={longTerm} onChange={(e) => setLongTerm(e.target.checked)} />
        Long-term (e.g. super, HECS)
      </label>
      {type === 'credit' && (
        <>
          <label className="text-sm" htmlFor="statementAmount">Statement amount due</label>
          <input id="statementAmount" type="number" step="0.01" min="0" value={stmtAmount}
                 onChange={(e) => setStmtAmount(e.target.value)} className="rounded border p-2" />
          <label className="text-sm" htmlFor="statementDueDate">Due date</label>
          <input id="statementDueDate" type="date" value={stmtDueDate}
                 onChange={(e) => changeDueDate(e.target.value)} className="rounded border p-2" />
          <label className="text-sm" htmlFor="statementPaid">Paid so far</label>
          <input id="statementPaid" type="number" step="0.01" min="0" value={stmtPaid}
                 onChange={(e) => changePaid(e.target.value)} className="rounded border p-2" />
        </>
      )}
      <div className="flex gap-2">
        <button type="submit" className="rounded bg-blue-600 p-2 text-white">Save</button>
        {onCancel && <button type="button" onClick={onCancel} className="rounded border p-2">Cancel</button>}
      </div>
    </form>
  );
}
