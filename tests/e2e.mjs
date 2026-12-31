// Drives the real app in Chromium at phone size. Screenshots go to $SHOTS if set.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, readdir, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const server = await serve(0);
const URL_ = `http://localhost:${server.address().port}/`;
const tmp = await mkdtemp(join(tmpdir(), 'gym-'));
const browser = await chromium.launch();
const errors = [];
let page, ctx;

async function fresh({ welcome = false, ...opts } = {}) {
  await ctx?.close();
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true, ...opts });
  page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL_);
  if (!welcome) { await page.getByRole('button', { name: 'Skip setup' }).click(); await page.locator('dialog').waitFor({ state: 'detached' }); }
}
const tap = name => page.getByRole('button', { name, exact: true }).first().click();
const tab = async name => {
  const link = n => page.getByRole('navigation').getByRole('link', { name: n }).click();
  if (name !== 'Profile') return link(name);
  await link('Workout'); // the profile opens from the corner of any main tab
  await page.getByRole('link', { name: 'Profile', exact: true }).click();
  await page.locator('.goal').waitFor();
};
// Scroll it clear of the bottom bar and tap its label, as a person would.
const choose = async radio => { await radio.evaluate(el => el.closest('label').scrollIntoView({ block: 'center' })); await radio.locator('xpath=..').click(); };
const see = text => page.getByText(text).first().waitFor();
const w = n => page.getByLabel('Weight').nth(n);
const r = n => page.getByLabel('Reps', { exact: true }).nth(n);
const check = n => page.locator('.check').nth(n).click();
const shot = name => process.env.SHOTS && page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) });
const overflow = async where => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `sideways scroll: ${where}`);
const add = async name => { await tap('Add exercise'); await page.getByPlaceholder('Search exercises').fill(name); await page.locator('dialog .pick').first().click(); };
const open = async () => { await tab('History'); await page.locator('.card').first().click(); };
const cards = n => page.waitForFunction(x => location.hash === '#/history' && document.querySelectorAll('.card').length === x, n);
const step = async (name, fn) => { await fn(); console.log('ok -', name); };

