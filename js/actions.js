// What each button does. Keys match data-act in the views.
import { state, exercise, cardio, inUse, allExercises, save, destroy, saveActive, saveSettings, importAll } from './state.js';
import { start, newSets, finish, toRoutine, newId, restAfter } from './workout.js';
import { counts, filled, isCardio, supersetOf } from './sets.js';
import { form, setForm, noteForm, goalForm, weightForm } from './forms.js';
import { dayOf } from './goals.js';
import { drawCard, drawRecap } from './card.js';
import { nextFor } from './views/editor.js';
import { trainingDay, inRange, range } from './period.js';
import { MUSCLES } from './exercises.js';
import { makeBackup, parseBackup } from './backup.js';
import { startRest, stopRest, adjustRest } from './timer.js';
import { esc, sheet, ask, toast } from './ui.js';
import { exerciseList, searchBar } from './views/pages.js';
import { profileForm, readProfile } from './views/profile.js';
import { parseNum } from './units.js';
import { go, render, mode, LAST_EXPORT } from './app.js';

const idOf = el => el.closest('[data-id]').dataset.id;
const exOf = el => Number(el.closest('[data-ex]').dataset.ex);
const setOf = el => Number(el.closest('[data-set]').dataset.set);

export function changed() {
  if (mode() === 'active') saveActive();
}

export function wireSearch(root, onPick, list = exerciseList) {
  const q = root.querySelector('[type=search]'), m = root.querySelector('select'), out = root.querySelector('.results');
  const update = () => { out.innerHTML = list(q.value, m.value); };
  q.addEventListener('input', update);
  m.addEventListener('change', update);
  out.addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) onPick(b.dataset.pick); });
}

