import { convert, convertDist, distUnitFor } from './units.js';
import { isCardio, supersetOf } from './sets.js';
import { lastSets } from './stats.js';

// randomUUID needs a secure context; the fallback keeps plain-http testing on a phone working.
export const newId = () => globalThis.crypto?.randomUUID?.()
  ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

/** Sets to do now, filled in from last time. count is how many working sets; last time's warm-ups come along too. */
export function newSets(exerciseId, count, history, unit, cardio = false) {
  const last = lastSets(history, exerciseId), warm = last.filter(s => s.type === 'warmup'), work = last.filter(s => s.type !== 'warmup');
  const copy = (s, type) => ({ weight: s ? convert(s.weight, s.unit, unit) : null, unit, reps: s?.reps ?? null, done: false, ...(type && { type }),
    ...(cardio && { time: s?.time ?? null, distance: convertDist(s?.distance ?? null, s?.distUnit, distUnitFor(unit)), distUnit: distUnitFor(unit) }) });
  return [...warm.map(s => copy(s, 'warmup')),
    ...Array.from({ length: count }, (_, i) => copy(work[Math.min(i, work.length - 1)], work[i]?.type))];
}

/** Whether to rest after a set: not before a drop set, nor while the rest of the superset is waiting its turn. */
export function restAfter(exercises, i, j) {
  const { sets } = exercises[i], next = sets[j + 1], group = supersetOf(exercises, i);
  if (isCardio(sets[j]) || (next?.type === 'drop' && !next.done)) return false;
  return !group || !exercises.slice(i + 1, group.last + 1).some(e => e.sets.some(s => !s.done));
}

export function start({ name, exercises, history, unit, now, cardio = () => false }) {
  return {
    id: newId(), name, startedAt: now, endedAt: null,
    exercises: exercises.map(e => ({ exerciseId: e.exerciseId, ...(e.superset && { superset: e.superset }), sets: newSets(e.exerciseId, e.sets, history, unit, cardio(e.exerciseId)) })),
  };
}

/** The workout as it should be saved, or null if no set was checked. */
export function finish(workout, now) {
  const exercises = workout.exercises
    .map(e => ({ ...e, sets: e.sets.filter(s => s.done) }))
    .filter(e => e.sets.length);
  return exercises.length ? { ...workout, endedAt: workout.endedAt ?? now, exercises } : null;
}

export const toRoutine = (workout, name) => ({
  id: newId(), name,
  exercises: workout.exercises.map(e => ({ exerciseId: e.exerciseId, ...(e.superset && { superset: e.superset }), sets: Math.max(1, e.sets.filter(s => s.type !== 'warmup').length) })),
});
