import { convert } from './units.js';
import { lastSets } from './stats.js';

// randomUUID needs a secure context; the fallback keeps plain-http testing on a phone working.
export const newId = () => globalThis.crypto?.randomUUID?.()
  ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

export function newSets(exerciseId, count, history, unit) {
  const last = lastSets(history, exerciseId);
  return Array.from({ length: count }, (_, i) => {
    const s = last[Math.min(i, last.length - 1)];
    return { weight: s ? convert(s.weight, s.unit, unit) : null, unit, reps: s?.reps ?? null, done: false };
  });
}

export function start({ name, exercises, history, unit, now }) {
  return {
    id: newId(), name, startedAt: now, endedAt: null,
    exercises: exercises.map(e => ({ exerciseId: e.exerciseId, sets: newSets(e.exerciseId, e.sets, history, unit) })),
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
  exercises: workout.exercises.map(e => ({ exerciseId: e.exerciseId, sets: e.sets.length })),
});
