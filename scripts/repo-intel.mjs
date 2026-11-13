// ── scripts/repo-intel.mjs (v6.6.6.9 WS-B) — READ-ONLY Repository Intelligence ──
//
// One local-first index of the LIVE LocAI tree, served by the launcher to the
// thinking surfaces (Interact / Projects / Roundtable) and to Hub understanding.
// It is NOT a filestore and never copies the repo into attachment stores.
//
//   identity   snapshot = sha256 over sorted "path:contentHash" (+ indexedAt)
//   retrieval  1 exact/lexical (literals, identifiers, error text)
//              2 symbol index (exports, functions, components, types, consts)
//              3 import / reference neighbourhood
//              4 path / directory relevance
//              (semantic embedding is NOT used as an authority; lexical+symbol+
//               graph is the retrieval core — declared, not faked)
//   bounds     minimum sufficient evidence: top files × small line windows,
//              hard line budget; bounded follow-up reads; NO WRITE SURFACE.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, dirname, normalize, sep } from 'node:path';

/* v6.6.6.9 reissue C1 — every first-party source/config area (server + migrations included);
   `artifacts/` and `attachments/` are user/job data, `public/` holds static assets, not source. */
const INCLUDE_DIRS = ['src', 'server', 'migrations', 'scripts', 'tests', 'docs'];
const INCLUDE_ROOT_FILES = ['package.json', 'AGENTS.md', 'AGENTS.project.md', 'BUILD_STATE.md', 'vite.config.ts', 'tsconfig.json', 'tsconfig.node.json', 'index.html'];
const EXT = /\.(tsx?|mjs|cjs|js|css|md|json|sql)$/i;
const SKIP = /(^|\/)(node_modules|dist|\.git|\.hub-workspaces|docs\/qualification\/runs)(\/|$)/;
const MAX_FILE_BYTES = 400 * 1024;
const STOP = new Set('the a an and or of to in on for is are was why how what where which does do not with this that from into when then there it its be by as at locai please can you me my our your show find tell explain'.split(' '));

const h = (s) => createHash('sha256').update(s).digest('hex');

function walk(root, dir, out) {
  let names = [];
  try { names = readdirSync(dir); } catch { return; }
  for (const n of names) {
    const abs = join(dir, n);
    const rel = relative(root, abs).split(sep).join('/');
    if (SKIP.test(rel)) continue;
    let st; try { st = statSync(abs); } catch { continue; }
    if (st.isDirectory()) walk(root, abs, out);
    else if (EXT.test(n) && st.size <= MAX_FILE_BYTES) out.push(rel);
  }
}

