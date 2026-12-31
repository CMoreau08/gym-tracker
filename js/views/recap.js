import { state, exercise } from '../state.js';
import { esc, fmtDist, fmtLength, fmtSet, fmtVolume } from '../ui.js';
import { recap } from '../recap.js';
import { compareTo } from '../period.js';
import { REGIONS } from '../muscles.js';
import { bodyMap } from '../body.js';

const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
export const recapFor = year => recap(state.workouts, year, { unit: state.settings.unit, lookup: exercise });

/** The year's facts as [label, value, note], best first. Shared by the page and the picture. */
export function recapFacts(r) {
  const { unit } = state.settings, name = id => exercise(id).name;
  return [
    r.gain && ['Biggest gain', `+${r.gain.by} ${unit}`, `${name(r.gain.id)}, estimated 1-rep max`],
    r.heaviest && ['Heaviest lift', fmtSet(r.heaviest.set, unit), name(r.heaviest.id)],
    ['Go-to exercise', name(r.favorite.id), plural(r.favorite.count, 'workout')],
    r.week > 1 && ['Longest streak', plural(r.week, 'week'), 'with a workout every week'],
    r.records && ['Records', r.records.toLocaleString(), ''],
    r.workouts > 2 && ['Busiest month', r.month.name, plural(r.month.count, 'workout')],
    r.workouts > 2 && ['Favorite day', r.day.name, plural(r.day.count, 'workout')],
    r.cardio.sessions && ['Cardio', r.cardio.distance ? fmtDist(r.cardio.distance, unit) : fmtLength(r.cardio.time * 1000), plural(r.cardio.sessions, 'session')],
    r.muscle && ['Most trained', REGIONS[r.muscle], ''],
  ].filter(Boolean);
}

export function recapView(id) {
  const now = new Date().getFullYear(), year = Number(id) || now, r = recapFor(year), { unit, figure } = state.settings;
  const years = state.workouts.map(w => new Date(w.startedAt).getFullYear()), at = (y, label, sign, ok) =>
    (ok ? `<a class="icon" href="#/recap/${y}" aria-label="${label}">${sign}</a>` : '<span class="icon"></span>');
  return `<header class="top"><a class="back" href="#/profile">‹ Profile</a>
    <div class="period">${at(year - 1, 'Year before', '‹', years.some(y => y < year))}<h2>${year}</h2>${at(year + 1, 'Year after', '›', years.some(y => y > year))}</div>
    ${r ? `<div class="poster"><p>${year === now ? 'Your year so far' : 'Your year'}</p><strong>${plural(r.workouts, 'workout')}</strong>
      <p>${[r.volume && `${fmtVolume(r.volume, unit)} lifted`, `${fmtLength(r.time)} of training`].filter(Boolean).join(' in ')}</p>${compareTo(r.kg) ? `<p>${compareTo(r.kg)}</p>` : ''}</div>` : ''}</header>
    ${r ? `    <dl class="highlights">${recapFacts(r).map(([label, value, note]) => `<div><dt>${label}</dt><dd><b>${esc(value)}</b>${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`).join('')}</dl>
    ${r.muscle ? `<section class="block"><h2>What you trained</h2>${bodyMap(r.levels, { figure })}</section>` : ''}
    <button class="btn primary wide" data-act="shareRecap" data-year="${year}">Share</button>` : '<p class="empty">No workouts in this year.</p>'}`;
}
