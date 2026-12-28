// Pure helpers for the floating notebook: tab records, ordering, sign-in migration and problem-name links.
// A tab is {id, title, text, order, updated}. Limits must match firestore.rules (progress/{uid}/notebook/{tabId}).
export const MAX_TABS = 50, MAX_TITLE = 60, MAX_TEXT = 50000;
export const DEFAULT_TITLE = 'Untitled';

export const newTabId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function cleanTab(t) {
  if (!t || typeof t.id !== 'string' || !/^[\w-]{1,40}$/.test(t.id)) return null;
  const title = typeof t.title === 'string' && t.title.trim() ? t.title.trim().slice(0, MAX_TITLE) : DEFAULT_TITLE;
  return {id: t.id, title, text: typeof t.text === 'string' ? t.text.slice(0, MAX_TEXT) : '',
    order: Number.isFinite(Number(t.order)) ? Number(t.order) : 0, updated: Number(t.updated) || 0};
}
// The name shown for a tab: its title, or (while it still has the default title) the first line of its text.
export function tabName(t) {
  if (t.title !== DEFAULT_TITLE) return t.title;
  const line = (t.text || '').split('\n').map(l => l.replace(/\[\\?\/?hide[^\]]*\]/g, '').replace(/[#*_>`]+/g, ' ').replace(/\s+/g, ' ').trim()).find(Boolean);
  if (!line) return DEFAULT_TITLE;
  return line.length > 40 ? line.slice(0, 39).trimEnd() + '…' : line;
}
// Valid, de-duplicated tabs in display order (by order, then oldest id first).
export function cleanTabs(list) {
  const seen = new Set(), out = [];
  for (const t of Array.isArray(list) ? list : []) {
    const c = cleanTab(t);
    if (c && !seen.has(c.id)) { seen.add(c.id); out.push(c); }
  }
  return out.sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).slice(0, MAX_TABS);
}
// Moves tab `id` to position `index` (0-based) and renumbers every tab 0..n-1. Returns the changed tabs.
export function moveTab(tabs, id, index) {
  const list = cleanTabs(tabs), from = list.findIndex(t => t.id === id);
  if (from < 0) return {tabs: list, changed: []};
  const [tab] = list.splice(from, 1);
  list.splice(Math.max(0, Math.min(list.length, index)), 0, tab);
  const changed = [];
  list.forEach((t, i) => { if (t.order !== i) { t.order = i; changed.push(t); } });
  return {tabs: list, changed};
}
// Order value for a new tab at the end.
export const nextOrder = tabs => tabs.reduce((m, t) => Math.max(m, t.order + 1), 0);

// On sign-in: tabs kept in this browser are added to the account's tabs (after them, keeping their own order).
// Returns the tabs to upload. A local tab whose id already exists in the account is skipped.
export function tabsToMigrate(remote, local) {
  const have = new Set(remote.map(t => t.id)), room = MAX_TABS - remote.length;
  let order = nextOrder(remote);
  return cleanTabs(local).filter(t => !have.has(t.id) && (t.text.trim() || t.title !== DEFAULT_TITLE)).slice(0, Math.max(0, room))
    .map(t => ({...t, order: order++}));
}

// ---- Problem names in viewing mode
// Recognised forms (case-insensitive): "2019 C6", "2019 ISL C6", "ISL 2019 C6", "1993 ISL CAN2", "ISL 1990 5",
// "RMM 2017/6", "RMM 2017 #6", "RMM 2017 P6", "2017 RMM 6", "USA TST 2026/5", "2026 USA TST 5", "TST 2026 #5",
// "USA TSTST 2025/9", "TSTST 2025 #9", "2025 TSTST 9", "USAMO 2025/6", "USAMO 2025 #6", "2025 USAMO 6",
// "ELMO 2026/4", "ELMO 2026 #4", "2026 ELMO 4", "China TST 2026 T1 P2", "China TST 2026/2", "2026 China TST P2",
// "EGMO 2026/3", "EGMO 2026 #3", "2026 EGMO 3", "APMO 2026/2", "APMO 2026 #2", "2026 APMO 2",
// "Balkan MO SL 2025 A1", "Balkan SL 2025/A1", "2025 Balkan MO SL A1", "2025 Balkan Shortlist C3",
// "Baltic Way 2026/3", "Baltic Way 2026 #3", "Baltic Way 2026 P3", "2026 Baltic Way 17",
// "USEMO 2025/3", "USEMO 2025 #3", "2025 USEMO 3".
// A match becomes a link only if the problem exists.
const NAME = new RegExp([
  String.raw`\b(?<y1>(?:19|20)\d\d)\s+(?:ISL\s+)?(?<s1>[ACGNPS]\d{1,2})\b`,
  String.raw`\bISL\s+(?<y2>(?:19|20)\d\d)\s+(?<s2>[A-Z]{0,3}-?\d{1,2})\b`,
  String.raw`\b(?<y3>(?:19|20)\d\d)\s+ISL\s+(?<s3>[A-Z]{0,3}-?\d{1,2})\b`,
  String.raw`\bRMM\s+(?<y4>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s4>\d)\b`,
  String.raw`\b(?<y5>(?:19|20)\d\d)\s+RMM\s*(?:\/|#|P|problem\s+)?\s*(?<s5>\d)\b`,
  String.raw`\b(?:USA\s+)?TST\s+(?<y6>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s6>\d)\b`,
  String.raw`\b(?<y7>(?:19|20)\d\d)\s+(?:USA\s+)?TST\s*(?:\/|#|P|problem\s+)?\s*(?<s7>\d)\b`,
  String.raw`\b(?:USA\s+)?TSTST\s+(?<y8>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s8>\d)\b`,
  String.raw`\b(?<y9>(?:19|20)\d\d)\s+(?:USA\s+)?TSTST\s*(?:\/|#|P|problem\s+)?\s*(?<s9>\d)\b`,
  String.raw`\bUSAMO\s+(?<y10>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s10>\d)\b`,
  String.raw`\b(?<y11>(?:19|20)\d\d)\s+USAMO\s*(?:\/|#|P|problem\s+)?\s*(?<s11>\d)\b`,
  String.raw`\bELMO\s+(?<y12>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s12>\d)\b`,
  String.raw`\b(?<y13>(?:19|20)\d\d)\s+ELMO\s*(?:\/|#|P|problem\s+)?\s*(?<s13>\d)\b`,
  String.raw`\bChina\s+TST\s+(?<y14>(?:19|20)\d\d)\s*(?:T(?<t14>\d)\s*P|\/|#|P|problem\s+)?\s*(?<s14>\d{1,2})\b`,
  String.raw`\b(?<y15>(?:19|20)\d\d)\s+China\s+TST\s*(?:T(?<t15>\d)\s*P|\/|#|P|problem\s+)?\s*(?<s15>\d{1,2})\b`,
  String.raw`\bEGMO\s+(?<y16>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s16>\d)\b`,
  String.raw`\b(?<y17>(?:19|20)\d\d)\s+EGMO\s*(?:\/|#|P|problem\s+)?\s*(?<s17>\d)\b`,
  String.raw`\bAPMO\s+(?<y18>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s18>\d)\b`,
  String.raw`\b(?<y19>(?:19|20)\d\d)\s+APMO\s*(?:\/|#|P|problem\s+)?\s*(?<s19>\d)\b`,
  String.raw`\bBalkan\s+(?:MO\s+)?(?:SL|Shortlist)\s+(?<y20>(?:19|20)\d\d)\s*(?:\/|#)?\s*(?<s20>[ACGN]\d{1,2})\b`,
  String.raw`\b(?<y21>(?:19|20)\d\d)\s+Balkan\s+(?:MO\s+)?(?:SL|Shortlist)\s+(?<s21>[ACGN]\d{1,2})\b`,
  String.raw`\bBaltic\s+Way\s+(?<y22>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s22>\d{1,2})\b`,
  String.raw`\b(?<y23>(?:19|20)\d\d)\s+Baltic\s+Way\s*(?:\/|#|P|problem\s+)?\s*(?<s23>\d{1,2})\b`,
  String.raw`\bUSEMO\s+(?<y24>(?:19|20)\d\d)\s*(?:\/|#|P|problem\s+)?\s*(?<s24>\d)\b`,
  String.raw`\b(?<y25>(?:19|20)\d\d)\s+USEMO\s*(?:\/|#|P|problem\s+)?\s*(?<s25>\d)\b`,
].join('|'), 'gi');
// Math spans ($$…$$, $…$, \[…\], \(…\)) are left alone so links never split a formula.
const MATH = /\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\$(?:\\.|[^$\\])+?\$/g;

function candidates(m) {
  const g = m.groups;
  if (g.y1) return [`isl:${g.y1}:${g.s1.toUpperCase()}`];
  if (g.y2 || g.y3) return [`isl:${g.y2 || g.y3}:${(g.s2 || g.s3).toUpperCase()}`];
  if (g.y6 || g.y7) return [`usatst:${g.y6 || g.y7}:${g.s6 || g.s7}`];
  if (g.y8 || g.y9) return [`usatstst:${g.y8 || g.y9}:${g.s8 || g.s9}`];
  if (g.y10 || g.y11) return [`usamo:${g.y10 || g.y11}:${g.s10 || g.s11}`];
  if (g.y12 || g.y13) return [`elmo:${g.y12 || g.y13}:${g.s12 || g.s13}`];
  if (g.y16 || g.y17) return [`egmo:${g.y16 || g.y17}:${g.s16 || g.s17}`];
  if (g.y18 || g.y19) return [`apmo:${g.y18 || g.y19}:${g.s18 || g.s19}`];
  if (g.y20 || g.y21) return [`balkansl:${g.y20 || g.y21}:${(g.s20 || g.s21).toUpperCase()}`];
  if (g.y22 || g.y23) return [`balticway:${g.y22 || g.y23}:${g.s22 || g.s23}`];
  if (g.y24 || g.y25) return [`usemo:${g.y24 || g.y25}:${g.s24 || g.s25}`];
  if (g.y14 || g.y15) {
    const y = g.y14 || g.y15, t = g.t14 || g.t15, n = g.s14 || g.s15;
    return t ? [`chinatst:${y}:T${t} P${n}`] : [1, 2, 3, 4].map(k => `chinatst:${y}:T${k} P${n}`);
  }
  return [`rmm:${g.y4 || g.y5}:${g.s4 || g.s5}`];
}
function linkPlain(text, has, out) {
  let position = 0;
  for (const m of text.matchAll(NAME)) {
    const key = candidates(m).find(has);
    if (!key) continue;
    if (m.index > position) out.push({type: 'text', text: text.slice(position, m.index)});
    out.push({type: 'link', key, text: m[0]});
    position = m.index + m[0].length;
  }
  if (position < text.length) out.push({type: 'text', text: text.slice(position)});
}
// Splits text into [{type:'text', text}, {type:'link', key, text}] parts. has(key) says whether a problem exists.
export function linkProblems(text, has) {
  text = String(text ?? '');
  const out = [];
  let position = 0;
  for (const m of text.matchAll(MATH)) {
    linkPlain(text.slice(position, m.index), has, out);
    out.push({type: 'text', text: m[0]});
    position = m.index + m[0].length;
  }
  linkPlain(text.slice(position), has, out);
  // Merge neighbouring text parts.
  return out.reduce((acc, p) => {
    const last = acc.at(-1);
    if (p.type === 'text' && last?.type === 'text') last.text += p.text; else if (p.text) acc.push({...p});
    return acc;
  }, []);
}

// Tabs kept in this browser (signed out, or when sign-in is unavailable).
export const NOTEBOOK_KEY = 'raindrops-notebook-v1';
export function readLocalTabs() {
  try { return cleanTabs(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) || '[]')); } catch { return []; }
}
export function writeLocalTabs(tabs) {
  try { localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(cleanTabs(tabs))); return true; } catch { return false; }
}
export function clearLocalTabs() { try { localStorage.removeItem(NOTEBOOK_KEY); } catch { /* ignore */ } }
