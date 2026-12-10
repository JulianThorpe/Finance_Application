import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { useAccounts } from '../hooks/useAccounts';
import { useNetWorthHistory } from '../hooks/useNetWorthHistory';
import { useToday } from '../hooks/useToday';
import { useLongTermHistories } from '../hooks/useLongTermHistories';
import { everydayAccounts, longTermAccounts } from '../lib/networth';
import { subtractHistories } from '../lib/history';
import { addAccount, updateAccount, deleteAccount, recordStatementPayment, type AccountInput } from '../data/accounts';
import type { Account } from '../types/models';
import NetWorthCard from './NetWorthCard';
import AccountList from './AccountList';
import AccountForm from './AccountForm';
import AccountHistoryPanel from './AccountHistoryPanel';

// Only the all-in total is stored; the everyday history is that total less the long-term
// accounts' own histories, so ticking an account as long-term corrects the past too.
function NetWorthSection({ uid, accounts, synced, showAll }: { uid: string; accounts: Account[]; synced: boolean; showAll: boolean }) {
  const today = useToday();
  const { snapshots, failed } = useNetWorthHistory(uid, accounts, synced, today);
  const longTerm = useLongTermHistories(uid, longTermAccounts(accounts));
  if (showAll) return <NetWorthCard accounts={accounts} history={snapshots} failed={failed} today={today} includesLongTerm />;
  const everyday = snapshots && longTerm.histories && subtractHistories(snapshots, longTerm.histories);
  return <NetWorthCard accounts={everydayAccounts(accounts)} history={everyday} failed={failed || longTerm.failed} today={today} />;
}

export default function Dashboard() {
  const { user } = useAuth();
  const { accounts, loading, synced } = useAccounts();
  const [editing, setEditing] = useState<Account | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [longTermOpen, setLongTermOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;
  // Deleting or unticking the last long-term account closes the section, so the next one
  // added starts collapsed like the section always does.
  const hasLongTerm = longTermAccounts(accounts).length > 0;
  if (longTermOpen && !hasLongTerm) setLongTermOpen(false);
  const showAll = longTermOpen && hasLongTerm;

  function handleSubmit(input: AccountInput) {
    setError(null);
    let write: Promise<unknown>;
    if (editing) {
      // Leave an unchanged balance out so renames don't write a history snapshot. Ticking or
      // unticking long-term does write one: the balance it held before is the starting point
      // the everyday history subtracts, which an account with no history would otherwise lack.
      const { balance, ...rest } = input;
      const longTermChanged = (input.isLongTerm ?? false) !== (editing.isLongTerm ?? false);
      if (balance === editing.balance && !longTermChanged) write = updateAccount(user!.uid, editing.id, rest);
      else write = updateAccount(user!.uid, editing.id, input, undefined, undefined, editing);
    } else write = addAccount(user!.uid, input);
    // Firestore shows the change on this device straight away but only resolves the write once
    // the server confirms it, which never happens while the connection is down. So close the
    // form now and only report a write the server actually rejects.
    setEditing(null); setShowForm(false);
    write.catch(() => setError("Couldn't save that account. Please try again."));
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
      <NetWorthSection uid={user.uid} accounts={accounts} synced={synced} showAll={showAll} />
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
                     longTermOpen={showAll} onToggleLongTerm={() => setLongTermOpen((o) => !o)}
                     renderHistory={(a) => <AccountHistoryPanel uid={user.uid} account={a} />}
                     editingId={editing?.id}
                     renderEditor={(a) => (
                       <AccountForm key={a.id} account={a} onSubmit={handleSubmit} onCancel={() => setEditing(null)} />
                     )} />
      )}
    </div>
  );
}
