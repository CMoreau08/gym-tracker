// Badges, worked out from your history each time, so they are always true to it.
import { volume, prKeys } from './stats.js';
import { weekStart, cardioTotals } from './period.js';
import { goalStatus } from './goals.js';

const short = n => (n >= 1e6 ? `${n / 1e6}M` : n >= 1000 ? `${n / 1000}k` : String(n));

/** [{id, icon, name, need, have, workoutId, date}]. workoutId is the workout that earned it, or null. */
export function badges(workouts, { unit, liftGoals }) {
  const list = [...workouts].sort((a, b) => a.startedAt - b.startedAt), dist = unit === 'kg' ? 'km' : 'mi';
  const records = new Map(), out = [];
  for (const k of prKeys(list)) { const id = k.split(':').slice(0, -2).join(':'); records.set(id, (records.get(id) ?? 0) + 1); }
  const reached = liftGoals.map(g => goalStatus(g, list).reached?.id).filter(Boolean);
  let run = 0, week;
  const weeks = list.map(w => {
    const s = weekStart(w.startedAt);
    if (s !== week) { run = week !== undefined && weekStart(week, 1) === s ? run + 1 : 1; week = s; }
    return run;
  });
  const running = score => { let sum = 0; return list.map(w => (sum += score(w))); };
  /** values holds the count as it stood after each workout. */
  const ladder = (id, steps, values, name, icon = short) => {
    const have = Math.max(0, ...values);
    for (const need of steps) {
      const w = list[values.findIndex(v => v >= need)];
      out.push({ id: `${id}-${need}`, icon: icon(need), name: name(need), need, have: Math.min(need, Math.floor(have)), workoutId: w?.id ?? null, date: w?.startedAt ?? null });
    }
  };
  ladder('workouts', [1, 10, 25, 50, 100, 200, 365], list.map((_, i) => i + 1), n => (n === 1 ? 'First workout' : `${n} workouts`));
  ladder('weeks', [4, 12, 26, 52], weeks, n => `${n} weeks in a row`, n => `${n} wk`);
  ladder('volume', unit === 'kg' ? [10000, 50000, 250000, 500000] : [25000, 100000, 500000, 1000000], running(w => volume(w, unit)), n => `${n.toLocaleString()} ${unit} lifted`);
  ladder('records', [1, 10, 50], running(w => records.get(w.id) ?? 0), n => (n === 1 ? 'First record' : `${n} records`), n => (n === 1 ? '★' : `★ ${n}`));
  ladder('goal', [1, 5], running(w => reached.filter(id => id === w.id).length), n => (n === 1 ? 'First lift goal' : `${n} lift goals`), n => (n === 1 ? '✓' : `✓ ${n}`));
  ladder('distance', [10, 50, 100, 500], running(w => cardioTotals([w], unit).distance), n => `${n} ${dist} of cardio`, n => `${n} ${dist}`);
  const hour = w => new Date(w.startedAt).getHours();
  ladder('early', [1], running(w => Number(hour(w) >= 4 && hour(w) < 7)), () => 'Trained before 7 am');
  ladder('late', [1], running(w => Number(hour(w) >= 21)), () => 'Trained after 9 pm');
  return out;
}
