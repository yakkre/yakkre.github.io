// Blind solving: while it's on (remembered in this browser), an open problem doesn't show where it's from
// (contest, year, number, subject) until "Show source" is pressed for that problem. The number also tells
// how hard a problem is, so hiding the source hides the difficulty too.
import {problemName} from './catalogue-core.mjs?v=20261128-variety';

export const HIDDEN_NAME = 'Hidden problem';
export const readBlindFlag = value => value === '1';
export const sourceHiddenFor = ({blind, shownKey, key}) => !!blind && !!key && shownKey !== key;
export const toggleShown = (shownKey, key) => (shownKey === key ? '' : key);
export const displayName = (problem, hidden) => (hidden ? HIDDEN_NAME : problemName(problem));
export const statementHeading = (problem, hidden) => `${displayName(problem, hidden)} — Problem statement`;
