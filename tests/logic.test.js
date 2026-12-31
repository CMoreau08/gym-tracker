import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNum, convert, e1rm } from '../js/units.js';
import { BUILTIN, MUSCLES, search } from '../js/exercises.js';
import { start, newSets, finish, toRoutine } from '../js/workout.js';
import { lastSets, records, prKeys, series, mostUsed, exerciseTotals } from '../js/stats.js';
import { fmtHeight } from '../js/ui.js';
import { makeBackup, parseBackup } from '../js/backup.js';

const S = (weight, reps, unit = 'lb', done = true) => ({ weight, reps, unit, done });
const W = (id, t, sets, exerciseId = 'bench') =>
  ({ id, name: id, startedAt: t, endedAt: t + 1, exercises: [{ exerciseId, sets }] });

test('parseNum accepts decimals and commas, rejects junk', () => {
  assert.equal(parseNum('62,5'), 62.5);
  assert.equal(parseNum(' 135 '), 135);
  assert.equal(parseNum('0'), 0);
  for (const bad of ['', 'abc', '-5', '1.2.3', '.', null, undefined, '1e9', '99999999'])
    assert.equal(parseNum(bad), null, String(bad));
});

test('convert is exact in the same unit and rounds to 0.1 otherwise', () => {
  assert.equal(convert(137.25, 'lb', 'lb'), 137.25);
  assert.equal(convert(100, 'kg', 'lb'), 220.5);
  assert.equal(convert(225, 'lb', 'kg'), 102.1);
  assert.equal(convert(null, 'lb', 'kg'), null);
});

test('e1rm uses Epley in kg, one rep is the weight itself', () => {
  assert.equal(e1rm(S(100, 1, 'kg')), 100);
  assert.ok(Math.abs(e1rm(S(100, 10, 'kg')) - 133.333) < 0.01);
  assert.equal(e1rm(S(null, 10)), 0);
});

test('built-in exercises are well formed with unique ids', () => {
  assert.ok(BUILTIN.length >= 80);
  assert.equal(new Set(BUILTIN.map(e => e.id)).size, BUILTIN.length);
  for (const e of BUILTIN) assert.ok(MUSCLES.includes(e.muscle), e.name);
});

test('search matches every word against name or muscle, and filters', () => {
  const names = (q, m) => search(BUILTIN, q, m).map(e => e.name);
  assert.ok(names('bench dumb').includes('Bench Press (Dumbbell)'));
  assert.ok(names('chest').includes('Bench Press (Barbell)'));
  assert.ok(search(BUILTIN, '', 'Back').every(e => e.muscle === 'Back'));
  assert.deepEqual(names('zzz'), []);
});

test('new sets repeat last time, unchecked and in the current unit', () => {
  const h = [W('a', 1, [S(100, 5), S(110, 4)])];
  assert.deepEqual(newSets('bench', 3, h, 'lb'),
    [S(100, 5, 'lb', false), S(110, 4, 'lb', false), S(110, 4, 'lb', false)]);
  assert.deepEqual(newSets('bench', 1, h, 'kg'), [S(45.4, 5, 'kg', false)]);
  assert.deepEqual(newSets('squat', 1, h, 'lb'), [S(null, null, 'lb', false)]);
});

test('start builds a workout from routine exercises', () => {
  const w = start({ name: 'Push', exercises: [{ exerciseId: 'bench', sets: 2 }], history: [], unit: 'lb', now: 50 });
  assert.equal(w.startedAt, 50);
  assert.equal(w.endedAt, null);
  assert.equal(w.exercises[0].sets.length, 2);
  assert.ok(w.id);
});

test('finish keeps only checked sets and drops empty exercises', () => {
  const w = { ...W('a', 1, [S(100, 5), S(100, 5, 'lb', false)]), endedAt: null };
  w.exercises.push({ exerciseId: 'squat', sets: [S(1, 1, 'lb', false)] });
  const f = finish(w, 99);
  assert.equal(f.endedAt, 99);
  assert.deepEqual(f.exercises, [{ exerciseId: 'bench', sets: [S(100, 5)] }]);
  assert.equal(w.exercises.length, 2, 'input untouched');
  assert.equal(finish(W('a', 1, [S(1, 1, 'lb', false)]), 9), null);
});

