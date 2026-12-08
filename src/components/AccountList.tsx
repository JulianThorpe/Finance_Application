import { useState, type FormEvent, type ReactNode } from 'react';
import type { Account } from '../types/models';
import { isLiability, isLongTerm } from '../lib/networth';
import { statementStatus } from '../lib/statement';
import { localToday, formatShortDate } from '../lib/dates';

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
        {s.dueDate && ` · due ${formatShortDate(s.dueDate)}`}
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
  accounts, onEdit, onDelete, onPayment = () => {}, today = localToday(), renderHistory, editingId, renderEditor,
  longTermOpen = false, onToggleLongTerm,
}: {
  accounts: Account[]; onEdit: (a: Account) => void; onDelete: (id: string) => void;
  onPayment?: (id: string, amount: number) => void; today?: string;
  renderHistory?: (a: Account) => ReactNode;
  editingId?: string; renderEditor?: (a: Account) => ReactNode;
  longTermOpen?: boolean; onToggleLongTerm?: () => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  // The account whose Delete was pressed and is waiting for Confirm or Cancel.
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  if (accounts.length === 0) return <p className="text-gray-500">No accounts yet. Add one to get started.</p>;

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function renderRow(a: Account) {
    const open = expanded.has(a.id);
    // The account being edited shows its form right where its row was.
    if (a.id === editingId && renderEditor) return <li key={a.id} className="p-3">{renderEditor(a)}</li>;
    return (
      <li key={a.id} className="p-3">
        <div className="flex items-center justify-between">
          <div>
            <button type="button" onClick={() => toggle(a.id)} aria-expanded={open} aria-controls={`history-${a.id}`}
                    className="flex items-center gap-1 text-left font-medium">
              <span aria-hidden="true" className="text-gray-400">{open ? '▾' : '▸'}</span>
              <span>{a.name}</span>
            </button>
            <p className="text-xs text-gray-500">{a.type}</p>
            {a.notes && <p className="whitespace-pre-wrap text-xs text-gray-600">{a.notes}</p>}
            {a.type === 'credit' && <StatementLine account={a} today={today} onPayment={onPayment} />}
          </div>
          <div className="flex items-center gap-3">
            <span className={isLiability(a.type) ? 'text-red-600' : 'text-gray-900'}>
              {isLiability(a.type) ? '-' : ''}{a.currency} {a.balance.toFixed(2)}
            </span>
            {confirmingId === a.id ? (
              <span className="flex items-center gap-2" role="group" aria-label={`Confirm deleting ${a.name}`}>
                <span className="text-sm text-gray-700">Delete {a.name}?</span>
                <button type="button" onClick={() => { setConfirmingId(null); onDelete(a.id); }}
                        className="rounded bg-red-600 px-2 py-1 text-sm text-white" aria-label={`Confirm delete ${a.name}`}>Confirm</button>
                <button type="button" onClick={() => setConfirmingId(null)} autoFocus
                        className="rounded border px-2 py-1 text-sm" aria-label={`Cancel delete ${a.name}`}>Cancel</button>
              </span>
            ) : (
              <>
                <button onClick={() => onEdit(a)} className="text-sm text-blue-600" aria-label={`Edit ${a.name}`}>Edit</button>
                <button onClick={() => setConfirmingId(a.id)} className="text-sm text-red-600" aria-label={`Delete ${a.name}`}>Delete</button>
              </>
            )}
          </div>
        </div>
        <div id={`history-${a.id}`} hidden={!open} className="mt-3">{open && renderHistory?.(a)}</div>
      </li>
    );
  }

  const everyday = accounts.filter((a) => !isLongTerm(a));
  const longTerm = accounts.filter(isLongTerm);

  return (
    <div className="flex flex-col gap-3">
      {everyday.length > 0 && <ul className="divide-y rounded border">{everyday.map(renderRow)}</ul>}
      {longTerm.length > 0 && (
        <div>
          <button type="button" onClick={onToggleLongTerm} aria-expanded={longTermOpen} aria-controls="long-term-accounts"
                  className="flex items-center gap-1 text-left font-medium">
            <span aria-hidden="true" className="text-gray-400">{longTermOpen ? '▾' : '▸'}</span>
            <span>Long-term accounts ({longTerm.length})</span>
          </button>
          <ul id="long-term-accounts" hidden={!longTermOpen} className="mt-2 divide-y rounded border">
            {longTermOpen && longTerm.map(renderRow)}
          </ul>
        </div>
      )}
    </div>
  );
}
