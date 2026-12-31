import { state, exercise, allExercises, inUse, cardio } from '../state.js';
import { esc, fmtClock, fmtDate, fmtDist, fmtLength, fmtSet, fmtVolume } from '../ui.js';
import { MUSCLES, search } from '../exercises.js';
import { records, prKeys, series, volume, mostUsed, exerciseTotals } from '../stats.js';
import { convertDist, distUnitFor, e1rm } from '../units.js';
import { counts, isCardio, labels, supersetOf } from '../sets.js';
import { cardioTotals, monthGrid } from '../period.js';
import { top } from './top.js';
import { goalCard } from './progress.js';
import { RIR, nextFor } from './editor.js';
import { STYLES } from '../suggest.js';
import { muscleLevels } from '../muscles.js';
import { bodyMap } from '../body.js';

const newest = list => [...list].sort((a, b) => b.startedAt - a.startedAt);
const better = (b, a) => (isCardio(a) ? (b.distance ?? 0) - (a.distance ?? 0) || (b.time ?? 0) - (a.time ?? 0) : e1rm(b) - e1rm(a) || (!e1rm(a) && (b.reps ?? 0) - (a.reps ?? 0))) > 0;
const best = sets => { const main = sets.filter(counts); return (main.length ? main : sets).reduce((a, b) => (better(b, a) ? b : a)); };
/** The sets of one exercise as list items, saying which were warm-ups or drop sets, with any notes. */
const setLines = (e, unit, isPr) => { const names = labels(e.sets); return e.sets.map((s, j) => `<li><span>${fmtSet(s, unit)}${{ W: ' <small>Warm-up</small>', D: ' <small>Drop set</small>' }[names[j]] ?? ''}${s.rir === undefined ? '' : ` <small>RIR ${RIR[s.rir][1]}</small>`}${
  s.note ? `<small class="note">${esc(s.note)}</small>` : ''}</span>${isPr(j) ? PR : ''}</li>`).join(''); };
const PR = '<span class="pr" title="Personal record">★ PR</span>';

const meta = (w, unit) => {
  const v = volume(w, unit);
  return `${fmtDate(w.startedAt)}, ${fmtLength(w.endedAt - w.startedAt)}${v ? `, ${fmtVolume(v, unit)} volume` : ''}`;
};

export function homeView() {
  return `${top('Workout')}
    ${state.active ? '<button class="btn primary wide" data-act="resume">Resume workout</button>' : '<button class="btn primary wide" data-act="startEmpty">Start empty workout</button>'}
    <div class="section"><h2>Routines</h2><button class="btn quiet" data-act="newRoutine">New routine</button></div>
    ${state.routines.map(r => `<div class="routine block" data-id="${esc(r.id)}">
      <header><h3>${esc(r.name)}</h3><button class="icon" data-act="routineMenu" aria-label="Options for ${esc(r.name)}">⋯</button></header>
      <p>${esc(r.exercises.map(e => `${e.sets} × ${exercise(e.exerciseId).name}`).join(', '))}</p>
      <button class="btn wide" data-act="startRoutine">Start</button></div>`).join('')
      || '<p class="empty">Save the workouts you do often as routines, and start them with one tap.</p>'}`;
}

function calendar() {
  const now = Date.now(), g = monthGrid(state.workouts, state.calendar, now), trained = g.days.filter(d => d.count).length;
  const cell = d => {
    const cls = d.today ? 'today' : '';
    return d.count ? `<button class="${cls}" data-act="openDay" data-offset="${d.offset}" aria-label="${d.label}, ${d.count} workout${d.count > 1 ? 's' : ''}">${d.number}</button>` : `<span class="${cls}">${d.number}</span>`;
  };
  return `<section class="block"><div class="period"><button class="icon" data-act="prevMonth" aria-label="Previous month" ${g.start <= Math.min(now, ...state.workouts.map(w => w.startedAt)) ? 'disabled' : ''}>‹</button>
      <h2>${g.label}</h2><button class="icon" data-act="nextMonth" aria-label="Next month" ${state.calendar === 0 ? 'disabled' : ''}>›</button></div>
    <div class="days">${g.weekdays.map(n => `<small aria-hidden="true">${n}</small>`).join('')}${'<i></i>'.repeat(g.blanks)}${g.days.map(cell).join('')}</div>
    <p>${trained ? `Trained on ${trained} day${trained > 1 ? 's' : ''}. Tap one to see its workout.` : 'No workouts this month.'}</p></section>`;
}

