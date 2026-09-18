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
  const [currency, setCurrency] = useState(account?.currency ?? 'USD');

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit({ name: name.trim(), type, balance: Math.abs(Number(balance) || 0), currency, isArchived: account?.isArchived ?? false });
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
      <div className="flex gap-2">
        <button type="submit" className="rounded bg-blue-600 p-2 text-white">Save</button>
        {onCancel && <button type="button" onClick={onCancel} className="rounded border p-2">Cancel</button>}
      </div>
    </form>
  );
}
