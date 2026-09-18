import type { Account } from '../types/models';
import { calculateNetWorth } from '../lib/networth';

export default function NetWorthCard({ accounts }: { accounts: Account[] }) {
  const total = calculateNetWorth(accounts);
  const currency = accounts[0]?.currency ?? 'USD';
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <p className="text-sm text-gray-500">Net worth</p>
      <p className={`text-3xl font-bold ${total < 0 ? 'text-red-600' : 'text-gray-900'}`}>
        {currency} {total.toFixed(2)}
      </p>
    </div>
  );
}
