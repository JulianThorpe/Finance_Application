import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { useAccounts } from '../hooks/useAccounts';
import { addAccount, updateAccount, deleteAccount, type AccountInput } from '../data/accounts';
import type { Account } from '../types/models';
import NetWorthCard from './NetWorthCard';
import AccountList from './AccountList';
import AccountForm from './AccountForm';

export default function Dashboard() {
  const { user } = useAuth();
  const { accounts, loading } = useAccounts();
  const [editing, setEditing] = useState<Account | null>(null);
  const [showForm, setShowForm] = useState(false);
  if (!user) return null;

  async function handleSubmit(input: AccountInput) {
    if (editing) await updateAccount(user!.uid, editing.id, input);
    else await addAccount(user!.uid, input);
    setEditing(null); setShowForm(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <NetWorthCard accounts={accounts} />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Accounts</h2>
        {!showForm && !editing && (
          <button onClick={() => setShowForm(true)} className="rounded bg-blue-600 px-3 py-1 text-white">Add account</button>
        )}
      </div>
      {(showForm || editing) && (
        <AccountForm account={editing ?? undefined} onSubmit={handleSubmit}
                     onCancel={() => { setEditing(null); setShowForm(false); }} />
      )}
      {loading ? <p>Loading accounts…</p> : (
        <AccountList accounts={accounts}
                     onEdit={(a) => { setEditing(a); setShowForm(false); }}
                     onDelete={(id) => deleteAccount(user!.uid, id)} />
      )}
    </div>
  );
}
