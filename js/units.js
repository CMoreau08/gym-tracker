export const LB_PER_KG = 2.2046226218;

/** Parse a typed number. Accepts "62,5". Anything that isn't a sane non-negative number is null. */
export function parseNum(text) {
  const s = String(text ?? '').trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return n < 100000 ? n : null;
}

/** Convert for display. Same unit returns the weight untouched, so nothing logged ever drifts. */
export function convert(weight, from, to) {
  if (weight == null || from === to) return weight;
  const n = from === 'kg' ? weight * LB_PER_KG : weight / LB_PER_KG;
  return Math.round(n * 10) / 10;
}

const KM_PER_MI = 1.609344;
export const distUnitFor = unit => (unit === 'kg' ? 'km' : 'mi');
export function convertDist(d, from, to) {
  if (d == null || from === to) return d;
  return Math.round((from === 'mi' ? d * KM_PER_MI : d / KM_PER_MI) * 100) / 100;
}

export const toKg = s => (s.unit === 'kg' ? s.weight ?? 0 : (s.weight ?? 0) / LB_PER_KG);

/** Estimated one-rep max in kg (Epley). */
export function e1rm(s) {
  if (!s.weight || !s.reps) return 0;
  return s.reps === 1 ? toKg(s) : toKg(s) * (1 + s.reps / 30);
}
