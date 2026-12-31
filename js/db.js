// IndexedDB: workouts, routines and custom exercises by id, plus one settings record.
const STORES = ['workouts', 'routines', 'exercises', 'settings'];
export const DEFAULTS = { unit: 'lb', rest: 90, figure: 'male', starred: [], profile: {},
  theme: 'auto', accent: 'blue', sound: 'beep', autoRest: true, sets: 3, weekStart: 1, goal: null,
  notes: {}, weights: [], liftGoals: [],
  style: 'muscle', suggest: true, askRir: true };
let dbPromise;

const open = () => dbPromise ??= new Promise((resolve, reject) => {
  const r = indexedDB.open('gym-tracker', 1);
  r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
  r.onsuccess = () => {
    // iOS can close the connection while the app is in the background; reopen on next use.
    r.result.onclose = () => { dbPromise = null; };
    resolve(r.result);
  };
  r.onerror = () => { dbPromise = null; reject(r.error); };
});

async function write(stores, fn) {
  const attempt = async () => {
    const tx = (await open()).transaction(stores, 'readwrite');
    fn(tx);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  };
  try { return await attempt(); } catch (e) {
    if (e?.name !== 'InvalidStateError') throw e;
    dbPromise = null;
    return attempt();
  }
}

export async function load() {
  const tx = (await open()).transaction(STORES);
  const get = s => new Promise((resolve, reject) => {
    const r = tx.objectStore(s).getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const [workouts, routines, exercises, [saved]] = await Promise.all(STORES.map(get));
  const { id, ...settings } = saved ?? {};
  return { workouts, routines, exercises, settings: { ...DEFAULTS, ...settings } };
}

export const put = (store, value) =>
  write([store], tx => tx.objectStore(store).put(store === 'settings' ? { ...value, id: 'settings' } : value));

export const remove = (store, id) => write([store], tx => tx.objectStore(store).delete(id));

export const replaceAll = data => write(STORES, tx => {
  for (const s of STORES) tx.objectStore(s).clear();
  for (const s of ['workouts', 'routines', 'exercises']) data[s].forEach(v => tx.objectStore(s).put(v));
  tx.objectStore('settings').put({ ...data.settings, id: 'settings' });
});
