export function normalize(text) {
  return String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}
export function problemName(problem) {
  // 'other' ids start with a short contest name ("Singapore 5"), so the full contestName isn't repeated; an id
  // without one ("A5") gets the contestName in front.
  if (problem.contest === 'other') return /\S \S/.test(problem.id) ? `${problem.year} ${problem.id}` : `${problem.year} ${problem.contestName || 'Other'} ${problem.id}`;
  const rmmShortlist = problem.contest === 'rmm'
    && (problem.section === 'Shortlist' || /^SL\s+/i.test(String(problem.id)));
  const collection = problem.contest === 'isl' ? 'ISL'
    : problem.contest === 'rmm' ? `RMM${rmmShortlist ? ' SL' : ''}`
    : problem.contest === 'usatst' ? 'USA TST'
    : problem.contest === 'usatstst' ? 'USA TSTST'
    : problem.contest === 'usamo' ? 'USAMO'
    : problem.contest === 'elmo' ? 'ELMO'
    : problem.contest === 'chinatst' ? 'China TST'
    : problem.contest === 'egmo' ? 'EGMO'
    : problem.contest === 'apmo' ? 'APMO'
    : problem.contest === 'balkansl' ? 'Balkan MO SL'
    : problem.contestName || problem.contest;
  const displayId = rmmShortlist ? String(problem.id).replace(/^SL\s+/i, '') : problem.id;
  return `${problem.year} ${collection} ${displayId}`;
}
export function validTagIds(ids, taxonomy) {
  const valid = new Set(taxonomy.map(t => t.id));
  return [...new Set(ids.map(Number).filter(id => valid.has(id)))];
}
// A comma-separated contest list from a link (?contest=isl,usamo): known ids only, each once.
export function validContests(value, known) {
  const ok = new Set(known);
  return [...new Set(String(value || '').split(',').filter(id => ok.has(id)))];
}
export function selectProblems(problems, taxonomy, filters = {}) {
  const ids = validTagIds(filters.tags || [], taxonomy);
  const contests = new Set([].concat(filters.contest || []));
  const labels = new Map(taxonomy.map(t => [t.id, `${t.id} ${t.label} ${t.definition}`]));
  const words = normalize(filters.query).trim().split(/\s+/).filter(Boolean);
  const mode = filters.mode === 'OR' ? 'OR' : 'AND';
  if (filters.from && filters.to && Number(filters.from) > Number(filters.to)) return [];
  return problems.map((p, index) => {
    const hits = ids.filter(id => p.tags.includes(id)).length;
    return {problem:p, index, hits, primary:(p.primaryTags || [p.primaryTag]).some(id => ids.includes(id))};
  }).filter(({problem:p, hits}) => {
    if (filters.problem && p.key !== filters.problem) return false;
    if (contests.size && !contests.has(p.contest)) return false;
    if (filters.subject && p.subject !== filters.subject) return false;
    if (filters.type && !!p.computational !== (filters.type === 'computational')) return false;
    if (filters.evidence && p.forumStatus !== filters.evidence) return false;
    if (filters.difficulty && (filters.difficulty === 'none' ? p.difficulty != null : String(p.difficulty) !== filters.difficulty)) return false;
    if (filters.from && p.year < Number(filters.from)) return false;
    if (filters.to && p.year > Number(filters.to)) return false;
    if (ids.length && (mode === 'AND' ? hits !== ids.length : hits === 0)) return false;
    if (!words.length) return true;
    const haystack = normalize(`${problemName(p)} ${imoLabel(p)} ${p.imo ? `imo ${p.imo}` : ''} ${p.contestName} ${p.year} ${p.id} ${p.subject} ${p.explanation} ${p.tags.map(t => labels.get(t)).join(' ')}`);
    return words.every(word => haystack.includes(word));
  }).sort((a,b) => Number(b.primary)-Number(a.primary) || b.hits-a.hits || b.problem.year-a.problem.year || a.index-b.index);
}
// Parses typed method input such as "44, 46" or "44 46". Returns valid distinct IDs,
// or null when the text is not purely a list of numbers.
export function parseTagInput(text, taxonomy) {
  const parts = String(text ?? '').trim().split(/[\s,;]+/).filter(Boolean);
  if (!parts.length || !parts.every(p => /^\d+$/.test(p))) return null;
  return validTagIds(parts, taxonomy);
}


