// The questions asked the first time the app is opened. Each screen saves as you go, and all of it can be skipped.
import { state, saveSettings } from './state.js';
import { esc, sheet, toast } from './ui.js';
import { parseNum } from './units.js';
import { dayOf } from './goals.js';
import { STYLES } from './suggest.js';
import { importFile, logWeight } from './actions.js';
import { bodyFields, readProfile } from './views/profile.js';
import { ACCENTS } from './views/pages.js';

/** Only for a new, empty app: never for someone who has already been using it. welcomed is false once started, true once done. */
export const isNew = () => state.settings.welcomed === false || (state.settings.welcomed === undefined && !state.active && !state.workouts.length && !state.routines.length && !Object.keys(state.settings.profile).length);

const radios = (name, options, current) => options.map(([value, label]) =>
  `<label><input type="radio" name="${name}" value="${value}" ${value === current ? 'checked' : ''}><span>${label}</span></label>`).join('');
const choice = (title, ...rest) => `<fieldset class="option"><legend>${title}</legend><div class="segment">${radios(...rest)}</div></fieldset>`;

const SCREENS = [{
  title: 'Welcome',
  html: s => `<p>Three quick screens to set things up. Leave blank anything you don't want to answer.</p>
    ${navigator.standalone === false ? '<p class="tip"><b>Add this to your home screen first.</b> Tap Share, then Add to Home Screen, and open it from there. What you enter here in Safari won\'t carry over.</p>' : ''}
    <label>What's your name?<input name="name" maxlength="40" autocomplete="off" value="${esc(s.profile.name)}"></label>
    ${choice('Which units do you use?', 'unit', [['lb', 'Pounds, feet'], ['kg', 'Kilograms, cm']], s.unit)}`,
  async save(f) {
    const { name: _, ...profile } = state.settings.profile, name = f.get('name').trim();
    await saveSettings({ unit: f.get('unit'), profile: name ? { ...profile, name } : profile });
  },
  extra: '<label class="btn file">Restore a backup<input type="file" accept=".json,application/json"></label>',
}, {
  title: 'About you',
  html: s => `${bodyFields()}${choice('Body diagram', 'figure', [['male', 'Male'], ['female', 'Female']], s.figure)}
    <p>This all stays on your phone.</p>`,
  async save(f) {
    const { profile, weight } = readProfile(f, parseNum), { name } = state.settings.profile;
    await saveSettings({ figure: f.get('figure'), profile: name ? { name, ...profile } : profile });
    if (weight) await logWeight({ day: dayOf(Date.now()), ...weight });
  },
}, {
  title: 'Your training',
  html: s => `${choice('How do you like to lift?', 'style', [['strength', 'Heavy'], ['muscle', 'Middle'], ['endurance', 'Light']], s.style)}
    <p>${['Heavy', 'Middle', 'Light'].map((l, i) => `${l} is ${Object.values(STYLES)[i].join(' to ')} reps`).join(', ')}. The app uses this to suggest weights.</p>
    <label class="option section">Workouts a week<select name="goal"><option value="">No goal</option>${[1, 2, 3, 4, 5, 6, 7].map(n => `<option ${n === s.goal ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <fieldset class="option"><legend>Pick a color</legend><div class="accents">${ACCENTS.map(([value, label]) =>
      `<label><input type="radio" name="accent" value="${value}" ${value === s.accent ? 'checked' : ''}><i data-accent="${value}"></i><span>${label}</span></label>`).join('')}</div></fieldset>`,
  save: f => saveSettings({ style: f.get('style'), goal: Number(f.get('goal')) || null, accent: f.get('accent') }),
}];

/** Resolves when they finish or skip. Closing the app part way asks again next time, with the answers so far filled in. */
export async function welcome() {
  await saveSettings({ welcomed: false });
  for (let i = 0; i >= 0 && i < SCREENS.length;) {
    const { title, html, save, extra = '' } = SCREENS[i], last = i === SCREENS.length - 1;
    const went = await sheet(`<form class="welcome"><p>${i + 1} of ${SCREENS.length}</p><h1 tabindex="-1" autofocus>${title}</h1>${html(state.settings)}
      <div class="stack"><button class="btn primary">${last ? 'Done' : 'Next'}</button>${i ? '<button type="button" class="btn" data-value="back">Back</button>' : ''}${extra}
      <button type="button" class="btn quiet" data-value="skip">Skip setup</button></div></form>`, { full: true, setup: (d, close) => {
      d.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        try { await save(new FormData(e.target)); } catch (err) { return toast(err.message); }
        close('next');
      });
      d.addEventListener('change', async e => {
        if (e.target.name === 'accent') setLook({ ...state.settings, accent: e.target.value }); // see it as you choose it
        if (e.target.type === 'file' && e.target.files[0]) { const [f] = e.target.files; e.target.value = ''; if (await importFile(f)) close('skip'); }
      });
    } });
    if (went === 'next') i++; else if (went === 'back') i--; else break;
  }
  await saveSettings({ welcomed: true });
}
