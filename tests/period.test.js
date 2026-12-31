import test from 'node:test';
import assert from 'node:assert/strict';
import { range, buckets, inRange, totals, streaks, compareTo, trainingDay, dayOffset, monthGrid, ageOn, setWeekStart, timeSince } from '../js/period.js';
import { groupSets, muscleLoad, GROUP_NAMES } from '../js/muscles.js';
import { BUILTIN } from '../js/exercises.js';

const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const S = (weight, reps) => ({ weight, reps, unit: 'lb', done: true });
const W = (t, sets = [S(100, 5)], exerciseId = 'bench-press-barbell') =>
  ({ id: String(t), name: 'W', startedAt: t, endedAt: t + 3600000, exercises: [{ exerciseId, sets }] });
const NOW = at(2026, 12, 31); // a Thursday
const day = t => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()]; };

test('weeks run Monday to Monday, across a new year', () => {
  const r = range('week', 0, NOW);
  assert.deepEqual([day(r.start), day(r.end)], [[2026, 12, 28, 0], [2027, 1, 4, 0]]);
  assert.deepEqual(day(range('week', -1, NOW).start), [2026, 12, 21, 0]);
  assert.deepEqual(day(range('week', 0, at(2027, 1, 3, 23)).start), [2026, 12, 28, 0], 'Sunday belongs to the week before');
});

test('months and years step correctly from the 31st', () => {
  assert.deepEqual(day(range('month', -1, NOW).start), [2026, 11, 1, 0]);
  assert.deepEqual(day(range('month', -10, NOW).end), [2026, 3, 1, 0]);
  assert.deepEqual(day(range('year', -1, NOW).start), [2025, 1, 1, 0]);
});

test('lifetime covers everything and has no neighbours', () => {
  const ws = [W(at(2020, 5, 5)), W(NOW)];
  const r = range('life', 0, NOW);
  assert.equal(inRange(ws, r).length, 2);
});

test('periods include their first moment and not their last', () => {
  const r = range('month', 0, NOW);
  assert.equal(inRange([W(r.start), W(r.end), W(r.end - 1), W(r.start - 1)], r).length, 2);
});

test('buckets cover the period exactly once each', () => {
  for (const [kind, n] of [['week', 7], ['month', 31], ['year', 12]]) {
    const r = range(kind, 0, NOW), b = buckets(kind, r, []);
    assert.equal(b.length, n, kind);
    assert.equal(b[0].start, r.start);
    assert.equal(b.at(-1).end, r.end);
    b.slice(1).forEach((x, i) => assert.equal(x.start, b[i].end));
  }
});

test('lifetime buckets are months at first, then years', () => {
  const life = range('life', 0, NOW);
  const months = buckets('life', life, [W(at(2026, 10, 20)), W(NOW)], NOW);
  assert.equal(months.length, 3);
  const years = buckets('life', life, [W(at(2023, 10, 20)), W(NOW)], NOW);
  assert.equal(years.length, 4);
  assert.deepEqual(day(years[0].start), [2023, 1, 1, 0]);
});

test('totals', () => {
  assert.deepEqual(totals([W(1, [S(100, 5), S(null, 10)]), W(2, [S(50, 2)])], 'lb'),
    { workouts: 2, volume: 600, sets: 3, reps: 17, time: 7200000 });
  assert.deepEqual(totals([], 'lb'), { workouts: 0, volume: 0, sets: 0, reps: 0, time: 0 });
});

test('streaks count weeks and days in a row', () => {
  const ws = [W(at(2026, 12, 29)), W(at(2026, 12, 22)), W(at(2026, 12, 15)), W(at(2026, 12, 15, 18)), // 3 weeks running
    W(at(2026, 11, 2)), W(at(2026, 11, 3)), W(at(2026, 11, 4)), W(at(2026, 11, 5))]; // 4 days, one week
  assert.deepEqual(streaks(ws, NOW), { weeksNow: 3, weeksBest: 3, daysBest: 4 });
  assert.deepEqual(streaks([], NOW), { weeksNow: 0, weeksBest: 0, daysBest: 0 });
});

test('a streak survives until a whole week is missed', () => {
  const ws = [W(at(2026, 12, 14)), W(at(2026, 12, 21))];
  assert.equal(streaks(ws, NOW).weeksNow, 2, 'this week is not over yet');
  assert.equal(streaks(ws, at(2027, 1, 4)).weeksNow, 0);
  assert.equal(streaks(ws, at(2027, 1, 4)).weeksBest, 2);
});

test('streaks hold across a clock change', () => {
  const ws = Array.from({ length: 60 }, (_, i) => W(new Date(2026, 1, 15 + i, 12).getTime()));
  assert.equal(streaks(ws, NOW).daysBest, 60);
});

test('a set counts once per muscle group, however many of its muscles it works', () => {
  const lookup = id => BUILTIN.find(e => e.id === id);
  assert.deepEqual(GROUP_NAMES, ['Shoulders', 'Chest', 'Arms', 'Core', 'Legs', 'Back']);
  assert.deepEqual(groupSets([W(1, [S(1, 1), S(1, 1)], 'squat-barbell')], lookup), { Shoulders: 0, Chest: 0, Arms: 0, Core: 0, Legs: 2, Back: 0 });
  assert.deepEqual(groupSets([W(1, [S(1, 1), S(1, 1)])], lookup), { Shoulders: 1, Chest: 2, Arms: 1, Core: 0, Legs: 0, Back: 0 });
  assert.deepEqual(muscleLoad([W(1), W(2)], lookup), { chest: 2, triceps: 1, shoulders: 1 });
});

