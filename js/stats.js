import { convert, convertDist, distUnitFor, e1rm, toKg, LB_PER_KG } from './units.js';
import { counts, isCardio } from './sets.js';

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
  const sets = byTime(history).flatMap(w => setsOf(w, exerciseId)).filter(counts);
  const best = score => sets.reduce((b, s) => (score(s) > (b ? score(b) : 0) ? s : b), null);
  return { weight: best(toKg), e1rm: best(e1rm), reps: best(s => s.reps ?? 0) };
}

/** Each session's best set, if it beats every earlier session. The first session is the baseline. */
export function prKeys(history) {
  const keys = new Set(), best = new Map();
  for (const w of byTime(history)) {
    const session = new Map();
    w.exercises.forEach((ex, i) => ex.sets.forEach((s, j) => {
      if (!counts(s)) return;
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
  const cardio = byTime(history).map(w => ({ t: w.startedAt, workoutId: w.id, sets: setsOf(w, exerciseId).filter(isCardio) })).filter(s => s.sets.length);
  if (cardio.length) {
    const metric = cardio.some(s => s.sets.some(x => x.distance)) ? 'distance' : 'time', to = distUnitFor(unit);
    const score = x => (metric === 'time' ? Math.round((x.time ?? 0) / 6) / 10 : convertDist(x.distance, x.distUnit, to) ?? 0);
    return { metric, points: cardio.map(s => ({ t: s.t, value: Math.max(...s.sets.map(score)), workoutId: s.workoutId })).filter(p => p.value > 0) };
  }
  const sessions = byTime(history)
    .map(w => ({ t: w.startedAt, workoutId: w.id, sets: setsOf(w, exerciseId).filter(counts) }))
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

/** Total weight moved: weight × reps over every checked set. Warm-ups and bodyweight sets add nothing. */
export function volume(workout, unit) {
  const total = workout.exercises.flatMap(e => e.sets).filter(s => s.done && counts(s)).reduce((sum, s) => {
    const w = s.weight ?? 0;
    return sum + (s.unit === unit ? w : unit === 'kg' ? w / LB_PER_KG : w * LB_PER_KG) * (s.reps ?? 0);
  }, 0);
  return total < 100 ? Math.round(total * 10) / 10 : Math.round(total);
}

export const previousLike = (history, workout) =>
  byTime(history).filter(w => w.startedAt < workout.startedAt && w.name === workout.name).at(-1) ?? null;

/** Exercise ids by how many workouts they were in: the last 90 days first, then all time to break ties. */
export function mostUsed(history, now) {
  const count = new Map();
  for (const w of history) for (const id of new Set(w.exercises.map(e => e.exerciseId))) {
    const c = count.get(id) ?? { recent: 0, all: 0 };
    count.set(id, { recent: c.recent + (now - w.startedAt < 90 * 86400000), all: c.all + 1 });
  }
  return [...count].sort(([, a], [, b]) => b.recent - a.recent || b.all - a.all).map(([id]) => id);
}

export function exerciseTotals(history, id, unit) {
  const mine = history.filter(w => setsOf(w, id).length), sets = mine.flatMap(w => setsOf(w, id)).filter(counts);
  return { workouts: mine.length, sets: sets.length, reps: sets.reduce((n, s) => n + (s.reps ?? 0), 0),
    volume: volume({ exercises: [{ sets }] }, unit), last: Math.max(...mine.map(w => w.startedAt)) };
}
