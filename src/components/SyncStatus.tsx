import { useEffect, useState } from 'react';

export default function SyncStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return (
    <span className={`text-xs ${online ? 'text-green-600' : 'text-amber-600'}`}>
      {online ? '● Online — synced' : '● Offline — changes will sync when reconnected'}
    </span>
  );
}
