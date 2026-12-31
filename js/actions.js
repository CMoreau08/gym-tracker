// What each button does. Keys match data-act in the views.
import { state, exercise, allExercises, save, destroy, saveActive, saveSettings, importAll } from './state.js';
import { start, newSets, finish, toRoutine, newId } from './workout.js';
import { trainingDay } from './period.js';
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
      <label>Muscle<select name="muscle">${MUSCLES.map(m => `<option ${m === ex?.muscle ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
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
  state.active = start({ name, exercises, history: state.workouts, unit: state.settings.unit, now: Date.now() });
  saveActive();
  go('#/active');
}

function clearActive() {
  state.active = null;
  saveActive();
  stopRest();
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
    const m = mode(), last = state.workouts.length ? newSets(id, 1, state.workouts, state.settings.unit)[0] : null;
    if (m === 'routine') state.routine.exercises.push({ exerciseId: id, sets: state.settings.sets });
    else if (m === 'edit') state.edit.exercises.push({ exerciseId: id, sets: [{ ...(last ?? newSets(id, 1, [], state.settings.unit)[0]), reps: null }] });
    else state.active.exercises.push({ exerciseId: id, sets: newSets(id, state.settings.sets, state.workouts, state.settings.unit) });
    changed();
    render();
    document.querySelector('main .block:last-of-type')?.scrollIntoView({ block: 'center' });
  },
  async exerciseMenu(el) {
    const i = exOf(el), list = state[mode()].exercises;
    const a = await ask(exercise(list[i].exerciseId).name, '', [
      ...(i > 0 ? [['Move up', 'up']] : []), ...(i < list.length - 1 ? [['Move down', 'down']] : []),
      ['Remove', 'remove', 'danger'], ['Cancel', '']]);
    if (!a) return;
    const [ex] = list.splice(i, 1);
    if (a !== 'remove') list.splice(a === 'up' ? i - 1 : i + 1, 0, ex);
    changed();
    render();
  },
  addSet(el) {
    const { sets } = state[mode()].exercises[exOf(el)], prev = sets.at(-1);
    sets.push({ weight: prev?.weight ?? null, unit: prev?.unit ?? state.settings.unit, reps: prev?.reps ?? null, done: false });
    changed();
    render();
  },
  async removeSet(el) {
    const { sets } = state.active.exercises[exOf(el)];
    if (sets.at(-1).done && await ask('Remove a completed set?', '', [['Remove', 'yes', 'danger'], ['Cancel', '']]) !== 'yes') return;
    sets.pop();
    changed();
    render();
  },
  dropSet(el) { state.edit.exercises[exOf(el)].sets.splice(setOf(el), 1); render(); },
  toggleSet(el) {
    const s = state.active.exercises[exOf(el)].sets[setOf(el)];
    if (!s.done && !s.reps) { toast('Enter reps first'); return el.closest('.set').querySelector('[data-field=reps]').focus(); }
    s.done = !s.done;
    if (s.done && state.settings.autoRest) startRest(state.settings.rest);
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
    for (const s of w.exercises.flatMap(e => e.sets)) s.done = s.reps > 0;
    const result = finish(w, w.endedAt);
    if (!result) return toast('Enter reps for at least one set, or delete the workout');
    result.name = result.name.trim() || 'Workout';
    if (await save('workouts', result)) go(`#/history/${encodeURIComponent(w.id)}`);
  },
  async deleteWorkout(el) {
    const id = idOf(el);
    if (await ask('Delete this workout?', "You can't undo this.", [['Delete', 'yes', 'danger'], ['Cancel', '']]) === 'yes'
      && await destroy('workouts', id)) go('#/history');
  },

  editProfile: () => sheet(profileForm(), {
    setup: (d, close) => d.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      let profile;
      try { profile = readProfile(new FormData(e.target), parseNum); } catch (err) { return toast(err.message); }
      await saveSettings({ profile });
      close('saved');
      render();
    }),
  }),
  prevMonth() { state.calendar--; render(); }, nextMonth() { state.calendar++; render(); },
  showDay(el) {
    Object.assign(state.stats, { kind: 'day', offset: Number(el.dataset.offset) });
    render();
    document.getElementById('stats').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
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
    // Home-screen apps on iPhone can't download files, so use the share sheet there.
    if (navigator.standalone && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); } catch (e) { if (e.name !== 'AbortError') toast("Couldn't open the share sheet"); return; }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    localStorage.setItem(LAST_EXPORT, Date.now());
    render();
  },
  import() {
    if (state.active) return toast('Finish or discard your workout first');
    document.getElementById('file').click();
  },
};

export async function importFile(file) {
  let data;
  try { data = parseBackup(await file.text()); } catch (e) { return ask("Can't import", e.message, [['OK', '']]); }
  const n = data.workouts.length;
  const a = await ask('Replace everything?', `This backup has ${n} ${n === 1 ? 'workout' : 'workouts'}. It replaces everything in the app now (${state.workouts.length} in your history).`,
    [['Replace', 'yes', 'danger'], ['Cancel', '']]);
  if (a === 'yes' && await importAll(data)) { toast('Backup imported'); render(); }
}
