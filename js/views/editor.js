import { state, exercise } from '../state.js';
import { esc } from '../ui.js';
import { convert } from '../units.js';
import { lastSets } from '../stats.js';

const val = v => (v == null ? '' : v);

function setRow(s, i, last, unit, editing) {
  const prev = last[i];
  const weight = val(convert(s.weight, s.unit, unit));
  const hint = prev ? `${prev.weight ? convert(prev.weight, prev.unit, unit) : 'BW'} × ${prev.reps ?? 0}` : '–';
  return `<div class="set ${s.done && !editing ? 'done' : ''}" data-set="${i}">
    <span class="n">${i + 1}</span><span class="last">${hint}</span>
    <input data-field="weight" inputmode="decimal" autocomplete="off" aria-label="Weight" value="${weight}" placeholder="–">
    <input data-field="reps" inputmode="numeric" autocomplete="off" aria-label="Reps" value="${val(s.reps)}" placeholder="–">
    ${editing
      ? `<button class="check" data-act="dropSet" aria-label="Delete set ${i + 1}">×</button>`
      : `<button class="check" data-act="toggleSet" aria-pressed="${s.done}" aria-label="Set ${i + 1} done">✓</button>`}
  </div>`;
}

function card(ex, i, mode, history) {
  const { unit } = state.settings;
  const head = `<header><h2>${esc(exercise(ex.exerciseId).name)}</h2>
    <button class="icon" data-act="exerciseMenu" aria-label="Exercise options">⋯</button></header>`;
  if (mode === 'routine') return `<section class="block" data-ex="${i}">${head}
    <div class="stepper"><button class="icon" data-act="fewer" aria-label="Fewer sets">−</button>
    <span>${ex.sets} ${ex.sets === 1 ? 'set' : 'sets'}</span>
    <button class="icon" data-act="more" aria-label="More sets">+</button></div></section>`;
  const last = lastSets(history, ex.exerciseId);
  return `<section class="block" data-ex="${i}">${head}
    <div class="set labels"><span>Set</span><span>Last time</span><span>${unit}</span><span>Reps</span><span></span></div>
    ${ex.sets.map((s, j) => setRow(s, j, last, unit, mode === 'edit')).join('')}
    <div class="row"><button class="btn quiet" data-act="addSet">Add set</button>
    ${mode === 'active' && ex.sets.length ? '<button class="btn quiet" data-act="removeSet">Remove set</button>' : ''}</div></section>`;
}

const localTime = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** The one editing screen, for the workout in progress, a past workout, or a routine. */
export function editorView(mode) {
  const w = state[mode];
  // When editing the past, "last time" means before that workout.
  const history = mode === 'edit' ? state.workouts.filter(x => x.id !== w.id && x.startedAt < w.startedAt) : state.workouts;
  const label = mode === 'routine' ? 'Routine name' : 'Workout name';
  return `<div class="topbar">
      ${mode === 'active' ? '<span class="live"><span id="elapsed" class="clock"></span><span id="volume" aria-label="Volume so far"></span></span>' : '<button class="btn quiet" data-act="cancelEdit">Cancel</button>'}
      <button class="btn primary" data-act="${mode === 'active' ? 'finish' : 'saveEdit'}">${mode === 'active' ? 'Finish' : 'Save'}</button>
    </div>
    <input class="title" data-field="name" aria-label="${label}" placeholder="${label}" value="${esc(w.name)}" maxlength="80">
    ${mode === 'edit' ? `<div class="row fields">
      <label>Started<input type="datetime-local" data-field="start" value="${localTime(w.startedAt)}"></label>
      <label>Minutes<input data-field="minutes" inputmode="numeric" value="${Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000))}"></label></div>` : ''}
    ${w.exercises.map((e, i) => card(e, i, mode, history)).join('')}
    <button class="btn wide" data-act="addExercise">Add exercise</button>
    ${mode === 'active' ? '<button class="btn danger wide" data-act="discard">Discard workout</button>' : ''}`;
}
