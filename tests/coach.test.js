import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, pace } from '../js/suggest.js';
import { recap } from '../js/recap.js';
import { makeBackup, parseBackup } from '../js/backup.js';
import { newSets } from '../js/workout.js';
import { BUILTIN } from '../js/exercises.js';

const DAY = 86400000, NOW = new Date(2026, 11, 31, 12).getTime();
const S = (weight, reps, rir, type) => ({ weight, reps, unit: 'lb', done: true, ...(rir !== undefined && { rir }), ...(type && { type }) });
const W = (daysAgo, id, ...sets) => ({ id: `w${daysAgo}`, name: 'W', startedAt: NOW - daysAgo * DAY, endedAt: NOW - daysAgo * DAY + 3600000, exercises: [{ exerciseId: id, sets }] });
const bench = { id: 'b', name: 'Bench', muscle: 'Chest' }, squat = { id: 'b', name: 'Squat', muscle: 'Legs' };
const go = (history, more = {}, ex = bench) => suggest(ex, history, { style: 'muscle', liftGoals: [], unit: 'lb', now: NOW, ...more });
const short = r => r && [r.kind, r.weight, r.reps];

test('goes up after reaching the top of the range on every set', () => {
  assert.deepEqual(short(go([W(3, 'b', S(135, 12), S(135, 12), S(135, 13))])), ['up', 140, 10]);
  assert.deepEqual(short(go([W(3, 'b', S(135, 12), S(135, 11))])), ['stay', 135, 12], 'one set short');
  assert.equal(go([W(3, 'b', S(185, 12), S(185, 12))], {}, squat).weight, 195, 'bigger steps for legs');
  assert.equal(go([W(3, 'b', S(50, 12))], {}, squat).weight, 55, 'but not when the weight is light');
});

test('goes up early when every set felt easy', () => {
  assert.equal(go([W(3, 'b', S(135, 9, 3), S(135, 9, 4))]).kind, 'up');
  assert.equal(go([W(3, 'b', S(135, 9, 3), S(135, 9, 1))]).kind, 'stay');
  assert.equal(go([W(3, 'b', S(135, 9, 3), S(135, 9))]).kind, 'stay', 'an unrated set is not an easy one');
  assert.equal(go([W(3, 'b', S(135, 6, 4))]).kind, 'stay', 'short of the range');
});

test('goes down only after two short sessions in a row', () => {
  const bad = d => W(d, 'b', S(135, 7), S(135, 6), S(135, 6));
  assert.deepEqual(short(go([bad(3)])), ['stay', 135, 8]);
  assert.deepEqual(short(go([bad(6), bad(3)])).slice(0, 2), ['down', 120]);
  assert.equal(go([W(6, 'b', S(115, 7), S(115, 6)), bad(3)]).kind, 'stay', 'the weight only just went up');
});

test('warm-ups and drop sets do not sway it', () => {
  assert.equal(go([W(3, 'b', S(45, 5, undefined, 'warmup'), S(135, 12), S(135, 12), S(95, 4, undefined, 'drop'))]).weight, 140);
  assert.equal(go([W(3, 'b', S(45, 5, undefined, 'warmup'))]), null);
  assert.equal(go([]), null);
});

test('a style far from what you have been doing moves the weight to fit', () => {
  const h = [W(3, 'b', S(100, 12), S(100, 12))];
  const heavy = go(h, { style: 'strength' }), light = go([W(3, 'b', S(200, 5), S(200, 5))], { style: 'endurance' });
  assert.deepEqual([heavy.kind, heavy.weight], ['up', 110]);
  assert.deepEqual([light.kind, light.weight], ['down', 140]);
  assert.ok(go([W(3, 'b', S(100, 40))], { style: 'strength' }).weight <= 120, 'never a wild jump');
});

