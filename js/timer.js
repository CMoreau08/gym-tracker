const KEY = 'gym.rest';
let audio, lock;

/** Whole seconds left. Computed from the end time, so it is right even after the phone slept. */
export const remaining = (endAt, now) => Math.max(0, Math.ceil((endAt - now) / 1000));

export function getRest() {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
}
const save = rest => localStorage.setItem(KEY, JSON.stringify(rest));

/** Must be called from a tap: browsers only allow sound that a tap has unlocked. */
export function startRest(seconds) {
  save({ endAt: Date.now() + seconds * 1000, total: seconds });
  try { audio ??= new AudioContext(); audio.resume(); } catch { /* no sound available */ }
  keepAwake();
}

export function adjustRest(delta) {
  const rest = getRest();
  if (!rest) return;
  rest.endAt += delta * 1000;
  rest.total = Math.max(rest.total, remaining(rest.endAt, Date.now()));
  save(rest);
}

export function stopRest() {
  localStorage.removeItem(KEY);
  lock?.release().catch(() => {});
  lock = null;
}

/** Keep the screen on while resting, so the timer can sound. The phone may refuse, e.g. on low battery. */
export async function keepAwake() {
  if (!getRest() || document.visibilityState !== 'visible' || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock?.request('screen'); if (!getRest()) stopRest(); } catch { /* refused */ }
}

// Each note: when it starts, pitch, length, wave shape.
const SOUNDS = {
  off: [],
  beep: [[0, 880, .2, 'sine'], [.25, 880, .2, 'sine'], [.5, 880, .2, 'sine']],
  bell: [[0, 1047, 1.4, 'sine'], [0, 2093, .7, 'sine'], [.45, 1319, 1.4, 'sine'], [.45, 2637, .7, 'sine']],
  horn: [[0, 220, .3, 'sawtooth'], [.4, 220, .7, 'sawtooth']],
};

/** Play a sound now. From a tap this also works before any timer has run. */
export function play(sound) {
  try { audio ??= new AudioContext(); } catch { return; }
  const notes = () => SOUNDS[sound].forEach(([at, pitch, length, type]) => {
    const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.type = type;
    o.frequency.value = pitch;
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + length);
  });
  if (audio.state === 'running') notes(); else audio.resume().then(notes).catch(() => {});
}

export function chime(sound) {
  navigator.vibrate?.([200, 100, 200]);
  if (audio?.state === 'running') play(sound);
}
