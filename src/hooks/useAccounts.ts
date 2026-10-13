import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { subscribeAccounts } from '../data/accounts';
import type { Account } from '../types/models';

// `synced` is true once the list reflects the server, not just the offline cache.
export function useAccounts(): { accounts: Account[]; loading: boolean; synced: boolean } {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    if (!user) { setAccounts([]); setLoading(false); setSynced(false); return; }
    setLoading(true);
    setSynced(false);
    const unsub = subscribeAccounts(user.uid, (a, meta) => {
      setAccounts(a); setLoading(false); setSynced(!meta.fromCache);
    });
    return unsub;
  }, [user]);

  return { accounts, loading, synced };
}
