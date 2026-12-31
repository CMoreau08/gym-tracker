// The profile, opened from the top corner of any tab: your details, goals and progress, with links to the stats, badges and recap.
import { state } from '../state.js';
import { esc, fmtHeight } from '../ui.js';
import { convert } from '../units.js';
import { ageOn, streaks, range, inRange, timeSince } from '../period.js';
import { top } from './top.js';
import { goalsSection, weightSection, badgesSection } from './progress.js';

const IN = 2.54;

const latestWeight = () => state.settings.weights.at(-1);

function details() {
  const p = state.settings.profile, { unit } = state.settings, weight = latestWeight(), age = ageOn(p.birthday, Date.now());
  const first = Math.min(...state.workouts.map(w => w.startedAt));
  const facts = [
    age !== null && ['Age', age],
    p.height && ['Height', fmtHeight(p.height, unit)],
    weight && ['Weight', `${convert(weight.weight, weight.unit, unit)} ${unit}`],
    Number.isFinite(first) && ['Member for', timeSince(first, Date.now())],
  ].filter(Boolean);
  const empty = !p.name && age === null && !p.height && !weight;
  return `${top(esc(p.name) || 'Profile', { band: true, back: [`#/${state.from}`, state.from[0].toUpperCase() + state.from.slice(1)],
    action: empty ? '' : '<button class="btn quiet" data-act="editProfile">Edit</button>',
    below: facts.length ? `<dl class="stats profile">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '' })}
    ${empty ? '<p>Add your age, height and weight.</p><button class="btn wide" data-act="editProfile">Set up profile</button>' : ''}`;
}

function weeklyGoal() {
  const { goal } = state.settings, now = Date.now(), done = inRange(state.workouts, range('week', 0, now)).length;
  return `<section class="block goal"><label class="section"><h2>Weekly goal</h2><select name="goal"><option value="">None</option>${[1, 2, 3, 4, 5, 6, 7].map(n =>
    `<option value="${n}" ${n === goal ? 'selected' : ''}>${n} workout${n > 1 ? 's' : ''}</option>`).join('')}</select></label>
    ${goal ? `<div class="pips">${Array.from({ length: goal }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('')}</div>
      <p>${done >= goal ? 'Goal reached: ' : ''}${done} of ${goal} workout${goal > 1 ? 's' : ''} this week.${done < goal ? ` ${goal - done} to go.` : ''}</p>` : '<p>Pick how many workouts you want to do each week.</p>'}</section>`;
}

/** A taste of the stats, which have their own page. */
function statsLink() {
  const n = state.workouts.length, weeks = streaks(state.workouts, Date.now(), state.settings.goal ?? 1).weeksNow;
  return `<section class="block"><div class="section"><h2>Stats</h2><a class="btn quiet" href="#/stats">See stats</a></div>
    <p>${n ? `${n.toLocaleString()} workout${n === 1 ? '' : 's'}${weeks ? `, ${weeks} week streak` : ''}` : 'Finish a workout and your stats start here.'}</p></section>`;
}

const recapLink = () => (state.workouts.length ? `<a class="poster link" href="#/recap/${new Date().getFullYear()}"><strong>${new Date().getFullYear()} recap</strong><span>See your year so far</span></a>` : '');

export const profileView = () => `${details()}${weeklyGoal()}${statsLink()}${goalsSection()}${weightSection()}${badgesSection()}${recapLink()}`;

/** Birthday, height and weight. The welcome screens ask for them too. */
export function bodyFields() {
  const p = state.settings.profile, { unit } = state.settings, lb = unit === 'lb', weight = latestWeight(), inches = p.height ? Math.round(p.height / IN) : null;
  const num = (label, name, value, mode = 'decimal') => `<label>${label}<input name="${name}" inputmode="${mode}" autocomplete="off" value="${value ?? ''}"></label>`;
  return `<label>Birthday<input type="date" name="birthday" value="${esc(p.birthday)}"></label>
    <div class="row">${lb ? num('Feet', 'feet', inches && Math.floor(inches / 12), 'numeric') + num('Inches', 'inches', inches && inches % 12) : num('Height (cm)', 'cm', p.height && Math.round(p.height))}
    ${num(`Weight (${unit})`, 'weight', weight && convert(weight.weight, weight.unit, unit))}</div>`;
}

export const profileForm = () => `<h2>Your profile</h2><form>
    <label>Name<input name="name" maxlength="40" autocomplete="off" value="${esc(state.settings.profile.name)}"></label>
    ${bodyFields()}
    <p>Fill in only what you want. This stays on your phone and in backups you export.</p>
    <div class="stack"><button class="btn primary">Save</button><button type="button" class="btn" data-value="">Cancel</button></div></form>`;

/** Turn the form into {profile, weight}; weight is only there if it changed. Throws with a message to show if something can't be right. */
export function readProfile(form, parseNum) {
  const get = k => String(form.get(k) ?? '').trim(), out = {}, { unit, profile: was } = state.settings;
  const number = (k, what) => { if (!get(k)) return null; const n = parseNum(get(k)); if (n === null) throw new Error(`Check your ${what}`); return n; };
  if (get('name')) out.name = get('name');
  if (get('birthday')) {
    const age = ageOn(get('birthday'), Date.now());
    if (age === null || age > 120) throw new Error('Check your birthday');
    out.birthday = get('birthday');
  }
  const feet = number('feet', 'height'), inches = number('inches', 'height'), cm = unit === 'lb' ? ((feet ?? 0) * 12 + (inches ?? 0)) * IN : number('cm', 'height');
  if (cm) {
    if (cm < 50 || cm > 275) throw new Error('Check your height');
    // Left as it was? Keep the exact value, so switching units back and forth never shifts it.
    const same = was.height && (unit === 'lb' ? Math.round(was.height / IN) === Math.round(cm / IN) : Math.round(was.height) === cm);
    out.height = same ? was.height : cm;
  }
  const weight = number('weight', 'weight'), last = latestWeight();
  return { profile: out, weight: weight && !(last && convert(last.weight, last.unit, unit) === weight) ? { weight, unit } : null };
}
