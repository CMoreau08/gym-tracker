import { state, loadState, saveSettings } from './state.js';
import { actions, changed, importFile, wireSearch } from './actions.js';
import { editorView } from './views/editor.js';
import { homeView, historyView, workoutView, exercisesView, exerciseTab, exerciseView, settingsView } from './views/pages.js';
import { profileView } from './views/profile.js';
import { badgesView, drawWeight } from './views/progress.js';
import { recapView } from './views/recap.js';
import { filled, parseTime } from './sets.js';
import { drawStats } from './views/stats.js';
import { reviewView } from './views/review.js';
import { parseNum, distUnitFor } from './units.js';
import { series, volume } from './stats.js';
import { drawChart, drawBars } from './chart.js';
import { getRest, remaining, stopRest, chime, play, keepAwake } from './timer.js';
import { setWeekStart } from './period.js';
import { startUpdates, applyUpdate } from './update.js';
import { fmtClock, fmtDate, fmtVolume } from './ui.js';

export const LAST_EXPORT = 'gym.lastExport';
const main = document.querySelector('main'), bar = document.getElementById('bar');
const route = () => { const [, view = 'workout', id] = location.hash.split('/'); return { view: view || 'workout', id: id && decodeURIComponent(id) }; };

/** Which thing the editor screen is changing, if it is open. */
export const mode = () => ({ active: 'active', edit: 'edit', routine: 'routine' })[route().view];
export const go = hash => { if (location.hash === hash) render(); else location.hash = hash; };

export function render() {
  const { view, id } = route(), m = mode();
  setLook(state.settings);
  setWeekStart(state.settings.weekStart);
  if (m && !state[m]) return location.replace('#/workout');
  if (['workout', 'history', 'exercises', 'settings'].includes(view)) state.from = view;
  const views = { workout: homeView, history: () => (id ? workoutView(id) : historyView()), profile: profileView, stats: profileView, badges: badgesView, recap: () => recapView(id), exercises: exercisesView, exercise: () => exerciseView(id), review: () => reviewView(id), settings: () => settingsView(Number(localStorage.getItem(LAST_EXPORT))) };
  main.innerHTML = m ? editorView(m) : (views[view] ?? homeView)();
  paintStatusBar();
  const tab = { active: 'workout', routine: 'workout', review: 'workout', edit: 'history', exercise: 'exercises', stats: 'profile', badges: 'profile', recap: 'profile' }[view] ?? view;
  document.querySelectorAll('nav a').forEach(a => a.setAttribute('aria-current', a.hash === `#/${tab}` ? 'page' : 'false'));
  if (view === 'exercises') wireSearch(main, x => go(`#/exercise/${encodeURIComponent(x)}`), exerciseTab);
  const chart = document.getElementById('chart');
  if (chart) {
    const s = series(state.workouts, id, state.settings.unit);
    drawChart(chart, s.points, { e1rm: state.settings.unit, reps: 'reps', distance: distUnitFor(state.settings.unit), time: 'min' }[s.metric]);
  }
  const bars = document.getElementById('bars');
  if (bars) {
    const { unit } = state.settings;
    const recent = [...state.workouts].sort((a, b) => a.startedAt - b.startedAt).map(w => ({ label: `${w.name}, ${fmtDate(w.startedAt)}`, value: volume(w, unit) })).filter(p => p.value).slice(-12);
    drawBars(bars, recent, n => fmtVolume(n, unit));
  }
  drawStats();
  drawWeight();
  tick();
}

