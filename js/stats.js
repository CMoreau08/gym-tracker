import { convert, e1rm, toKg, LB_PER_KG } from './units.js';

const byTime = history => [...history].sort((a, b) => a.startedAt - b.startedAt);
const setsOf = (workout, id) =>
  workout.exercises.filter(e => e.exerciseId === id).flatMap(e => e.sets);

// Weighted sets rank by estimated 1RM. Bodyweight sets rank by reps, below any weighted set.
const beats = (a, b) => {
  const x = e1rm(a), y = e1rm(b);
  if (x || y) return x > y + 1e-9;
  return (a.reps ?? 0) > (b.reps ?? 0);
};

export function lastSets(history, exerciseId) {
  const w = byTime(history).reverse().find(x => setsOf(x, exerciseId).length);
  return w ? setsOf(w, exerciseId) : [];
}

export function records(history, exerciseId) {
  const sets = byTime(history).flatMap(w => setsOf(w, exerciseId));
  const best = score => sets.reduce((b, s) => (score(s) > (b ? score(b) : 0) ? s : b), null);
  return { weight: best(toKg), e1rm: best(e1rm), reps: best(s => s.reps ?? 0) };
}

/** Each session's best set, if it beats every earlier session. The first session is the baseline. */
export function prKeys(history) {
  const keys = new Set(), best = new Map();
  for (const w of byTime(history)) {
    const session = new Map();
    w.exercises.forEach((ex, i) => ex.sets.forEach((s, j) => {
      const top = session.get(ex.exerciseId);
      if (!top || beats(s, top.set)) session.set(ex.exerciseId, { set: s, key: `${w.id}:${i}:${j}` });
    }));
    for (const [id, { set, key }] of session) {
      const prev = best.get(id);
      if (prev && beats(set, prev)) keys.add(key);
      if (!prev || beats(set, prev)) best.set(id, set);
    }
  }
  return keys;
}

export function series(history, exerciseId, unit) {
  const sessions = byTime(history)
    .map(w => ({ t: w.startedAt, workoutId: w.id, sets: setsOf(w, exerciseId) }))
    .filter(s => s.sets.length);
  const weighted = sessions.some(s => s.sets.some(e1rm));
  const value = weighted
    ? s => { const kg = Math.max(...s.sets.map(e1rm)); return unit === 'kg' ? Math.round(kg * 10) / 10 : convert(kg, 'kg', unit); }
    : s => Math.max(...s.sets.map(x => x.reps ?? 0));
  return {
    metric: weighted ? 'e1rm' : 'reps',
    points: sessions.map(s => ({ t: s.t, value: value(s), workoutId: s.workoutId })).filter(p => p.value > 0),
  };
}

/** Total weight moved: weight × reps over every checked set. Bodyweight sets add nothing. */
export function volume(workout, unit) {
  const total = workout.exercises.flatMap(e => e.sets).filter(s => s.done).reduce((sum, s) => {
    const w = s.weight ?? 0;
    return sum + (s.unit === unit ? w : unit === 'kg' ? w / LB_PER_KG : w * LB_PER_KG) * (s.reps ?? 0);
  }, 0);
  return total < 100 ? Math.round(total * 10) / 10 : Math.round(total);
}

export const previousLike = (history, workout) =>
  byTime(history).filter(w => w.startedAt < workout.startedAt && w.name === workout.name).at(-1) ?? null;
