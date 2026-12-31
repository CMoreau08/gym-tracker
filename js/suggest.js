// What weight to use next, from how the last sessions went.
import { convert, e1rm, toKg } from './units.js';
import { goalStatus, dayTime } from './goals.js';

/** Rep ranges for each training style. */
export const STYLES = { strength: [4, 6], muscle: [8, 12], endurance: [15, 20] };
const styleFor = reps => (reps <= 6 ? 'strength' : reps < 15 ? 'muscle' : 'endurance');
const WEEK = 7 * 86400000, BIG = ['Legs', 'Glutes', 'Back'];

/** The normal working sets at the heaviest weight of each session, newest first. */
const sessions = (history, id, unit) => [...history].sort((a, b) => b.startedAt - a.startedAt).map(w => {
  const sets = w.exercises.filter(e => e.exerciseId === id).flatMap(e => e.sets).filter(s => !s.type && s.reps > 0 && !('time' in s));
  const top = Math.max(0, ...sets.map(toKg));
  const at = sets.filter(s => toKg(s) > top - 0.05);
  return { t: w.startedAt, sets: at, weight: top ? convert(at[0].weight, at[0].unit, unit) : null };
}).filter(s => s.sets.length);

/**
 * {kind: up|down|stay, weight, reps, title, why}, or null with nothing to go on.
 * Reach the top of the rep range on every set, or find every set easy, and the weight goes up.
 * Fall short of the range two sessions running and it goes down.
 */
export function suggest(ex, history, { style, liftGoals, unit, now }) {
  const [last, prev] = sessions(history, ex.id, unit);
  if (!last) return null;
  const goal = liftGoals.find(g => g.exerciseId === ex.id && !goalStatus(g, history).reached);
  const [lo, hi] = STYLES[goal ? styleFor(goal.reps) : style];
  const reps = last.sets.map(s => s.reps), least = Math.min(...reps), most = Math.max(...reps), w = last.weight;
  const next = Math.min(hi, Math.max(lo, least + 1));
  if (w === null) return least >= hi
    ? { kind: 'up', weight: null, reps: lo, title: 'Try adding some weight', why: `You got ${hi} or more on every set.` }
    : { kind: 'stay', weight: null, reps: next, title: `Aim for ${next} reps a set`, why: '' };

  const plate = unit === 'kg' ? 2.5 : 5, round = x => Math.max(plate, Math.round(x / plate) * plate);
  const step = BIG.includes(ex.muscle) && w >= (unit === 'kg' ? 45 : 100) ? plate * 2 : plate;
  const strength = Math.max(...last.sets.map(s => e1rm(s) / toKg(s))) * w; // estimated one-rep max, in this unit
  const to = (kind, weight, why) => {
    const rounded = Math.round(weight * 10) / 10, can = Math.floor(((w * (1 + least / 30)) / rounded - 1) * 30); // going by the weakest set
    return { kind, weight: rounded, reps: Math.min(hi, Math.max(lo, can)), title: `Go ${kind} to ${rounded} ${unit}`, why };
  };
  const stay = { kind: 'stay', weight: w, reps: next, title: `Stay at ${w} ${unit}`, why: `Aim for ${next} reps a set.` };
  const lighter = (weight, why) => (weight < w ? to('down', weight, why) : stay);

  const weeks = Math.floor((now - last.t) / WEEK), range = `Fits your ${lo} to ${hi} rep range better.`;
  if (weeks >= 4) return lighter(round(w * 0.9), `It's been ${weeks} weeks, so ease back in.`);
  // Well outside the range: work out a weight for it, leaving a couple of reps to spare.
  if (least > hi + 2) return to('up', Math.max(w + step, Math.min(round(strength / (1 + (hi + 2) / 30)), w * 1.2)), range);
  if (most < lo - 2) return lighter(round(strength / (1 + ((lo + hi) / 2 + 2) / 30)), range);
  if (least >= hi) return to('up', w + step, `You got ${hi} or more on every set.`);
  if (least >= lo && last.sets.every(s => s.rir >= 3)) return to('up', w + step, 'You had 3 or more reps left on every set.');
  const short = s => s.sets.filter(x => x.reps < lo).length > s.sets.length / 2;
  if (prev && short(last) && short(prev) && prev.weight >= w - 0.1) return lighter(round(w * 0.9), `You fell short of ${lo} reps two sessions in a row.`);
  return stay;
}

/** How much has to go on each week to make a dated goal, or null if that doesn't apply. */
export function pace(goal, best, unit, now) {
  if (!goal.date || !best) return null;
  const weeks = (dayTime(goal.date) - now) / WEEK, target = convert(goal.weight, goal.unit, unit), need = target - convert(best.weight, best.unit, unit);
  if (weeks <= 0 || need <= 0) return null;
  const perWeek = Math.round((need / Math.max(1, weeks)) * 10) / 10;
  return { perWeek, fast: perWeek > target * 0.025 };
}