test('volume comparisons fit the size', () => {
  assert.equal(compareTo(100), '');
  assert.match(compareTo(3100), /2 cars/);
  assert.match(compareTo(6100), /an elephant/);
});

test('a day runs midnight to midnight, and its chart is the 14 days up to it', () => {
  const r = range('day', 0, NOW);
  assert.deepEqual([day(r.start), day(r.end), r.label], [[2026, 12, 31, 0], [2027, 1, 1, 0], 'Today']);
  assert.equal(range('day', -1, NOW).label, 'Yesterday');
  const b = buckets('day', r, []);
  assert.equal(b.length, 14);
  assert.deepEqual(day(b[0].start), [2026, 12, 18, 0]);
  assert.equal(b.at(-1).end, r.end);
});

test('day arrows skip rest days, and forward always gets back to today', () => {
  const ws = [W(at(2026, 12, 28)), W(at(2026, 12, 20)), W(at(2026, 3, 1))];
  assert.equal(trainingDay(ws, 0, -1, NOW), -3);
  assert.equal(trainingDay(ws, -3, -1, NOW), -11);
  assert.equal(trainingDay(ws, -11, 1, NOW), -3);
  assert.equal(trainingDay(ws, -3, 1, NOW), 0);
  assert.equal(trainingDay(ws, 0, 1, NOW), null);
  assert.equal(day(range('day', trainingDay(ws, -11, -1, NOW), NOW).start).join(), '2026,3,1,0', 'across clock changes');
  assert.equal(trainingDay(ws, -305, -1, NOW), null);
});

test('age changes on the birthday, not before', () => {
  assert.equal(ageOn('2000-12-31', NOW), 26);
  assert.equal(ageOn('2001-01-01', NOW), 25);
  assert.equal(ageOn('2004-02-29', at(2026, 2, 28)), 21);
  assert.equal(ageOn('2004-02-29', at(2026, 3, 1)), 22);
  for (const bad of ['', undefined, 'x', '2027-01-01']) assert.equal(ageOn(bad, NOW), null);
});

test('the calendar marks days trained and starts on Monday', () => {
  const g = monthGrid([W(at(2026, 12, 30)), W(at(2026, 12, 30, 18)), W(at(2026, 11, 30))], 0, NOW);
  assert.equal(g.blanks, 1, 'December 2026 starts on a Tuesday');
  assert.equal(g.days.length, 31);
  assert.deepEqual(g.days.filter(d => d.count).map(d => [d.number, d.count, d.offset]), [[30, 2, -1]]);
  assert.deepEqual(g.days.filter(d => d.today).map(d => d.number), [31]);
  assert.equal(monthGrid([], -10, NOW).days.length, 28);
});

test('day offsets survive clock changes', () => {
  assert.equal(dayOffset(at(2026, 3, 1, 23), NOW), -305);
  assert.equal(dayOffset(NOW, NOW), 0);
});

test('weeks can start on Sunday', () => {
  setWeekStart(0);
  try {
    assert.deepEqual(day(range('week', 0, NOW).start), [2026, 12, 27, 0]);
    assert.deepEqual(day(range('week', 0, at(2026, 12, 27, 0)).start), [2026, 12, 27, 0], 'Sunday starts its own week');
    assert.equal(monthGrid([], 0, NOW).blanks, 2);
    const ws = [W(at(2026, 12, 26)), W(at(2026, 12, 27))]; // Saturday, then Sunday
    assert.equal(streaks(ws, NOW).weeksNow, 2);
    setWeekStart(1);
    assert.equal(streaks(ws, NOW).weeksNow, 1, 'the same week when it starts on Monday');
  } finally { setWeekStart(1); }
});

test('with a weekly goal, only weeks that reach it count', () => {
  const ws = [W(at(2026, 12, 29)), W(at(2026, 12, 21)), W(at(2026, 12, 23)), W(at(2026, 12, 14)), W(at(2026, 12, 16)), W(at(2026, 12, 8))];
  assert.equal(streaks(ws, NOW).weeksNow, 4);
  assert.equal(streaks(ws, NOW, 2).weeksNow, 2, 'this week is not over, so it does not break the streak');
  assert.equal(streaks([...ws, W(at(2026, 12, 30))], NOW, 2).weeksNow, 3);
  assert.equal(streaks(ws, NOW, 3).weeksBest, 0);
});

test('time as a member', () => {
  const cases = [[at(2026, 12, 31, 9), '1 day'], [at(2026, 12, 25), '7 days'], [at(2026, 12, 1), '31 days'], [at(2026, 11, 30), '1 month'], [at(2026, 7, 31), '5 months'],
    [at(2026, 1, 1), '11 months'], [at(2025, 12, 31), '1 year'], [at(2025, 7, 16), '1 yr 5 mo'], [at(2024, 12, 30), '2 years']];
  for (const [from, text] of cases) assert.equal(timeSince(from, NOW), text);
});
