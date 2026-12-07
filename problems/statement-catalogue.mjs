// Verified statements can be browsed before their solution methods are classified.
// The reviewed catalogue remains authoritative whenever the same key arrives later.
// Contest keys, including the ones queued for classification (user, 2026-11-30): Codex adds their statements to
// statement-supplements.json ahead of the worker. ISL is fully classified, so its supplements never show on their own.
export const CONTEST_NAMES = {usatst:'USA TST', rmm:'RMM', usatstst:'USA TSTST', usamo:'USAMO', elmo:'ELMO',
  chinatst:'China TST', egmo:'EGMO', apmo:'APMO', balkansl:'Balkan MO Shortlist', balticway:'Baltic Way',
  usemo:'USEMO', allrussia:'All-Russian MO', irantst:'Iran TST', memo:'MEMO', cmo:'Canadian MO'};
export function withStatementOnlyProblems(problems, statements, contests = Object.keys(CONTEST_NAMES)) {
  const keys = new Set(problems.map(p => p.key));
  const added = [];
  for (const [key, s] of Object.entries(statements || {})) {
    const [contest, rawYear, ...parts] = key.split(':');
    const year = Number(rawYear), id = parts.join(':');
    if (keys.has(key) || !contests.includes(contest) || !Number.isInteger(year)
      || !id || s.publicationStatus === 'hold' || !s.text?.trim() || !s.sourceUrl
      || (!s.verified && !s.retrieved)) continue;
    if (s.sourceYear != null && s.sourceYear !== year) continue;
    if (s.sourceProblem != null && String(s.sourceProblem) !== id) continue;
    let url;
    try { url = new URL(s.sourceUrl); } catch { continue; }
    if (url.protocol !== 'https:') continue;
    added.push({key, contest, contestName:CONTEST_NAMES[contest] || contest, year, id,
      section:id.startsWith('SL ') ? 'Shortlist' : 'Contest', subject:'',
      statementOnly:true, primaryTag:null, tags:[], explanation:'Classification pending.',
      aopsUrl:url.hostname === 'artofproblemsolving.com' || url.hostname.endsWith('.artofproblemsolving.com') ? s.sourceUrl : null,
      officialUrl:s.kind === 'official' ? s.sourceUrl : null, sourceUrls:[s.sourceUrl],
      evidence:'Statement collected; solution and method review pending',
      notes:s.sourceCaveat || s.sourceLabel || 'Verified statement source; no classification or proof review claimed.',
      confidence:'', forumStatus:'pending'});
  }
  return [...problems, ...added.sort((a,b) => b.year-a.year || a.contest.localeCompare(b.contest)
    || a.id.localeCompare(b.id, undefined, {numeric:true}))];
}

export function collectionOptions(problems, names = {}) {
  const options = new Map();
  for (const p of problems) {
    if (!options.has(p.contest)) options.set(p.contest, {id:p.contest,
      label:names[p.contest] || p.contestName || p.contest, count:0, classified:0});
    const o = options.get(p.contest);
    options.set(p.contest, {...o, count:o.count + 1, classified:o.classified + (p.statementOnly ? 0 : 1)});
  }
  return [...options.values()];
}

// Whole-catalogue counts for the one-line summary at the top of the page.
export function catalogueTotals(options) {
  return {problems:options.reduce((n, o) => n + o.count, 0), contests:options.length,
    classified:options.reduce((n, o) => n + o.classified, 0)};
}

export function matchingCollections(options, query) {
  const clean = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const words = clean(query).trim().split(/\s+/).filter(Boolean);
  return options.filter(o => words.every(w => clean(`${o.id} ${o.label}`).includes(w)));
}
