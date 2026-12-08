import { useEffect, useState } from 'react';

/** Current time, refreshed every `intervalMs` (timers are computed from timestamps, not ticks). */
export function useNow(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    const onVisible = () => setNow(Date.now());
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [intervalMs, enabled]);
  return now;
}

const dayKey = (t: number) => new Date(t).toDateString();

/** "Now" for screens that count by calendar day (week goal, month card, stats): changes only when
 *  the local date changes, checked every minute and when the app comes back. An installed app left
 *  in the background overnight used to keep yesterday's date (found by a Codex review, 0.9.42). */
export function useToday(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const check = () => setNow((prev) => (dayKey(prev) === dayKey(Date.now()) ? prev : Date.now()));
    const id = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return now;
}
