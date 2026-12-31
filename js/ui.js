import { convert, convertDist, distUnitFor } from './units.js';
import { isCardio } from './sets.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

export const fmtDate = (t, opts = { weekday: 'short', month: 'short', day: 'numeric' }) =>
  new Date(t).toLocaleDateString(undefined, new Date(t).getFullYear() === new Date().getFullYear() ? opts : { ...opts, year: 'numeric' });

export const fmtLength = ms => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

export const fmtClock = seconds => {
  const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

export const fmtDist = (d, unit) => `${d.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${distUnitFor(unit)}`;
export const fmtSet = (s, unit) => isCardio(s)
  ? `${s.distance ? `${fmtDist(convertDist(s.distance, s.distUnit, distUnitFor(unit)), unit)} in ` : ''}${fmtClock(s.time ?? 0)}`
  : s.weight ? `${convert(s.weight, s.unit, unit)} ${unit} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`;

export const fmtVolume = (n, unit) => `${n.toLocaleString()} ${unit}`;

/** Height is kept in cm. Shown in feet and inches alongside pounds. */
export const fmtHeight = (cm, unit) => {
  const inches = Math.round(cm / 2.54);
  return unit === 'kg' ? `${Math.round(cm)} cm` : `${Math.floor(inches / 12)} ft ${inches % 12} in`;
};

let toastTimer;
export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  // Reopening puts it above any dialog that is open.
  if (el.matches(':popover-open')) el.hidePopover();
  el.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.hidePopover(), 3000);
}

/** Open a dialog. Resolves with the value of the button used to close it, or null. */
export function sheet(html, { full = false, setup } = {}) {
  const d = document.createElement('dialog');
  if (full) d.className = 'full';
  d.innerHTML = html;
  document.body.append(d);
  return new Promise(resolve => {
    let result = null;
    const close = v => { result = v; d.close(); };
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    d.addEventListener('click', e => {
      if (e.target === d && !full) return close(null); // a tap outside; a full page has no outside
      const b = e.target.closest('[data-value]');
      if (b) close(b.dataset.value);
    });
    setup?.(d, close);
    d.showModal();
  });
}

export const ask = (title, text, buttons) => sheet(`
  <h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}
  <div class="stack">${buttons.map(([label, value, kind = '']) =>
    `<button class="btn ${kind}" data-value="${value}">${esc(label)}</button>`).join('')}</div>`);