async function exerciseForm(ex) {
  let saved = null;
  await sheet(`<h2>${ex ? 'Rename exercise' : 'New exercise'}</h2><form>
      <label>Name<input name="name" required maxlength="80" autocomplete="off" value="${esc(ex?.name)}"></label>
      <label>Muscle<select name="muscle">${MUSCLES.filter(m => !ex || !inUse(ex.id) || (m === 'Cardio') === (ex.muscle === 'Cardio')).map(m => `<option ${m === ex?.muscle ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
      <div class="stack"><button class="btn primary">Save</button><button type="button" class="btn" data-value="">Cancel</button></div></form>`, {
    setup: (d, close) => d.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      const f = new FormData(e.target), name = f.get('name').trim();
      if (!name) return;
      if (allExercises().some(x => x.id !== ex?.id && x.name.toLowerCase() === name.toLowerCase())) return toast('You already have an exercise with that name');
      const item = { id: ex?.id ?? newId(), name, muscle: f.get('muscle'), custom: true };
      if (await save('exercises', item)) { saved = item; close('saved'); }
    }),
  });
  return saved;
}

const pickExercise = async () => {
  const picked = await sheet(`<div class="section"><h2>Add exercise</h2><button class="btn quiet" data-value="">Close</button></div>
    ${searchBar()}<button class="btn wide" data-value="new">New exercise</button><div class="results">${exerciseList('', '')}</div>`,
  { full: true, setup: (d, close) => wireSearch(d, id => close(`id:${id}`)) });
  if (picked === 'new') return (await exerciseForm())?.id;
  return picked?.startsWith('id:') ? picked.slice(3) : null;
};

async function begin(name, exercises) {
  if (state.active) {
    const a = await ask('A workout is already in progress', 'Starting another one throws it away.',
      [['Resume it', 'resume', 'primary'], ['Discard it and start new', 'discard', 'danger'], ['Cancel', '']]);
    if (a === 'resume') return go('#/active');
    if (a !== 'discard') return;
  }
  stopRest();
  state.active = start({ name, exercises, history: state.workouts, unit: state.settings.unit, now: Date.now(), cardio });
  saveActive();
  go('#/active');
}

function clearActive() {
  state.active = null;
  saveActive();
  stopRest();
}

/** A share of a set's weight, rounded to something you can load. */
function lighter(s, share) {
  if (!s?.weight) return null;
  const step = s.unit === 'kg' ? 2.5 : 5;
  return Math.max(step, Math.round((s.weight * share) / step) * step);
}

const saveGoal = goal => saveSettings({ liftGoals: [...state.settings.liftGoals.filter(g => g.id !== goal.id), goal] });
/** One entry a day: logging again the same day replaces it. */
export const logWeight = entry => saveSettings({ weights: [...state.settings.weights.filter(w => w.day !== entry.day), entry].sort((a, b) => a.day.localeCompare(b.day)) });

async function shareFile(file, share = true) {
  // Home-screen apps on iPhone can't download files, so they always need the share sheet.
  if (share && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast("Couldn't open the share sheet"); return false; }
    return true;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

async function sharePicture(draw) {
  let file;
  try { file = await draw(); } catch (e) { console.warn(e); return toast("Couldn't make the picture"); }
  const src = URL.createObjectURL(file), can = navigator.canShare?.({ files: [file] });
  await sheet(`<img class="cardimg" src="${src}" alt="The picture to share"><div class="stack">
    <button class="btn primary" data-send>${can ? 'Share' : 'Save picture'}</button><button class="btn" data-value="">Close</button></div>`,
  { setup: d => d.querySelector('[data-send]').addEventListener('click', () => shareFile(file)) });
  URL.revokeObjectURL(src);
}

function stepStats(step) {
  const s = state.stats;
  s.offset = s.kind === 'day' ? trainingDay(state.workouts, s.offset, step, Date.now()) ?? s.offset : s.offset + step;
  render();
}

const partOfDay = () => { const h = new Date().getHours(); return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'; };

export const actions = {
  startEmpty: () => begin(`${partOfDay()} workout`, []),
  resume: () => go('#/active'),
  startRoutine(el) { const r = state.routines.find(x => x.id === idOf(el)); return begin(r.name, r.exercises); },
  repeat(el) { const w = state.workouts.find(x => x.id === idOf(el)); return begin(w.name, toRoutine(w, w.name).exercises); },

  async addExercise() {
    const id = await pickExercise();
    if (!id) return;
    const m = mode(), { unit } = state.settings, run = cardio(id);
    if (m === 'routine') state.routine.exercises.push({ exerciseId: id, sets: run ? 1 : state.settings.sets });
    else if (m === 'edit') state.edit.exercises.push({ exerciseId: id, sets: [{ ...newSets(id, 1, state.workouts, unit, run).at(-1), reps: null, ...(run && { time: null }) }] });
    else state.active.exercises.push({ exerciseId: id, sets: newSets(id, run ? 1 : state.settings.sets, state.workouts, unit, run) });
    changed();
    render();
    document.querySelector('main .block:last-of-type')?.scrollIntoView({ block: 'center' });
  },
  async exerciseMenu(el) {
    const i = exOf(el), item = state[mode()], list = item.exercises, ex = list[i], group = supersetOf(list, i), next = list[i + 1];
    const a = await ask(exercise(ex.exerciseId).name, '', [
      [state.settings.notes[ex.exerciseId] ? 'Edit note' : 'Add note', 'note'],
      ...(next && !(group && i < group.last) ? [[`Superset with ${exercise(next.exerciseId).name}`, 'link']] : []),
      ...(group ? [['Take out of superset', 'unlink']] : []),
      ...(i > 0 ? [['Move up', 'up']] : []), ...(i < list.length - 1 ? [['Move down', 'down']] : []),
      ['Remove exercise', 'remove', 'danger'], ['Cancel', '']]);
    if (!a) return;
    if (a === 'note') return actions.editNote(null, ex.exerciseId);
    if (a === 'link') {
      const id = (group && ex.superset) || newId(), after = supersetOf(list, i + 1);
      ex.superset = id;
      for (let k = i + 1; k <= (after?.last ?? i + 1); k++) list[k].superset = id;
    } else if (a === 'unlink') delete ex.superset;
    else {
      list.splice(i, 1);
      if (a !== 'remove') list.splice(a === 'up' ? i - 1 : i + 1, 0, ex);
    }
    changed();
    render();
  },
  async editNote(el, id = idOf(el)) {
    const saved = await noteForm(id, text => {
      const { [id]: _, ...notes } = state.settings.notes;
      return saveSettings({ notes: text ? { ...notes, [id]: text } : notes });
    });
    if (saved) render();
  },
  async setMenu(el) {
    const { sets } = state[mode()].exercises[exOf(el)], j = setOf(el), result = await setForm(sets, j);
    if (result === 'delete') sets.splice(j, 1);
    if (result) { changed(); render(); }
  },
  addSet(el) {
    const ex = state[mode()].exercises[exOf(el)], { sets } = ex, { unit } = state.settings;
    const prev = sets.findLast(s => !s.type) ?? sets.at(-1);
    sets.push(cardio(ex.exerciseId) ? newSets('', 1, [], unit, true)[0] : { weight: prev?.weight ?? null, unit: prev?.unit ?? unit, reps: prev?.reps ?? null, done: false });
    changed();
    render();
  },
  /** Goes after any warm-ups already there, at about half the weight of the first working set. */
  addWarmup(el) {
    const { sets } = state[mode()].exercises[exOf(el)], first = sets.find(s => s.type !== 'warmup'), at = sets.findIndex(s => s.type !== 'warmup');
    const s = { weight: lighter(first, 0.5), unit: first?.unit ?? state.settings.unit, reps: first?.reps ?? null, done: false, type: 'warmup' };
    sets.splice(at < 0 ? sets.length : at, 0, s);
    changed();
    render();
  },
  addDrop(el) {
    const { sets } = state[mode()].exercises[exOf(el)], prev = sets.at(-1);
    sets.push({ weight: lighter(prev, 0.8), unit: prev?.unit ?? state.settings.unit, reps: prev?.reps ?? null, done: false, type: 'drop' });
    changed();
    render();
  },
  deleteSet(el) { state[mode()].exercises[exOf(el)].sets.splice(setOf(el), 1); changed(); render(); },
  toggleSet(el) {
    const i = exOf(el), j = setOf(el), s = state.active.exercises[i].sets[j], need = isCardio(s) ? 'time' : 'reps';
    if (!s.done && !filled(s)) { toast(need === 'time' ? 'Enter the minutes first' : 'Enter reps first'); return el.closest('.set').querySelector(`[data-field=${need}]`).focus(); }
    s.done = !s.done;
    if (!s.done) delete s.rir;
    state.asking = s.done && state.settings.askRir && counts(s) ? s : null;
    if (s.done && state.settings.autoRest && restAfter(state.active.exercises, i, j)) startRest(state.settings.rest);
    saveActive();
    render();
  },
  fewer(el) { const e = state.routine.exercises[exOf(el)]; e.sets = Math.max(1, e.sets - 1); render(); },
  more(el) { const e = state.routine.exercises[exOf(el)]; e.sets = Math.min(20, e.sets + 1); render(); },

  restStart() { startRest(state.settings.rest); },
  restLess() { adjustRest(-15); }, restMore() { adjustRest(15); }, restSkip() { stopRest(); },

  async finish() {
    const done = finish(state.active, Date.now());
    if (!done) {
      const a = await ask('Nothing is checked off', 'Nothing is checked, so there is nothing to save.', [['Keep going', '', 'primary'], ['Discard', 'discard', 'danger']]);
      if (a === 'discard') { clearActive(); go('#/workout'); }
      return;
    }
    const left = state.active.exercises.flatMap(e => e.sets).filter(s => !s.done).length;
    if (left && await ask('Finish workout?', `${left} unchecked ${left === 1 ? "set won't" : "sets won't"} be saved.`,
      [['Finish', 'yes', 'primary'], ['Keep going', '']]) !== 'yes') return;
    done.name = done.name.trim() || 'Workout';
    if (!await save('workouts', done)) return;
    clearActive();
    go(`#/review/${encodeURIComponent(done.id)}`);
  },
  summary: el => go(`#/review/${encodeURIComponent(idOf(el))}`),
  done: () => go('#/workout'),
  async discard() {
    if (await ask('Discard this workout?', "You can't undo this.", [['Discard', 'yes', 'danger'], ['Keep going', '']]) !== 'yes') return;
    clearActive();
    go('#/workout');
  },

  edit(el) { state.edit = structuredClone(state.workouts.find(x => x.id === idOf(el))); go('#/edit'); },
  cancelEdit() { const w = state.edit; go(mode() === 'edit' ? `#/history/${encodeURIComponent(w.id)}` : '#/workout'); },
  async saveEdit() {
    if (mode() === 'routine') {
      const r = state.routine;
      if (!r.exercises.length) return toast('Add an exercise first');
      r.name = r.name.trim() || 'My routine';
      if (await save('routines', r)) go('#/workout');
      return;
    }
    const w = state.edit;
    for (const s of w.exercises.flatMap(e => e.sets)) s.done = filled(s);
    const result = finish(w, w.endedAt);
    if (!result) return toast('Fill in at least one set, or delete the workout');
    result.name = result.name.trim() || 'Workout';
    if (await save('workouts', result)) go(`#/history/${encodeURIComponent(w.id)}`);
  },
  async deleteWorkout(el) {
    const id = idOf(el);
    if (await ask('Delete this workout?', "You can't undo this.", [['Delete', 'yes', 'danger'], ['Cancel', '']]) === 'yes'
      && await destroy('workouts', id)) go('#/history');
  },

  async editProfile() {
    const saved = await form(profileForm(), async f => {
      const { profile, weight } = readProfile(f, parseNum);
      await saveSettings({ profile });
      if (weight) await logWeight({ day: dayOf(Date.now()), ...weight });
    });
    if (saved) render();
  },
  async logWeight() { if (await weightForm(logWeight)) render(); },
  async deleteWeight(el) {
    const { day } = el.closest('[data-day]').dataset;
    await saveSettings({ weights: state.settings.weights.filter(w => w.day !== day) });
    render();
    const list = document.querySelector('details');
    if (list) list.open = true;
  },
  async addGoal() {
    const id = await pickExercise();
    if (id) await actions.setGoal(null, id);
  },
  async setGoal(el, id = idOf(el)) {
    if (cardio(id)) return toast('Goals are for lifts, not cardio');
    if (await goalForm(id, null, g => saveGoal({ id: newId(), ...g }))) render();
  },
  async goalMenu(el) {
    const id = idOf(el), g = state.settings.liftGoals.find(x => x.id === id);
    const a = await ask(exercise(g.exerciseId).name, '', [['Edit goal', 'edit'], ['Delete goal', 'delete', 'danger'], ['Cancel', '']]);
    if (a === 'edit' && await goalForm(g.exerciseId, g, x => saveGoal({ id, ...x }))) render();
    if (a === 'delete') { await saveSettings({ liftGoals: state.settings.liftGoals.filter(x => x.id !== id) }); render(); }
  },
  share: el => sharePicture(() => drawCard(state.workouts.find(x => x.id === el.dataset.workout))),
  shareRecap: el => sharePicture(() => drawRecap(Number(el.dataset.year))),
  rate(el) {
    const s = state.active.exercises[exOf(el)].sets[setOf(el)];
    s.rir = Number(el.dataset.rir);
    state.asking = null;
    saveActive();
    render();
  },
  /** Put the suggested weight on every normal set still to do. */
  useSuggestion(el) {
    const ex = state.active.exercises[exOf(el)], s = nextFor(ex.exerciseId);
    for (const x of ex.sets) if (!x.done && !x.type) Object.assign(x, { weight: s.weight, unit: state.settings.unit, reps: s.reps });
    saveActive();
    render();
  },
  prevMonth() { state.calendar--; render(); }, nextMonth() { state.calendar++; render(); },
  /** Open the day's workout. With several that day, go to them in the list below. */
  openDay(el) {
    const list = inRange(state.workouts, range('day', Number(el.dataset.offset), Date.now())).sort((a, b) => b.startedAt - a.startedAt);
    const href = `#/history/${encodeURIComponent(list[0].id)}`;
    if (list.length === 1) return go(href);
    [...document.querySelectorAll('a.card')].find(a => a.hash === href).scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  },
  earlier: () => stepStats(-1), later: () => stepStats(1),

  newRoutine() { state.routine = { id: newId(), name: '', exercises: [] }; go('#/routine'); },
  async saveRoutine(el) {
    const w = state.workouts.find(x => x.id === idOf(el));
    if (await save('routines', toRoutine(w, w.name))) toast('Saved to your routines');
  },
  async routineMenu(el) {
    const r = state.routines.find(x => x.id === idOf(el));
    const a = await ask(r.name, '', [['Edit', 'edit'], ['Delete', 'delete', 'danger'], ['Cancel', '']]);
    if (a === 'edit') { state.routine = structuredClone(r); go('#/routine'); }
    if (a === 'delete' && await ask(`Delete ${r.name}?`, 'Past workouts stay in your history.', [['Delete', 'yes', 'danger'], ['Cancel', '']]) === 'yes'
      && await destroy('routines', r.id)) render();
  },

  async star(el) {
    const id = idOf(el), { starred } = state.settings, inList = el.closest('.results'), part = el.closest('.suggested') ? '.suggested ' : '.results > ';
    await saveSettings({ starred: starred.includes(id) ? starred.filter(x => x !== id) : [...starred, id] });
    if (!inList) return render();
    // Redraw the list but keep the search, and keep the row under the thumb as the section above it grows or shrinks.
    const y = el.getBoundingClientRect().top;
    document.querySelector('main [type=search]').dispatchEvent(new Event('input'));
    const now = document.querySelector(`${part}.starrow [data-act=star][data-id="${CSS.escape(id)}"]`);
    if (now) { now.focus({ preventScroll: true }); scrollBy(0, now.getBoundingClientRect().top - y); }
  },
  async newExercise() { const ex = await exerciseForm(); if (ex) go(`#/exercise/${encodeURIComponent(ex.id)}`); },
  async editExercise(el) { if (await exerciseForm(exercise(idOf(el)))) render(); },
  async deleteExercise(el) {
    const id = idOf(el);
    if (await ask('Delete this exercise?', '', [['Delete', 'yes', 'danger'], ['Cancel', '']]) === 'yes' && await destroy('exercises', id)) go('#/exercises');
  },

  async export() {
    const name = `gym-backup-${new Date().toLocaleDateString('sv')}.json`;
    const file = new File([makeBackup(state)], name, { type: 'application/json' });
    if (!await shareFile(file, navigator.standalone)) return;
    localStorage.setItem(LAST_EXPORT, Date.now());
    render();
  },
  import() {
    if (state.active) return toast('Finish or discard your workout first');
    document.getElementById('file').click();
  },
};

/** Resolves true if it was imported. */
export async function importFile(file) {
  let data;
  try { data = parseBackup(await file.text()); } catch (e) { await ask("Can't import", e.message, [['OK', '']]); return false; }
  const n = data.workouts.length;
  const a = await ask('Replace everything?', `This backup has ${n} ${n === 1 ? 'workout' : 'workouts'}. It replaces everything in the app now (${state.workouts.length} in your history).`,
    [['Replace', 'yes', 'danger'], ['Cancel', '']]);
  if (a !== 'yes' || !await importAll(data)) return false;
  toast('Backup imported');
  render();
  return true;
}
