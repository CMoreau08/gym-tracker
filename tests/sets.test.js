import test from 'node:test';
import assert from 'node:assert/strict';
import { filled, supersetOf, parseTime, labels } from '../js/sets.js';
import { newSets, start, toRoutine, restAfter } from '../js/workout.js';
import { volume, records, prKeys, series, exerciseTotals, lastSets } from '../js/stats.js';
import { totals, cardioTotals } from '../js/period.js';
import { muscleLoad } from '../js/muscles.js';
import { fmtSet } from '../js/ui.js';
import { goalStatus, dueText } from '../js/goals.js';
import { badges } from '../js/badges.js';
import { makeBackup, parseBackup } from '../js/backup.js';
import { BUILTIN } from '../js/exercises.js';

const S = (weight, reps, type, done = true) => ({ weight, reps, unit: 'lb', done, ...(type && { type }) });
const C = (distance, time, done = true) => ({ weight: null, reps: null, unit: 'lb', done, time, distance, distUnit: 'mi' });
const E = (exerciseId, ...sets) => ({ exerciseId, sets });
const W = (startedAt, ...exercises) => ({ id: `w${startedAt}`, name: 'W', startedAt, endedAt: startedAt + 1800000, exercises });
const lookup = id => BUILTIN.find(e => e.id === id) ?? { id, name: id, muscle: 'Chest', custom: true };

test('warm-ups are kept but never counted; drop sets count', () => {
  const w = W(1, E('b', S(300, 10, 'warmup'), S(100, 5), S(80, 5, 'drop')));
  assert.equal(volume(w, 'lb'), 900);
  assert.deepEqual([totals([w], 'lb').sets, totals([w], 'lb').reps], [2, 10]);
  assert.equal(records([w], 'b').weight.weight, 100);
  assert.equal(muscleLoad([w], lookup).chest, 2);
  assert.equal(exerciseTotals([w], 'b', 'lb').sets, 2);
  assert.equal(series([w], 'b', 'lb').points[0].value, 116.7);
  assert.equal(lastSets([w], 'b').length, 3);
});

test('a warm-up is never a record, and the record points at the right set', () => {
  const h = [W(1, E('b', S(100, 5))), W(2, E('b', S(400, 5, 'warmup'), S(110, 5))), W(3, E('b', S(500, 5, 'warmup')))];
  assert.deepEqual([...prKeys(h)], ['w2:0:1']);
});

test('last time brings back warm-ups and drop sets around the working sets asked for', () => {
  const h = [W(1, E('b', S(45, 10, 'warmup'), S(100, 5), S(80, 5, 'drop')))];
  const types = n => newSets('b', n, h, 'lb').map(s => `${s.type ?? 'work'}${s.weight}`);
  assert.deepEqual(types(2), ['warmup45', 'work100', 'drop80']);
  assert.deepEqual(types(3), ['warmup45', 'work100', 'drop80', 'work80']);
  assert.deepEqual(types(1), ['warmup45', 'work100']);
  assert.equal(toRoutine(h[0], 'x').exercises[0].sets, 2);
  assert.equal(toRoutine(W(1, E('b', S(45, 10, 'warmup'))), 'x').exercises[0].sets, 1, 'a routine needs at least one set');
});

test('supersets are neighbours sharing a link', () => {
  const list = [{ superset: 'x' }, { superset: 'x' }, {}, { superset: 'y' }, { superset: 'z' }, { superset: 'z' }];
  assert.deepEqual(list.map((_, i) => supersetOf(list, i)?.letter ?? null), ['A', 'A', null, null, 'B', 'B']);
  assert.deepEqual(supersetOf([{ superset: 'x' }, {}, { superset: 'x' }], 0), null, 'split apart');
  const w = start({ name: 'p', exercises: [{ exerciseId: 'a', sets: 1, superset: 'x' }, { exerciseId: 'b', sets: 1, superset: 'x' }], history: [], unit: 'lb', now: 1 });
  assert.equal(supersetOf(toRoutine(w, 'r').exercises, 1).letter, 'A');
});

test('rest starts after the round, not between superset exercises or before a drop set', () => {
  const open = () => S(1, 1, null, false), ss = (...sets) => ({ ...E('a', ...sets), superset: 'x' });
  assert.equal(restAfter([E('a', S(1, 1), open())], 0, 0), true);
  assert.equal(restAfter([E('a', S(1, 1), S(1, 1, 'drop', false))], 0, 0), false);
  assert.equal(restAfter([E('a', S(1, 1), S(1, 1, 'drop'))], 0, 0), true, 'the drop set is already done');
  assert.equal(restAfter([ss(S(1, 1)), ss(open())], 0, 0), false);
  assert.equal(restAfter([ss(open()), ss(S(1, 1))], 1, 0), true);
  assert.equal(restAfter([ss(S(1, 1), S(1, 1)), ss(S(1, 1))], 0, 1), true, 'the partner has nothing left');
  assert.equal(restAfter([E('r', C(1, 600))], 0, 0), false, 'cardio');
});

test('set labels number working sets only', () => {
  assert.deepEqual(labels([S(1, 1, 'warmup'), S(1, 1), S(1, 1, 'drop'), S(1, 1)]), ['W', '1', 'D', '2']);
});

test('cardio time is typed as minutes or minutes:seconds', () => {
  const cases = { 28: 1680, '28:30': 1710, '28.5': 1710, '28,5': 1710, '1:02:03': 3723, '': null, '5:75': null, x: null, 0: null };
  for (const [text, sec] of Object.entries(cases)) assert.equal(parseTime(text), sec, text);
});

