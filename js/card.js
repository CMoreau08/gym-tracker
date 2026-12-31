// Draws a finished workout as a picture to share. No personal details go on it, only the workout.
import { state, exercise } from './state.js';
import { fmtLength, fmtSet, fmtVolume, fmtDist } from './ui.js';
import { volume, prKeys } from './stats.js';
import { counts } from './sets.js';
import { cardioTotals } from './period.js';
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

export async function drawCard(w) {
  const { unit } = state.settings, dark = document.documentElement.dataset.theme === 'dark';
  const css = getComputedStyle(document.documentElement), color = v => css.getPropertyValue(v).trim();
  const levels = muscleLevels(w, exercise), [front, back] = await Promise.all(['front', 'back'].map(v => figure(v, levels, dark, color)));
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d');
  const text = (str, px, py, { size = 34, weight = 400, fill = '--text', align = 'left', max = W - 2 * PAD } = {}) => {
    x.font = `${weight} ${size}px system-ui, sans-serif`; x.fillStyle = color(fill); x.textAlign = align;
    let s = String(str);
    while (s.length > 1 && x.measureText(s).width > max) s = `${s.replace(/…$/, '').slice(0, -1)}…`;
    x.fillText(s, px, py);
  };
  x.fillStyle = color('--bg'); x.fillRect(0, 0, W, H);
  text(w.name, PAD, 140, { size: 72, weight: 700 });
  text(new Date(w.startedAt).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), PAD, 196, { fill: '--dim' });
  const h = 620, fw = h * 1024 / 1965;
  x.drawImage(front, W / 2 - fw - 20, 236, fw, h); x.drawImage(back, W / 2 + 20, 236, fw, h);
  const v = volume(w, unit), run = cardioTotals([w], unit), sets = w.exercises.flatMap(e => e.sets).filter(counts).length;
  const facts = [v && ['Volume', fmtVolume(v, unit)], ['Time', fmtLength(w.endedAt - w.startedAt)], run.distance && ['Distance', fmtDist(run.distance, unit)], sets && ['Sets', sets]].filter(Boolean).slice(0, 3);
  facts.forEach(([label, value], i) => {
    const px = PAD + i * ((W - 2 * PAD) / 3);
    text(label, px, 930, { size: 30, fill: '--dim' });
    text(value, px, 984, { size: 48, weight: 700, max: (W - 2 * PAD) / 3 - 20 });
  });
  lines(w, unit).forEach((l, i) => {
    const py = 1080 + i * 62;
    text(l.name, PAD, py, { max: 520 });
    text(`${l.pr ? '★ ' : ''}${l.set}`, W - PAD, py, { weight: 700, align: 'right', fill: l.pr ? '--link' : '--text', max: 380 });
  });
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  return new File([blob], `workout-${new Date(w.startedAt).toLocaleDateString('sv')}.png`, { type: 'image/png' });
}
