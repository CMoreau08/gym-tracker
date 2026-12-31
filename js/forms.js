// The small forms that open over a page.
import { state, exercise } from './state.js';
import { esc, sheet, toast } from './ui.js';
import { parseNum, convert } from './units.js';
import { dayOf, goalStatus } from './goals.js';
import { isCardio, labels } from './sets.js';

const buttons = '<div class="stack"><button class="btn primary">Save</button><button type="button" class="btn" data-value="">Cancel</button></div>';

/** Open a form. onSave gets the FormData; throw an Error to show its message and stay open. Resolves true once saved. */
export async function form(html, onSave) {
  return await sheet(`${html}`, {
    setup: (d, close) => d.querySelector('form').addEventListener('submit', async e => {
      e.preventDefault();
      try { await onSave(new FormData(e.target)); } catch (err) { return toast(err.message); }
      close('saved');
    }),
  }) === 'saved';
}

const TYPES = [['', 'Normal'], ['warmup', 'Warm-up'], ['drop', 'Drop set']];

/** Resolves 'delete', true if changed, or false. */
export async function setForm(sets, j) {
  const s = sets[j], label = labels(sets)[j], title = { W: 'Warm-up', D: 'Drop set' }[label] ?? `Set ${label}`;
  let result = false;
  await sheet(`<h2>${title}</h2><form>
    ${isCardio(s) ? '' : `<fieldset><legend hidden>Kind of set</legend><div class="segment">${TYPES.map(([v, name]) =>
      `<label><input type="radio" name="type" value="${v}" ${v === (s.type ?? '') ? 'checked' : ''}><span>${name}</span></label>`).join('')}</div></fieldset>
      <p>Warm-ups don't count toward volume or records.</p>
      <label>Reps in reserve (how many more you could have done)<select name="rir"><option value="">Not rated</option>${['0', '1', '2', '3', '4+'].map((l, v) => `<option value="${v}" ${s.rir === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`}
    <label>Note<input name="note" maxlength="120" autocomplete="off" placeholder="How it felt, form, equipment" value="${esc(s.note)}"></label>
    ${buttons.replace('<button type="button"', '<button type="button" class="btn danger" data-value="delete">Delete set</button><button type="button"')}</form>`, {
    setup: (d, close) => d.querySelector('form').addEventListener('submit', e => {
      e.preventDefault();
      const f = new FormData(e.target), note = f.get('note').trim();
      if (f.get('type')) s.type = f.get('type'); else delete s.type;
      if (f.get('rir')) s.rir = Number(f.get('rir')); else delete s.rir;
      if (note) s.note = note; else delete s.note;
      result = true;
      close('saved');
    }),
  }).then(v => { if (v === 'delete') result = v; });
  return result;
}

export const noteForm = (id, save) => form(`<h2>Note for ${esc(exercise(id).name)}</h2><form>
  <label>Note<textarea name="note" rows="3" maxlength="300" placeholder="Seat height, grip, cues">${esc(state.settings.notes[id])}</textarea></label>
  <p>Shows every time you do this exercise.</p>${buttons}</form>`, f => save(f.get('note').trim()));

export function goalForm(exerciseId, goal, save) {
  const { unit } = state.settings;
  return form(`<h2>Goal for ${esc(exercise(exerciseId).name)}</h2><form>
    <div class="row"><label>Weight (${unit})<input name="weight" inputmode="decimal" autocomplete="off" value="${goal ? convert(goal.weight, goal.unit, unit) : ''}"></label>
      <label>Reps<input name="reps" inputmode="numeric" autocomplete="off" value="${goal?.reps ?? 1}"></label></div>
    <label>Target date<input type="date" name="date" value="${goal?.date ?? ''}"></label>
    ${buttons}</form>`, f => {
    const weight = parseNum(f.get('weight')), reps = parseNum(f.get('reps')), date = f.get('date');
    if (!weight) throw new Error('Enter the weight you want to lift');
    if (!Number.isInteger(reps) || reps < 1) throw new Error('Enter a whole number of reps');
    if (date && date < dayOf(Date.now()) && date !== goal?.date) throw new Error('Pick a date that is still to come');
    const same = goal && convert(goal.weight, goal.unit, unit) === weight;
    const next = { exerciseId, weight: same ? goal.weight : weight, unit: same ? goal.unit : unit, reps, date };
    if (!goal && goalStatus(next, state.workouts).reached) throw new Error("You've already lifted that. Aim higher.");
    return save(next);
  });
}

export function weightForm(save) {
  const { unit } = state.settings, today = dayOf(Date.now());
  return form(`<h2>Log body weight</h2><form>
    <div class="row"><label>Weight (${unit})<input name="weight" inputmode="decimal" autocomplete="off" value=""></label>
      <label>Date<input type="date" name="day" max="${today}" value="${today}"></label></div>${buttons}</form>`, f => {
    const weight = parseNum(f.get('weight')), day = f.get('day');
    if (!weight) throw new Error('Enter your weight');
    if (!day || day > today) throw new Error('Check the date');
    return save({ day, weight, unit });
  });
}