test('finishing an already finished workout keeps its end time', () => {
  assert.equal(finish(W('a', 1, [S(1, 1)]), 99).endedAt, 2);
});

test('toRoutine keeps exercises and set counts', () => {
  const r = toRoutine(W('a', 1, [S(1, 1), S(2, 2)]), 'Push');
  assert.equal(r.name, 'Push');
  assert.deepEqual(r.exercises, [{ exerciseId: 'bench', sets: 2 }]);
});

test('lastSets uses the most recent workout regardless of order', () => {
  const h = [W('new', 20, [S(120, 5)]), W('old', 10, [S(100, 5)]), W('x', 30, [S(1, 1)], 'squat')];
  assert.deepEqual(lastSets(h, 'bench'), [S(120, 5)]);
  assert.deepEqual(lastSets(h, 'none'), []);
});

test('records compare across units', () => {
  const h = [W('a', 1, [S(200, 1), S(60, 20)]), W('b', 2, [S(100, 1, 'kg')])];
  const r = records(h, 'bench');
  assert.deepEqual(r.weight, S(100, 1, 'kg'));
  assert.deepEqual(r.e1rm, S(100, 1, 'kg'));
  assert.deepEqual(r.reps, S(60, 20));
  assert.deepEqual(records([], 'bench'), { weight: null, e1rm: null, reps: null });
});

test('PRs: first session is a baseline, later improvements count once', () => {
  const h = [W('b', 2, [S(100, 5), S(110, 5), S(110, 5)]), W('a', 1, [S(100, 5)])];
  assert.deepEqual([...prKeys(h)], ['b:0:1']);
});

test('PRs: only the best set in a session is marked', () => {
  const h = [W('a', 1, [S(100, 5)]), W('b', 2, [S(110, 5), S(120, 5)])];
  assert.deepEqual([...prKeys(h)], ['b:0:1']);
});

test('PRs: bodyweight compares reps, and adding weight beats bodyweight', () => {
  const h = [W('a', 1, [S(null, 8)]), W('b', 2, [S(0, 10)]), W('c', 3, [S(25, 5)]), W('d', 4, [S(null, 12)])];
  assert.deepEqual([...prKeys(h)], ['b:0:0', 'c:0:0']);
});

test('PRs: inserting an earlier, stronger workout removes later PRs', () => {
  const h = [W('a', 2, [S(100, 5)]), W('b', 3, [S(110, 5)])];
  assert.equal(prKeys(h).size, 1);
  assert.equal(prKeys([W('z', 1, [S(200, 5)]), ...h]).size, 0);
});

test('series plots best estimated 1RM per workout, or reps when bodyweight', () => {
  const s = series([W('b', 2, [S(100, 1), S(110, 1)]), W('a', 1, [S(100, 1)])], 'bench', 'lb');
  assert.equal(s.metric, 'e1rm');
  assert.deepEqual(s.points, [{ t: 1, value: 100, workoutId: 'a' }, { t: 2, value: 110, workoutId: 'b' }]);
  const r = series([W('a', 1, [S(null, 8), S(null, 6)])], 'bench', 'lb');
  assert.equal(r.metric, 'reps');
  assert.equal(r.points[0].value, 8);
});

const data = {
  workouts: [W('a', 1, [S(100, 5), S(null, 3, 'kg')])],
  routines: [{ id: 'r', name: 'Push', exercises: [{ exerciseId: 'bench', sets: 3 }] }],
  exercises: [{ id: 'c1', name: 'My Lift', muscle: 'Chest', custom: true }],
  settings: { unit: 'kg', rest: 120 },
};

test('a backup round-trips', () => {
  assert.deepEqual(parseBackup(makeBackup(data)), data);
});

