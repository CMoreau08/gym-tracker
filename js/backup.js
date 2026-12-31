import { MUSCLES } from './exercises.js';

const APP = 'gym-tracker';

export const makeBackup = ({ workouts, routines, exercises, settings }) =>
  JSON.stringify({ app: APP, version: 1, exportedAt: new Date().toISOString(), workouts, routines, exercises, settings });

const str = x => typeof x === 'string' && x.length > 0;
const num = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;
const unit = x => x === 'lb' || x === 'kg';
const all = (x, ok) => Array.isArray(x) && x.every(i => i && ok(i));

const isSet = s => (s.weight === null || num(s.weight)) && (s.reps === null || num(s.reps)) && unit(s.unit) && typeof s.done === 'boolean';
const isWorkout = w => str(w.id) && typeof w.name === 'string' && num(w.startedAt) && num(w.endedAt)
  && all(w.exercises, e => str(e.exerciseId) && all(e.sets, isSet));
const isRoutine = r => str(r.id) && typeof r.name === 'string'
  && all(r.exercises, e => str(e.exerciseId) && Number.isInteger(e.sets) && e.sets > 0 && e.sets <= 100);
const isExercise = e => str(e.id) && str(e.name) && MUSCLES.includes(e.muscle);

const oneOf = (...list) => x => list.includes(x), upTo = max => x => Number.isInteger(x) && x >= 1 && x <= max;
// Preferences added over time. Older backups lack them, which is fine.
const OPTIONAL = {
  figure: oneOf('male', 'female'), theme: oneOf('auto', 'light', 'dark'), accent: oneOf('blue', 'teal', 'green', 'orange', 'red', 'pink', 'purple'),
  sound: oneOf('off', 'beep', 'bell', 'horn'), autoRest: oneOf(true, false), sets: upTo(10), weekStart: oneOf(0, 1), goal: x => x === null || upTo(7)(x),
  starred: x => all(x, str), profile: x => isProfile(x),
};

const isProfile = p => p !== null && typeof p === 'object'
  && [p.name, p.birthday].every(x => x === undefined || typeof x === 'string') && [p.height, p.weight].every(x => x === undefined || num(x))
  && (p.birthday === undefined || /^\d{4}-\d\d-\d\d$/.test(p.birthday)) && (p.weight === undefined || unit(p.unit));

export function parseBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch { throw new Error("That file isn't a gym tracker backup."); }
  if (d?.app !== APP) throw new Error("That file isn't a gym tracker backup.");
  if (d.version !== 1) throw new Error('That backup was made by a newer version of this app.');
  if (!all(d.workouts, isWorkout) || !all(d.routines, isRoutine) || !all(d.exercises, isExercise)
    || !unit(d.settings?.unit) || !num(d.settings?.rest)
    || Object.entries(OPTIONAL).some(([k, ok]) => d.settings[k] !== undefined && !ok(d.settings[k])))
    throw new Error('That backup is damaged, so nothing was imported.');
  const { workouts, routines, exercises, settings } = d;
  return { workouts, routines, exercises, settings };
}
