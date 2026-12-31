// Draws a workout or a year as a picture to share. No personal details go on it, only the training.
import { state, exercise } from './state.js';
import { fmtLength, fmtSet, fmtVolume, fmtDist } from './ui.js';
import { volume, prKeys } from './stats.js';
import { counts } from './sets.js';
import { cardioTotals, compareTo } from './period.js';
import { recapFor, recapFacts } from './views/recap.js';
import { muscleLevels } from './muscles.js';
import { muscleShapes } from './body.js';

const W = 1080, H = 1350, PAD = 80;

async function figure(view, levels, dark, color) {
  const img = new Image();
  img.src = `body/${state.settings.figure}-${view}-${dark ? 'dark' : 'light'}.webp`;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1965 }), x = c.getContext('2d');
  x.translate(-170, -45);
  x.globalAlpha = dark ? 0.6 : 1;
  x.drawImage(img, 0, 0, 1365, 2048);
  x.globalAlpha = 1;
  x.globalCompositeOperation = dark ? 'hard-light' : 'multiply';
  for (const { level, d } of muscleShapes(state.settings.figure, view, levels)) {
    x.fillStyle = color(`--lv${level}`);
    x.fill(new Path2D(d));
    x.save(); x.translate(1364, 0); x.scale(-1, 1); x.fill(new Path2D(d)); x.restore();
  }
  return c;
}

/** The lines under the picture: records first, then the best set of the other exercises. */
function lines(w, unit) {
  const prs = prKeys(state.workouts);
  const rows = w.exercises.map((e, i) => {
    const j = e.sets.findIndex((_, k) => prs.has(`${w.id}:${i}:${k}`)), usable = e.sets.filter(counts);
    const s = j >= 0 ? e.sets[j] : [...(usable.length ? usable : e.sets)].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0) || (b.reps ?? 0) - (a.reps ?? 0))[0];
    return { pr: j >= 0, name: exercise(e.exerciseId).name, set: fmtSet(s, unit) };
  });
  return rows.sort((a, b) => b.pr - a.pr).slice(0, 4);
}

/** Title, line under it, body figures, up to three big facts, then rows of [name, value, highlighted]. */
async function paint({ title, subtitle, levels, facts, rows, file }) {
  const dark = document.documentElement.dataset.theme === 'dark';
  const css = getComputedStyle(document.documentElement), color = v => css.getPropertyValue(v).trim();
  const [front, back] = await Promise.all(['front', 'back'].map(v => figure(v, levels, dark, color)));
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d');
  const text = (str, px, py, { size = 34, weight = 400, fill = '--text', align = 'left', max = W - 2 * PAD } = {}) => {
    x.font = `${weight} ${size}px system-ui, sans-serif`; x.fillStyle = color(fill); x.textAlign = align;
    let s = String(str);
    while (s.length > 1 && x.measureText(s).width > max) s = `${s.replace(/…$/, '').slice(0, -1)}…`;
    x.fillText(s, px, py);
  };
  x.fillStyle = color('--bg'); x.fillRect(0, 0, W, H);
  text(title, PAD, 140, { size: 72, weight: 700 });
  text(subtitle, PAD, 196, { fill: '--dim' });
  const h = 620, fw = h * 1024 / 1965;
  x.drawImage(front, W / 2 - fw - 20, 236, fw, h); x.drawImage(back, W / 2 + 20, 236, fw, h);
  facts.forEach(([label, value], i) => {
    const px = PAD + i * ((W - 2 * PAD) / 3);
    text(label, px, 930, { size: 30, fill: '--dim' });
    text(value, px, 984, { size: 48, weight: 700, max: (W - 2 * PAD) / 3 - 20 });
  });
  rows.forEach(([name, value, star], i) => {
    const py = 1080 + i * 62;
    text(name, PAD, py, { max: 520 });
    text(`${star ? '★ ' : ''}${value}`, W - PAD, py, { weight: 700, align: 'right', fill: star ? '--link' : '--text', max: 380 });
  });
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  return new File([blob], file, { type: 'image/png' });
}

export function drawCard(w) {
  const { unit } = state.settings;
  const v = volume(w, unit), run = cardioTotals([w], unit), sets = w.exercises.flatMap(e => e.sets).filter(counts).length;
  const facts = [v && ['Volume', fmtVolume(v, unit)], ['Time', fmtLength(w.endedAt - w.startedAt)], run.distance && ['Distance', fmtDist(run.distance, unit)], sets && ['Sets', sets]].filter(Boolean).slice(0, 3);
  return paint({ title: w.name, subtitle: new Date(w.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    levels: muscleLevels(w, exercise), facts, rows: lines(w, unit).map(l => [l.name, l.set, l.pr]), file: `workout-${new Date(w.startedAt).toLocaleDateString('sv')}.png` });
}

export function drawRecap(year) {
  const { unit } = state.settings, r = recapFor(year);
  return paint({ title: `My ${year} in the gym`, subtitle: r.volume ? compareTo(r.kg).replace("That's about", 'I lifted about') : '', levels: r.levels,
    facts: [['Workouts', r.workouts.toLocaleString()], r.volume && ['Volume', fmtVolume(r.volume, unit)], ['Time', `${Math.max(1, Math.round(r.time / 3600000)).toLocaleString()} h`]].filter(Boolean),
    rows: recapFacts(r).slice(0, 4).map(([label, value]) => [label, value, false]), file: `recap-${year}.png` });
}
