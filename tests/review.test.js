import test from 'node:test';
import assert from 'node:assert/strict';
import { volume, previousLike } from '../js/stats.js';
import { BUILTIN } from '../js/exercises.js';
import { bodyMap } from '../js/body.js';
import { makeBackup, parseBackup } from '../js/backup.js';
import { REGIONS, musclesFor, muscleLevels, hasRule } from '../js/muscles.js';

const S = (weight, reps, unit = 'lb', done = true) => ({ weight, reps, unit, done });
const W = (id, t, sets, name = 'Push') => ({ id, name, startedAt: t, endedAt: t + 1, exercises: [{ exerciseId: 'x', sets }] });
const by = name => BUILTIN.find(e => e.name === name);

test('volume is weight times reps over checked sets', () => {
  assert.equal(volume(W('a', 1, [S(100, 5), S(110, 3), S(200, 5, 'lb', false)]), 'lb'), 830);
  assert.equal(volume(W('a', 1, [S(null, 12), S(50, null)]), 'lb'), 0);
});

test('volume converts units without rounding each set', () => {
  assert.equal(volume(W('a', 1, [S(100, 10, 'kg'), S(100, 10, 'kg')]), 'lb'), 4409);
  assert.equal(volume(W('a', 1, [S(22.5, 3, 'kg')]), 'kg'), 67.5);
});

test('previousLike finds the last earlier workout with the same name', () => {
  const h = [W('c', 30, []), W('a', 10, []), W('b', 20, []), W('x', 25, [], 'Legs'), W('d', 40, [])];
  assert.equal(previousLike(h, h[0]).id, 'b');
  assert.equal(previousLike(h, h[1]), null);
});

test('every built-in exercise has muscles chosen for it, all of them drawable', () => {
  for (const e of BUILTIN.filter(x => x.muscle !== 'Cardio')) {
    assert.ok(hasRule(e), `no rule for ${e.name}`);
    const { primary, secondary } = musclesFor(e);
    assert.ok(primary.length, e.name);
    for (const m of [...primary, ...secondary]) assert.ok(m in REGIONS, `${e.name}: ${m}`);
    assert.equal(new Set([...primary, ...secondary]).size, primary.length + secondary.length, e.name);
  }
});

test('similar names go to the right muscles', () => {
  const p = n => musclesFor(by(n)).primary;
  assert.deepEqual(p('Close Grip Bench Press (Barbell)'), ['triceps']);
  assert.deepEqual(p('Lying Leg Curl (Machine)'), ['hamstrings']);
  assert.deepEqual(p('Romanian Deadlift (Barbell)'), ['hamstrings', 'glutes']);
  assert.deepEqual(p('Straight Arm Pulldown (Cable)'), ['lats']);
  assert.deepEqual(p('Wrist Curl'), ['forearms']);
  assert.deepEqual(p('Hanging Leg Raise'), ['abs']);
  assert.deepEqual(p('Cable Kickback'), ['glutes']);
  assert.deepEqual(p('Triceps Kickback (Dumbbell)'), ['triceps']);
});

test('custom exercises use the muscle group they were saved with', () => {
  assert.deepEqual(musclesFor({ name: 'Squat thing', muscle: 'Biceps', custom: true }).primary, ['biceps']);
  assert.deepEqual(musclesFor({ name: 'Mystery', muscle: 'Other', custom: true }), { primary: [], secondary: [] });
});

test('levels are relative to the hardest-worked muscle, and helping muscles count half', () => {
  const ex = { b: by('Bench Press (Barbell)'), r: by('Lateral Raise (Dumbbell)'), c: by('Bicep Curl (Barbell)') };
  const w = (...list) => ({ exercises: list.map(([exerciseId, n, done = true]) => ({ exerciseId, sets: Array(n).fill(S(100, 5, 'lb', done)) })) });
  const lv = (...list) => muscleLevels(w(...list), id => ex[id]);
  assert.deepEqual(lv(['b', 1]), { chest: 3, triceps: 2, shoulders: 2 });
  assert.deepEqual(lv(['b', 4], ['r', 2], ['c', 1]), { chest: 3, triceps: 2, shoulders: 3, biceps: 1, forearms: 1 });
  assert.deepEqual(lv(['b', 1, false]), {});
});

test('both figures can light every muscle, and use their own drawings', () => {
  for (const figure of ['male', 'female']) {
    for (const m of Object.keys(REGIONS)) assert.match(bodyMap({ [m]: 3 }, { figure }), /<g class="m lv3">/, `${figure} ${m}`);
    assert.ok(bodyMap({}, { figure }).includes(`body/${figure}-front-light.webp`));
    assert.doesNotMatch(bodyMap({}, { figure }), /class="m |NaN/);
  }
  assert.ok(bodyMap({}).includes('body/male-front'), 'male unless chosen');
});

test('backups keep the figure, and older ones without it still import', () => {
  const data = { workouts: [], routines: [], exercises: [], settings: { unit: 'lb', rest: 90, figure: 'female' } };
  assert.equal(parseBackup(makeBackup(data)).settings.figure, 'female');
  delete data.settings.figure;
  assert.doesNotThrow(() => parseBackup(makeBackup(data)));
  data.settings.figure = 'x';
  assert.throws(() => parseBackup(makeBackup(data)), /backup/i);
});
