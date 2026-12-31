import { state, exercise, allExercises, inUse } from '../state.js';
import { esc, fmtDate, fmtLength, fmtSet, fmtVolume } from '../ui.js';
import { MUSCLES, search } from '../exercises.js';
import { records, prKeys, series, volume, mostUsed, exerciseTotals } from '../stats.js';
import { e1rm } from '../units.js';
import { muscleLevels } from '../muscles.js';
import { bodyMap } from '../body.js';

const newest = list => [...list].sort((a, b) => b.startedAt - a.startedAt);
const best = sets => sets.reduce((a, b) => (e1rm(b) > e1rm(a) || (!e1rm(a) && !e1rm(b) && (b.reps ?? 0) > (a.reps ?? 0)) ? b : a));
const PR = '<span class="pr" title="Personal record">★ PR</span>';
const back = (href, label) => `<a class="back" href="${href}">‹ ${label}</a>`;

const meta = (w, unit) => {
  const v = volume(w, unit);
  return `${fmtDate(w.startedAt)}, ${fmtLength(w.endedAt - w.startedAt)}${v ? `, ${fmtVolume(v, unit)} volume` : ''}`;
};

export function homeView() {
  return `<h1>Workout</h1>
    ${state.active ? '<button class="btn primary wide" data-act="resume">Resume workout</button>' : '<button class="btn primary wide" data-act="startEmpty">Start empty workout</button>'}
    <div class="section"><h2>Routines</h2><button class="btn quiet" data-act="newRoutine">New routine</button></div>
    ${state.routines.map(r => `<div class="routine block" data-id="${esc(r.id)}">
      <header><h3>${esc(r.name)}</h3><button class="icon" data-act="routineMenu" aria-label="Options for ${esc(r.name)}">⋯</button></header>
      <p>${esc(r.exercises.map(e => `${e.sets} × ${exercise(e.exerciseId).name}`).join(', '))}</p>
      <button class="btn wide" data-act="startRoutine">Start</button></div>`).join('')
      || '<p class="empty">Save the workouts you do often as routines, and start them with one tap.</p>'}`;
}

export function historyView() {
  const prs = prKeys(state.workouts), { unit } = state.settings;
  let month = '';
  const chart = state.workouts.some(w => volume(w, unit)) ? '<section class="block"><h2>Volume per workout</h2><div id="bars"></div></section>' : '';
  return `<h1>History</h1>${chart}${newest(state.workouts).map(w => {
    const m = new Date(w.startedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const heading = m === month ? '' : `<h2 class="month">${m}</h2>`;
    month = m;
    const count = [...prs].filter(k => k.startsWith(`${w.id}:`)).length;
    return `${heading}<a class="card block" href="#/history/${esc(encodeURIComponent(w.id))}">
      <header><h3>${esc(w.name)}</h3>${count ? `<span class="pr">★ ${count} PR${count > 1 ? 's' : ''}</span>` : ''}</header>
      <p>${meta(w, unit)}</p>
      <ul>${w.exercises.map(e => `<li><span>${e.sets.length} × ${esc(exercise(e.exerciseId).name)}</span><span>${fmtSet(best(e.sets), unit)}</span></li>`).join('')}</ul></a>`;
  }).join('') || '<p class="empty">Finished workouts show up here.</p>'}`;
}

export function workoutView(id) {
  const w = state.workouts.find(x => x.id === id);
  if (!w) return `${back('#/history', 'History')}<p class="empty">That workout isn't here any more.</p>`;
  const prs = prKeys(state.workouts), { unit } = state.settings;
  return `${back('#/history', 'History')}<div data-id="${esc(w.id)}"><h1>${esc(w.name)}</h1>
    <p>${meta(w, unit)}</p>
    <div class="row"><button class="btn primary" data-act="repeat">Repeat</button><button class="btn" data-act="edit">Edit</button></div>
    ${w.exercises.map((e, i) => `<section class="block"><h2><a href="#/exercise/${esc(encodeURIComponent(e.exerciseId))}">${esc(exercise(e.exerciseId).name)}</a></h2>
      <ol class="sets">${e.sets.map((s, j) => `<li><span>${fmtSet(s, unit)}</span>${prs.has(`${w.id}:${i}:${j}`) ? PR : ''}</li>`).join('')}</ol></section>`).join('')}
    <button class="btn wide" data-act="summary">View summary</button>
    <section class="block"><h2>Muscles worked</h2>${bodyMap(muscleLevels(w, exercise), { figure: state.settings.figure })}</section>
    <button class="btn wide" data-act="saveRoutine">Save as routine</button>
    <button class="btn danger wide" data-act="deleteWorkout">Delete</button></div>`;
}

