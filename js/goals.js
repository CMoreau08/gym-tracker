// Lift goals: a weight, for some reps, by a date.
import { counts } from './sets.js';
import { toKg } from './units.js';
import { dayOffset } from './period.js';

export const dayTime = day => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
export const dayOf = t => new Date(t).toLocaleDateString('sv');

/** best is the heaviest set with enough reps. reached is the first workout that met the goal, or null. */
export function goalStatus(goal, workouts) {
  const target = toKg(goal);
  let best = null, reached = null;
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt))
    for (const s of w.exercises.filter(e => e.exerciseId === goal.exerciseId).flatMap(e => e.sets)) {
      if (!counts(s) || !s.weight || s.reps < goal.reps) continue;
      if (!best || toKg(s) > toKg(best)) best = s;
      if (!reached && toKg(s) >= target - 0.01) reached = w;
    }
  return { best, percent: reached ? 100 : best ? Math.min(99, Math.floor((toKg(best) / target) * 100)) : 0, reached };
}

export function dueText(date, now) {
  if (!date) return '';
  const n = dayOffset(dayTime(date), now), days = `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'}`;
  return n > 0 ? `${days} left` : n === 0 ? 'Due today' : `${days} past the date`;
}
