import { useEffect, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { subscribeAccounts } from '../data/accounts';
import type { Account } from '../types/models';

export function useAccounts(): { accounts: Account[]; loading: boolean } {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) { setAccounts([]); setLoading(false); return; }
    setLoading(true);
    const unsub = subscribeAccounts(user.uid, (a) => { setAccounts(a); setLoading(false); });
    return unsub;
  }, [user]);

  return { accounts, loading };
}