test('an unreached lift goal decides the rep range for that exercise', () => {
  const goal = { id: 'g', exerciseId: 'b', weight: 225, unit: 'lb', reps: 1, date: '' }, h = [W(3, 'b', S(185, 6), S(185, 6))];
  assert.equal(go(h).kind, 'stay');
  assert.deepEqual(short(go(h, { liftGoals: [goal] })), ['up', 190, 5]);
  assert.equal(go(h, { liftGoals: [{ ...goal, weight: 100 }] }).kind, 'stay', 'already reached');
});

test('eases back in after a break, and speaks your unit', () => {
  const r = go([W(40, 'b', S(135, 12), S(135, 12))]);
  assert.deepEqual([r.kind, r.weight], ['down', 120]);
  assert.match(r.why, /5 weeks/);
  assert.equal(go([W(3, 'b', S(135, 12))], { unit: 'kg' }).weight, 63.7);
  assert.equal(go([W(3, 'b', S(5, 5)), W(1, 'b', S(5, 5))]).kind, 'stay', 'no lighter weight to drop to');
});

test('bodyweight exercises get reps, then weight', () => {
  assert.deepEqual(short(go([W(3, 'b', S(null, 9), S(null, 8))])), ['stay', null, 9]);
  const r = go([W(3, 'b', S(null, 12), S(null, 12))]);
  assert.deepEqual([r.kind, r.weight], ['up', null]);
  assert.match(r.title, /weight/);
});

test('the pace a goal needs', () => {
  const g = { exerciseId: 'b', weight: 225, unit: 'lb', reps: 1, date: '2027-01-28' };
  assert.deepEqual(pace(g, S(205, 3), 'lb', NOW), { perWeek: 5, fast: false });
  assert.equal(pace({ ...g, date: '2027-01-07' }, S(185, 3), 'lb', NOW).fast, true);
  for (const bad of [pace(g, null, 'lb', NOW), pace({ ...g, date: '' }, S(205, 3), 'lb', NOW), pace({ ...g, date: '2026-12-30' }, S(205, 3), 'lb', NOW)]) assert.equal(bad, null);
});

test('ratings are not carried into the next workout, and survive a backup', () => {
  const h = [W(3, 'b', S(135, 8, 2))];
  assert.equal('rir' in newSets('b', 1, h, 'lb')[0], false);
  const make = (rir, more) => makeBackup({ workouts: [W(1, 'b', S(1, 1, rir))], routines: [], exercises: [], settings: { unit: 'lb', rest: 90, ...more } });
  assert.equal(parseBackup(make(0)).workouts[0].exercises[0].sets[0].rir, 0);
  assert.equal(parseBackup(make(0, { style: 'strength', suggest: false, askRir: true })).settings.style, 'strength');
  for (const bad of [make(9), make('2'), make(1, { style: 'x' }), make(1, { suggest: 'no' })]) assert.throws(() => parseBackup(bad), /damaged/);
});

test('the recap covers one year and nothing else', () => {
  const lookup = id => BUILTIN.find(e => e.id === id), B = 'bench-press-barbell', Q = 'squat-barbell';
  const h = [W(400, B, S(300, 5)), W(300, B, S(100, 5)), W(200, B, S(120, 5)), W(100, Q, S(200, 5)), W(93, B, S(110, 5))];
  const r = recap(h, 2026, { unit: 'lb', lookup });
  assert.deepEqual([r.workouts, r.sets, r.reps, r.volume], [4, 4, 20, 2650]);
  assert.deepEqual([r.favorite.id, r.favorite.count], [B, 3]);
  assert.deepEqual([r.gain.id, r.gain.from, r.gain.to], [B, 116.7, 140]);
  assert.equal(r.heaviest.set.weight, 200);
  assert.equal(r.records, 0, 'the 300 the year before still stands');
  assert.equal(r.week, 2, 'two weeks running');
  assert.deepEqual(recap(h, 2020, { unit: 'lb', lookup }), null);
  const one = recap([h[1]], 2026, { unit: 'lb', lookup });
  assert.equal(one.gain, null);
});
