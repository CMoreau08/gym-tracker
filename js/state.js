// All app state, and the only place that writes it to disk.
import { BUILTIN } from './exercises.js';
import * as db from './db.js';
import { toast } from './ui.js';
import { dayOf } from './goals.js';

const ACTIVE = 'gym.active';

export const state = {
  workouts: [], routines: [], exercises: [], settings: { ...db.DEFAULTS },
  active: null,  // the workout in progress
  asking: null,  // the set just finished, while asking how many reps were left
  from: 'workout', // the tab the profile was opened from
  edit: null,    // a copy of a past workout being edited
  stats: { kind: 'week', offset: 0, metric: 'volume' }, // what the stats tab is showing
  calendar: 0, // months back from this one
  routine: null, // a copy of a routine being edited
};

/** Weight used to be one number in the profile. Make it the first entry of the log. */
function upgrade(settings) {
  const { weight, unit, ...profile } = settings.profile;
  if (weight === undefined) return settings;
  return { ...settings, profile, weights: settings.weights.length || !weight ? settings.weights : [{ day: dayOf(Date.now()), weight, unit }] };
}

export async function loadState() {
  Object.assign(state, await db.load());
  const settings = upgrade(state.settings);
  if (settings !== state.settings) await saveSettings(settings);
  try { state.active = JSON.parse(localStorage.getItem(ACTIVE)); } catch { state.active = null; }
}

export const allExercises = () =>
  [...BUILTIN, ...state.exercises].sort((a, b) => a.name.localeCompare(b.name));
export const exercise = id =>
  BUILTIN.find(e => e.id === id) ?? state.exercises.find(e => e.id === id) ?? { id, name: 'Unknown exercise', muscle: 'Other' };
export const cardio = id => exercise(id).muscle === 'Cardio';
export const inUse = id =>
  [...state.workouts, ...state.routines, state.active].some(x => x?.exercises.some(e => e.exerciseId === id));

/** Synchronous, so the workout is safe even if the app is killed right after a tap. */
export function saveActive() {
  try {
    if (state.active) localStorage.setItem(ACTIVE, JSON.stringify(state.active));
    else localStorage.removeItem(ACTIVE);
  } catch { toast("Couldn't save. Your phone may be out of storage."); }
}

const guard = async work => {
  try { await work(); return true; } catch (e) {
    console.warn(e);
    toast("Couldn't save. Your phone may be out of storage.");
    return false;
  }
};

/** Save to disk first, then update memory, so the screen never shows something that wasn't kept. */
export const save = (store, item) => guard(async () => {
  await db.put(store, item);
  const i = state[store].findIndex(x => x.id === item.id);
  if (i < 0) state[store].push(item); else state[store][i] = item;
});
export const destroy = (store, id) => guard(async () => {
  await db.remove(store, id);
  state[store] = state[store].filter(x => x.id !== id);
});
/** Settings change in memory first, so two quick changes build on each other instead of the later undoing the earlier. */
export async function saveSettings(change) {
  const before = state.settings;
  state.settings = { ...before, ...change };
  if (!await guard(() => db.put('settings', state.settings))) state.settings = before;
}
export const importAll = data => guard(async () => {
  const settings = upgrade({ ...db.DEFAULTS, ...data.settings });
  await db.replaceAll({ ...data, settings });
  Object.assign(state, structuredClone({ ...data, settings }));
});
