import { state, exercise, cardio } from '../state.js';
import { esc, fmtClock } from '../ui.js';
import { convert, convertDist, distUnitFor } from '../units.js';
import { isCardio, labels, supersetOf } from '../sets.js';
import { lastSets } from '../stats.js';
import { suggest } from '../suggest.js';

const val = v => (v == null ? '' : v);
/** What to do next time for an exercise, or null. */
export function nextFor(id) {
  const { style, liftGoals, unit } = state.settings;
  return cardio(id) ? null : suggest(exercise(id), state.workouts, { style, liftGoals, unit, now: Date.now() });
}

/** Shown until its weight is on the sets still to do, or there are none left. */
function advice(ex) {
  const s = state.settings.suggest && nextFor(ex.exerciseId), left = ex.sets.filter(x => !x.done && !x.type);
  if (!s || s.kind === 'stay' || !left.length) return ''; // no change needs no line
  const { unit } = state.settings, set = s.weight !== null;
  if (set && left.every(x => x.weight !== null && Math.abs(convert(x.weight, x.unit, unit) - s.weight) < 0.1)) return '';
  return `<div class="advice ${s.kind}"><p><b>${{ up: '↑ ', down: '↓ ' }[s.kind]}${s.title}</b>${s.why ? ` ${s.why}` : ''}</p>${set ? '<button class="btn" data-act="useSuggestion">Use</button>' : ''}</div>`;
}

export const RIR = [[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4+']];
const askRir = '<div class="rir" role="group" aria-label="How many more reps could you have done?"><span>Reps left?</span>' + RIR.map(([v, l]) => `<button data-act="rate" data-rir="${v}">${l}</button>`).join('') + '</div>';

const minutes = sec => (sec == null ? '' : sec % 60 ? fmtClock(sec) : sec / 60);

function setRow(s, i, label, prev, unit, editing) {
  const run = isCardio(s), input = (field, mode, name, value) =>
    `<input data-field="${field}" inputmode="${mode}" autocomplete="off" aria-label="${name}" value="${value}" placeholder="–">`;
  const hint = !prev ? '–' : run ? (prev.distance ? `${convertDist(prev.distance, prev.distUnit, distUnitFor(unit))} / ` : '') + minutes(prev.time)
    : `${prev.weight ? convert(prev.weight, prev.unit, unit) : 'BW'} × ${prev.reps ?? 0}`;
  const kind = { W: 'Warm-up', D: 'Drop set' }[label] ?? `Set ${label}`;
  return `<div class="set ${s.done && !editing ? 'done' : ''} ${s.type ?? ''}" data-set="${i}">
    <button class="n" data-act="setMenu" aria-label="${kind} options">${label}</button><span class="last">${hint}${s.rir === undefined ? '' : `<small>RIR ${RIR[s.rir][1]}</small>`}</span>
    ${run ? input('distance', 'decimal', 'Distance', val(convertDist(s.distance, s.distUnit, distUnitFor(unit)))) + input('time', 'text', 'Minutes', minutes(s.time))
      : input('weight', 'decimal', 'Weight', val(convert(s.weight, s.unit, unit))) + input('reps', 'numeric', 'Reps', val(s.reps))}
    ${editing
      ? `<button class="check" data-act="deleteSet" aria-label="Delete ${kind.toLowerCase()}">×</button>`
      : `<button class="check" data-act="toggleSet" aria-pressed="${s.done}" aria-label="${kind} done">✓</button>`}
    ${s === state.asking && s.done && !editing ? askRir : ''}
    ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}</div>`;
}

function card(ex, i, mode, history, list) {
  const { unit, notes } = state.settings, group = supersetOf(list, i), run = cardio(ex.exerciseId);
  const cls = `block ${group ? `super ${i < group.last ? 'joined' : ''}` : ''}`;
  const head = `${group ? `<small class="tag">Superset ${group.letter}</small>` : ''}<header><h2>${esc(exercise(ex.exerciseId).name)}</h2>
    <button class="icon" data-act="exerciseMenu" aria-label="Exercise options">⋯</button></header>
    ${notes[ex.exerciseId] ? `<p class="note">${esc(notes[ex.exerciseId])}</p>` : ''}`;
  if (mode === 'routine') return `<section class="${cls}" data-ex="${i}">${head}
    <div class="stepper"><button class="icon" data-act="fewer" aria-label="Fewer sets">−</button>
    <span>${ex.sets} ${ex.sets === 1 ? 'set' : 'sets'}</span>
    <button class="icon" data-act="more" aria-label="More sets">+</button></div></section>`;
  // Compare warm-ups with warm-ups and working sets with working sets, however many of each there were.
  const last = lastSets(history, ex.exerciseId), warm = s => s.type === 'warmup', seen = [0, 0], names = labels(ex.sets);
  const rows = ex.sets.map((s, j) => setRow(s, j, names[j], last.filter(p => warm(p) === warm(s))[seen[Number(warm(s))]++], unit, mode === 'edit'));
  return `<section class="${cls}" data-ex="${i}">${head}
    ${mode === 'active' ? advice(ex) : ''}
    <div class="set labels"><span>Set</span><span>Last time</span><span>${run ? distUnitFor(unit) : unit}</span><span>${run ? 'Minutes' : 'Reps'}</span><span></span></div>
    ${rows.join('')}
    <div class="row"><button class="btn quiet" data-act="addSet">${run ? 'Add another' : 'Add set'}</button>
    ${run ? '' : '<button class="btn quiet" data-act="addWarmup">Warm-up</button><button class="btn quiet" data-act="addDrop">Drop set</button>'}</div></section>`;
}

const localTime = t => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

/** The one editing screen, for the workout in progress, a past workout, or a routine. */
export function editorView(mode) {
  const w = state[mode];
  // When editing the past, "last time" means before that workout.
  const history = mode === 'edit' ? state.workouts.filter(x => x.id !== w.id && x.startedAt < w.startedAt) : state.workouts;
  const label = mode === 'routine' ? 'Routine name' : 'Workout name';
  return `<div class="top topbar">
      ${mode === 'active' ? '<span class="live"><span id="elapsed" class="clock"></span><span id="volume" aria-label="Volume so far"></span></span>' : '<button class="btn quiet" data-act="cancelEdit">Cancel</button>'}
      <button class="btn primary" data-act="${mode === 'active' ? 'finish' : 'saveEdit'}">${mode === 'active' ? 'Finish' : 'Save'}</button>
    </div>
    <input class="title" data-field="name" aria-label="${label}" placeholder="${label}" value="${esc(w.name)}" maxlength="80">
    ${mode === 'edit' ? `<div class="row fields">
      <label>Started<input type="datetime-local" data-field="start" value="${localTime(w.startedAt)}"></label>
      <label>Minutes<input data-field="minutes" inputmode="numeric" value="${Math.max(1, Math.round((w.endedAt - w.startedAt) / 60000))}"></label></div>` : ''}
    ${w.exercises.map((e, i) => card(e, i, mode, history, w.exercises)).join('')}
    <button class="btn wide" data-act="addExercise">Add exercise</button>
    ${mode === 'active' ? '<button class="btn danger wide" data-act="discard">Discard workout</button>' : ''}`;
}