export function historyView() {
  const prs = prKeys(state.workouts), { unit } = state.settings;
  let month = '';
  const chart = state.workouts.some(w => volume(w, unit)) ? '<section class="block"><h2>Volume per workout</h2><div id="bars"></div></section>' : '';
  return `${top('History')}${state.workouts.length ? calendar() : ''}${chart}${newest(state.workouts).map(w => {
    const m = new Date(w.startedAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const heading = m === month ? '' : `<h2 class="month">${m}</h2>`;
    month = m;
    const count = [...prs].filter(k => k.startsWith(`${w.id}:`)).length;
    return `${heading}<a class="card block" href="#/history/${esc(encodeURIComponent(w.id))}">
      <header><h3>${esc(w.name)}</h3>${count ? `<span class="pr">★ ${count} PR${count > 1 ? 's' : ''}</span>` : ''}</header>
      <p>${meta(w, unit)}</p>
      <ul>${w.exercises.map(e => `<li><span>${isCardio(e.sets[0]) ? '' : `${e.sets.filter(counts).length || e.sets.length} × `}${esc(exercise(e.exerciseId).name)}</span><span>${fmtSet(best(e.sets), unit)}</span></li>`).join('')}</ul></a>`;
  }).join('') || '<p class="empty">Finished workouts show up here.</p>'}`;
}

