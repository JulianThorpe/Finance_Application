import { useState, type FormEvent } from 'react';
import type { Account } from '../types/models';
import { isLiability } from '../lib/networth';
import { statementStatus } from '../lib/statement';

function localToday(): string {
  return new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
}

function formatDue(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' });
}

function StatementLine({ account, today, onPayment }: { account: Account; today: string; onPayment: (id: string, amount: number) => void }) {
  const [payment, setPayment] = useState('');
  const s = statementStatus(account, today);
  if (!s) return null;
  const c = account.currency;

  if (s.paidInFull) return <p className="text-xs text-green-700">Statement paid ✓</p>;

  function submit(e: FormEvent) {
    e.preventDefault();
    const amount = Number(payment);
    if (!(amount > 0)) return;
    onPayment(account.id, amount);
    setPayment('');
  }

  return (
    <div className="mt-1 flex flex-col gap-1">
      <p className={`text-xs ${s.overdue ? 'font-medium text-red-600' : 'text-gray-600'}`}>
        {s.overdue && 'Overdue · '}
        Paid {c} {s.paid.toFixed(2)} of {s.amount.toFixed(2)} · {c} {s.remaining.toFixed(2)} left
        {s.dueDate && ` · due ${formatDue(s.dueDate)}`}
      </p>
      <form onSubmit={submit} className="flex gap-1">
        <input type="number" step="0.01" min="0" value={payment} placeholder="Amount paid"
               aria-label={`Payment for ${account.name}`}
               onChange={(e) => setPayment(e.target.value)} className="w-28 rounded border px-2 py-1 text-xs" />
        <button type="submit" className="rounded border px-2 py-1 text-xs text-blue-600"
                aria-label={`Add payment to ${account.name}`}>Add payment</button>
      </form>
    </div>
  );
}

export default function AccountList({
  accounts, onEdit, onDelete, onPayment = () => {}, today = localToday(),
}: {
  accounts: Account[]; onEdit: (a: Account) => void; onDelete: (id: string) => void;
  onPayment?: (id: string, amount: number) => void; today?: string;
}) {
  if (accounts.length === 0) return <p className="text-gray-500">No accounts yet. Add one to get started.</p>;
  return (
    <ul className="divide-y rounded border">
      {accounts.map((a) => (
        <li key={a.id} className="flex items-center justify-between p-3">
          <div>
            <p className="font-medium">{a.name}</p>
            <p className="text-xs text-gray-500">{a.type}</p>
            {a.type === 'credit' && <StatementLine account={a} today={today} onPayment={onPayment} />}
          </div>
          <div className="flex items-center gap-3">
            <span className={isLiability(a.type) ? 'text-red-600' : 'text-gray-900'}>
              {isLiability(a.type) ? '-' : ''}{a.currency} {a.balance.toFixed(2)}
            </span>
            <button onClick={() => onEdit(a)} className="text-sm text-blue-600" aria-label={`Edit ${a.name}`}>Edit</button>
            <button onClick={() => onDelete(a.id)} className="text-sm text-red-600" aria-label={`Delete ${a.name}`}>Delete</button>
          </div>
        </li>
      ))}
    </ul>
  );
}