function tick() {
  const now = Date.now(), rest = state.active && getRest(), onActive = mode() === 'active';
  const elapsed = document.getElementById('elapsed');
  if (elapsed && state.active) {
    elapsed.textContent = fmtClock(Math.floor((now - state.active.startedAt) / 1000));
    document.getElementById('volume').textContent = fmtVolume(volume(state.active, state.settings.unit), state.settings.unit);
  }
  if (rest && rest.endAt <= now) {
    if (now - rest.endAt < 3000) chime(state.settings.sound); // long overdue means the app was closed: no late alarm
    stopRest();
    return tick();
  }
  const kind = rest ? 'rest' : onActive && state.active && !state.settings.autoRest ? 'manual' : state.active && !onActive && route().view !== 'workout' ? 'progress' : '';
  if (bar.dataset.kind !== kind) {
    bar.dataset.kind = kind;
    bar.innerHTML = { '': '',
      rest: `<div id="rest"><i></i><button class="icon" data-act="restLess" aria-label="15 seconds less">−15</button><span><small>Rest</small> <b class="clock"></b></span>
        <button class="icon" data-act="restMore" aria-label="15 seconds more">+15</button><button class="btn" data-act="restSkip">Skip</button></div>`,
      manual: `<div class="progress"><span>Rest timer</span><button class="btn" data-act="restStart">Start ${fmtClock(state.settings.rest)}</button></div>`,
      progress: '<div class="progress"><span>Workout in progress</span><button class="btn primary" data-act="resume">Resume</button></div>' }[kind];
  }
  if (rest) {
    const left = remaining(rest.endAt, now);
    bar.querySelector('b').textContent = fmtClock(left);
    bar.querySelector('i').style.transform = `scaleX(${Math.min(1, left / rest.total)})`;
  }
}

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b || (mode() && !state[mode()])) return; // the second half of a double tap
  await actions[b.dataset.act](b);
  tick();
});

main.addEventListener('input', e => {
  const el = e.target, field = el.dataset.field, item = state[mode()];
  if (!field || !item) return;
  if (field === 'name') item.name = el.value;
  else if (field === 'start') {
    const t = new Date(el.value).getTime();
    if (t >= 0) { item.endedAt += t - item.startedAt; item.startedAt = t; }
  } else if (field === 'minutes') {
    const n = parseNum(el.value);
    if (n) item.endedAt = item.startedAt + n * 60000;
  } else {
    const row = el.closest('[data-set]');
    const s = item.exercises[el.closest('[data-ex]').dataset.ex].sets[row.dataset.set];
    let n = field === 'time' ? parseTime(el.value) : parseNum(el.value);
    el.classList.toggle('bad', el.value.trim() !== '' && (n === null || (field === 'reps' && !Number.isInteger(n))));
    if (field === 'reps' && !Number.isInteger(n)) n = null;
    s[field] = n;
    if (field === 'weight') s.unit = state.settings.unit;
    if (field === 'distance') s.distUnit = distUnitFor(state.settings.unit);
    if (!filled(s) && s.done && mode() === 'active') {
      s.done = false;
      row.classList.remove('done');
      row.querySelector('.check').setAttribute('aria-pressed', 'false');
    }
  }
  changed();
});
main.addEventListener('focusin', e => { if (e.target.matches('.set input')) e.target.select(); });
// Every setting a control can change, and how to read its value.
const SETTINGS = { unit: String, figure: String, theme: String, accent: String, sound: String, autoRest: v => v === 'on', suggest: v => v === 'on', askRir: v => v === 'on', style: String, rest: Number, sets: Number, weekStart: Number, goal: v => Number(v) || null };
main.addEventListener('change', async e => {
  const { name, value } = e.target;
  if (name === 'sound') play(value); // hear it as you choose it
  if (SETTINGS[name]) {
    await saveSettings({ [name]: SETTINGS[name](value) });
    if (name === 'goal') render(); else setLook(state.settings);
  }
  if (e.target.name === 'kind') { Object.assign(state.stats, { kind: e.target.value, offset: 0 }); render(); }
  if (e.target.name === 'metric') { state.stats.metric = e.target.value; drawStats(); }
  if (e.target.id === 'file' && e.target.files[0]) { const [f] = e.target.files; e.target.value = ''; await importFile(f); }
});
addEventListener('hashchange', () => { document.querySelectorAll('dialog').forEach(d => d.close()); if (applyUpdate()) return; render(); scrollTo(0, 0); });
document.addEventListener('visibilitychange', () => { tick(); keepAwake(); });

try {
  await loadState();
  render();
  setInterval(tick, 250);
  navigator.storage?.persist?.(); // ask the phone not to clear our data
} catch (e) {
  console.error(e);
  main.innerHTML = "<h1>Can't open your data</h1><p>This browser may be in private mode, or out of storage. Close the app and try again.</p>";
}
startUpdates();
