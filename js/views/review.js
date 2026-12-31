import { state, exercise } from '../state.js';
import { esc, fmtLength, fmtSet, fmtVolume } from '../ui.js';
import { volume, previousLike, prKeys } from '../stats.js';
import { muscleLevels } from '../muscles.js';
import { bodyMap } from '../body.js';

function comparison(w, unit) {
  const now = volume(w, unit), prev = previousLike(state.workouts, w);
  if (!prev) return `Your first ${esc(w.name)}. Next time you'll see how it compares.`;
  const diff = Math.round((now - volume(prev, unit)) * 10) / 10;
  if (!diff) return 'The same volume as last time.';
  return `${fmtVolume(Math.abs(diff), unit)} ${diff > 0 ? 'more' : 'less'} than last time.`;
}

/** Shown right after finishing, and from a past workout. */
export function reviewView(id) {
  const w = state.workouts.find(x => x.id === id);
  if (!w) return '<p class="empty">That workout isn\'t here any more.</p>';
  const { unit } = state.settings, prs = prKeys(state.workouts);
  const records = w.exercises.flatMap((e, i) => e.sets.flatMap((s, j) =>
    (prs.has(`${w.id}:${i}:${j}`) ? [`<li><span>${esc(exercise(e.exerciseId).name)}</span><b>${fmtSet(s, unit)}</b></li>`] : [])));
  const sets = w.exercises.reduce((n, e) => n + e.sets.length, 0), v = volume(w, unit);
  return `<div class="review"><h1>Workout complete</h1><p>${esc(w.name)}</p>
    ${bodyMap(muscleLevels(w, exercise), { animate: true, figure: state.settings.figure })}
    <dl class="stats">
      <div><dt>Volume</dt><dd>${fmtVolume(v, unit)}</dd></div>
      <div><dt>Time</dt><dd>${fmtLength(w.endedAt - w.startedAt)}</dd></div>
      <div><dt>Sets</dt><dd>${sets}</dd></div></dl>
    ${v ? `<p>${comparison(w, unit)}</p>` : '<p>Volume counts weight lifted, so bodyweight sets add nothing to it.</p>'}
    ${records.length ? `<section class="block"><h2>${records.length > 1 ? 'New records' : 'New record'}</h2><ul class="sets">${records.join('')}</ul></section>` : ''}
    <button class="btn primary wide" data-act="done">Done</button></div>`;
}
