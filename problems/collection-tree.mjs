// Collections inside collections: each collection may name a parent collection ('' = top level).
// Top-level collections are level 1; nesting stops at level MAX_DEPTH. Pure functions, no DOM.
export const MAX_DEPTH = 5;

const byId = list => new Map(list.map(c => [c.id, c]));

export function levelOf(list, id) {
  const m = byId(list), seen = new Set();
  let level = 0;
  for (let c = m.get(id); c && !seen.has(c.id); c = m.get(c.parent)) { seen.add(c.id); level++; }
  return level;
}

const childrenOf = (list, id) => list.filter(c => c.parent === id);

function isInside(list, id, maybeAncestor) {
  const m = byId(list), seen = new Set();
  for (let c = m.get(id); c && c.parent && !seen.has(c.id); c = m.get(c.parent)) {
    if (c.parent === maybeAncestor) return true;
    seen.add(c.id);
  }
  return false;
}

// Levels below a collection: 0 for one with nothing inside.
function heightOf(list, id, seen = new Set()) {
  if (seen.has(id)) return 0;
  const next = new Set(seen).add(id);
  return Math.max(0, ...childrenOf(list, id).map(c => 1 + heightOf(list, c.id, next)));
}

// May collection `id` (with everything inside it) be put inside `parent`? '' means the top level.
export function canNest(list, id, parent) {
  if (!parent) return true;
  if (parent === id || !byId(list).has(parent) || isInside(list, parent, id)) return false;
  return levelOf(list, parent) + 1 + heightOf(list, id) <= MAX_DEPTH;
}

// May a new collection be made inside `parent`? '' means the top level.
export const canAddInside = (list, parent) => !parent || (byId(list).has(parent) && levelOf(list, parent) < MAX_DEPTH);

// Every collection `id` could be moved into, in list order, with its level (for indenting a menu).
export function moveTargets(list, id) {
  return list.filter(c => canNest(list, id, c.id)).map(c => ({id: c.id, name: c.name, level: levelOf(list, c.id)}));
}

// A copy with every parent that is missing, the collection itself, part of a loop or too deep set to ''.
export function cleanParents(list) {
  const ids = new Set(list.map(c => c.id));
  const parent = new Map(list.map(c => [c.id, typeof c.parent === 'string' && ids.has(c.parent) && c.parent !== c.id ? c.parent : '']));
  for (const c of list) {
    const seen = new Set([c.id]);
    for (let p = parent.get(c.id); p; p = parent.get(p)) {
      if (seen.has(p)) { parent.set(c.id, ''); break; }
      seen.add(p);
    }
  }
  const level = id => { let n = 0; for (let p = id; p; p = parent.get(p)) n++; return n; };
  for (const c of list) if (level(c.id) > MAX_DEPTH) parent.set(c.id, '');
  return list.map(c => ({...c, parent: parent.get(c.id)}));
}

// Rows for the sidebar: each collection after its parent, in list order; children of collapsed ones are left out.
export function treeRows(list, collapsed = new Set()) {
  const rows = [], seen = new Set();
  const walk = (parentId, depth) => {
    for (const c of childrenOf(list, parentId)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      const children = childrenOf(list, c.id).length, open = !collapsed.has(c.id);
      rows.push({c, depth, children, open});
      if (open) walk(c.id, depth + 1);
    }
  };
  walk('', 0);
  return rows;
}

// The collections above `id`, from the top level down to its parent.
export function ancestors(list, id) {
  const m = byId(list), out = [], seen = new Set([id]);
  for (let p = m.get(id)?.parent; p && !seen.has(p) && m.has(p); p = m.get(p).parent) { seen.add(p); out.unshift(m.get(p)); }
  return out;
}

// A collection's id followed by the ids of everything inside it, at any depth (tree order).
export function withInside(list, id) {
  const out = [], seen = new Set();
  const walk = x => { if (seen.has(x)) return; seen.add(x); out.push(x); for (const c of childrenOf(list, x)) walk(c.id); };
  walk(id);
  return out;
}

// Which collections of a branch (`id` and everything inside it) have a problem and which don't, plus how many are
// inside `id` and how many of those have it: the top one can lack a problem that the ones inside still have.
export function branchState(list, id, key) {
  const m = byId(list), ids = withInside(list, id);
  const having = ids.filter(x => m.get(x)?.keys?.includes(key)), missing = ids.filter(x => !having.includes(x));
  return {having, missing, inside: ids.length - 1, insideHaving: having.filter(x => x !== id).length};
}

// Practising a collection: its own problems, then those of each collection inside it (tree order), each problem
// once, with the collection it came from (where "done here" is marked). isProblem filters out sections and keys
// that aren't on the site.
export function practiceItems(list, id, isProblem) {
  const byIdMap = byId(list), seen = new Set(), items = [];
  if (!byIdMap.has(id)) return items;
  for (const cid of withInside(list, id)) {
    for (const key of byIdMap.get(cid).keys || []) {
      if (seen.has(key) || !isProblem(key)) continue;
      seen.add(key); items.push({key, from: cid});
    }
  }
  return items;
}
