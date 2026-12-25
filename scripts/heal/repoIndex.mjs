// ── scripts/heal/repoIndex.mjs (v6.6.3 §14/§15/§25) — Prepared Repository ────
// Local, deterministic, provider-neutral. Lexical + symbol retrieval over
// line-range chunks, refreshed by file fingerprint. The index NAVIGATES; the
// file on disk is truth: every hit is re-read and re-fingerprinted.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { walkFiles, sha256, isTextPath, readText, MAX_TEXT_BYTES } from './common.mjs';

export const INDEX_VERSION = 1;
const CHUNK_LINES = 60;
const STOP = new Set('the and for with this that from into return const let var function export import default class interface type public private true false null undefined await async else case break new void'.split(' '));

const LANG = [[/\.(ts|tsx)$/, 'typescript'], [/\.(js|jsx|mjs|cjs)$/, 'javascript'], [/\.(css|scss|sass|less)$/, 'css'], [/\.html?$/, 'html'], [/\.json$/, 'json'], [/\.mdx?$/, 'markdown'], [/\.py$/, 'python'], [/\.go$/, 'go'], [/\.rs$/, 'rust']];
const langOf = (rel) => LANG.find(([re]) => re.test(rel))?.[1] ?? 'text';

function terms(text) {
  const out = new Set();
  for (const m of text.matchAll(/[A-Za-z_$][A-Za-z0-9_$]{2,}/g)) {
    const w = m[0];
    const lower = w.toLowerCase();
    if (!STOP.has(lower)) out.add(lower);
    // camelCase / snake_case parts
    for (const part of w.split(/(?=[A-Z])|_/)) if (part.length > 2 && !STOP.has(part.toLowerCase())) out.add(part.toLowerCase());
    if (out.size > 400) break;
  }
  return [...out];
}

export function jsFacts(text) {
  const imports = [...text.matchAll(/(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]/g)].map(m => m[1]);
  const exports = [...text.matchAll(/export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/g)].map(m => m[1]);
  const symbols = [];
  const lines = text.split('\n');
  lines.forEach((ln, i) => {
    const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(function\*?|class|interface|type|enum|const|let)\s+([A-Za-z_$][\w$]*)/.exec(ln);
    if (m && (m[1] !== 'const' && m[1] !== 'let' || /=\s*(?:async\s*)?(?:\(|function|[A-Za-z_$][\w$]*\s*=>)/.test(ln))) symbols.push({ name: m[2], kind: m[1].replace('*', ''), line: i + 1 });
  });
  return { imports: [...new Set(imports)].slice(0, 200), exports: [...new Set(exports)].slice(0, 200), symbols: symbols.slice(0, 400) };
}

function indexFile(root, f, hash) {
  const text = readText(join(root, f.rel));
  if (text === null) return null;
  const lines = text.split('\n');
  const chunks = [];
  for (let s = 0; s < lines.length; s += CHUNK_LINES) {
    const e = Math.min(lines.length, s + CHUNK_LINES);
    chunks.push({ from: s + 1, to: e, terms: terms(lines.slice(s, e).join('\n')) });
  }
  const facts = /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f.rel) ? jsFacts(text) : { imports: [], exports: [], symbols: [] };
  return { path: f.rel, size: f.size, mtimeMs: f.mtimeMs, hash, lang: langOf(f.rel), lines: lines.length, chunks, ...facts };
}

/**
 * Build or incrementally refresh an index. `previous` entries whose content
 * hash is unchanged are REUSED (not re-parsed). Returns { index, stats }.
 * `readable(rel)` is the bridge's own read allowlist — the index can never
 * see more than repo_read could.
 */