try {
  await step('the first open asks a few questions, once', async () => {
    await fresh({ welcome: true });
    const d = page.locator('dialog'), pick = name => choose(d.getByRole('radio', { name, exact: true }));
    await see('1 of 3');
    await shot('welcome1');
    await page.mouse.click(5, 840);
    assert.equal(await d.count(), 1, 'a stray tap does not skip it');
    await d.getByLabel("What's your name?").fill('<b>Al</b>');
    await pick('Kilograms, cm');
    await tap('Next');
    await see('2 of 3');
    await d.getByLabel('Height (cm)').fill('9'); await tap('Next'); await see('Check your height');
    await d.getByLabel('Height (cm)').fill('180'); await d.getByLabel('Weight (kg)').fill('80'); await d.getByLabel('Birthday').fill('2000-01-01');
    await pick('Female');
    await shot('welcome2');
    await overflow('welcome');
    await tap('Next');
    await see('3 of 3');
    await page.reload(); // closed part way
    await page.locator('main h1').waitFor();
    await page.waitForTimeout(200);
    assert.equal(await d.count(), 1, 'picks up again');
    assert.equal(await d.getByLabel("What's your name?").inputValue(), '<b>Al</b>');
    await tap('Next'); await see('2 of 3');
    assert.equal(await d.getByLabel('Weight (kg)').inputValue(), '80');
    await tap('Back'); await see('1 of 3'); await tap('Next'); await see('2 of 3'); await tap('Next'); await see('3 of 3');
    await pick('Heavy'); await d.getByLabel('Workouts a week').selectOption('3'); await pick('Green');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'green', 'previewed');
    await shot('welcome3');
    await tap('Done');
    await d.waitFor({ state: 'detached' });
    await tab('Profile');
    await see('<b>Al</b>'); await see('180 cm'); await see('80 kg'); await see('0 of 3 workouts this week. 3 to go.');
    await see('All entries (1)');
    await tab('Settings');
    await page.locator('main [name=figure]').first().waitFor({ state: 'attached' });
    assert.deepEqual(await page.locator('main :checked').evaluateAll(els => els.map(e => e.value).filter(v => ['kg', 'female', 'strength', 'green'].includes(v)).sort()), ['female', 'green', 'kg', 'strength']);
    await page.reload();
    await page.locator('main h1').waitFor();
    await page.waitForTimeout(200);
    assert.equal(await d.count(), 0, 'never asked again');
  });

  await fresh();

  await step('log a workout', async () => {
    await tap('Start empty workout');
    await add('bench press barbell');
    await see('Bench Press (Barbell)');
    await w(0).fill('135'); await check(0);
    await see('Enter reps first');
    await r(0).fill('8'); await check(0);
    await page.locator('#rest').waitFor();
    assert.match(await page.locator('#rest').innerText(), /1:(30|29|28)/);
    await w(1).fill('62,5'); await r(1).fill('8');
  });

  await step('a reload mid-workout loses nothing', async () => {
    await page.reload();
    assert.equal(await w(0).inputValue(), '135');
    assert.equal(await w(1).inputValue(), '62.5');
    assert.equal(await page.locator('.set.done').count(), 1);
    await page.locator('#rest').waitFor();
    await shot('active');
    await overflow('active');
  });

  await step('rest timer follows the clock, not ticks', async () => {
    await page.evaluate(() => { const k = 'gym.rest', v = JSON.parse(localStorage[k]); v.endAt = Date.now() + 41000; localStorage[k] = JSON.stringify(v); });
    await page.reload();
    assert.match(await page.locator('#rest').innerText(), /0:(41|40|39)/);
    await page.evaluate(() => { const k = 'gym.rest', v = JSON.parse(localStorage[k]); v.endAt = Date.now() - 60000; localStorage[k] = JSON.stringify(v); });
    await page.reload();
    await see('Bench Press (Barbell)');
    assert.equal(await page.locator('#rest').count(), 0);
  });

  await step('finishing saves only checked sets', async () => {
    await tap('Finish');
    await see(/unchecked/);
    await page.locator('dialog').getByRole('button', { name: 'Finish' }).click();
    await see('Workout complete');
    await see('1,080 lb');
    await see(/New badge/); await see('First workout');
    await see(/first Evening workout|first Morning workout|first Afternoon workout/);
    assert.equal(await page.locator('.body .m.lv3').count() > 0, true, 'muscles light up');
    assert.equal(await page.locator('.effort').innerText().then(t => /Chest/.test(t) && !/Quads/.test(t)), true);
    await overflow('review');
    await tap('Done');
    await page.getByRole('button', { name: 'Start empty workout' }).waitFor();
    await open();
    await see('135 lb × 8');
    assert.equal(await page.getByText('62.5').count(), 0);
  });

  await step('repeat shows last time and prefills it; a better set is a record', async () => {
    await tap('Repeat');
    assert.equal(await page.locator('.last').first().innerText(), '135 × 8');
    assert.equal(await w(0).inputValue(), '135');
    await w(0).fill('145'); await check(0);
    await tab('Workout'); await tap('Resume workout'); // while the rest timer is showing
    await tap('Add set'); await check(1);
    assert.match(await page.locator('#volume').innerText(), /2,320 lb/);
    await page.evaluate(() => { const b = document.querySelector('[data-act=finish]'); b.click(); setTimeout(() => b.click(), 0); b.click(); });
    await see('Workout complete');
    await see('2,320 lb');
    await see(/1,240 lb more than last time/);
    await see('New record');
    await shot('review');
    await page.reload();
    await see('Workout complete');
    await tap('Done');
    await open();
    await see('145 lb × 8');
    await see('2,320 lb');
    assert.equal(await page.locator('.pr').count(), 1);
    await shot('detail');
  });

  await step('the summary can be reopened from history', async () => {
    await tap('View summary');
    await see('Workout complete');
    await open();
  });

  await step('edit a past workout', async () => {
    await tap('Edit');
    await r(1).fill('6');
    await page.getByLabel('Workout name').fill('Push Day');
    await page.getByLabel('Minutes').fill('45');
    await tap('Save');
    await see('145 lb × 6');
    await see(/45 min/);
  });

  await step('save as a routine, start it, discard it', async () => {
    await tap('Save as routine');
    await tab('Workout');
    await see('Push Day');
    await shot('home');
    await page.locator('.routine').getByRole('button', { name: 'Start' }).click();
    await page.locator('[data-set]').first().waitFor();
    assert.equal(await page.locator('[data-set]').count(), 2);
    await tap('Discard workout');
    await page.locator('dialog').getByRole('button', { name: 'Discard' }).click();
    await tap('Start empty workout');
    await tap('Finish');
    await see(/Nothing is checked/);
    await page.locator('dialog').getByRole('button', { name: 'Discard' }).click();
    await page.getByRole('button', { name: 'Start empty workout' }).waitFor();
  });

  await step('build a routine by hand', async () => {
    await tap('New routine');
    await page.getByLabel('Routine name').fill('Leg Day');
    await add('squat barbell'); await add('leg press');
    await tap('More sets');
    await tap('Save');
    await see('Leg Day');
    await page.locator('.routine', { hasText: 'Leg Day' }).getByRole('button', { name: 'Start' }).click();
    await page.locator('[data-set]').first().waitFor();
    assert.equal(await page.locator('[data-set]').count(), 7);
    await tab('Workout');
    await tab('History');
    await see('Workout in progress');
    await tap('Resume');
    await tap('Discard workout');
    await page.locator('dialog').getByRole('button', { name: 'Discard' }).click();
  });

  await step('custom exercise names are shown literally', async () => {
    await tab('Exercises');
    await tap('New exercise');
    await page.locator('dialog').getByLabel('Name').fill('<img src=x onerror=alert(1)> Press');
    await page.locator('dialog').getByRole('button', { name: 'Save' }).click();
    await see('<img src=x onerror=alert(1)> Press');
    await tab('Exercises');
    await tap('New exercise');
    await page.locator('dialog').getByLabel('Name').fill('push up');
    await page.locator('dialog').getByRole('button', { name: 'Save' }).click();
    assert.equal(await page.locator('#toast:popover-open').count(), 1, 'message shows above the dialog');
    await page.locator('dialog').getByRole('button', { name: 'Cancel' }).click();
    assert.equal(await page.locator('main img').count(), 0);
    await page.getByPlaceholder('Search exercises').fill('');
    await shot('exercises');
  });

  await step('progress and units', async () => {
    await tab('Exercises');
    await page.getByPlaceholder('Search exercises').fill('bench press barbell');
    await page.locator('main .pick').first().click();
    await page.locator('svg.chart').waitFor();
    await see('145 lb × 8');
    await overflow('exercise');
    await tab('Settings');
    await page.locator('[value=kg]').waitFor({ state: 'attached' });
    // Both in the same instant: neither may undo the other, now or after a reload.
    await page.evaluate(() => { document.querySelector('[value=kg]').click(); document.querySelector('[value=female]').click(); });
    await page.waitForTimeout(100);
    await page.reload();
    await page.locator('[value=kg]').waitFor({ state: 'attached' });
    assert.deepEqual(await page.locator('[name=unit]:checked, [name=figure]:checked').evaluateAll(els => els.map(e => e.value).sort()), ['female', 'kg']);
    await shot('settings');
    await open();
    await tap('View summary');
    await page.locator('.body image[href*="female-back"]').first().waitFor({ state: 'attached' });
    assert.equal(await page.evaluate(async () => (await Promise.all([...document.querySelectorAll('.body image')].map(i => fetch(i.getAttribute('href')).then(r => r.ok)))).every(Boolean)), true, 'drawings load');
    await page.reload();
    await page.locator('.body image[href*="female-back"]').first().waitFor({ state: 'attached' });
    await tab('History');
    await see('65.8 kg × 8');
    await see(/kg volume/);
    await shot('history');
    await tab('Settings');
    await choose(page.getByRole('radio', { name: 'lb' }));
    await tab('History');
    await see('145 lb × 8');
  });

  await step('stats', async () => {
    await tab('Profile');
    await see('2 workouts, 1 week streak');
    assert.equal(await page.locator('.totals').count(), 0, 'stats have their own page');
    await page.getByRole('link', { name: 'See stats' }).click();
    await see('This week');
    const tile = async name => (await page.locator('.totals div', { has: page.getByText(name, { exact: true }) }).locator('dd').innerText()).trim();
    assert.equal(await tile('Workouts'), '2');
    assert.equal(await tile('Volume'), '3,110 lb');
    assert.equal(await tile('Sets'), '3');
    assert.equal(await tile('Reps'), '22');
    assert.equal(await page.locator('.radar text').count(), 12);
    assert.equal(await page.locator('.body .m.lv3').count() > 0, true);
    await see('Bench Press (Barbell)');
    await see(/^Not trained: /);
    await overflow('stats');
    await page.getByLabel('Chart').selectOption('reps');
    await see(/^22 reps$/);
    await choose(page.getByRole('radio', { name: 'Day', exact: true }));
    await see('Today');
    assert.equal(await tile('Workouts'), '2');
    await see('Last 14 days');
    assert.equal(await page.locator('.bars .bar').count(), 14);
    assert.equal(await page.getByRole('button', { name: 'Earlier' }).isDisabled(), true, 'no earlier training day');
    await overflow('day');
    for (const kind of ['Month', 'Year', 'Lifetime']) {
      await choose(page.getByRole('radio', { name: kind }));
      await page.waitForFunction(k => document.querySelector('[name=kind]:checked').value === k, { Month: 'month', Year: 'year', Lifetime: 'life' }[kind]);
      assert.equal(await tile('Workouts'), '2', kind);
      await overflow(kind);
    }
    assert.equal(await page.getByRole('button', { name: 'Earlier' }).count(), 0, 'lifetime has nowhere to go');
    await choose(page.getByRole('radio', { name: 'Week' }));
    assert.equal(await page.getByRole('button', { name: 'Later' }).isDisabled(), true);
    await tap('Earlier');
    await see(/No workouts/);
    assert.equal(await page.locator('.radar').count(), 0);
    await tap('Later');
    await see('This week');
    assert.equal(await tile('Workouts'), '2');
  });

  await step('profile and calendar', async () => {
    await tab('Profile');
    await tap('Set up profile');
    const d = page.locator('dialog');
    await d.getByLabel('Name').fill('<b>Sam</b>');
    await d.getByLabel('Birthday').fill('2990-01-01');
    await tap('Save');
    await see('Check your birthday');
    const year = new Date().getFullYear();
    await d.getByLabel('Birthday').fill(`${year - 30}-01-01`);
    await d.getByLabel('Feet').fill('5'); await d.getByLabel('Inches').fill('10');
    await d.getByLabel('Weight').fill('180');
    await overflow('profile form');
    await tap('Save');
    await d.waitFor({ state: 'detached' });
    await see('<b>Sam</b>');
    const fact = name => page.locator('.profile div', { has: page.getByText(name, { exact: true }) }).locator('dd').innerText();
    assert.deepEqual([await fact('Age'), await fact('Height'), await fact('Weight')], ['30', '5 ft 10 in', '180 lb']);
    await page.reload();
    await see('<b>Sam</b>');
    await tap('Edit');
    assert.equal(await d.getByLabel('Inches').inputValue(), '10');
    await tap('Cancel');
    assert.equal(await page.locator('.days').count(), 0, 'the calendar is in History');
    await overflow('profile');
    await tab('History');
    await page.locator('.days').waitFor();
    assert.equal(await page.locator('.days button').count(), 1, 'one day trained');
    assert.equal(await page.getByRole('button', { name: 'Next month' }).isDisabled(), true);
    await overflow('history');
    await page.locator('.days button').click(); // two workouts that day: go to them in the list
    await page.waitForFunction(() => scrollY > 0);
    await cards(2);
  });

  await step('star exercises, and see suggested ones first', async () => {
    const top = () => page.locator('.suggested .pick b').allInnerTexts();
    const star = name => page.getByRole('button', { name: `Star ${name}`, exact: true });
    const starred = name => page.getByRole('button', { name: `Star ${name}`, exact: true, pressed: true });
    await tab('Exercises');
    await see('Suggested');
    assert.deepEqual(await top(), ['Bench Press (Barbell)'], 'the one we have logged');
    await see('2 workouts, best 145 lb × 8');
    await star('Squat (Barbell)').click();
    await page.waitForFunction(() => document.querySelectorAll('.suggested .pick').length === 2);
    assert.deepEqual(await top(), ['Squat (Barbell)', 'Bench Press (Barbell)'], 'starred come first');
    await overflow('exercises');
    await page.getByPlaceholder('Search exercises').fill('deadlift');
    assert.equal(await page.locator('.suggested').count(), 0, 'searching shows only matches');
    await star('Deadlift (Barbell)').click();
    await starred('Deadlift (Barbell)').waitFor();
    assert.equal(await page.getByPlaceholder('Search exercises').inputValue(), 'deadlift', 'starring keeps the search');
    await star('Deadlift (Barbell)').click();
    await page.getByRole('button', { name: 'Star Deadlift (Barbell)', exact: true, pressed: false }).waitFor();
    await page.getByPlaceholder('Search exercises').fill('');
    await page.locator('.suggested .pick', { hasText: 'Bench Press' }).click();
    await see('Total volume');
    await see('3,110 lb');
    await star('Bench Press (Barbell)').click();
    await starred('Bench Press (Barbell)').waitFor();
    await page.reload();
    await starred('Bench Press (Barbell)').waitFor();
    await tab('Exercises');
    await see('Suggested');
    assert.deepEqual(await top(), ['Bench Press (Barbell)', 'Squat (Barbell)']);
  });

  await step('weekly goal and time as a member', async () => {
    await tab('Profile');
    await page.getByLabel('Weekly goal').selectOption('2');
    await see('Goal reached: 2 of 2 workouts this week.');
    await page.getByRole('link', { name: 'See stats' }).click();
    await see('A week counts when you reach your goal of 2 workouts.');
    await page.getByRole('link', { name: '‹ Profile' }).click();
    await page.locator('.goal').waitFor();
    await page.getByLabel('Weekly goal').selectOption('4');
    await see('2 of 4 workouts this week. 2 to go.');
    assert.equal(await page.locator('.goal i.on').count(), 2);
    assert.equal((await page.locator('.profile div', { has: page.getByText('Member for', { exact: true }) }).locator('dd').innerText()), '1 day');
    await overflow('goal');
  });

  await step('look, sounds, timer, sets and week settings', async () => {
    const root = name => page.evaluate(n => document.documentElement.dataset[n], name);
    const css = (sel, prop) => page.locator(sel).first().evaluate((el, p) => getComputedStyle(el)[p], prop);
    const pick = (group, name) => choose(page.getByRole('group', { name: group }).getByRole('radio', { name, exact: true }));
    await tab('Settings');
    assert.equal(await root('theme'), 'light');
    await pick('Appearance', 'Dark');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    assert.equal(await css('body', 'backgroundColor'), 'rgb(0, 0, 0)');
    await pick('Accent color', 'Green');
    await page.waitForFunction(() => document.documentElement.dataset.accent === 'green');
    await pick('Timer sound', 'Bell');
    await pick('Start after each set', 'Off');
    await page.getByLabel('Sets for a new exercise').selectOption('5');
    await pick('Week starts on', 'Sunday');
    await overflow('settings');
    await shot('settings');
    await page.evaluate(async () => { // the last tap has to reach the disk, or reloading cuts it off
      const db = indexedDB.open((await indexedDB.databases())[0].name);
      await new Promise(r => { db.onsuccess = r; });
      const saved = () => new Promise(r => { const q = db.result.transaction('settings').objectStore('settings').get('settings'); q.onsuccess = () => r(q.result?.weekStart === 0); });
      for (let i = 0; !await saved(); i++) { if (i > 100) throw new Error('week start never saved'); await new Promise(r => setTimeout(r, 20)); }
      db.result.close();
    });
    // The look has to be right in the very first paint, before any data is read.
    await page.route('**/js/app.js', r => r.abort());
    await page.reload({ waitUntil: 'domcontentloaded' });
    assert.deepEqual([await root('theme'), await root('accent')], ['dark', 'green']);
    await page.unroute('**/js/app.js');
    errors.length = 0; // the script blocked just above
    await page.reload();
    await page.locator('main h1').waitFor();
    assert.deepEqual(await page.locator('main :checked').evaluateAll(els => els.map(e => e.value).filter(v => ['dark', 'green', 'bell', 'off', '5', '0'].includes(v)).sort()), ['0', '5', 'bell', 'dark', 'green', 'off']);
    await tab('History');
    await page.locator('.days').waitFor();
    assert.equal(await page.locator('.days small').first().innerText(), 'S');
    await tab('Workout');
    await tap('Start empty workout');
    await add('deadlift barbell');
    await page.locator('[data-set]').first().waitFor();
    assert.equal(await page.locator('[data-set]').count(), 5);
    await w(0).fill('100'); await r(0).fill('5'); await check(0);
    await page.locator('.set.done').waitFor();
    assert.equal(await page.locator('#rest').count(), 0, 'the timer waits to be started');
    await tap('Start 1:30');
    await page.locator('#rest').waitFor();
    await tap('Skip');
    await tap('Discard workout');
    await page.locator('dialog').getByRole('button', { name: 'Discard' }).click();
    await tab('Settings');
    await pick('Appearance', 'Automatic');
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await page.emulateMedia({ colorScheme: 'light' });
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  });

  await step('warm-ups, drop sets, supersets, notes and cardio in one workout', async () => {
    await tab('Settings');
    await choose(page.getByRole('group', { name: 'Start after each set' }).getByRole('radio', { name: 'On', exact: true }));
    await page.getByLabel('Sets for a new exercise').selectOption('1');
    await tab('Workout');
    await tap('Start empty workout');
    await add('bench press barbell');
    await page.locator('[data-set]').first().waitFor();
    const names = () => page.locator('.set .n').allInnerTexts();
    await w(0).fill('200'); await r(0).fill('5');
    await tap('Warm-up'); await tap('Drop set');
    assert.deepEqual(await names(), ['W', '1', 'D']);
    assert.deepEqual([await w(0).inputValue(), await w(2).inputValue()], ['100', '160']);
    await tap('Set 1 options');
    const d = page.locator('dialog');
    await d.getByLabel('Note').fill('<i>felt good</i>');
    await d.getByRole('button', { name: 'Save' }).click();
    await see('<i>felt good</i>');
    await tap('Exercise options'); await tap('Add note');
    await d.getByLabel('Note').fill('Seat on 4');
    await d.getByRole('button', { name: 'Save' }).click();
    await see('Seat on 4');
    await check(0);
    await page.locator('#rest').waitFor(); await tap('Skip');
    await check(1);
    await page.locator('.set.done').nth(1).waitFor();
    assert.equal(await page.locator('#rest').count(), 0, 'no rest before a drop set');
    await add('triceps pushdown');
    await page.locator('[data-ex="1"]').waitFor();
    await tap('Exercise options'); await tap('Superset with Triceps Pushdown (Cable)');
    await page.waitForFunction(() => document.querySelectorAll('.super').length === 2);
    await check(2);
    await page.locator('.set.done').nth(2).waitFor();
    assert.equal(await page.locator('#rest').count(), 0, 'straight on to the partner');
    await w(3).fill('50'); await r(3).fill('10'); await check(3);
    await page.locator('#rest').waitFor(); await tap('Skip');
    await add('running');
    await page.getByLabel('Minutes').waitFor();
    await page.locator('[data-ex="2"] .check').click();
    await see('Enter the minutes first');
    await page.getByLabel('Distance').fill('3.1'); await page.getByLabel('Minutes').fill('28:30');
    await page.locator('[data-ex="2"] .check').click();
    assert.match(await page.locator('#volume').innerText(), /2,300 lb/, 'warm-up not counted');
    await overflow('full workout');
    await page.evaluate(() => scrollTo(0, 0));
    await shot('full');
    await page.reload();
    assert.deepEqual(await names(), ['W', '1', 'D', '1', '1']);
    assert.equal(await page.getByLabel('Minutes').inputValue(), '28:30');
    await tap('Finish');
    await see('Workout complete');
    await see('3.1 mi');
    await overflow('review with everything');
    await tap('Share');
    await page.locator('.cardimg').waitFor();
    await page.waitForFunction(() => document.querySelector('.cardimg').naturalWidth === 1080);
    const [dl] = await Promise.all([page.waitForEvent('download'), tap('Save picture')]);
    if (process.env.SHOTS) await dl.saveAs(join(process.env.SHOTS, 'card.png'));
    await tap('Close');
    await tap('Done');
    await open();
    await see('Superset A'); await see('Warm-up'); await see('<i>felt good</i>'); await see('3.1 mi in 28:30');
    assert.equal(await page.locator('main i').count(), 0, 'notes are shown literally');
    await tap('Repeat');
    await page.locator('[data-ex="2"]').waitFor();
    assert.deepEqual(await names(), ['W', '1', 'D', '1', '1'], 'everything comes back next time');
    assert.deepEqual(await page.locator('.set .last').allInnerTexts(), ['100 × 5', '200 × 5', '160 × 5', '50 × 10', '3.1 / 28:30']);
    assert.equal(await page.locator('.super').count(), 2);
    await tap('Warm-up options'); await d.getByRole('button', { name: 'Delete set' }).click();
    await page.waitForFunction(() => document.querySelectorAll('.set .n').length === 4);
    await tap('Discard workout'); await d.getByRole('button', { name: 'Discard' }).click();
    await open();
    await tap('Edit');
    await page.getByLabel('Minutes').last().fill('30');
    await tap('Save');
    await see('3.1 mi in 30:00');
  });

  await step('reps in reserve, suggestions and the recap', async () => {
    const d = page.locator('dialog');
    await tab('Workout');
    await tap('Start empty workout');
    await add('cable crunch');
    await page.locator('[data-set]').first().waitFor();
    assert.equal(await page.locator('.advice').count(), 0, 'nothing to go on yet');
    await w(0).fill('50'); await r(0).fill('9'); await tap('Warm-up');
    await check(0);
    await page.locator('.set.done').waitFor();
    assert.equal(await page.locator('.rir').count(), 0, 'warm-ups are not rated');
    await check(1);
    await page.locator('.rir').getByRole('button', { name: '3', exact: true }).click();
    await see('RIR 3');
    assert.equal(await page.locator('.rir').count(), 0);
    await page.reload();
    await see('RIR 3');
    await tap('Finish'); await see('Workout complete'); await tap('Done');
    await open();
    await see('RIR 3');
    await tap('Repeat');
    await see('Go up to 55 lb');
    await shot('advice');
    await overflow('advice');
    await tap('Use');
    await page.waitForFunction(() => !document.querySelector('.advice'));
    assert.deepEqual([await w(0).inputValue(), await w(1).inputValue(), await r(1).inputValue()], ['25', '55', '8']);
    await check(1);
    await page.locator('.rir').waitFor();
    await shot('rir');
    await tap('Discard workout'); await d.getByRole('button', { name: 'Discard' }).click();
    await tab('Workout');
    await tap('Start empty workout'); // last time was 10 reps, inside the range, so there is nothing to change
    await add('triceps pushdown');
    await page.locator('[data-set]').first().waitFor();
    assert.equal(await page.locator('.advice').count(), 0, 'staying put says nothing');
    await tap('Discard workout'); await d.getByRole('button', { name: 'Discard' }).click();
    await tab('Settings');
    const pick = (group, name) => choose(page.getByRole('group', { name: group }).getByRole('radio', { name, exact: true }));
    await pick('Ask reps in reserve (RIR) after each set', 'Off');
    await pick('Suggest weights', 'Off');
    await overflow('coaching settings');
    await open();
    await tap('Repeat');
    await page.locator('[data-set]').first().waitFor();
    assert.equal(await page.locator('.advice').count(), 0);
    await check(1);
    await page.locator('.set.done').waitFor();
    assert.equal(await page.locator('.rir').count(), 0);
    await tap('Discard workout'); await d.getByRole('button', { name: 'Discard' }).click();
    await tab('Settings');
    await pick('Suggest weights', 'On');
    await tab('Exercises');
    await page.getByPlaceholder('Search exercises').fill('cable crunch');
    await page.locator('main .pick').first().click();
    await see('Next time'); await see('Go up to 55 lb');
    await tab('Profile');
    await page.getByRole('link', { name: /recap/ }).click();
    await see('4 workouts'); await see('Go-to exercise');
    await overflow('recap');
    await shot('recap');
    await tap('Share');
    await page.waitForFunction(() => document.querySelector('.cardimg')?.naturalWidth === 1080);
    const [dl] = await Promise.all([page.waitForEvent('download'), tap('Save picture')]);
    if (process.env.SHOTS) await dl.saveAs(join(process.env.SHOTS, 'recapcard.png'));
    await tap('Close');
    await open();
    await tap('Delete'); await d.getByRole('button', { name: 'Delete' }).click();
    await cards(3);
  });

  await step('the profile opens from the corner of every tab and goes back there', async () => {
    for (const t of ['Workout', 'History', 'Exercises', 'Settings']) {
      await tab(t);
      await page.getByRole('link', { name: 'Profile', exact: true }).click();
      await page.locator('.goal').waitFor();
      await page.getByRole('link', { name: `‹ ${t}` }).click();
      await page.locator('main h1', { hasText: t }).waitFor();
      await overflow(`${t} heading`);
    }
    // Only the profile has a colour bar, and the phone's status bar follows it.
    const look = () => page.evaluate(() => [document.querySelector('meta[name=theme-color]').content, getComputedStyle(document.querySelector('.top')).backgroundColor]);
    assert.deepEqual(await look(), ['#ffffff', 'rgba(0, 0, 0, 0)']);
    await tab('Profile');
    const [bar, band] = await look();
    assert.equal(band, `rgb(${[1, 3, 5].map(i => parseInt(bar.slice(i, i + 2), 16)).join(', ')})`);
    assert.notEqual(bar, '#ffffff');
  });

  await step('lift goals, body weight and badges', async () => {
    const d = page.locator('dialog');
    await tab('Profile');
    await see('180 lb');
    await tap('Add goal');
    await page.getByPlaceholder('Search exercises').fill('running');
    await d.locator('.pick').first().click();
    await see('Goals are for lifts, not cardio');
    await tap('Add goal');
    await page.getByPlaceholder('Search exercises').fill('bench press barbell');
    await d.locator('.pick').first().click();
    await d.getByLabel('Weight').fill('200');
    await d.getByRole('button', { name: 'Save' }).click();
    await see(/already lifted that/);
    await d.getByLabel('Weight').fill('225');
    const due = new Date(Date.now() + 10 * 86400000).toLocaleDateString('sv');
    await d.getByLabel('Target date').fill(due);
    await d.getByRole('button', { name: 'Save' }).click();
    await see(/Best so far 200 lb × 5, 10 days left/);
    assert.equal(await page.locator('.track').getAttribute('aria-label'), '88% of the way');
    await tap('Log weight');
    await d.getByLabel('Weight').fill('182.5');
    await d.getByLabel('Date').fill(new Date(Date.now() - 7 * 86400000).toLocaleDateString('sv'));
    await d.getByRole('button', { name: 'Save' }).click();
    await see(/Down 2.5 lb since/);
    await page.locator('#weight-chart svg').waitFor();
    await see('All entries (2)');
    await overflow('profile with everything');
    await shot('profile');
    await page.getByRole('link', { name: 'See all' }).click();
    await see('First workout');
    await overflow('badges');
    await shot('badges');
    await tab('Exercises');
    await page.locator('.suggested .pick', { hasText: 'Bench Press' }).click();
    await see('Seat on 4'); await see(/10 days left/);
    await tab('Exercises');
    await page.getByPlaceholder('Search exercises').fill('running');
    await page.locator('main .pick').first().click();
    await see('Best pace'); await see('9:41 / mi');
    await overflow('cardio exercise');
  });

  await step('export, wipe, import', async () => {
    await tab('Settings');
    const [dl] = await Promise.all([page.waitForEvent('download'), tap('Export')]);
    const file = join(tmp, 'backup.json');
    await dl.saveAs(file);
    await writeFile(join(tmp, 'bad.json'), '{"hello":1}');
    const choose = async f => { const [c] = await Promise.all([page.waitForEvent('filechooser'), tap('Import')]); await c.setFiles(f); };
    await choose(join(tmp, 'bad.json'));
    await see(/isn't a gym tracker backup/);
    await tap('OK');
    await tab('History');
    await cards(3);
    await fresh();
    await tab('Settings');
    await choose(file);
    await see(/3 workouts/);
    await tap('Replace');
    await tab('History');
    await see('Push Day');
    await cards(3);
    await tab('Exercises');
    await see('Suggested');
    assert.equal(await page.locator('.suggested .star[aria-pressed=true]').count(), 2, 'stars come back from a backup');
    await tab('Profile');
    await see('5 ft 10 in'); await see(/10 days left/); await see('All entries (2)');
    assert.equal(await page.evaluate(() => document.documentElement.dataset.accent), 'green', 'the look comes back too');
    await tab('History');
    await cards(3);
  });

  await step('restore a backup from the first screen, and the iPhone tip', async () => {
    await fresh({ welcome: true });
    await see('1 of 3');
    assert.equal(await page.locator('.tip').count(), 0, 'only for Safari on an iPhone');
    await page.addInitScript(() => { navigator.standalone = false; });
    await page.reload();
    await see('Add this to your home screen first.');
    await overflow('welcome tip');
    await shot('welcometip');
    const file = page.locator('dialog input[type=file]');
    await file.setInputFiles(join(tmp, 'bad.json'));
    await see(/isn't a gym tracker backup/);
    await tap('OK');
    await see('1 of 3');
    await file.setInputFiles(join(tmp, 'backup.json'));
    await see(/3 workouts/);
    await tap('Replace');
    await page.locator('dialog').first().waitFor({ state: 'detached' });
    await tab('History');
    await cards(3);
    await page.reload();
    await cards(3);
    await page.waitForTimeout(200);
    assert.equal(await page.locator('dialog').count(), 0);
  });

  await step('delete a workout', async () => {
    await page.locator('.card').first().click();
    await tap('Delete');
    await page.locator('dialog').getByRole('button', { name: 'Delete' }).click();
    await cards(2);
  });

  await step('every shipped file is cached for offline use', async () => {
    const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
    const files = (await readdir(new URL('../js', import.meta.url), { recursive: true })).filter(f => f.endsWith('.js'));
    const art = (await readdir(new URL('../body', import.meta.url))).filter(f => f.endsWith('.webp')).map(f => `body/${f}`);
    assert.equal(art.length, 8);
    for (const f of [...art, ...files.map(x => `js/${x}`), 'styles.css', 'manifest.webmanifest']) assert.ok(sw.includes(`'${f}'`), `${f} missing from sw.js`);
  });

  await step('a day with one workout opens it', async () => {
    await tab('History');
    await page.locator('.card').first().waitFor();
    while (await page.locator('.card').count() > 1) {
      const n = await page.locator('.card').count();
      await open(); await tap('Delete'); await page.locator('dialog').getByRole('button', { name: 'Delete' }).click();
      await cards(n - 1);
    }
    await page.locator('.days button').click();
    await page.getByRole('button', { name: 'Repeat', exact: true }).waitFor();
  });

  await step('works offline', async () => {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await ctx.setOffline(true);
    server.closeAllConnections(); await new Promise(res => server.close(res));
    await page.goto(URL_);
    await tap('Start empty workout');
    await add('pull up');
    await r(0).fill('10'); await check(0);
    await tap('Finish');
    await see('Workout complete');
    await open();
    await see('10 reps');
  });

  assert.deepEqual(errors, []);
  console.log('all passed');
} catch (e) {
  await page.screenshot({ path: join(tmp, 'failure.png') }).catch(() => {});
  console.error(e.message, '\nconsole errors:', errors, '\nscreenshot:', join(tmp, 'failure.png'));
  process.exitCode = 1;
} finally {
  await browser.close();
  if (server.listening) { server.closeAllConnections(); server.close(); }
}