// ---- Difficulty for contests without the ISL position estimate (1 = easiest … 5 = hardest).
// MOHS ratings (Evan Chen) where available; otherwise the problem's place within its day.
export const mohsToDifficulty = m => m <= 10 ? 1 : m <= 20 ? 2 : m <= 30 ? 3 : m <= 40 ? 4 : 5;
const POSITION_LEVEL = [2, 3, 4]; // first, second, third problem of a day
function positionEstimate(p, dayLength) {
  if (!/^\d+$/.test(String(p.id))) return null;
  const n = Number(p.id), slot = (n - 1) % dayLength;
  if (n < 1 || dayLength !== 3) return null;
  return {difficulty: POSITION_LEVEL[slot], difficultyBasis: `Position estimate: problem ${n} is problem ${slot + 1} of 3 on its day; not a judgement of the solution.`};
}
// problems: catalogue rows; mohs: difficulty.json ({ratings: {key: {mohs}}}). Returns new rows; ISL rows are unchanged.
// ISL problems that were set at the IMO: papers maps an ISL key to 'year/problem' (problems/data/imo.json).
export function withImo(problems, papers) {
  return problems.map(p => papers?.[p.key] ? {...p, imo: papers[p.key]} : p);
}
export const imoLabel = p => { if (!p.imo) return ''; const [y, n] = p.imo.split('/'); return `IMO ${y} P${n}`; };

export function withDifficulty(problems, mohs) {
  const ratings = mohs?.ratings || {};
  const perYear = new Map(); // problems on the contest paper itself (RMM shortlist rows don't count)
  for (const p of problems) {
    if (p.contest === 'rmm' && p.section === 'Shortlist') continue;
    const k = `${p.contest}:${p.year}`; perYear.set(k, (perYear.get(k) || 0) + 1);
  }
  return problems.map(p => {
    if (p.difficulty != null || p.contest === 'isl') return p;
    const r = ratings[p.key];
    if (r && Number.isFinite(r.mohs)) return {...p, difficulty: mohsToDifficulty(r.mohs), difficultyBasis: `MOHS rating ${r.mohs}M by Evan Chen, mapped to ${mohsToDifficulty(r.mohs)}/5.`};
    if (!['usamo', 'usatst', 'usatstst', 'rmm', 'elmo', 'egmo'].includes(p.contest) || (p.contest === 'rmm' && p.section === 'Shortlist')) return p;
    const est = positionEstimate(p, 3);
    // Only papers laid out as days of three problems (6 or 9 per year).
    return est && [6, 9].includes(perYear.get(`${p.contest}:${p.year}`)) ? {...p, ...est} : p;
  });
}

// ---- "Add by name": turn text like "2019 ISL C6, USAMO 2021/3, TSTST 2019 P4" into catalogue keys.
const CONTEST_WORDS = [[/\bchina\s*tst\b|\bctst\b/, 'chinatst'], [/\biran\s*tst\b/, 'irantst'], [/\bromania\s*tst\b/, 'romtst'],
  [/\botis\s*mock(?:\s*aime)?\b/, 'otismock'], [/\belmo\s*(?:sl|shortlist)\b/, 'elmosl'], [/\bjbmo\b|\bjunior\s*balkan(?:\s*mo)?\b/, 'jbmo'],
  [/\b(?:usa)?jmo\b/, 'jmo'], [/\bputnam\b/, 'putnam'], [/\baime\b/, 'aime'], [/\bhmmt\b|\bhmic\b/, 'hmmt'], [/\bbamo\b/, 'bamo'],
  [/\bpumac\b/, 'pumac'], [/\bmath\s*prize(?:\s*for\s*girls)?\b|\bmp4g\b/, 'mathprize'], [/\btournament\s*of\s*towns\b|\btot\b/, 'tot'],
  [/\binmo\b|\bindia\s*mo\b/, 'inmo'], [/\bcgmo\b|\bchina\s*girls?\s*mo\b/, 'cgmo'], [/\bchina\s*mo\b/, 'chinamo'], [/\b(?:usa\s*)?tstst\b/, 'usatstst'], [/\busa\s*tst\b|\busatst\b|\btst\b/, 'usatst'], [/\busamo\b/, 'usamo'], [/\belmo\b/, 'elmo'],
  [/\brmm\b/, 'rmm'], [/\begmo\b/, 'egmo'], [/\bapmo\b/, 'apmo'], [/\busemo\b/, 'usemo'],
  [/\bbalkan\s*(?:mo\s*)?(?:sl|shortlist)\b/, 'balkansl'], [/\bbaltic\s*way\b/, 'balticway'], [/\bmemo\b/, 'memo'],
  [/\bcmo\b|\bcanad(?:a|ian)\s*(?:mo)?\b/, 'cmo'],
  [/\bisl\b|\bimo\s*sl\b|\bshortlist\b|\bimo\s*shortlist\b/, 'isl']];
