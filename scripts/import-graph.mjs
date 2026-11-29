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
  return graphFromTexts(files, new Map(files.map(f => [f, readFileSync(join(root, f), 'utf8')])));
}
/** v6.8.8.3 G5: the same graph from texts already read (e.g. from git, at another commit). `files` is every file that
 *  exists there (for resolving specifiers); `texts` holds the files whose imports are wanted. Root-relative paths only. */
export function graphFromTexts(files, texts) {
  const set = new Set(files), edges = new Map(), text = new Map();
  const resolveSpec = (from, spec) => {
    if (!spec.startsWith('.')) return null;
    const base = posix.normalize(posix.join(posix.dirname(from), spec));
    for (const e of EXT) if (set.has(base + e)) return base + e;
    return null;
  };
  for (const [f, src] of texts) {
    text.set(f, src);
    edges.set(f, [...new Set([...src.matchAll(SPEC)].map(m => resolveSpec(f, m[1])).filter(Boolean))]);
  }
  return { edges, text, files: set };
}

/** Files a test uses directly: its own imports, plus everything reached through tests/support helpers. */
export function directInputs(graph, test) {
  const out = new Set(), seen = new Set([test]), queue = [...(graph.edges.get(test) ?? [])];
  while (queue.length) {
    const f = queue.shift(); if (seen.has(f)) continue; seen.add(f); out.add(f);
    if (f.startsWith('tests/support/')) queue.push(...(graph.edges.get(f) ?? []));
  }
  return out;
}

export function transitiveInputs(graph, test, memo = new Map()) {
  if (memo.has(test)) return memo.get(test);
  const out = new Set(), stack = [...(graph.edges.get(test) ?? [])];
  while (stack.length) { const f = stack.pop(); if (out.has(f)) continue; out.add(f); stack.push(...(graph.edges.get(f) ?? [])); }
  memo.set(test, out);
  return out;
}