const NO_MATCH = '<p class="empty">No match. You can add it with New exercise.</p>';
const row = (e, detail = '') => `<button class="pick" data-pick="${esc(e.id)}"><span><b>${esc(e.name)}</b>${detail ? `<small>${detail}</small>` : ''}</span><small>${e.muscle}</small></button>`;
export const exerciseList = (query, muscle) => search(allExercises(), query, muscle).map(e => row(e)).join('') || NO_MATCH;

const starButton = ({ id, name }) => `<button class="icon star" data-act="star" data-id="${esc(id)}" aria-label="Star ${esc(name)}" aria-pressed="${state.settings.starred.includes(id)}">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/></svg></button>`;

/** The exercises tab: everything can be starred, and starred then most used exercises come first until you search. */
export function exerciseTab(query, muscle) {
  const all = allExercises(), { starred, unit } = state.settings;
  const line = (e, detail) => `<div class="starrow">${row(e, detail)}${starButton(e)}</div>`;
  const list = search(all, query, muscle).map(e => line(e)).join('') || NO_MATCH;
  if (query.trim() || muscle) return list;
  const known = id => all.some(e => e.id === id), stars = all.filter(e => starred.includes(e.id));
  const often = mostUsed(state.workouts, Date.now()).filter(id => known(id) && !starred.includes(id)).slice(0, 5).map(exercise);
  const detail = e => {
    const n = exerciseTotals(state.workouts, e.id, unit).workouts;
    if (!n) return 'Not logged yet';
    return `${n} workout${n === 1 ? '' : 's'}, best ${fmtSet(best(state.workouts.flatMap(w => w.exercises.filter(x => x.exerciseId === e.id).flatMap(x => x.sets))), unit)}`;
  };
  return `<section class="suggested"><h2 class="month">Suggested</h2>
    ${[...stars, ...often].map(e => line(e, detail(e))).join('') || '<p>Star an exercise to keep it here. The ones you do most will show up too.</p>'}</section>
    <h2 class="month">All exercises</h2>${list}`;
}

export const searchBar = () => `<div class="row search">
  <input type="search" placeholder="Search exercises" aria-label="Search exercises" autocomplete="off">
  <select aria-label="Muscle"><option value="">All</option>${MUSCLES.map(m => `<option>${m}</option>`).join('')}</select></div>`;

export const exercisesView = () => `<div class="section"><h1>Exercises</h1><button class="btn quiet" data-act="newExercise">New exercise</button></div>
  ${searchBar()}<div class="results">${exerciseTab('', '')}</div>`;

