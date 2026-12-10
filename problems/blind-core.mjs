// Hiding random problems' sources: while the setting is on (remembered in this browser), a problem opened by
// Random doesn't show where it's from (contest, year, number, subject) until "Show source" is pressed. The number
// also tells how hard a problem is, so hiding the source hides the difficulty too. Problems opened any other way
// (list, grid, collections) show everything: their name was already on screen.
import {problemName} from './catalogue-core.mjs?v=20261210-contests2';

export const HIDDEN_NAME = 'Hidden problem';
export const readBlindFlag = value => value === '1';
export const sourceHiddenFor = ({blind, randomKey, shownKey, key}) => !!blind && !!key && key === randomKey && shownKey !== key;
export const toggleShown = (shownKey, key) => (shownKey === key ? '' : key);
export const displayName = (problem, hidden) => (hidden ? HIDDEN_NAME : problemName(problem));
export const statementHeading = (problem, hidden) => `${displayName(problem, hidden)} — Problem statement`;
// A hidden problem's key goes in the address scrambled (?r=…), so reload and Back still work without showing it.
// Not secret, just unreadable at a glance: the key reversed, then base64url.
const reverse = text => [...text].reverse().join('');
export const scrambleKey = key => btoa(encodeURIComponent(reverse(key))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export function unscrambleKey(code) {
  if (typeof code !== 'string' || !/^[A-Za-z0-9_-]+$/.test(code)) return '';
  try { return reverse(decodeURIComponent(atob(code.replace(/-/g, '+').replace(/_/g, '/')))); } catch { return ''; }
}