test('damaged or foreign backups are refused with a readable message', () => {
  const mut = f => { const d = JSON.parse(makeBackup(data)); f(d); return JSON.stringify(d); };
  const bad = ['', '{', 'null', '[]', '{"hello":1}',
    mut(d => { delete d.workouts; }), mut(d => { d.version = 99; }),
    mut(d => { d.workouts[0].exercises = null; }), mut(d => { d.workouts[0].startedAt = 'x'; }),
    mut(d => { d.workouts[0].exercises[0].sets[0].weight = '<b>'; }),
    mut(d => { d.workouts[0].exercises[0].sets[0].unit = 'stone'; }),
    mut(d => { d.exercises[0].name = 5; }), mut(d => { d.routines[0].exercises = [null]; }),
    mut(d => { d.settings.unit = 'x'; })];
  for (const t of bad) assert.throws(() => parseBackup(t), /backup/i, t.slice(0, 60));
});

const DAY = 86400000, used = (t, ...ids) => ({ id: `u${t}`, name: 'W', startedAt: t, endedAt: t + 1,
  exercises: ids.map(exerciseId => ({ exerciseId, sets: [{ weight: 100, reps: 5, unit: 'lb', done: true }] })) });

test('most used counts workouts, and recent habits beat old ones', () => {
  const now = 1000 * DAY;
  const old = [1, 2, 3, 4].map(i => used(now - (200 + i) * DAY, 'old')), recent = [used(now - DAY, 'a', 'b', 'a'), used(now - 2 * DAY, 'b')];
  assert.deepEqual(mostUsed([...old, ...recent], now), ['b', 'a', 'old']);
  assert.deepEqual(mostUsed([], now), []);
});

test('exercise totals', () => {
  const h = [used(5, 'a', 'b', 'a'), used(9, 'a'), used(20, 'b')];
  assert.deepEqual(exerciseTotals(h, 'a', 'lb'), { workouts: 2, sets: 3, reps: 15, volume: 1500, last: 9 });
});

test('backups keep starred exercises, accept old ones without any, and reject nonsense', () => {
  const make = settings => makeBackup({ workouts: [], routines: [], exercises: [], settings: { unit: 'lb', rest: 90, ...settings } });
  assert.deepEqual(parseBackup(make({ starred: ['squat-barbell'] })).settings.starred, ['squat-barbell']);
  assert.equal(parseBackup(make({})).settings.starred, undefined);
  for (const starred of ['x', [1], null]) assert.throws(() => parseBackup(make({ starred })), /damaged/);
});

test('backups keep the profile and reject a damaged one', () => {
  const make = profile => makeBackup({ workouts: [], routines: [], exercises: [], settings: { unit: 'lb', rest: 90, profile } });
  const p = { name: 'Sam', birthday: '2000-01-02', height: 177.8, weight: 180, unit: 'lb' };
  assert.deepEqual(parseBackup(make(p)).settings.profile, p);
  assert.deepEqual(parseBackup(make({})).settings.profile, {});
  for (const bad of [null, 'x', { height: '5' }, { weight: 180 }, { name: 4 }, { birthday: 'soon' }]) assert.throws(() => parseBackup(make(bad)), /damaged/);
});

test('height reads naturally in both units', () => {
  assert.equal(fmtHeight(177.8, 'lb'), '5 ft 10 in');
  assert.equal(fmtHeight(182.8, 'lb'), '6 ft 0 in', 'never 5 ft 12 in');
  assert.equal(fmtHeight(177.8, 'kg'), '178 cm');
});

test('backups keep every preference and refuse impossible ones', () => {
  const make = more => makeBackup({ workouts: [], routines: [], exercises: [], settings: { unit: 'lb', rest: 90, ...more } });
  const all = { theme: 'dark', accent: 'green', sound: 'bell', autoRest: false, sets: 4, weekStart: 0, goal: 5 };
  assert.deepEqual(parseBackup(make(all)).settings, { unit: 'lb', rest: 90, ...all });
  assert.equal(parseBackup(make({ goal: null })).settings.goal, null);
  for (const bad of [{ theme: 'x' }, { accent: '"><b>' }, { sound: 'constructor' }, { autoRest: 1 }, { sets: 0 }, { sets: 1.5 }, { weekStart: 3 }, { goal: 9 }])
    assert.throws(() => parseBackup(make(bad)), /damaged/, JSON.stringify(bad));
});
