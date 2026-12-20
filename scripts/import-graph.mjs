// ── scripts/import-graph.mjs (v6.8.7.5 Gate 6b) — the quick lane's import graph, on its own ──
// Moved verbatim out of scripts/quick-lane.mjs (which re-exports it) so the code map (scripts/heal/codeMap.mjs) and the
// remote lane use the SAME graph without loading the quick lane's runner (and esbuild) into the launcher or a test bundle.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';

export const CODE = /\.(ts|tsx|mts|mjs|js|cjs|jsx|css)$/;
export const SCAN_ROOTS = ['src', 'scripts', 'tests', 'server'];

// ── import graph (no bundler: static specifiers only; non-literal imports are the runner's job) ──────────────────
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*|@import\s+(?:url\()?)['"]([^'"\n]+)['"]/g;
const EXT = ['', '.ts', '.tsx', '.mts', '.mjs', '.js', '.cjs', '.jsx', '/index.ts', '/index.tsx', '/index.mjs', '/index.js'];
export const stripComments = s => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');

export function listFiles(root, dirs = SCAN_ROOTS) {
  const out = [];
  const walk = d => { if (!existsSync(join(root, d))) return; for (const n of readdirSync(join(root, d))) { if (n === 'node_modules' || n.startsWith('.')) continue; const r = `${d}/${n}`; const st = statSync(join(root, r)); if (st.isDirectory()) walk(r); else if (CODE.test(n)) out.push(r); } };
  for (const d of dirs) walk(d);
  return out.sort();
}

export function buildGraph(root, files = listFiles(root)) {
  const set = new Set(files);
  return graphFromTexts(files, new Map(files.map(f => [f, readFileSync(join(root, f), 'utf8')])), { exists: p => set.has(p) || (PROCESS_FILE.test(p) && existsSync(join(root, p))) });
}

/* ── v6.8.9 session 1 Gate 0 (0.2): a file a script starts as a process is an input of that script ─────────────────────
   Cause (12-14, run 49315145205): scripts/tai-native/supervisor.mjs starts fixture-broker.mjs with spawn() from a computed
   path (join(nativeDirFor(selfRoot), 'fixture-broker.mjs')). The graph saw imports only, so a change to the stand-in Senses
   (fixture-broker.mjs imports fixture-senses.mjs) never selected tests/live-session/tai-native-broker.ts, which imports the
   supervisor, and that file failed v6.8.8.8's grid. A source that starts a process (spawn, spawnSync, fork, execFile,
   execFileSync) names the program it starts as text: each script path it names that is a file of the repository (beside it,
   relative to it, from the root, or joined from literal parts) is a process it starts (`spawns`). What a test imports runs
   in the test's process; what that starts runs beside it, with the whole of its own inputs, so a started file and everything
   it reaches are inputs of the test (`processInputs`). More tests, never fewer. */
export const PROCESS_FILE = /\.(mjs|js|cjs|ts|mts|py|sh)$/;
const STARTS_PROCESS = /\b(?:spawn\w*|\w*Spawn|fork|execFile\w*|exec|execSync)\s*\(/g;
const SCRIPT_NAME = /(?<![A-Za-z0-9._@\-/])((?:\.{1,2}\/)?[A-Za-z0-9_@\-][A-Za-z0-9._@\-/]*\.(?:mjs|js|cjs|ts|mts|py|sh))(?![A-Za-z0-9_])/g;
const JOINED = /\b(?:join|resolve)\(([^()]*)\)/g;
const ROOT_PART = /^(?:src|scripts|tests|server)$/;
/** The text of a call's arguments, from the "(" at `open` to its matching ")" (strings skipped). */
function callArgs(code, open) {
  let depth = 0, quote = null;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return code.slice(open + 1, i);
  }
  return code.slice(open + 1);
}
/** The end of a block that opens at the first "{" at or after `from` (its matching "}"), or -1. */
function blockEnd(code, from) {
  const open = code.indexOf('{', from);
  if (open < 0) return -1;
  let depth = 0, quote = null;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}
const FUNCTION_HEAD = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(|\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^()]*\)|[A-Za-z_$][\w$]*)\s*=>/g;
/** The repository files a source starts as a process: the script paths named in the arguments of each process call
 *  (spawn and spawnSync or an injected spawnImpl, fork, execFile, execFileSync, exec, execSync), directly, joined from
 *  literal parts (a leading constant that is itself a joined folder of the repository counts as its parts), or through a
 *  constant of the same file that an argument names (its nearest definition before the call, destructured or not; two
 *  levels). A local function whose body makes a process call is read at its own call sites too (run(file) → spawn(file)).
 *  `exists(path)` says whether a root-relative path is a file of the repository. Pure. */
