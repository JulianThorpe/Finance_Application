import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { useAccounts } from '../hooks/useAccounts';
import { useNetWorthHistory } from '../hooks/useNetWorthHistory';
import { useToday } from '../hooks/useToday';
import { addAccount, updateAccount, deleteAccount, recordStatementPayment, type AccountInput } from '../data/accounts';
import type { Account } from '../types/models';
import NetWorthCard from './NetWorthCard';
import AccountList from './AccountList';
import AccountForm from './AccountForm';
import AccountHistoryPanel from './AccountHistoryPanel';

function NetWorthSection({ uid, accounts, synced }: { uid: string; accounts: Account[]; synced: boolean }) {
  const today = useToday();
  const { snapshots, failed } = useNetWorthHistory(uid, accounts, synced, today);
  return <NetWorthCard accounts={accounts} history={snapshots} failed={failed} today={today} />;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { accounts, loading, synced } = useAccounts();
  const [editing, setEditing] = useState<Account | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  async function handleSubmit(input: AccountInput) {
    setError(null);
    try {
      if (editing) {
        // Leave an unchanged balance out so renames don't write a history snapshot.
        const { balance, ...rest } = input;
        if (balance === editing.balance) await updateAccount(user!.uid, editing.id, rest);
        else await updateAccount(user!.uid, editing.id, input, undefined, undefined, editing);
      } else await addAccount(user!.uid, input);
      setEditing(null); setShowForm(false);
    } catch {
      setError("Couldn't save that account. Please try again.");
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    try {
      await deleteAccount(user!.uid, id);
    } catch {
      setError("Couldn't delete that account. Please try again.");
    }
  }

  async function handlePayment(id: string, amount: number) {
    setError(null);
    const account = accounts.find((a) => a.id === id);
    if (!account) return;
    try {
      await recordStatementPayment(user!.uid, id, amount, account);
    } catch {
      setError("Couldn't record that payment. Please try again.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {error && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-600">{error}</p>}
      <NetWorthSection uid={user.uid} accounts={accounts} synced={synced} />
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Accounts</h2>
        {!showForm && !editing && (
          <button onClick={() => setShowForm(true)} className="rounded bg-blue-600 px-3 py-1 text-white">Add account</button>
        )}
      </div>
      {showForm && !editing && (
        <AccountForm onSubmit={handleSubmit} onCancel={() => setShowForm(false)} />
      )}
      {loading ? <p>Loading accounts…</p> : (
        <AccountList accounts={accounts}
                     onEdit={(a) => { setEditing(a); setShowForm(false); }}
                     onDelete={handleDelete}
                     onPayment={handlePayment}
                     renderHistory={(a) => <AccountHistoryPanel uid={user.uid} account={a} />}
                     editingId={editing?.id}
                     renderEditor={(a) => (
                       <AccountForm key={a.id} account={a} onSubmit={handleSubmit} onCancel={() => setEditing(null)} />
                     )} />
      )}
    </div>
  );
}