export function parseProblemList(text, problems) {
  const index = new Map(problems.map(p => [`${p.contest}|${p.year}|${normalize(p.id).replace(/\s+/g, '')}`, p.key]));
  // China and Iran TST ids are 'T1 P5': accept 'T1 5' (the 'p' is stripped below) and, for China, the bare
  // problem number (unique in a year).
  for (const p of problems) {
    const m = ['chinatst', 'irantst', 'romtst'].includes(p.contest) && String(p.id).match(/^T(\d+) P(\d+)$/);
    if (!m) continue;
    index.set(`${p.contest}|${p.year}|t${m[1]}${m[2]}`, p.key);
    if (p.contest === 'chinatst') index.set(`chinatst|${p.year}|${m[2]}`, p.key);
  }
  const byImo = new Map(problems.filter(p => p.imo).map(p => [p.imo, p.key]));
  const keys = [], missing = [];
  for (const raw of String(text ?? '').split(/[,;\n]+/)) {
    const item = raw.trim(); if (!item) continue;
    let s = normalize(item);
    // An exact problem id as the site stores it, e.g. "egmo:2012:1" or "chinatst:2018:T2 P4".
    if (/^[a-z]+:\d{4}:\S/.test(item)) { const exact = problems.find(p => p.key === item); if (exact) keys.push(exact.key); else missing.push(item); continue; }
    // "IMO 2005/1", "IMO 2005 P1", "IMO 2005 Problem 1": the ISL problem that was set as that IMO problem.
    const imo = s.match(/\bimo\s*((?:19|20)\d\d)\s*(?:\/|#|p|problem)?\s*([1-6])\b/);
    if (imo) {
      // An ISL problem set at the IMO, else an IMO problem kept as its own row (the papers before 1990).
      const key = byImo.get(`${imo[1]}/${imo[2]}`) || index.get(`imo|${imo[1]}|${imo[2]}`);
      if (key) keys.push(key); else missing.push(item); continue;
    }
    const contest = CONTEST_WORDS.find(([re]) => re.test(s))?.[1];
    const year = s.match(/\b(19|20)\d\d\b/)?.[0];
    if (!contest || !year) { missing.push(item); continue; }
    for (const [re] of CONTEST_WORDS) s = s.replace(re, ' ');
    s = s.replace(year, ' ').replace(/\b(?:problem|prob|no\.?|p(?=\d))\s*/g, ' ').replace(/[/#.]/g, ' ').trim();
    const id = s.replace(/\s+/g, '');
    const key = index.get(`${contest}|${year}|${id}`) || index.get(`${contest}|${year}|sl${id}`);
    if (key) keys.push(key); else missing.push(item);
  }
  return {keys: [...new Set(keys)], missing};
}

// ---- Collections: "By topic" sort with a section heading per topic.
export const TOPICS = [['A', 'Algebra'], ['C', 'Combinatorics'], ['G', 'Geometry'], ['N', 'Number theory']];
const OTHER_TOPIC = 'Other';
const TOPIC_TITLES = new Set([...TOPICS.map(t => t[1]), OTHER_TOPIC]);
// keys: a collection's keys (problem keys and "§<id>|<title>" sections, see progress.mjs); byKey: key -> problem;
// cmp: the order inside a topic. Returns the new keys: Algebra, Combinatorics, Geometry, Number theory (then
// Other), each after a heading; headings from an earlier topic sort are reused and empty ones dropped.
// Returns null when the collection has sections of its own, since topic headings would mix with them.
export function arrangeByTopic(keys, byKey, cmp, newId = () => Math.random().toString(36).slice(2, 8)) {
  const isSec = k => k.startsWith('§'), title = k => k.slice(k.indexOf('|') + 1);
  const sections = keys.filter(isSec);
  if (sections.some(k => !TOPIC_TITLES.has(title(k)))) return null;
  const old = new Map(sections.map(k => [title(k), k]));
  const names = new Map(TOPICS), groups = new Map([...TOPICS.map(t => [t[1], []]), [OTHER_TOPIC, []]]);
  for (const k of keys) if (!isSec(k)) groups.get(names.get(byKey.get(k)?.subject) ?? OTHER_TOPIC).push(k);
  const out = [];
  for (const [t, list] of groups) {
    if (!list.length) continue;
    const known = list.filter(k => byKey.has(k)).sort((a, b) => cmp(byKey.get(a), byKey.get(b)));
    out.push(old.get(t) ?? `§${newId()}|${t}`, ...known, ...list.filter(k => !byKey.has(k)));
  }
  return out;
}

// ---- Random set (ISL only for now). The level of a problem is its shortlist number (A3 -> 3), the usual
// ISL difficulty scale. `count` problems split evenly over `topics` (letters A/C/G/N; the remainder goes to
// random topics). Inside each topic the levels span [min, max]: exactly one problem at min and one at max,
// the rest from the levels strictly between (repeats allowed). With one problem in a
// topic it gets a random level; when nothing lies between min and max the rest are drawn from the two ends.
// If a level has run out, the nearest level in range that still has problems is used. skip: keys to leave out.
// Variety: a problem whose primary method is already in the set is REPEAT_WEIGHT times as likely to be picked as
// one with a new primary method, so repeats happen only now and then.
// Returns {keys, missing}: missing counts problems that couldn't be found at all.
// Only ids like A3 / C7 with the topic's letter: older shortlists (1990–1993, 1995, 1997) are numbered without
// topics (P3, 17, UNK-2), so their numbers say nothing about difficulty and they're left out.
export const islNumber = p => { const m = String(p.id).match(/^([ACGN])(\d+)$/); return m && m[1] === p.subject ? Number(m[2]) : null; };
const REPEAT_WEIGHT = 0.1;
// contests: which contests to draw from. With ISL alone, min..max is the shortlist number (A1…A8) and the set
// spreads over that range; with any other choice the number means nothing, so each topic is drawn at random.
export function randomSet(problems, {count, topics, min, max, contests = ['isl'], skip = new Set()}, rand = Math.random) {
  const pickIndex = n => Math.floor(rand() * n);
  const between = (a, b) => a + pickIndex(b - a + 1);
  const levelled = contests.length === 1 && contests[0] === 'isl';
  const pool = new Map();
  for (const p of problems) {
    if (!contests.includes(p.contest) || !topics.includes(p.subject) || skip.has(p.key)) continue;
    const level = levelled ? islNumber(p) : null; if (levelled && !(level >= min && level <= max)) continue;
    const k = levelled ? `${p.subject}${level}` : p.subject; if (!pool.has(k)) pool.set(k, []); pool.get(k).push(p);
  }
  const counts = new Map(topics.map(t => [t, Math.floor(count / topics.length)]));
  const order = [...topics];
  for (let i = order.length - 1; i > 0; i--) { const j = pickIndex(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  order.slice(0, count % topics.length).forEach(t => counts.set(t, counts.get(t) + 1));
  const keys = [], used = new Set(); let missing = 0;
  const levelsFor = n => n === 1 || min === max ? Array.from({length: n}, () => between(min, max))
    : [min, max, ...Array.from({length: n - 2}, () => max - min > 1 ? between(min + 1, max - 1) : (rand() < .5 ? min : max))];
  for (const [t, n] of counts) {
    for (const d of levelled ? levelsFor(n) : Array(n).fill(null)) {
      const near = levelled ? Array.from({length: max - min + 1}, (_, i) => min + i).sort((a, b) => Math.abs(a - d) - Math.abs(b - d) || rand() - .5) : [];
      const list = levelled ? near.map(l => pool.get(`${t}${l}`)).find(l => l?.length) : pool.get(t);
      if (!list?.length) { missing++; continue; }
      const w = list.map(p => used.has(p.primaryTag) ? REPEAT_WEIGHT : 1);
      let r = rand() * w.reduce((a, b) => a + b, 0), i = 0;
      while (i < list.length - 1 && (r -= w[i]) >= 0) i++;
      const [p] = list.splice(i, 1); keys.push(p.key); if (p.primaryTag != null) used.add(p.primaryTag);
    }
  }
  return {keys, missing};
}