const SYMBOL_RES = [
  [/^\s*export\s+(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/, 'function'],
  [/^\s*export\s+(?:const|let)\s+([A-Za-z_$][\w$]*)/, 'const'],
  [/^\s*export\s+(?:interface|type|class|enum)\s+([A-Za-z_$][\w$]*)/, 'type'],
  [/^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/, 'function'],
  [/^\s*(?:const|let)\s+([A-Z][\w$]*)\s*=\s*(?:\(|React\.|memo|forwardRef|function)/, 'component'],
  [/^\s*class\s+([A-Za-z_$][\w$]*)/, 'type'],
  [/^\s*(\.[a-z][\w-]*)\s*[{,]/, 'css-class'],
];
const IMPORT_RE = /^\s*(?:import|export)\s[^'"]*from\s+['"](\.{1,2}\/[^'"]+)['"]/;

/** Build the index of a tree. Pure over the filesystem it reads. */
export function buildRepoIndex(root, now = Date.now()) {
  const paths = [];
  for (const d of INCLUDE_DIRS) walk(root, join(root, d), paths);
  for (const f of INCLUDE_ROOT_FILES) { try { if (statSync(join(root, f)).isFile()) paths.push(f); } catch { /* absent */ } }
  paths.sort();
  const files = new Map();
  for (const p of paths) {
    let text; try { text = readFileSync(join(root, p), 'utf8'); } catch { continue; }
    const lines = text.split('\n');
    const symbols = [];
    const imports = [];
    lines.forEach((line, i) => {
      for (const [re, kind] of SYMBOL_RES) { const m = re.exec(line); if (m) { symbols.push({ name: m[1], kind, line: i + 1 }); break; } }
      const im = IMPORT_RE.exec(line);
      if (im) imports.push(im[1]);
    });
    /* style reference edge: classes a component USES (className="a b-c" / `…`). */
    const classesUsed = new Set();
    if (/\.(tsx|jsx)$/.test(p)) for (const m of text.matchAll(/className=(?:"([^"]+)"|\{`([^`]+)`\})/g)) for (const c of String(m[1] ?? m[2]).split(/[\s${}]+/)) if (/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(c)) classesUsed.add(c);
    files.set(p, { path: p, hash: h(text).slice(0, 16), lines, symbols, imports: [], rawImports: imports, classesUsed: [...classesUsed] });
  }
  // resolve relative imports to indexed paths
  const resolveImport = (from, spec) => {
    const base = normalize(join(dirname(from), spec)).split(sep).join('/');
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, `${base}.js`, `${base}/index.ts`, `${base}/index.tsx`]) if (files.has(cand)) return cand;
    return null;
  };
  const importedBy = new Map();
  for (const f of files.values()) {
    f.imports = f.rawImports.map(s => resolveImport(f.path, s)).filter(Boolean);
    delete f.rawImports;
    for (const t of f.imports) importedBy.set(t, [...(importedBy.get(t) ?? []), f.path]);
  }
  const snapshot = h([...files.values()].map(f => `${f.path}:${f.hash}`).join('\n')).slice(0, 12);
  return { root, snapshot, indexedAt: now, files, importedBy };
}

function tokens(query) {
  const quoted = [...String(query).matchAll(/"([^"]{2,80})"|`([^`]{2,80})`/g)].map(m => (m[1] ?? m[2]).toLowerCase());
  const words = String(query).replace(/["`]/g, ' ').split(/[^A-Za-z0-9_$.\-/]+/).filter(Boolean);
  const idents = new Set();
  for (const w of words) {
    const lw = w.toLowerCase();
    if (lw.length < 3 || STOP.has(lw)) continue;
    idents.add(lw);
    // split camelCase / kebab / snake into parts too
    for (const part of w.split(/(?=[A-Z])|[-_./]/)) { const p = part.toLowerCase(); if (p.length >= 3 && !STOP.has(p)) idents.add(p); }
  }
  // common owner vocabulary → code vocabulary (small, explicit)
  const joined = [...idents].join(' ');
  if (/\bnew\b|\bmodels?\b/.test(String(query).toLowerCase()) && /popover|card|indicator/.test(joined)) idents.add('newmodels');
  return { phrases: quoted, idents: [...idents] };
}

/**
 * Layered retrieval. Returns the MINIMUM sufficient evidence: top `k` files,
 * each with small merged line windows, under a hard line budget.
 */
export function searchRepo(index, query, { k = 6, lineBudget = 320, window = 6, scope = '' } = {}) {
  listRepo(index,scope);
  const inScope=f=>!scope||f.path===scope||f.path.startsWith(String(scope).replace(/\/$/,'')+'/');
  const { phrases, idents } = tokens(query);
  const scored = [];
  for (const f of index.files.values()) {
    if(!inScope(f))continue;
    const pathL = f.path.toLowerCase();
    let score = 0; const reasons = new Set(); const hitLines = new Set(); const priority = new Set();
    for (const s of f.symbols) {
      const n = s.name.toLowerCase().replace(/^\./, '');
      for (const t of idents) {
        if (n === t) { score += 10; reasons.add(`symbol ${s.name}`); priority.add(s.line); }
        else if (t.length >= 5 && n.includes(t)) { score += 2; reasons.add(`symbol ${s.name}`); hitLines.add(s.line); }
      }
    }
    for (const t of idents) if (pathL.includes(t)) { score += 4; reasons.add('path'); }
    const lower = f.lines.map(l => l.toLowerCase());
    for (const p of phrases) lower.forEach((l, i) => { if (l.includes(p)) { score += 6; reasons.add(`literal "${p}"`); priority.add(i + 1); } });
    let lex = 0;
    for (const t of idents) {
      let c = 0;
      lower.forEach((l, i) => { if (c < 12 && l.includes(t)) { c++; if (c <= 4) hitLines.add(i + 1); } });
      if (c) { lex += Math.min(c, 6) * (t.length >= 6 ? 1.5 : 1); reasons.add('lexical'); }
    }
    score += lex;
    if (score > 0) scored.push({ f, score, reasons, hitLines, priority });
  }
  /* path authority: for implementation questions, code outranks history docs. */
  for (const s of scored) s.score *= /^docs\/archive\//.test(s.f.path) ? 0.15 : /^docs\//.test(s.f.path) ? 0.4 : /^(tests|scripts)\//.test(s.f.path) ? 0.7 : 1;
  scored.sort((a, b) => b.score - a.score || a.f.path.localeCompare(b.f.path));
  /* reissue C2 — reference/usage edge: files that CALL/USE the exact symbols the top
     hits define (whole-identifier match), with their usage lines as anchors. */
  const topSyms = new Set(scored.slice(0, 2).flatMap(x => [...x.priority].map(l => x.f.symbols.find(sy => sy.line === l)?.name).filter(n => n && /^[A-Za-z_$][\w$]{3,}$/.test(n))));
  if (topSyms.size) for (const f of index.files.values()) {
    if(!inScope(f))continue;
    if (scored.slice(0, 2).some(x => x.f === f)) continue;
    const re = new RegExp(`\\b(${[...topSyms].map(n => n.replace(/[$]/g, '\\$')).join('|')})\\b`);
    const uses = []; f.lines.forEach((l, i) => { if (uses.length < 4 && re.test(l)) uses.push(i + 1); });
    if (!uses.length) continue;
    const ex = scored.find(x => x.f === f) ?? (() => { const o = { f, score: 0, reasons: new Set(), hitLines: new Set(), priority: new Set() }; scored.push(o); return o; })();
    ex.score += 2 + uses.length; ex.reasons.add('references top symbol'); for (const u of uses) ex.hitLines.add(u);
  }
  /* style reference edge: CSS rules defining classes the top components USE. */
  /* v6.8.7.2: only product components use styles (a test's selectors don't), and the top component's own classes weigh
     most, so a page-wide shell's generic classes don't outvote the stylesheet that lays out the component asked about. */
  const components = scored.slice(0, 4).filter(x => !/^tests\//.test(x.f.path) && (x.f.classesUsed ?? []).length).slice(0, 2);
  const usedByFirst = new Set(components[0]?.f.classesUsed ?? []);
  const usedByTop = new Set(components.flatMap(x => x.f.classesUsed ?? []));
  if (usedByTop.size) for (const f of index.files.values()) {
    if(!inScope(f))continue;
    if (!f.path.endsWith('.css')) continue;
    const defs = f.symbols.filter(x => x.kind === 'css-class' && usedByTop.has(x.name.slice(1)));
    if (!defs.length) continue;
    const first = defs.filter(x => usedByFirst.has(x.name.slice(1))).length;
    const ex = scored.find(x => x.f === f) ?? (() => { const o = { f, score: 0, reasons: new Set(), hitLines: new Set(), priority: new Set() }; scored.push(o); return o; })();
    ex.score += 3 + Math.min(first, 6) + Math.min(defs.length - first, 6) * 0.25; ex.reasons.add('styles used by top component'); ex.styleFirst = first;
    for (const d of defs.slice(0, 4)) ex.priority.add(d.line);
  }
  scored.sort((a, b) => b.score - a.score || a.f.path.localeCompare(b.f.path));
  // import neighbourhood: a file adjacent to the top hits gets a small boost
  const top = new Set(scored.slice(0, 3).map(s => s.f.path));
  for (const s of scored) {
    const near = s.f.imports.some(p => top.has(p)) || (index.importedBy.get(s.f.path) ?? []).some(p => top.has(p));
    if (near && !top.has(s.f.path)) { s.score += 2; s.reasons.add('import neighbourhood'); }
  }
  scored.sort((a, b) => b.score - a.score || a.f.path.localeCompare(b.f.path));
  /* v6.8.7.2: the style edge keeps one place among the k files, so lexical hits never crowd out the stylesheet. */
  let styled = -1;
  scored.forEach((x, i) => { if ((x.styleFirst ?? 0) > 0 && (styled < 0 || x.styleFirst > scored[styled].styleFirst)) styled = i; });
  if (styled >= k) scored.splice(k - 1, 0, ...scored.splice(styled, 1));
  const hits = []; let used = 0;
  for (const s of scored.slice(0, k)) {
    const wins = [];
    /* exact symbol / literal / style-definition lines anchor the windows first. */
    const anchors = [...s.priority].sort((a, b) => a - b).slice(0, 4);
    const extra = [...s.hitLines].filter(l => !s.priority.has(l)).sort((a, b) => a - b).slice(0, Math.max(0, 6 - anchors.length));
    for (const ln of [...anchors, ...extra].sort((a, b) => a - b)) {
      const start = Math.max(1, ln - window), end = Math.min(s.f.lines.length, ln + window);
      const last = wins[wins.length - 1];
      if (last && start <= last.end + 1) last.end = Math.max(last.end, end); else wins.push({ start, end });
    }
    if (!wins.length) wins.push({ start: 1, end: Math.min(s.f.lines.length, window * 2) });
    for (const w of wins) {
      const room = lineBudget - used; if (room <= 0) break;
      const end = Math.min(w.end, w.start + room - 1);
      const sym = [...s.f.symbols].reverse().find(x => x.line <= w.start + window);
      hits.push({ path: s.f.path, hash: s.f.hash, startLine: w.start, endLine: end, symbol: sym?.name, reason: [...s.reasons].slice(0, 3).join(', '), text: s.f.lines.slice(w.start - 1, end).join('\n') });
      used += end - w.start + 1;
    }
    if (used >= lineBudget) break;
  }
  return { snapshot: index.snapshot, indexedAt: index.indexedAt, query: String(query).slice(0, 300), files: new Set(hits.map(x => x.path)).size, lines: used, hits, readOnly: true };
}

/** Directory navigation uses the same indexed read-only root. */
export function listRepo(index,path='') {
  const clean=String(path);if(clean.startsWith('/')||clean.includes('..')||clean.includes('\\'))throw new Error('Indexed relative paths only');
  return {snapshot:index.snapshot,paths:[...index.files.keys()].filter(p=>!clean||p===clean||p.startsWith(clean.replace(/\/$/,'')+'/')).sort().slice(0,300),readOnly:true};
}

/** Bounded follow-up read of an INDEXED file (never outside the tree, never a write). */
export function readRepo(index, path, start = 1, end = 120, maxLines = 200) {
  const clean = String(path ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!clean || clean.includes('..') || clean.startsWith('/')) return { error: 'path-outside-index' };
  const f = index.files.get(clean);
  if (!f) return { error: 'path-outside-index' };
  const s = Math.max(1, Math.floor(start)), e = Math.min(f.lines.length, Math.max(s, Math.floor(end)), s + maxLines - 1);
  return { snapshot: index.snapshot, path: clean, hash: f.hash, startLine: s, endLine: e, text: f.lines.slice(s - 1, e).join('\n'), readOnly: true };
}

/** What the launcher exposes. There is deliberately no write, patch, run or package operation. */
export const REPO_INTEL_OPERATIONS = Object.freeze(['status', 'search', 'list', 'read']);

/* CLI (the launcher's process boundary, also used by the $0 regression):
     node scripts/repo-intel.mjs --batch '<json [{op, ...args}]>' [--root <dir>]
   Builds ONE index and prints a JSON array of results. Read-only. */
if ((process.argv[1] ?? '').endsWith('repo-intel.mjs')) {
  const i = process.argv.indexOf('--batch');
  const r = process.argv.indexOf('--root');
  const root = r > 0 ? process.argv[r + 1] : process.cwd();
  const ops = i > 0 ? JSON.parse(process.argv[i + 1]) : [{ op: 'status' }];
  const idx = buildRepoIndex(root);
  const out = ops.map(o => o.op === 'search' ? searchRepo(idx, o.query, o.opts)
    : o.op === 'list' ? listRepo(idx, o.path) : o.op === 'read' ? readRepo(idx, o.path, o.start, o.end)
      : { snapshot: idx.snapshot, indexedAt: idx.indexedAt, files: idx.files.size, paths: o.withPaths ? [...idx.files.keys()] : undefined, readOnly: true, operations: REPO_INTEL_OPERATIONS });
  process.stdout.write(JSON.stringify(out));
}
