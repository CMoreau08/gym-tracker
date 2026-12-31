// Publishes a new version while the app is open, and checks it arrives without disturbing a workout.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

let version = 'gym-test-1';
const server = await serve(0, (path, body) => {
  if (path.endsWith('/sw.js')) return String(body).replace(/const VERSION = '[^']+'/, `const VERSION = '${version}'`);
  if (path.endsWith('/index.html') || path.endsWith('/')) return String(body).replace('<title>Gym', `<title>${version}`);
});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  const button = name => page.getByRole('button', { name, exact: true }).first();
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.goto(`http://localhost:${server.address().port}/`);
  await button('Skip setup').click();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  assert.equal(await page.title(), 'gym-test-1');

  version = 'gym-test-2';
  await comeBack();
  await page.waitForFunction(() => document.title === 'gym-test-2');
  console.log('ok - an open app updates itself when you come back to it');

  await button('Start empty workout').click();
  await button('Add exercise').click();
  await page.locator('dialog .pick').first().click();
  await page.getByLabel('Reps').first().fill('5');
  version = 'gym-test-3';
  await comeBack();
  await page.waitForFunction(async () => (await caches.keys()).join() === 'gym-test-3');
  await page.waitForTimeout(500);
  assert.equal(await page.title(), 'gym-test-2', 'no reload in the middle of a workout');
  await page.locator('.check').first().click();
  await button('Finish').click();
  await page.locator('dialog').getByRole('button', { name: 'Finish' }).click();
  await page.waitForFunction(() => document.title === 'gym-test-3');
  await page.getByText('Workout complete').waitFor();
  console.log('ok - a workout is left alone, then the update lands with the summary showing');
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { await browser.close(); server.closeAllConnections(); server.close(); }
