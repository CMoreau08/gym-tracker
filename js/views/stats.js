import { state, exercise } from '../state.js';
import { counts, isCardio } from '../sets.js';
import { esc, fmtDist, fmtDate, fmtLength, fmtSet, fmtVolume } from '../ui.js';
import { volume, prKeys } from '../stats.js';
import { toKg } from '../units.js';
import { range, buckets, inRange, totals, streaks, compareTo, trainingDay, weekdayIndex, cardioTotals } from '../period.js';
import { REGIONS, GROUP_NAMES, muscleLoad, levelsOf, groupSets } from '../muscles.js';
import { bodyMap } from '../body.js';
import { drawBars } from '../chart.js';

const KINDS = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year'], ['life', 'Lifetime']];
const METRICS = [['volume', 'Volume'], ['sets', 'Sets'], ['reps', 'Reps'], ['workouts', 'Workouts']];
const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
const top = (list, score) => list.reduce((a, b) => (!a || score(b) > score(a) ? b : a), null);

/** Everything the page needs for the chosen period. */
function current() {
  const { kind, offset } = state.stats, now = Date.now(), r = range(kind, offset, now);
  return { kind, offset, now, r, workouts: inRange(state.workouts, r) };
}

function radar(groups) {
  const R = 100, max = Math.max(...Object.values(groups)) || 1;
  const pt = (i, k) => { const a = (i / 6) * 2 * Math.PI; return [Math.sin(a) * R * k, -Math.cos(a) * R * k].map(n => n.toFixed(1)); };
  const ring = k => GROUP_NAMES.map((_, i) => pt(i, k)).join(' ');
  const points = GROUP_NAMES.map((g, i) => pt(i, groups[g] / max));
  return `<svg class="radar" viewBox="-172 -146 344 292" role="img" aria-label="${GROUP_NAMES.map(g => `${g} ${plural(groups[g], 'set')}`).join(', ')}">
    ${[0.2, 0.4, 0.6, 0.8, 1].map(k => `<polygon class="web" points="${ring(k)}"/>`).join('')}
    ${GROUP_NAMES.map((_, i) => `<line class="web" x2="${pt(i, 1)[0]}" y2="${pt(i, 1)[1]}"/>`).join('')}
    <polygon class="area" points="${points.join(' ')}"/>
    ${points.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4"/>`).join('')}
    ${GROUP_NAMES.map((g, i) => {
      const [x, y] = pt(i, 1.1).map(Number), anchor = Math.abs(x) < 1 ? 'middle' : x > 0 ? 'start' : 'end';
      const top = i === 0 ? y - 18 : i === 3 ? y + 12 : y;
      return `<text x="${x}" y="${top}" text-anchor="${anchor}">${g}</text><text class="n" x="${x}" y="${top + 16}" text-anchor="${anchor}">${plural(groups[g], 'set')}</text>`;
    }).join('')}</svg>`;
}

function ranking(load) {
  const rows = Object.entries(load).sort((a, b) => b[1] - a[1]), rest = Object.keys(REGIONS).filter(m => !load[m]);
  return `<ol class="ranking">${rows.map(([m, n]) => `<li><span>${REGIONS[m]}</span><i style="--w:${(n / rows[0][1]) * 100}%"></i><b>${n}</b></li>`).join('')}</ol>
    <p>Muscles that only help on a set count as half.</p>
    ${rest.length ? `<p>Not trained: ${rest.map(m => REGIONS[m].toLowerCase()).join(', ')}.</p>` : ''}`;
}

/** One square per day of the year, a column per week. */
function calendar(r, workouts, unit) {
  const days = buckets('month', r, []), lead = weekdayIndex(r.start), size = 6.4;
  const byDay = days.map(d => inRange(workouts, d)), most = Math.max(1, ...byDay.map(ws => totals(ws, unit).sets));
  return `<svg class="calendar" viewBox="0 0 ${53.2 * size} ${7 * size}" role="img" aria-label="${plural(byDay.filter(ws => ws.length).length, 'training day')} this year">
    ${byDay.map((ws, i) => {
      const cell = i + lead, sets = totals(ws, unit).sets, lv = sets ? Math.ceil((sets / most) * 3) : 0;
      return `<rect class="lv${lv}" x="${Math.floor(cell / 7) * size}" y="${(cell % 7) * size}" width="${size - 1}" height="${size - 1}" rx="1"/>`;
    }).join('')}</svg>`;
}

function highlights(workouts, unit) {
  const lifts = workouts.flatMap(w => w.exercises.flatMap(e => e.sets.filter(counts).map(s => ({ w, e, s }))));
  const lift = top(lifts, x => toKg(x.s)), big = top(workouts, w => volume(w, unit)), long = top(workouts, w => w.endedAt - w.startedAt);
  const weekdays = new Map();
  for (const w of workouts) { const d = new Date(w.startedAt).toLocaleDateString(undefined, { weekday: 'long' }); weekdays.set(d, (weekdays.get(d) ?? 0) + 1); }
  const [weekday, times] = top([...weekdays], x => x[1]);
  const row = (label, value, note, w) => `<a href="#/history/${esc(encodeURIComponent(w.id))}"><dt>${label}</dt><dd><b>${value}</b><small>${note}</small></dd></a>`;
  return `<dl class="highlights">
    ${lift && toKg(lift.s) ? row('Heaviest lift', fmtSet(lift.s, unit), esc(exercise(lift.e.exerciseId).name), lift.w) : ''}
    ${workouts.length > 1 && volume(big, unit) ? row('Most volume', fmtVolume(volume(big, unit), unit), `${esc(big.name)}, ${fmtDate(big.startedAt)}`, big) : ''}
    ${workouts.length > 1 ? row('Longest workout', fmtLength(long.endedAt - long.startedAt), `${esc(long.name)}, ${fmtDate(long.startedAt)}`, long) : ''}
    ${weekdays.size > 1 && workouts.length > 2 ? `<div><dt>Favorite day</dt><dd><b>${weekday}</b><small>${plural(times, 'workout')}</small></dd></div>` : ''}</dl>`;
}

function favourites(workouts) {
  const count = new Map();
  for (const e of workouts.flatMap(w => w.exercises)) count.set(e.exerciseId, (count.get(e.exerciseId) ?? 0) + e.sets.filter(s => counts(s) || isCardio(s)).length);
  return `<ul class="sets">${[...count].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) =>
    `<li><a href="#/exercise/${esc(encodeURIComponent(id))}">${esc(exercise(id).name)}</a><b>${plural(n, exercise(id).muscle === 'Cardio' ? 'time' : 'set')}</b></li>`).join('')}</ul>`;
}

export function statsView() {
  const { kind, offset, now, r, workouts } = current(), { unit, figure, goal } = state.settings;
  const first = Math.min(...state.workouts.map(w => w.startedAt)), run = streaks(state.workouts, now, goal ?? 1);
  // For a day, compare with the last day trained rather than the day before, which is often a rest day.
  const prevOffset = kind === 'day' ? trainingDay(state.workouts, offset, -1, now) : offset - 1;
  const before = kind === 'life' || prevOffset === null ? null : inRange(state.workouts, range(kind, prevOffset, now));
  const t = totals(workouts, unit), was = before && totals(before, unit);
  const prs = [...prKeys(state.workouts)], records = list => { const ids = new Set(list.map(w => w.id)); return prs.filter(k => ids.has(k.split(':').slice(0, -2).join(':'))).length; };
  const tile = (label, value, then) => `<div><dt>${label}</dt><dd>${value}</dd>${was?.workouts ? `<small>${kind === 'day' ? 'Last time' : `${kind[0].toUpperCase() + kind.slice(1)} before`}: ${then}</small>` : ''}</div>`;
  const load = muscleLoad(workouts, exercise), moved = cardioTotals(workouts, unit);
  return `<h2 class="big" id="stats">Stats</h2>
    <div class="segment five">${KINDS.map(([k, label]) => `<label><input type="radio" name="kind" value="${k}" ${k === kind ? 'checked' : ''}><span>${label}</span></label>`).join('')}</div>
    ${kind === 'life' ? '' : `<div class="period"><button class="icon" data-act="earlier" aria-label="Earlier" ${(kind === 'day' ? prevOffset === null : r.start <= first && offset < 0) ? 'disabled' : ''}>‹</button>
      <h2>${r.label}</h2><button class="icon" data-act="later" aria-label="Later" ${offset === 0 ? 'disabled' : ''}>›</button></div>`}
    ${workouts.length ? `<dl class="totals">
      ${tile('Workouts', t.workouts, was?.workouts)}
      ${tile('Volume', fmtVolume(t.volume, unit), was && fmtVolume(was.volume, unit))}
      ${tile('Sets', t.sets.toLocaleString(), was?.sets.toLocaleString())}
      ${tile('Reps', t.reps.toLocaleString(), was?.reps.toLocaleString())}
      ${tile('Time', fmtLength(t.time), was && fmtLength(was.time))}
      ${tile('Records', records(workouts), before && records(before))}</dl>
      <p>${compareTo(totals(workouts, 'kg').volume)}</p>` : `<p class="empty">No workouts ${kind === 'life' ? 'yet. Finish one and your stats start here' : kind === 'day' ? 'today' : `in this ${kind}`}.</p>`}
    ${state.workouts.length ? `<section class="block"><h2>Streaks</h2><dl class="stats">
      <div><dt>Current</dt><dd>${plural(run.weeksNow, 'week')}</dd></div><div><dt>Longest</dt><dd>${plural(run.weeksBest, 'week')}</dd></div>
      <div><dt>Days in a row</dt><dd>${plural(run.daysBest, 'day')}</dd></div></dl>
      <p>${goal > 1 ? `A week counts when you reach your goal of ${goal} workouts.` : 'One workout keeps the week\'s streak going.'} These count all your workouts.</p></section>` : ''}
    ${workouts.length ? `
    <section class="block"><div class="section"><h2>${kind === 'day' ? 'Last 14 days' : 'Over time'}</h2><select name="metric" aria-label="Chart">${METRICS.map(([m, label]) =>
      `<option value="${m}" ${m === state.stats.metric ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div id="over-time"></div></section>
    ${kind === 'year' ? `<section class="block"><h2>Training days</h2>${calendar(r, workouts, unit)}</section>` : ''}
    ${moved.sessions ? `<section class="block"><h2>Cardio</h2><dl class="stats"><div><dt>Sessions</dt><dd>${moved.sessions}</dd></div><div><dt>Time</dt><dd>${fmtLength(moved.time * 1000)}</dd></div>${moved.distance ? `<div><dt>Distance</dt><dd>${fmtDist(moved.distance, unit)}</dd></div>` : ''}</dl></section>` : ''}
    <section class="block"><h2>Muscle balance</h2>${radar(groupSets(workouts, exercise))}</section>
    <section class="block"><h2>Muscle heat map</h2>${bodyMap(levelsOf(load), { figure })}</section>
    ${Object.keys(load).length ? `<section class="block"><h2>Sets per muscle</h2>${ranking(load)}</section>` : ''}
    ${kind === 'day' ? `<section class="block"><h2>${workouts.length > 1 ? 'Workouts' : 'Workout'}</h2><ul class="sets">${workouts.map(w => `<li><a href="#/history/${esc(encodeURIComponent(w.id))}">${esc(w.name)}</a><b>${fmtLength(w.endedAt - w.startedAt)}</b></li>`).join('')}</ul></section>` : ''}
    ${workouts.length > 1 || t.volume ? `<section class="block"><h2>Highlights</h2>${highlights(workouts, unit)}</section>` : ''}
    <section class="block"><h2>Most used exercises</h2>${favourites(workouts)}</section>` : ''}`;
}

/** The bar chart needs the page's width, so it is drawn once the view is on screen. */
export function drawStats() {
  const el = document.getElementById('over-time');
  if (!el) return;
  const { kind, r, workouts, now } = current(), { metric } = state.stats, { unit } = state.settings;
  const from = kind === 'day' ? state.workouts : workouts; // a day's chart shows the days leading up to it
  const items = buckets(kind, r, workouts, now).map(b => ({ label: b.label, short: b.short, value: totals(inRange(from, b), unit)[metric] }));
  drawBars(el, items, n => (metric === 'volume' ? fmtVolume(n, unit) : plural(n, metric.slice(0, -1))));
}
