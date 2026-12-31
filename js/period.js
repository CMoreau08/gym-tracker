// Time ranges, totals and streaks for the stats tab. Dates go through the Date constructor, so clock changes don't matter.
import { volume } from './stats.js';
import { counts, isCardio } from './sets.js';
import { convertDist, distUnitFor } from './units.js';

const date = (y, m, d = 1) => new Date(y, m, d).getTime();
const parts = t => { const d = new Date(t); return [d.getFullYear(), d.getMonth(), d.getDate()]; };
const dayStart = (t, add = 0) => { const [y, m, d] = parts(t); return date(y, m, d + add); };
let firstDay = 1;
/** 1 for Monday, 0 for Sunday. Everything about weeks here follows it. */
export const setWeekStart = day => { firstDay = day; };
/** How many days into its week a time falls. */
export const weekdayIndex = t => (new Date(t).getDay() - firstDay + 7) % 7;
export const weekStart = (t, add = 0) => dayStart(t, add * 7 - weekdayIndex(t));
const fmt = (t, o) => new Date(t).toLocaleDateString(undefined, o);

/** offset 0 is the current period, -1 the one before. end is exclusive. */
export function range(kind, offset, now) {
  const [y, m] = parts(now), short = { month: 'short', day: 'numeric' };
  if (kind === 'day') {
    const start = dayStart(now, offset);
    return { start, end: dayStart(now, offset + 1), label: ['Today', 'Yesterday'][-offset] ?? fmt(start, { weekday: 'long', month: 'short', day: 'numeric', ...(parts(start)[0] === y ? {} : { year: 'numeric' }) }) };
  }
  if (kind === 'week') {
    const start = weekStart(now, offset), end = weekStart(now, offset + 1);
    return { start, end, label: offset ? `${fmt(start, short)} to ${fmt(dayStart(end, -1), short)}` : 'This week' };
  }
  if (kind === 'month') {
    const start = date(y, m + offset);
    return { start, end: date(y, m + offset + 1), label: fmt(start, { month: 'long', year: 'numeric' }) };
  }
  if (kind === 'year') return { start: date(y + offset, 0), end: date(y + offset + 1, 0), label: String(y + offset) };
  return { start: -Infinity, end: Infinity, label: 'Lifetime' };
}

/** Whole days from today: -1 is yesterday. Rounding absorbs clock changes. */
export const dayOffset = (t, now) => Math.round((dayStart(t) - dayStart(now)) / 86400000) || 0;

/** One month for the calendar. offset 0 is this month. */
export function monthGrid(workouts, offset, now) {
  const r = range('month', offset, now), mine = inRange(workouts, r), week = weekStart(now);
  const days = buckets('month', r, []).map((d, i) => ({ number: i + 1, label: fmt(d.start, { weekday: 'long', month: 'long', day: 'numeric' }),
    count: inRange(mine, d).length, offset: dayOffset(d.start, now), today: d.start === dayStart(now) }));
  return { start: r.start, label: r.label, blanks: weekdayIndex(r.start), days,
    weekdays: [0, 1, 2, 3, 4, 5, 6].map(i => fmt(dayStart(week, i), { weekday: 'narrow' })) };
}

/** Age in years from "2000-12-31", or null if that isn't a past date. */
export function ageOn(birthday, now) {
  const [, y, m, d] = (/^(\d{4})-(\d\d)-(\d\d)$/.exec(birthday ?? '') ?? []).map(Number), [ny, nm, nd] = parts(now);
  if (!y) return null;
  const age = ny - y - (nm + 1 < m || (nm + 1 === m && nd < d) ? 1 : 0);
  return age >= 0 ? age : null;
}

/** "12 days", "5 months", "1 yr 5 mo". The first day counts as one. */
export function timeSince(from, now) {
  const [y, m, d] = parts(from), [ny, nm, nd] = parts(now), many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const months = (ny - y) * 12 + nm - m - (nd < d ? 1 : 0), years = Math.floor(months / 12);
  if (months < 1) return many(1 - dayOffset(from, now), 'day');
  if (!years) return many(months, 'month');
  return months % 12 ? `${years} yr ${months % 12} mo` : many(years, 'year');
}

/** The offset of the nearest training day before (step -1) or after (step 1) this one, or null. Forward ends at today. */
export function trainingDay(workouts, offset, step, now) {
  if (step > 0 && offset >= 0) return null;
  const from = dayStart(now, offset), today = dayStart(now), days = workouts.map(w => dayStart(w.startedAt)).filter(d => d <= today);
  const to = step < 0 ? Math.max(...days.filter(d => d < from)) : Math.min(today, ...days.filter(d => d > from));
  return Number.isFinite(to) ? dayOffset(to, now) : null;
}

