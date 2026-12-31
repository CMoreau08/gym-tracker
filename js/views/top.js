// The heading at the top of every screen.
import { state } from '../state.js';
import { esc } from '../ui.js';

const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/></svg>';
/** Opens the profile: your initial, or a person until there is a name. */
const avatar = () => { const [first] = state.settings.profile.name?.trim() ?? ''; return `<a class="avatar" href="#/profile" aria-label="Profile">${first ? esc(first.toUpperCase()) : PERSON}</a>`; };

/** title and the extras are HTML. Pass back as [href, label], or leave it out on a main tab to get the profile button. */
export const top = (title, { back, action = '', below = '', band = false } = {}) => `<header class="top${band ? ' band' : ''}">${back ? `<a class="back" href="${back[0]}">‹ ${back[1]}</a>` : ''}
  <div class="line">${title ? `<h1>${title}</h1>` : ''}${action}${back ? '' : avatar()}</div>${below}</header>`;
