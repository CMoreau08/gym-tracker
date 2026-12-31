import { fmtDate, fmtVolume } from './ui.js';

const H = 190, TOP = 12, BOTTOM = 26, LEFT = 40, RIGHT = 12;

function ticks(min, max) {
  const raw = (max - min || Math.max(max * 0.1, 1)) / 3;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw));
  const lo = Math.max(0, Math.floor(min / step) * step), out = [lo];
  while (out.at(-1) < max || out.length < 2) out.push(out.at(-1) + step);
  return out;
}

/** Draw a line chart into el. The readout above it follows the finger and rests on the latest point. */
export function drawChart(el, points, suffix) {
  const width = el.clientWidth, values = points.map(p => p.value);
  const ys = ticks(Math.min(...values), Math.max(...values));
  const t0 = points[0].t, span = points.at(-1).t - t0;
  const x = t => (span ? LEFT + ((t - t0) / span) * (width - LEFT - RIGHT) : (LEFT + width - RIGHT) / 2);
  const y = v => TOP + (1 - (v - ys[0]) / (ys.at(-1) - ys[0])) * (H - TOP - BOTTOM);
  const day = { month: 'short', day: 'numeric' };
  el.innerHTML = `
    <p class="readout"><strong></strong> <span></span></p>
    <svg class="chart" viewBox="0 0 ${width} ${H}" height="${H}" width="${width}" role="img" aria-label="Progress over ${points.length} workouts. Every value is in the list below.">
      ${ys.map(v => `<line class="grid" x1="${LEFT}" x2="${width - RIGHT}" y1="${y(v)}" y2="${y(v)}"/><text x="${LEFT - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}
      ${span ? `<text x="${LEFT}" y="${H - 4}">${fmtDate(t0, day)}</text>` : ''}
      <text x="${span ? width - RIGHT : x(t0)}" y="${H - 4}" text-anchor="${span ? 'end' : 'middle'}">${fmtDate(points.at(-1).t, day)}</text>
      <line class="hair" y1="${TOP}" y2="${H - BOTTOM}"/>
      <polyline points="${points.map(p => `${x(p.t)},${y(p.value)}`).join(' ')}"/>
      ${points.length <= 25 ? points.map(p => `<circle cx="${x(p.t)}" cy="${y(p.value)}" r="4"/>`).join('') : ''}
      <circle class="focus" r="6"/>
    </svg>`;
  const svg = el.querySelector('svg'), hair = el.querySelector('.hair'), dot = el.querySelector('.focus');
  const show = p => {
    el.querySelector('strong').textContent = `${p.value} ${suffix}`;
    el.querySelector('.readout span').textContent = fmtDate(p.t);
    hair.setAttribute('x1', x(p.t)); hair.setAttribute('x2', x(p.t));
    dot.setAttribute('cx', x(p.t)); dot.setAttribute('cy', y(p.value));
  };
  const nearest = e => {
    const px = e.clientX - svg.getBoundingClientRect().left;
    show(points.reduce((a, b) => (Math.abs(x(b.t) - px) < Math.abs(x(a.t) - px) ? b : a)));
  };
  svg.addEventListener('pointermove', nearest);
  svg.addEventListener('pointerdown', nearest);
  svg.addEventListener('pointerleave', () => show(points.at(-1)));
  show(points.at(-1));
}

/** One bar per workout. Tap a bar to read it; the latest is selected to start with. */
export function drawBars(el, items, unit) {
  const width = el.clientWidth, h = 96, slot = Math.min(48, width / items.length), w = Math.min(28, slot - 4);
  const max = Math.max(...items.map(i => i.value));
  el.innerHTML = `<p class="readout"><strong></strong> <span></span></p>
    <svg class="bars" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}">
      ${items.map((it, i) => {
        const bh = Math.max(4, (it.value / max) * (h - 1)), x = i * slot, r = Math.min(4, bh);
        return `<rect class="bar" x="${x}" y="${h - bh}" width="${w}" height="${bh + r}" rx="${r}"/>
          <rect class="hit" x="${x - 2}" y="0" width="${slot}" height="${h}" tabindex="0" role="button" aria-label="${fmtDate(it.t)}, ${fmtVolume(it.value, unit)}" data-i="${i}"/>`;
      }).join('')}
      <line class="grid" x1="0" x2="${width}" y1="${h - 0.5}" y2="${h - 0.5}"/></svg>`;
  const bars = el.querySelectorAll('.bar');
  const show = i => {
    bars.forEach((b, j) => b.classList.toggle('on', i === j));
    el.querySelector('strong').textContent = fmtVolume(items[i].value, unit);
    el.querySelector('.readout span').textContent = `${items[i].name}, ${fmtDate(items[i].t)}`;
  };
  for (const type of ['pointerover', 'click', 'focusin'])
    el.querySelector('svg').addEventListener(type, e => { if (e.target.dataset.i) show(Number(e.target.dataset.i)); });
  show(items.length - 1);
}
