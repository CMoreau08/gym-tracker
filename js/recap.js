// A year of training, boiled down.
import { inRange, totals, cardioTotals, streaks } from './period.js';
import { prKeys, series } from './stats.js';
import { counts } from './sets.js';
import { toKg } from './units.js';
import { muscleLoad, levelsOf } from './muscles.js';

const tally = list => [...list.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1])[0];
const top = (list, score) => list.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);

/** Everything worth saying about a year, or null if there were no workouts in it. */
export function recap(history, year, { unit, lookup }) {
  const r = { start: new Date(year, 0, 1).getTime(), end: new Date(year + 1, 0, 1).getTime() }, list = inRange(history, r);
  if (!list.length) return null;
  const name = (w, o) => new Date(w.startedAt).toLocaleDateString(undefined, o);
  const ids = list.flatMap(w => [...new Set(w.exercises.map(e => e.exerciseId))]), mine = new Set(list.map(w => w.id));
  const gains = [...new Set(ids)].map(id => {
    const s = series(list, id, unit), from = s.points[0]?.value, to = Math.max(...s.points.map(p => p.value));
    return s.metric === 'e1rm' && to > from ? { id, from, to, by: Math.round((to - from) * 10) / 10 } : null;
  }).filter(Boolean);
  const [favorite, count] = tally(ids), [day, dayCount] = tally(list.map(w => name(w, { weekday: 'long' }))), [month, monthCount] = tally(list.map(w => name(w, { month: 'long' })));
  const heaviest = top(list.flatMap(w => w.exercises.flatMap(e => e.sets.filter(s => counts(s) && s.weight).map(set => ({ set, id: e.exerciseId })))), x => toKg(x.set));
  const load = muscleLoad(list, lookup);
  return { year, ...totals(list, unit), kg: totals(list, 'kg').volume, cardio: cardioTotals(list, unit), week: streaks(list, r.end).weeksBest,
    favorite: { id: favorite, count }, day: { name: day, count: dayCount }, month: { name: month, count: monthCount }, heaviest,
    gain: top(gains, g => g.by), records: [...prKeys(history)].filter(k => mine.has(k.split(':').slice(0, -2).join(':'))).length,
    levels: levelsOf(load), muscle: top(Object.entries(load), x => x[1])?.[0] ?? null };
}