export function exerciseView(id) {
  const ex = exercise(id), { unit } = state.settings;
  const r = records(state.workouts, id), s = series(state.workouts, id, unit), prs = prKeys(state.workouts);
  const sessions = newest(state.workouts.filter(w => w.exercises.some(e => e.exerciseId === id)));
  const oneRm = s.points.length ? Math.max(...s.points.map(p => p.value)) : 0;
  const t = exerciseTotals(state.workouts, id, unit);
  const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `${back('#/exercises', 'Exercises')}<div data-id="${esc(id)}"><div class="section"><h1>${esc(ex.name)}</h1>${starButton({ id, name: ex.name })}</div><p>${ex.muscle}</p>
    ${sessions.length ? `<dl class="stats">
      ${r.weight ? stat('Heaviest', fmtSet(r.weight, unit)) + stat('Est. 1-rep max', `${oneRm} ${unit}`) : ''}
      ${r.reps ? stat('Most reps', fmtSet(r.reps, unit)) : ''}
      ${stat('Workouts', t.workouts)}${stat('Sets', t.sets.toLocaleString())}${stat('Reps', t.reps.toLocaleString())}
      ${t.volume ? stat('Total volume', fmtVolume(t.volume, unit)) : ''}${stat('Last done', fmtDate(t.last))}</dl>
    ${s.points.length ? `<section class="block"><h2>${s.metric === 'e1rm' ? 'Estimated 1-rep max' : 'Most reps in a set'}</h2><div id="chart"></div></section>` : ''}
    <h2 class="month">Every session</h2>
    ${sessions.map(w => `<a class="block session" href="#/history/${esc(encodeURIComponent(w.id))}"><h3>${fmtDate(w.startedAt)}</h3><ol class="sets">
      ${w.exercises.flatMap((e, i) => (e.exerciseId === id ? e.sets.map((x, j) => `<li><span>${fmtSet(x, unit)}</span>${prs.has(`${w.id}:${i}:${j}`) ? PR : ''}</li>`) : [])).join('')}</ol></a>`).join('')}`
    : '<p class="empty">Log this exercise and your progress will show up here.</p>'}
    ${ex.custom ? `<div class="row"><button class="btn" data-act="editExercise">Rename</button>
      ${inUse(id) ? '' : '<button class="btn danger" data-act="deleteExercise">Delete</button>'}</div>` : ''}</div>`;
}

const ACCENTS = [['blue', 'Blue'], ['teal', 'Teal'], ['green', 'Green'], ['orange', 'Orange'], ['red', 'Red'], ['pink', 'Pink'], ['purple', 'Purple']];

export function settingsView(lastExport) {
  const { unit, rest, figure, theme, accent, sound, autoRest, sets, weekStart } = state.settings, n = state.workouts.length;
  const radio = (name, value, current) => `<input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''}>`;
  const choice = (title, name, options, current) => `<fieldset class="option"><legend>${title}</legend><div class="segment">${options.map(([value, label]) =>
    `<label>${radio(name, value, current)}<span>${label}</span></label>`).join('')}</div></fieldset>`;
  const select = (title, name, options, current) => `<label class="option section">${title}<select name="${name}">${options.map(([value, label]) =>
    `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`;
  const times = [...new Set([30, 45, 60, 90, 120, 150, 180, 240, 300, rest])].sort((a, b) => a - b).map(s => [s, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`]);
  return `<h1>Settings</h1>
    <section class="block"><h2>Look</h2>
      ${choice('Appearance', 'theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], theme)}
      <fieldset class="option"><legend>Accent color</legend><div class="accents">${ACCENTS.map(([value, label]) =>
        `<label>${radio('accent', value, accent)}<i data-accent="${value}"></i><span>${label}</span></label>`).join('')}</div></fieldset>
      ${choice('Body diagram', 'figure', [['male', 'Male'], ['female', 'Female']], figure)}</section>
    <section class="block"><h2>Rest timer</h2>
      ${select('Length', 'rest', times, rest)}
      ${choice('Start after each set', 'autoRest', [['on', 'On'], ['off', 'Off']], autoRest ? 'on' : 'off')}
      ${choice('Timer sound', 'sound', [['off', 'Off'], ['beep', 'Beep'], ['bell', 'Bell'], ['horn', 'Horn']], sound)}</section>
    <section class="block"><h2>Workouts</h2>
      ${choice('Units', 'unit', [['lb', 'lb'], ['kg', 'kg']], unit)}
      ${select('Sets for a new exercise', 'sets', Array.from({ length: 10 }, (_, i) => [i + 1, i + 1]), sets)}
      ${choice('Week starts on', 'weekStart', [[0, 'Sunday'], [1, 'Monday']], weekStart)}</section>
    <section class="block"><h2>Backup</h2>
      <p>Your ${n} ${n === 1 ? 'workout is' : 'workouts are'} stored only on this device. Export a copy now and then and keep it somewhere safe.</p>
      <p>Last export: ${lastExport ? fmtDate(lastExport) : 'never'}</p>
      <div class="row"><button class="btn primary" data-act="export">Export</button><button class="btn" data-act="import">Import</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden></section>`;
}
