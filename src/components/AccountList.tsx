import type { Account } from '../types/models';
import { isLiability } from '../lib/networth';

export default function AccountList({
  accounts, onEdit, onDelete,
}: { accounts: Account[]; onEdit: (a: Account) => void; onDelete: (id: string) => void }) {
  if (accounts.length === 0) return <p className="text-gray-500">No accounts yet. Add one to get started.</p>;
  return (
    <ul className="divide-y rounded border">
      {accounts.map((a) => (
        <li key={a.id} className="flex items-center justify-between p-3">
          <div>
            <p className="font-medium">{a.name}</p>
            <p className="text-xs text-gray-500">{a.type}</p>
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
