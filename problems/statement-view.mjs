import {statementHeading} from './blind-core.mjs?v=20261210-contests2';

let statementsPromise, mathPromise, currentKey, currentTitle;
export function loadStatementSources() {
  if (!statementsPromise) statementsPromise = Promise.all(['statements.json','statement-supplements.json'].map(name =>
    fetch(`./data/${name}?v=20261127-figures`, {cache:'no-cache'}).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
  )).then(([active, supplements]) => ({...active, statements:{
    ...Object.fromEntries(Object.entries(supplements.statements || {}).filter(([,s]) => s.publicationStatus !== 'hold')),
    ...active.statements
  }})).catch(error => { statementsPromise = null; throw error; });
  return statementsPromise;
}
const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function externalLink(label, url) {
  const link = element('a', label, 'statement-source-link');
  try { if (new URL(url).protocol !== 'https:') return null; } catch { return null; }
  link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
  return link;
}
// Figures cropped from the official papers live in data/figures/ (rendered at 2x, so shown at half size).
const LOCAL_FIGURE = /^figures\/[A-Za-z0-9_-]+\.png$/;
function image(src, alt) {
  if (LOCAL_FIGURE.test(src)) {
    const img = element('img', null, 'figure'); img.src = new URL(`./data/${src}`, location.href).href;
    img.alt = alt || 'Problem figure'; img.loading = 'lazy'; img.decoding = 'async';
    img.addEventListener('load', () => { img.style.width = `${Math.round(img.naturalWidth / 2)}px`; }, {once: true});
    return img;
  }
  let url;
  try { url = new URL(src); } catch { return null; }
  if (url.protocol !== 'https:' || !/(^|\.)artofproblemsolving\.com$/.test(url.hostname)) return null;
  const img = element('img'); img.src = url.href; img.alt = alt || 'Problem diagram'; img.loading = 'lazy';
  return img;
}
function appendStatementText(parent, text) {
  // Render proposer credits as emphasis, including credits already wrapped in Markdown.
  const credits = /^[ \t]*[*_]{0,2}[Pp]roposed\b[^\n]*|(?<=[\s$\]}])[*_]{0,2}Proposed\b[^\n]*/gm;
  let position = 0;
  for (const match of text.matchAll(credits)) {
    parent.append(document.createTextNode(text.slice(position, match.index)));
    const credit = match[0].trim().replace(/^[*_]+|[*_]+$/g, '').trim();
    parent.append(element('em', credit.endsWith('.') ? credit : `${credit}.`, 'statement-credit'));
    position = match.index + match[0].length;
  }
  parent.append(document.createTextNode(text.slice(position)));
}
// A period, comma, semicolon or colon written just after a displayed formula ("$$…$$." or "\[…\].") would sit on a
// line of its own under the display; move it inside, where it ends the formula.
export function punctuationIntoDisplay(text) {
  // Only a single mark (not a decimal or an ellipsis), and only into a display that doesn't already end in one.
  const into = (open, close) => (whole, math, p) => /[.,;:]\s*$/.test(math) ? whole : `${open}${math}${p}${close}`;
  return String(text)
    .replace(/\$\$([^$]+?)\$\$[ \t]*([.,;:])(?![\d.,;:])/g, into('$$', '$$'))
    .replace(/\\\[([\s\S]+?)\\\][ \t]*([.,;:])(?![\d.,;:])/g, into('\\[', '\\]'));
}
function statementBody(statement) {
  const body = element('div', null, 'statement-text');
  const text = punctuationIntoDisplay(statement.text.replace(/\n[ \t]*\n(?:[ \t]*\n)+/g, '\n\n'));
  // Keep forum text inert. Only archived Markdown image references get special handling.
  const pattern = /!\[([^\]]*)\]\((https:\/\/[^\s)]+|figures\/[A-Za-z0-9_-]+\.png)\)/g;
  let position = 0;
  for (const match of text.matchAll(pattern)) {
    appendStatementText(body, text.slice(position, match.index));
    const img = image(match[2], match[1]);
    body.append(img || document.createTextNode(match[0]));
    position = match.index + match[0].length;
  }
  appendStatementText(body, text.slice(position));
  for (const item of statement.images || []) { const img = image(item.src, item.alt); if (img) body.append(img); }
  return body;
}
function loadMath() {
  if (!mathPromise) mathPromise = new Promise((resolve, reject) => {
    window.MathJax = {
      loader: {load:['ui/safe']},
      tex: {inlineMath:[['$','$'],['\\(','\\)']], displayMath:[['$$','$$'],['\\[','\\]']], processEscapes:true,
        // Older AoPS posts use forum-only shorthands such as a_{i \plus{} 1} \equal{} b.
        // A few statements also use text-mode commands inside math.
        macros: {plus:'+', minus:'-', equal:'=', hdots:'\\ldots', emph:['\\textit{#1}',1], vspace:['',1]}},
      svg: {fontCache:'local'}, startup: {typeset:false},
      options: {safeOptions:{safeProtocols:{https:true, http:false, file:false, javascript:false, data:false}}}
    };
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js';
    script.onload = () => window.MathJax.startup.promise.then(resolve, reject);
    script.onerror = () => reject(new Error('Math renderer unavailable'));
    document.head.append(script);
  });
  return mathPromise;
}
// The statement text of one problem as an element (for printing a problem set); null if not collected.
export async function statementElement(key) {
  const data = await loadStatementSources();
  const statement = data.statements[key];
  if (!statement) return null;
  const body = statementBody(statement);
  body.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
  return body;
}
// Text is shown with white-space: pre-wrap, so the line break before and after a $$…$$ / \[…\] display would
// add a blank line on top of the display's own margin. Drop one line break on each side of every display, and the
// indentation of an indented display line (left alone, spaces between two displays render as a blank line).
// Displays one per line (at most one line break between them) are stacked like the rows of an align; a blank line
// between two displays keeps their usual margin. Decided from the text before any line break is dropped.
// Each display is handled once: a second run (overlapping previews) would see the dropped line breaks as stacking.
const DISPLAY = 'mjx-container[display="true"]';
const tightened = new WeakSet();
export const isStackedGap = text => /^[ \t]*\n?[ \t]*$/.test(text);
export function tightenDisplayMath(el) {
  const displays = [...el.querySelectorAll(DISPLAY)].filter(m => !tightened.has(m));
  displays.forEach(m => tightened.add(m));
  const stackedOn = new Map();   // display -> the display it is stacked under
  for (const m of displays) {
    let prev = m.previousSibling, gap = '';
    while (prev?.nodeType === 3) { gap = prev.data + gap; prev = prev.previousSibling; }
    if (prev?.matches?.(DISPLAY) && isStackedGap(gap)) stackedOn.set(m, prev);
  }
  for (const m of displays) {
    const prev = m.previousSibling, next = m.nextSibling;
    if (prev?.nodeType === 3) prev.data = prev.data.replace(/[ \t]*\n?[ \t]*$/, '');
    if (next?.nodeType === 3) next.data = next.data.replace(/^[ \t]*\n?/, '');
  }
  for (const m of displays) {
    m.classList.toggle('display-stacked', stackedOn.has(m));
    stackedOn.get(m)?.classList.toggle('display-continues', true);
  }
}
// Typeset LaTeX inside an element (used for reader notes). Rejects if MathJax can't load.
export async function typesetMath(el) {
  await loadMath();
  window.MathJax.typesetClear?.([el]);
  await window.MathJax.typesetPromise([el]);
  tightenDisplayMath(el);
}
// sourceHidden (blind solving) names the problem "Hidden problem"; toggling it only renames the heading.
export async function renderStatement(panel, problem, {sourceHidden = false} = {}) {
  const key = problem?.key || '';
  if (key === currentKey) { if (problem && currentTitle) currentTitle.textContent = statementHeading(problem, sourceHidden); return; }
  currentKey = key; currentTitle = null;
  if (window.MathJax?.typesetClear) window.MathJax.typesetClear([panel]);
  panel.replaceChildren(); panel.hidden = !problem;
  if (!problem) return;
  const title = element('h2', statementHeading(problem, sourceHidden));
  currentTitle = title;
  panel.append(title, element('p', 'Loading statement…', 'statement-source'));
  try {
    const data = await loadStatementSources();
    if (currentKey !== key) return;
    const statement = data.statements[key];
    panel.replaceChildren(title);
    if (!statement) {
      panel.append(element('p', 'The statement has not been collected for this entry yet.'));
      const source = externalLink('Read the original source', problem.aopsUrl || problem.officialUrl);
      if (source) panel.append(source);
      return;
    }
    const body = statementBody(statement);
    panel.append(body);
    try {
      await loadMath();
      if (currentKey === key && body.isConnected) { await window.MathJax.typesetPromise([body]); tightenDisplayMath(body); }
    } catch {
      if (currentKey === key) panel.append(element('p', 'Math typesetting is unavailable; the original LaTeX is shown.', 'statement-source'));
    }
  } catch {
    if (currentKey !== key) return;
    panel.replaceChildren(title, element('p', 'The saved statement could not be loaded.'));
    const link = externalLink('Read the original source', problem.aopsUrl || problem.officialUrl);
    if (link) panel.append(link);
  }
}