test('cardio sets are their own thing', () => {
  const w = W(1, E('running', C(3.1, 1710)), E('b', S(100, 5)));
  assert.equal(fmtSet(C(3.1, 1710), 'lb'), '3.1 mi in 28:30');
  assert.equal(fmtSet(C(null, 600), 'kg'), '10:00');
  assert.equal(fmtSet(C(5, 1800), 'kg'), '8.05 km in 30:00');
  assert.deepEqual(cardioTotals([w], 'lb'), { sessions: 1, time: 1710, distance: 3.1 });
  assert.equal(totals([w], 'lb').sets, 1, 'not a lifting set');
  assert.deepEqual([filled(C(null, 60)), filled(C(3, null)), filled(S(5, 0)), filled(S(null, 3))], [true, false, false, true]);
  const s = newSets('running', 1, [w], 'lb', true)[0];
  assert.deepEqual(s, { ...C(3.1, 1710), done: false });
  assert.deepEqual(newSets('rower', 1, [], 'kg', true)[0], { weight: null, reps: null, unit: 'kg', done: false, time: null, distance: null, distUnit: 'km' });
  assert.deepEqual(series([w], 'running', 'lb'), { metric: 'distance', points: [{ t: 1, value: 3.1, workoutId: 'w1' }] });
  assert.equal(prKeys([w, W(2, E('running', C(9, 9999)))]).size, 0);
  assert.deepEqual(muscleLoad([W(1, E('running', C(3, 60)))], lookup), {});
});

const DAY = 86400000, NOW = new Date(2026, 11, 31, 12).getTime();
test('lift goals', () => {
  const g = { id: 'g', exerciseId: 'b', weight: 225, unit: 'lb', reps: 3, date: '2027-01-12' };
  const h = [W(1, E('b', S(230, 2), S(180, 5), S(300, 9, 'warmup'))), W(2, E('b', S(200, 3)))];
  assert.deepEqual(goalStatus(g, h), { best: h[1].exercises[0].sets[0], percent: 88, reached: null });
  assert.equal(goalStatus(g, [...h, W(3, E('b', S(225, 3)))]).reached.id, 'w3');
  assert.equal(goalStatus({ ...g, weight: 102.1, unit: 'kg' }, [W(3, E('b', S(225.1, 3)))]).reached?.id, 'w3', 'across units');
  assert.deepEqual(goalStatus(g, []), { best: null, percent: 0, reached: null });
  assert.equal(goalStatus(g, [W(1, E('b', S(224.9, 3)))]).percent, 99, 'never rounds up to done');
  assert.deepEqual(['2027-01-12', '2027-01-01', '2026-12-31', '2026-12-29', ''].map(d => dueText(d, NOW)), ['12 days left', '1 day left', 'Due today', '2 days past the date', '']);
});

test('badges are dated to the workout that earned them', () => {
  const h = Array.from({ length: 10 }, (_, i) => W(NOW - (10 - i) * 7 * DAY, E('b', S(100 + i, 5)), E('running', C(1.5, 600))));
  const all = badges(h, { unit: 'lb', liftGoals: [{ id: 'g', exerciseId: 'b', weight: 105, unit: 'lb', reps: 1, date: '' }] });
  const get = id => all.find(b => b.id === id);
  assert.equal(get('workouts-1').workoutId, h[0].id);
  assert.equal(get('workouts-10').workoutId, h[9].id);
  assert.deepEqual([get('workouts-25').workoutId, get('workouts-25').have], [null, 10]);
  assert.equal(get('weeks-4').workoutId, h[3].id);
  assert.equal(get('records-1').workoutId, h[1].id);
  assert.equal(get('distance-10').workoutId, h[6].id);
  assert.equal(get('goal-1').workoutId, h[5].id);
  assert.equal(new Set(all.map(b => b.id)).size, all.length);
  assert.ok(badges([], { unit: 'kg', liftGoals: [] }).every(b => !b.workoutId && b.have === 0));
});

test('backups carry all of it, and refuse damaged pieces', () => {
  const data = () => ({ workouts: [W(1, { ...E('b', { ...S(45, 5, 'warmup'), note: 'easy' }, S(80, 5, 'drop')), superset: 'x' }, E('running', C(3, 60)))],
    routines: [{ id: 'r', name: 'R', exercises: [{ exerciseId: 'b', sets: 1, superset: 'x' }] }],
    exercises: [{ id: 'c', name: 'My Run', muscle: 'Cardio', custom: true }],
    settings: { unit: 'lb', rest: 90, notes: { b: 'seat 4' }, weights: [{ day: '2026-12-31', weight: 180, unit: 'lb' }], liftGoals: [{ id: 'g', exerciseId: 'b', weight: 5, unit: 'lb', reps: 1, date: '' }] } });
  assert.deepEqual(parseBackup(makeBackup(data())), data());
  const bad = [d => { d.workouts[0].exercises[0].sets[0].type = 'x'; }, d => { d.workouts[0].exercises[0].sets[0].note = 5; }, d => { d.workouts[0].exercises[1].sets[0].time = 'x'; },
    d => { d.workouts[0].exercises[1].sets[0].distUnit = 'ft'; }, d => { d.workouts[0].exercises[0].superset = 1; }, d => { d.settings.notes = { b: 1 }; }, d => { d.settings.notes = []; },
    d => { d.settings.weights[0].day = 'x'; }, d => { d.settings.liftGoals[0].reps = 0; }];
  for (const f of bad) { const d = data(); f(d); assert.throws(() => parseBackup(makeBackup(d)), /damaged/, String(f)); }
});
