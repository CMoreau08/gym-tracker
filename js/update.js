// Keeps an installed app current. Phones rarely restart home-screen apps, so we check whenever it is opened.
import { state } from './state.js';

let waiting = false;

/** Reload into the new version, unless that would interrupt something. Tried again on every page change. */
export function applyUpdate() {
  const busy = state.active || /^#\/(edit|routine)/.test(location.hash) || document.querySelector('dialog');
  if (!waiting || busy) return false;
  waiting = false;
  location.reload();
  return true;
}

export async function startUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  // The very first install also takes control, but there is nothing newer to load then.
  let installed = Boolean(sw.controller);
  sw.addEventListener('controllerchange', () => {
    if (installed) { waiting = true; applyUpdate(); }
    installed = true;
  });
  try {
    const registration = await sw.register('sw.js');
    const check = () => { if (document.visibilityState === 'visible') registration.update().catch(() => {}); }; // offline is fine
    document.addEventListener('visibilitychange', check);
    check();
  } catch (e) { console.warn(e); }
}
