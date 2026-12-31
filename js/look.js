// Loaded before the page is drawn, so it never flashes the wrong colours. The real settings live with the rest of
// the data, which takes a moment to open; this keeps a copy of just the look.
(() => {
  const KEY = 'gym.look', dark = matchMedia('(prefers-color-scheme: dark)');
  let look = {};
  try { look = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* first run */ }
  /** The strip behind the clock matches the top of the page: the accent on the profile, plain elsewhere. */
  const paintStatusBar = window.paintStatusBar = () => {
    const root = document.documentElement;
    document.querySelector('meta[name=theme-color]').content = document.querySelector('.band') ? getComputedStyle(root).getPropertyValue('--brand').trim()
      : root.dataset.theme === 'dark' ? '#000000' : '#ffffff';
  };
  const apply = () => {
    const theme = ['light', 'dark'].includes(look.theme) ? look.theme : dark.matches ? 'dark' : 'light';
    Object.assign(document.documentElement.dataset, { theme, accent: look.accent ?? 'blue' });
    paintStatusBar();
  };
  dark.addEventListener('change', apply);
  window.setLook = ({ theme, accent }) => {
    look = { theme, accent };
    try { localStorage.setItem(KEY, JSON.stringify(look)); } catch { /* storage full: the look still applies for now */ }
    apply();
  };
  apply();
})();