export function refreshIndex(root, { previous = null, readable = () => true, id = 'repo' } = {}) {
  const prior = new Map((previous?.version === INDEX_VERSION ? previous.files : []).map(x => [x.path, x]));
  const files = [];
  const stats = { reused: 0, indexed: 0, removed: 0, skipped: 0 };
  const seen = new Set();
  for (const f of walkFiles(root, { filter: rel => isTextPath(rel) && readable(rel) })) {
    if (f.size > MAX_TEXT_BYTES) { stats.skipped++; continue; }
    seen.add(f.rel);
    const old = prior.get(f.rel);
    // Cheap path: same size + mtime → reuse without hashing.
    if (old && old.size === f.size && old.mtimeMs === f.mtimeMs) { files.push(old); stats.reused++; continue; }
    const hash = sha256(readFileSync(join(root, f.rel)));
    if (old && old.hash === hash) { files.push({ ...old, mtimeMs: f.mtimeMs }); stats.reused++; continue; }
    const entry = indexFile(root, f, hash);
    if (entry) { files.push(entry); stats.indexed++; } else stats.skipped++;
  }
  for (const p of prior.keys()) if (!seen.has(p)) stats.removed++;
  const edges = [];
  for (const f of files) for (const imp of f.imports) if (imp.startsWith('.')) edges.push([f.path, imp]);
  return { index: { version: INDEX_VERSION, id, root, builtAt: Date.now(), files, edges }, stats };
}

export function loadIndex(file) {
  try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; } catch { return null; }
}
export function saveIndex(file, index) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(index));
}

/**
 * Ranked search. Hits carry the CURRENT file fingerprint and the actual lines
 * read from disk; an entry whose bytes changed since indexing is flagged stale.
 */
export function searchIndex(index, query, { limit = 10, root = index?.root } = {}) {
  if (!index) return { hits: [], note: 'No prepared index.' };
  const q = terms(query);
  const raw = query.toLowerCase().trim();
  if (!q.length && !raw) return { hits: [] };
  const scored = [];
  for (const f of index.files) {
    const pathL = f.path.toLowerCase();
    let fileBonus = q.some(t => pathL.includes(t)) ? 3 : 0;
    for (const s of f.symbols) if (q.includes(s.name.toLowerCase())) fileBonus += 4;
    for (const c of f.chunks) {
      const set = new Set(c.terms);
      const overlap = q.filter(t => set.has(t)).length;
      if (!overlap && !fileBonus) continue;
      const symHere = f.symbols.filter(s => s.line >= c.from && s.line <= c.to && q.includes(s.name.toLowerCase())).length;
      scored.push({ f, c, score: overlap * 2 + symHere * 5 + (overlap ? fileBonus : fileBonus / 2) });
    }
  }
  scored.sort((a, b) => b.score - a.score || a.f.path.localeCompare(b.f.path));
  const hits = [];
  for (const { f, c, score } of scored.slice(0, limit)) {
    let excerpt = '', fingerprint = f.hash, stale = false;
    try {
      const buf = readFileSync(join(root, f.path));
      fingerprint = sha256(buf);
      stale = fingerprint !== f.hash;
      const lines = buf.toString('utf8').split('\n');
      const lo = c.from, hi = Math.min(c.to, lines.length);
      // Narrow to the line that matches most of the question (the whole phrase above any words), the first such line. v6.8.8.12
      // Gate Z.0: it was the first line with any one word, which a compact result cannot afford.
      // v6.8.8.13 s5: of two lines that match as well, the one that declares the name: a comment above a function named it first.
      let best = lo, most = 0;
      const declares = new Set(f.symbols.filter(s => s.line >= lo && s.line <= hi && q.includes(s.name.toLowerCase())).map(s => s.line));
      for (let i = lo; i <= hi; i++) {
        const l = (lines[i - 1] ?? '').toLowerCase(), n = (raw && l.includes(raw) ? q.length + 1 : 0) + q.filter(t => l.includes(t)).length + (declares.has(i) ? 0.5 : 0);
        if (n > most) { most = n; best = i; }
      }
      const from = Math.max(lo, best - 4), to = Math.min(hi, best + 12);
      excerpt = lines.slice(from - 1, to).map((l, k) => `${String(from + k).padStart(5)}\t${l}`).join('\n');
      hits.push({ path: f.path, from, to, score, fingerprint, stale, symbols: f.symbols.filter(s => s.line >= c.from && s.line <= c.to).map(s => s.name).slice(0, 8), excerpt });
    } catch {
      hits.push({ path: f.path, from: c.from, to: c.to, score, fingerprint, stale: true, missing: true, symbols: [], excerpt: '' });
    }
  }
  return { hits, total: scored.length };
}

/** Compact tree slice + scripts, for a dossier. */
export function indexSummary(index, pkg) {
  return {
    files: index?.files.length ?? 0,
    tree: (index?.files ?? []).map(f => f.path).slice(0, 400),
    scripts: pkg?.scripts ?? {},
  };
}
