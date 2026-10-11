import { useEffect, useState } from 'react';
import { localToday } from '../lib/dates';

// Local "YYYY-MM-DD" that rolls over at midnight and when the app returns to the foreground
// (timers don't fire reliably while a phone is asleep).
export function useToday(): string {
  const [today, setToday] = useState(localToday);
  useEffect(() => {
    const refresh = () => setToday(localToday());
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    const timer = setTimeout(refresh, nextMidnight - now.getTime() + 1000);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [today]);
  return today;
}