export function spawnTargets(from, src, exists) {
  const code = stripComments(String(src ?? ''));
  const dir = posix.dirname(from), out = new Set();
  const take = cand => { const p = posix.normalize(cand); if (p !== from && !p.startsWith('..') && PROCESS_FILE.test(p) && exists(p)) { out.add(p); return true; } return false; };
  const named = name => (ROOT_PART.test(name.split('/')[0]) && take(name)) || take(posix.join(dir, name));
  const esc = id => id.replace(/\$/g, '\\$');
  /** The text a name is bound to: its last definition before `at` (or its first anywhere), plain or destructured. */
  const bound = (id, at) => {
    const re = new RegExp(`\\b(?:const|let|var)\\s+(?:${esc(id)}|[\\[{][^=;]*?(?<![\\w$])${esc(id)}(?![\\w$])[^=;]*?[\\]}])\\s*=\\s*([^;\\n]+)`, 'g');
    let best = null, first = null;
    for (const m of code.matchAll(re)) { first ??= m; if (m.index < at) best = m; }
    return (best ?? first)?.[1] ?? '';
  };
  const literal = t => /^\s*(['"`])([A-Za-z0-9._@\-]+(?:\/[A-Za-z0-9._@\-]+)*)\1\s*$/.exec(t)?.[2] ?? null;
  /** A constant that is a folder of the repository joined from literal parts after a root (join(selfRoot, 'scripts', 'x')). */
  const folderOf = (id, at) => {
    for (const m of bound(id, at).matchAll(JOINED)) {
      const parts = m[1].split(',').map(literal).filter(Boolean);
      if (parts.length && ROOT_PART.test(parts[0].split('/')[0])) return parts.join('/');
    }
    return null;
  };
  const scan = (text, at, depth) => {
    for (const m of text.matchAll(SCRIPT_NAME)) named(m[1]);
    for (const m of text.matchAll(JOINED)) {
      const args = m[1].split(',');
      const parts = [];
      for (const [i, arg] of args.entries()) {
        const lit = literal(arg);
        if (lit !== null) { parts.push(lit); continue; }
        const id = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(arg)?.[1];
        const folder = i === 0 && id ? folderOf(id, at) : null;
        if (folder) parts.push(folder);
      }
      if (parts.length < 2 || !PROCESS_FILE.test(parts[parts.length - 1])) continue;
      for (let i = 0; i < parts.length - 1; i++) if (named(parts.slice(i).join('/'))) break;
    }
    if (depth < 2) for (const id of new Set(text.replace(/(['"`])(?:\\.|(?!\1)[^\\])*\1/g, ' ').match(/(?<![.\w$])[A-Za-z_$][\w$]*/g) ?? [])) { const init = bound(id, at); if (init) scan(init, at, depth + 1); }
  };
  const calls = [...code.matchAll(STARTS_PROCESS)].map(m => m.index + m[0].length - 1);
  for (const open of calls) scan(callArgs(code, open), open, 0);
  // A local function that makes a process call: the arguments at each of its call sites name what it starts.
  const wrappers = new Set();
  for (const m of code.matchAll(FUNCTION_HEAD)) {
    const name = m[1] ?? m[2], end = blockEnd(code, m.index + m[0].length - 1);
    const stop = end < 0 || code.slice(m.index + m[0].length, code.indexOf('{', m.index + m[0].length)).includes('\n') ? code.indexOf('\n', m.index + m[0].length) : end;
    if (calls.some(c => c > m.index && c < (stop < 0 ? code.length : stop))) wrappers.add(name);
  }
  for (const name of wrappers) for (const m of code.matchAll(new RegExp(`(?<![\\w$.])${esc(name)}\\s*\\(`, 'g'))) {
    const before = code.slice(Math.max(0, m.index - 12), m.index);
    if (/function\s+$/.test(before)) continue;   // its own definition
    scan(callArgs(code, m.index + m[0].length - 1), m.index, 0);
  }
  return [...out].sort();
}
/** v6.8.8.3 G5: the same graph from texts already read (e.g. from git, at another commit). `files` is every file that
 *  exists there (for resolving specifiers); `texts` holds the files whose imports are wanted. Root-relative paths only. */
export function graphFromTexts(files, texts, { exists } = {}) {
  const set = new Set(files), edges = new Map(), text = new Map(), spawns = new Map();
  const isFile = exists ?? (p => set.has(p));
  const resolveSpec = (from, spec) => {
    if (!spec.startsWith('.')) return null;
    const base = posix.normalize(posix.join(posix.dirname(from), spec));
    for (const e of EXT) if (set.has(base + e)) return base + e;
    return null;
  };
  for (const [f, src] of texts) {
    text.set(f, src);
    edges.set(f, [...new Set([...src.matchAll(SPEC)].map(m => resolveSpec(f, m[1])).filter(Boolean))]);
    const started = spawnTargets(f, src, isFile);
    if (started.length) spawns.set(f, started);
  }
  return { edges, text, files: set, spawns };
}

const startedBy = (graph, f) => graph.spawns?.get(f) ?? [];
/** Files a test uses directly: its own imports, plus everything reached through tests/support helpers. */
export function directInputs(graph, test) {
  const out = new Set(), seen = new Set([test]), queue = [...(graph.edges.get(test) ?? [])];
  while (queue.length) {
    const f = queue.shift(); if (seen.has(f)) continue; seen.add(f); out.add(f);
    if (f.startsWith('tests/support/')) queue.push(...(graph.edges.get(f) ?? []));
  }
  return out;
}

/** Gate 0 (0.2): the files of every process that the test, or a file it uses directly, starts, with all of that process's
 *  own inputs. A change to one of them selects the test. It is not counted as the file's direct coverage, so a file
 *  reached only this way still runs its transitive set (E2): more tests, never fewer. */
export function processInputs(graph, test, direct = directInputs(graph, test)) {
  const out = new Set(), stack = [test, ...direct].flatMap(f => startedBy(graph, f));
  while (stack.length) {
    const f = stack.pop(); if (out.has(f) || f === test) continue; out.add(f);
    stack.push(...(graph.edges.get(f) ?? []), ...startedBy(graph, f));
  }
  return out;
}

/** Everything a test reaches: imports, and the processes any reached file starts (Gate 0, 0.2). */
export function transitiveInputs(graph, test, memo = new Map()) {
  if (memo.has(test)) return memo.get(test);
  const out = new Set(), stack = [...(graph.edges.get(test) ?? []), ...startedBy(graph, test)];
  while (stack.length) { const f = stack.pop(); if (out.has(f)) continue; out.add(f); stack.push(...(graph.edges.get(f) ?? []), ...startedBy(graph, f)); }
  memo.set(test, out);
  return out;
}

