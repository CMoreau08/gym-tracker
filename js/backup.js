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
    || ![undefined, 'male', 'female'].includes(d.settings.figure)
    || (d.settings.profile !== undefined && !isProfile(d.settings.profile))
    || (d.settings.starred !== undefined && !all(d.settings.starred, str)))
    throw new Error('That backup is damaged, so nothing was imported.');
  const { workouts, routines, exercises, settings } = d;
  return { workouts, routines, exercises, settings };
}
