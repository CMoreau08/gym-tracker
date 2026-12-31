// Parts of the profile tab about getting somewhere: lift goals, body weight and badges.
import { state, exercise } from '../state.js';
import { esc, fmtDate, fmtSet } from '../ui.js';
import { convert } from '../units.js';
import { goalStatus, dueText, dayTime } from '../goals.js';
import { top } from './top.js';
import { pace } from '../suggest.js';
import { badges } from '../badges.js';
import { drawChart } from '../chart.js';

export function goalCard(g) {
  const { unit } = state.settings, s = goalStatus(g, state.workouts), target = fmtSet(g, unit);
  const p = pace(g, s.best, unit, Date.now());
  const status = s.reached ? `Reached ${fmtDate(s.reached.startedAt)}` : [s.best ? `Best so far ${fmtSet(s.best, unit)}` : 'Not lifted yet', dueText(g.date, Date.now())].filter(Boolean).join(', ');
  return `<div class="liftgoal" data-id="${esc(g.id)}"><header><h3><a href="#/exercise/${esc(encodeURIComponent(g.exerciseId))}">${esc(exercise(g.exerciseId).name)}</a></h3>
      <button class="icon" data-act="goalMenu" aria-label="Options for this goal">⋯</button></header>
    <div class="track" role="img" aria-label="${s.percent}% of the way"><i style="--w:${s.percent}%"></i></div>
    <p><b>${target}</b> ${s.reached ? '★ ' : ''}${status}</p>${p ? `<p>Needs about ${p.perWeek} ${unit} more a week.${p.fast ? " That's fast, so a later date may suit you better." : ''}</p>` : ''}</div>`;
}

export function goalsSection() {
  const order = g => (goalStatus(g, state.workouts).reached ? 2 : g.date ? 0 : 1);
  const list = [...state.settings.liftGoals].sort((a, b) => order(a) - order(b) || a.date.localeCompare(b.date));
  return `<section class="block"><div class="section"><h2>Lift goals</h2><button class="btn quiet" data-act="addGoal">Add goal</button></div>
    ${list.map(goalCard).join('') || '<p>Set a weight to reach, and a date to reach it by.</p>'}</section>`;
}

const weights = () => [...state.settings.weights].sort((a, b) => a.day.localeCompare(b.day));

export function weightSection() {
  const { unit } = state.settings, list = weights(), show = w => `${convert(w.weight, w.unit, unit)} ${unit}`;
  const change = list.length > 1 ? Math.round((convert(list.at(-1).weight, list.at(-1).unit, unit) - convert(list[0].weight, list[0].unit, unit)) * 10) / 10 : null;
  return `<section class="block"><div class="section"><h2>Body weight</h2><button class="btn quiet" data-act="logWeight">Log weight</button></div>
    ${list.length ? `<div id="weight-chart"></div>
      ${change === null ? '' : `<p>${change ? `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} ${unit}` : 'No change'} since ${fmtDate(dayTime(list[0].day), { month: 'short', day: 'numeric' })}.</p>`}
      <details><summary>All entries (${list.length})</summary><ul class="sets">${[...list].reverse().map(w =>
        `<li data-day="${w.day}"><span>${fmtDate(dayTime(w.day))}</span><span><b>${show(w)}</b><button class="icon" data-act="deleteWeight" aria-label="Delete ${fmtDate(dayTime(w.day))}">×</button></span></li>`).join('')}</ul></details>`
    : '<p>Log your weight now and then to see it on a chart.</p>'}</section>`;
}

export function drawWeight() {
  const el = document.getElementById('weight-chart'), { unit } = state.settings;
  if (el) drawChart(el, weights().map(w => ({ t: dayTime(w.day), value: convert(w.weight, w.unit, unit) })), unit);
}

export const allBadges = () => badges(state.workouts, state.settings);
export const badge = b => `<li class="badge ${b.workoutId ? 'got' : ''}"><i>${b.id.startsWith('early') ? '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>'
  : b.id.startsWith('late') ? '<svg viewBox="0 0 24 24"><path d="M19 14.5A8 8 0 0 1 9.5 5a8 8 0 1 0 9.500 9.500z"/></svg>' : b.icon}</i>
  <b>${b.name}</b><small>${b.workoutId ? fmtDate(b.date, { month: 'short', day: 'numeric' }) : b.need > 1 ? `${b.have.toLocaleString()} of ${b.need.toLocaleString()}` : 'Not yet'}</small></li>`;

export function badgesSection() {
  const all = allBadges(), got = all.filter(b => b.workoutId).sort((a, b) => b.date - a.date);
  const next = all.filter(b => !b.workoutId).sort((a, b) => b.have / b.need - a.have / a.need);
  return `<section class="block"><div class="section"><h2>Badges</h2><a class="btn quiet" href="#/badges">See all</a></div>
    <p>${got.length} of ${all.length} earned</p><ul class="badges">${[...got, ...next].slice(0, 3).map(badge).join('')}</ul></section>`;
}

export function badgesView() {
  const all = allBadges(), got = all.filter(b => b.workoutId).sort((a, b) => b.date - a.date), rest = all.filter(b => !b.workoutId);
  return `${top('Badges', { back: ['#/profile', 'Profile'] })}
    ${got.length ? `<section class="block"><h2>Earned</h2><ul class="badges">${got.map(badge).join('')}</ul></section>` : ''}
    ${rest.length ? `<section class="block"><h2>${got.length ? 'Still to earn' : 'All to earn'}</h2><ul class="badges">${rest.map(badge).join('')}</ul></section>` : ''}`;
}
