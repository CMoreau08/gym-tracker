// What kinds of sets there are. A set's type is missing for a normal one, or 'warmup' or 'drop'. Cardio has a time instead of reps.
import { parseNum } from './units.js';

export const isCardio = s => 'time' in s;
/** Sets that count toward volume, records and totals: lifting, and not a warm-up. */
export const counts = s => s.type !== 'warmup' && !isCardio(s);
export const filled = s => (isCardio(s) ? s.time > 0 : s.reps > 0);

/** What to show in front of each set: working sets are numbered, W is a warm-up and D a drop set. */
export function labels(sets) {
  let n = 0;
  return sets.map(s => (s.type === 'warmup' ? 'W' : s.type === 'drop' ? 'D' : String(++n)));
}

/** The superset an exercise is in: neighbours sharing the same link. {letter, first, last}, or null. */
export function supersetOf(exercises, i) {
  let letter = 64;
  for (let first = 0; first < exercises.length;) {
    let last = first;
    while (exercises[first].superset && exercises[last + 1]?.superset === exercises[first].superset) last++;
    if (last > first) letter++;
    if (i <= last) return last > first ? { letter: String.fromCharCode(letter), first, last } : null;
    first = last + 1;
  }
  return null;
}

/** "28", "28.5", "28:30" or "1:02:03" to seconds, or null. */
export function parseTime(text) {
  const t = String(text ?? '').trim();
  let sec;
  if (t.includes(':')) {
    if (!/^\d{1,3}(:[0-5]\d){1,2}$/.test(t)) return null;
    sec = t.split(':').reduce((a, b) => a * 60 + Number(b), 0);
  } else sec = Math.round((parseNum(t) ?? 0) * 60);
  return sec || null;
}