export const inRange = (workouts, { start, end }) => workouts.filter(w => w.startedAt >= start && w.startedAt < end);

/** Slices of the period for the chart: {start, end, label, short}. */
export function buckets(kind, { start, end }, workouts, now = Date.now()) {
  const slices = (from, to, next, label, short) => {
    const out = [];
    for (let s = from; s < to;) { const e = next(s); out.push({ start: s, end: e, label: fmt(s, label), short: short(s, out.length) }); s = e; }
    return out;
  };
  const month = t => { const [y, m] = parts(t); return date(y, m + 1); };
  const day = { weekday: 'short', month: 'short', day: 'numeric' }, long = { month: 'long', year: 'numeric' };
  if (kind === 'day') return slices(dayStart(start, -13), end, t => dayStart(t, 1), day, t => fmt(t, { weekday: 'narrow' }));
  if (kind === 'week') return slices(start, end, t => dayStart(t, 1), day, t => fmt(t, { weekday: 'narrow' }));
  if (kind === 'month') return slices(start, end, t => dayStart(t, 1), day, (t, i) => (i % 7 ? '' : String(i + 1)));
  if (kind === 'year') return slices(start, end, month, long, t => fmt(t, { month: 'narrow' }));
  if (!workouts.length) return [];
  const [y, m] = parts(Math.min(...workouts.map(w => w.startedAt))), [ny, nm] = parts(Math.max(now, ...workouts.map(w => w.startedAt)));
  if ((ny - y) * 12 + nm - m < 12) return slices(date(y, m), date(ny, nm + 1), month, long, t => fmt(t, { month: 'narrow' }));
  return slices(date(y, 0), date(ny + 1, 0), t => date(parts(t)[0] + 1, 0), { year: 'numeric' }, t => `’${String(parts(t)[0]).slice(2)}`);
}

export function totals(workouts, unit) {
  const sets = workouts.flatMap(w => w.exercises.flatMap(e => e.sets)).filter(counts);
  return {
    workouts: workouts.length,
    volume: volume({ exercises: workouts.flatMap(w => w.exercises) }, unit),
    sets: sets.length,
    reps: sets.reduce((n, s) => n + (s.reps ?? 0), 0),
    time: workouts.reduce((n, w) => n + w.endedAt - w.startedAt, 0),
  };
}

/** sessions counts workouts with cardio in them. time is in seconds. */
export function cardioTotals(workouts, unit) {
  const of = w => w.exercises.flatMap(e => e.sets).filter(isCardio), sets = workouts.flatMap(of);
  return { sessions: workouts.filter(w => of(w).length).length, time: sets.reduce((n, s) => n + (s.time ?? 0), 0),
    distance: Math.round(sets.reduce((n, s) => n + (convertDist(s.distance, s.distUnit, distUnitFor(unit)) ?? 0), 0) * 100) / 100 };
}

function longest(starts, next) {
  let best = 0, run = 0, prev;
  for (const s of [...new Set(starts)].sort((a, b) => a - b)) {
    run = prev !== undefined && next(prev) === s ? run + 1 : 1;
    best = Math.max(best, run);
    prev = s;
  }
  return best;
}

/** A week counts once it has goal workouts in it. The current week can't break a streak, because it isn't over yet. */
export function streaks(workouts, now, goal = 1) {
  const count = new Map();
  for (const w of workouts) { const s = weekStart(w.startedAt); count.set(s, (count.get(s) ?? 0) + 1); }
  const weeks = new Set([...count].filter(([, n]) => n >= goal).map(([s]) => s));
  let at = weekStart(now), weeksNow = 0;
  if (!weeks.has(at)) at = weekStart(now, -1);
  while (weeks.has(at)) { weeksNow++; at = weekStart(at, -1); }
  return { weeksNow, weeksBest: longest(weeks, t => weekStart(t, 1)), daysBest: longest(workouts.map(w => dayStart(w.startedAt)), t => dayStart(t, 1)) };
}

const THINGS = [[180000, 'a jumbo jet', 'jumbo jets'], [12000, 'a school bus', 'school buses'], [6000, 'an elephant', 'elephants'], [1500, 'a car', 'cars'], [450, 'a grand piano', 'grand pianos']];
export function compareTo(kg) {
  const hit = THINGS.find(([size]) => kg >= size * 0.95);
  if (!hit) return '';
  const n = Math.round(kg / hit[0]);
  return `That's about the weight of ${n > 1 ? `${n.toLocaleString()} ${hit[2]}` : hit[1]}.`;
}