export function workoutView(id) {
  const w = state.workouts.find(x => x.id === id);
  if (!w) return `${top('Workout', { back: ['#/history', 'History'] })}<p class="empty">That workout isn't here any more.</p>`;
  const prs = prKeys(state.workouts), { unit } = state.settings;
  return `<div data-id="${esc(w.id)}">${top(esc(w.name), { back: ['#/history', 'History'], below: `<p>${meta(w, unit)}</p>` })}
    <div class="row"><button class="btn primary" data-act="repeat">Repeat</button><button class="btn" data-act="edit">Edit</button></div>
    ${w.exercises.map((e, i) => `<section class="block">${supersetOf(w.exercises, i) ? `<small class="tag">Superset ${supersetOf(w.exercises, i).letter}</small>` : ''}<h2><a href="#/exercise/${esc(encodeURIComponent(e.exerciseId))}">${esc(exercise(e.exerciseId).name)}</a></h2>
      <ol class="sets">${setLines(e, unit, j => prs.has(`${w.id}:${i}:${j}`))}</ol></section>`).join('')}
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

export const exercisesView = () => `${top('Exercises', { action: '<button class="btn quiet" data-act="newExercise">New exercise</button>' })}
  ${searchBar()}<div class="results">${exerciseTab('', '')}</div>`;

function cardioStats(sessions, id, unit, stat) {
  const only = sessions.map(w => ({ ...w, exercises: w.exercises.filter(e => e.exerciseId === id) })), all = cardioTotals(only, unit);
  const sets = only.flatMap(w => w.exercises.flatMap(e => e.sets)).filter(isCardio), dist = s => convertDist(s.distance, s.distUnit, distUnitFor(unit)) ?? 0;
  const paced = sets.filter(s => dist(s) && s.time).map(s => s.time / dist(s));
  return stat('Total time', fmtClock(all.time)) + stat('Longest', fmtClock(Math.max(...sets.map(s => s.time ?? 0))))
    + (all.distance ? stat('Total distance', fmtDist(all.distance, unit)) + stat('Farthest', fmtDist(Math.max(...sets.map(dist)), unit)) : '')
    + (paced.length ? stat('Best pace', `${fmtClock(Math.round(Math.min(...paced)))} / ${distUnitFor(unit)}`) : '');
}

export function exerciseView(id) {
  const ex = exercise(id), { unit } = state.settings;
  const r = records(state.workouts, id), s = series(state.workouts, id, unit), prs = prKeys(state.workouts);
  const sessions = newest(state.workouts.filter(w => w.exercises.some(e => e.exerciseId === id)));
  const oneRm = s.points.length ? Math.max(...s.points.map(p => p.value)) : 0;
  const next = state.settings.suggest && nextFor(id);
  const run = cardio(id), t = exerciseTotals(state.workouts, id, unit);
  const stat = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  return `<div data-id="${esc(id)}">${top(esc(ex.name), { back: ['#/exercises', 'Exercises'], action: starButton({ id, name: ex.name }), below: `<p>${ex.muscle}</p>` })}
    ${state.settings.notes[id] ? `<p class="note">${esc(state.settings.notes[id])}</p>` : ''}
    <div class="row"><button class="btn" data-act="editNote">${state.settings.notes[id] ? 'Edit note' : 'Add note'}</button>${cardio(id) ? '' : '<button class="btn" data-act="setGoal">Set a goal</button>'}</div>
    ${state.settings.liftGoals.filter(g => g.exerciseId === id).map(goalCard).join('')}
    ${next ? `<section class="nexttime"><h2>Next time</h2><p><b>${next.title}</b> ${next.why}</p></section>` : ''}
    ${sessions.length ? `<dl class="stats">
      ${r.weight ? stat('Heaviest', fmtSet(r.weight, unit)) + stat('Est. 1-rep max', `${oneRm} ${unit}`) : ''}
      ${r.reps ? stat('Most reps', fmtSet(r.reps, unit)) : ''}
      ${stat('Workouts', t.workouts)}${run ? cardioStats(sessions, id, unit, stat) : stat('Sets', t.sets.toLocaleString()) + stat('Reps', t.reps.toLocaleString())}
      ${t.volume ? stat('Total volume', fmtVolume(t.volume, unit)) : ''}${stat('Last done', fmtDate(t.last))}</dl>
    ${s.points.length ? `<section class="block"><h2>${{ e1rm: 'Estimated 1-rep max', reps: 'Most reps in a set', distance: 'Longest distance', time: 'Longest time' }[s.metric]}</h2><div id="chart"></div></section>` : ''}
    <h2 class="month">Every session</h2>
    ${sessions.map(w => `<a class="block session" href="#/history/${esc(encodeURIComponent(w.id))}"><h3>${fmtDate(w.startedAt)}</h3><ol class="sets">
      ${w.exercises.flatMap((e, i) => (e.exerciseId === id ? [setLines(e, unit, j => prs.has(`${w.id}:${i}:${j}`))] : [])).join('')}</ol></a>`).join('')}`
    : '<p class="empty">Log this exercise and your progress will show up here.</p>'}
    ${ex.custom ? `<div class="row"><button class="btn" data-act="editExercise">Rename</button>
      ${inUse(id) ? '' : '<button class="btn danger" data-act="deleteExercise">Delete</button>'}</div>` : ''}</div>`;
}

const ACCENTS = [['blue', 'Blue'], ['teal', 'Teal'], ['green', 'Green'], ['orange', 'Orange'], ['red', 'Red'], ['pink', 'Pink'], ['purple', 'Purple']];

export function settingsView(lastExport) {
  const { unit, rest, figure, theme, accent, sound, autoRest, sets, weekStart, style, suggest, askRir } = state.settings, n = state.workouts.length;
  const radio = (name, value, current) => `<input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''}>`;
  const choice = (title, name, options, current) => `<fieldset class="option"><legend>${title}</legend><div class="segment">${options.map(([value, label]) =>
    `<label>${radio(name, value, current)}<span>${label}</span></label>`).join('')}</div></fieldset>`;
  const select = (title, name, options, current) => `<label class="option section">${title}<select name="${name}">${options.map(([value, label]) =>
    `<option value="${value}" ${value === current ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`;
  const times = [...new Set([30, 45, 60, 90, 120, 150, 180, 240, 300, rest])].sort((a, b) => a - b).map(s => [s, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`]);
  return `${top('Settings')}
    <section class="block"><h2>Look</h2>
      ${choice('Appearance', 'theme', [['auto', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']], theme)}
      <fieldset class="option"><legend>Accent color</legend><div class="accents">${ACCENTS.map(([value, label]) =>
        `<label>${radio('accent', value, accent)}<i data-accent="${value}"></i><span>${label}</span></label>`).join('')}</div></fieldset>
      ${choice('Body diagram', 'figure', [['male', 'Male'], ['female', 'Female']], figure)}</section>
    <section class="block"><h2>Coaching</h2>
      ${choice('Training style', 'style', [['strength', 'Heavy'], ['muscle', 'Middle'], ['endurance', 'Light']], style)}
      <p>${['Heavy', 'Middle', 'Light'].map((l, i) => `${l} is ${Object.values(STYLES)[i].join(' to ')} reps`).join(', ')}. A lift goal overrides this for its exercise.</p>
      ${choice('Suggest weights', 'suggest', [['on', 'On'], ['off', 'Off']], suggest ? 'on' : 'off')}
      ${choice('Ask reps in reserve (RIR) after each set', 'askRir', [['on', 'On'], ['off', 'Off']], askRir ? 'on' : 'off')}</section>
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
