// ── scripts/heal/manifest.mjs (v6.6.3 §21/§26) — base manifest + real diff ──
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { walkFiles, sha256, isTextPath, readText, MAX_TEXT_BYTES } from './common.mjs';

/**
 * v6.6.6.5 Gate K — THE ONE CANONICAL FILE ORDER: plain UTF-16 code-unit
 * comparison of the relative path (no locale, no filesystem order). Every
 * fingerprint in LocAI (package identity, ZIP identity, Test Bench input
 * identity, contained-workspace baseline) hashes entries in this order.
 *
 * Before v6.6.6.5 the manifest kept WALK order, which sorts per directory: a
 * folder `a` came before a sibling `a-b`, while a full-path sort puts
 * `a-b/…` before `a/…` ('-' < '/'). Tree and ZIP identities therefore disagreed
 * for such names and the packager refused a correct tree.
 */
export function canonicalPathCompare(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** { path → { hash, size } } for every non-excluded file, keys in canonical order. */
export function buildManifest(root) {
  const walked = [...walkFiles(root)].sort((a, b) => canonicalPathCompare(a.rel, b.rel));
  const files = {};
  for (const f of walked) files[f.rel] = { hash: sha256(readFileSync(f.abs)), size: f.size };
  return { createdAt: Date.now(), count: Object.keys(files).length, files };
}

/** The canonical fingerprint of a manifest's (path, hash) entries — order-independent by construction. */
export function manifestFingerprintEntries(files, keep = () => true) {
  return Object.entries(files).filter(([rel]) => keep(rel)).map(([f, v]) => [f, v.hash]).sort((a, b) => canonicalPathCompare(a[0], b[0]));
}

/**
 * Myers O(ND) line diff → unified hunks with 3 lines of context.
 * Returns '' when identical.
 */
export function unifiedDiff(path, before, after, context = 3) {
  if (before === after) return '';
  const a = before === null ? [] : before.split('\n');
  const b = after === null ? [] : after.split('\n');
  const ops = myers(a, b); // [{ t: ' '|'-'|'+', line }]
  const hunks = [];
  let i = 0;
  let ai = 0, bi = 0;
  const pos = ops.map(op => { const p = { ...op, ai, bi }; if (op.t !== '+') ai++; if (op.t !== '-') bi++; return p; });
  while (i < pos.length) {
    while (i < pos.length && pos[i].t === ' ') i++;
    if (i >= pos.length) break;
    let start = Math.max(0, i - context);
    let end = i;
    let lastChange = i;
    while (end < pos.length) {
      if (pos[end].t !== ' ') lastChange = end;
      else if (end - lastChange > context * 2) break;
      end++;
    }
    end = Math.min(pos.length, lastChange + context + 1);
    const slice = pos.slice(start, end);
    const aStart = slice[0].ai, bStart = slice[0].bi;
    const aLen = slice.filter(x => x.t !== '+').length, bLen = slice.filter(x => x.t !== '-').length;
    hunks.push(`@@ -${aLen ? aStart + 1 : aStart},${aLen} +${bLen ? bStart + 1 : bStart},${bLen} @@\n${slice.map(x => `${x.t}${x.line}`).join('\n')}`);
    i = end;
  }
  return `--- ${before === null ? '/dev/null' : `a/${path}`}\n+++ ${after === null ? '/dev/null' : `b/${path}`}\n${hunks.join('\n')}\n`;
}

function myers(a, b) {
  const n = a.length, m = b.length, max = n + m;
  if (max > 40_000) {
    // Pathologically large: replace wholesale rather than burn minutes.
    return [...a.map(line => ({ t: '-', line })), ...b.map(line => ({ t: '+', line }))];
  }
  const v = new Map([[1, 0]]);
  const trace = [];
  for (let d = 0; d <= max; d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1))) ? (v.get(k + 1) ?? 0) : (v.get(k - 1) ?? 0) + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) { x++; y++; }
      v.set(k, x);
      if (x >= n && y >= m) return backtrack(trace, a, b, d);
    }
  }
  return [];
}
function backtrack(trace, a, b, dEnd) {
  const out = [];
  let x = a.length, y = b.length;
  for (let d = dEnd; d > 0; d--) {
    const v = trace[d];
    const k = x - y;
    const prevK = (k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1))) ? k + 1 : k - 1;
    const prevX = v.get(prevK) ?? 0;
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) { out.push({ t: ' ', line: a[x - 1] }); x--; y--; }
    if (x === prevX) out.push({ t: '+', line: b[y - 1] }); else out.push({ t: '-', line: a[x - 1] });
    x = prevX; y = prevY;
  }
  while (x > 0 && y > 0) { out.push({ t: ' ', line: a[x - 1] }); x--; y--; }
  return out.reverse();
}

/**
 * Code-change diff between the BASE copy and the working copy.
 * `baseDir` holds the frozen base bytes; `repoDir` the working copy.
 */
export function diffWorkspace(baseManifest, baseDir, repoDir) {
  const current = buildManifest(repoDir).files;
  const base = baseManifest.files;
  const changes = [];
  const all = [...new Set([...Object.keys(base), ...Object.keys(current)])].sort();
  for (const path of all) {
    const b = base[path], c = current[path];
    if (b && c && b.hash === c.hash) continue;
    const kind = !b ? 'added' : !c ? 'deleted' : 'edited';
    const text = isTextPath(path);
    const before = b && text && b.size <= MAX_TEXT_BYTES ? safeRead(join(baseDir, path)) : null;
    const after = c && text && c.size <= MAX_TEXT_BYTES ? safeRead(join(repoDir, path)) : null;
    const diff = text && (before !== null || after !== null) ? unifiedDiff(path, kind === 'added' ? null : before, kind === 'deleted' ? null : after) : '';
    const adds = diff ? diff.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).length : 0;
    const dels = diff ? diff.split('\n').filter(l => l.startsWith('-') && !l.startsWith('---')).length : 0;
    changes.push({ path, kind, beforeHash: b?.hash ?? null, afterHash: c?.hash ?? null, beforeSize: b?.size ?? null, afterSize: c?.size ?? null, binary: !text, adds, dels, diff });
  }
  return {
    changes,
    totals: {
      files: changes.length,
      added: changes.filter(c => c.kind === 'added').length,
      edited: changes.filter(c => c.kind === 'edited').length,
      deleted: changes.filter(c => c.kind === 'deleted').length,
      adds: changes.reduce((n, c) => n + c.adds, 0),
      dels: changes.reduce((n, c) => n + c.dels, 0),
    },
  };
}
function safeRead(abs) { try { return readText(abs); } catch { return null; } }

/* ── v6.6.6.9 reissue L1 — ONE candidate-source authority ─────────────────────
   Used by BOTH the Test Bench (bench/lanes.identifyInput) and the release
   packager (release-package.candidateIdentity), so a qualified run's candidate
   fingerprint is exactly what packaging recomputes. Before this, the packager
   applied extra hygiene exclusions the Bench did not, so a Bench-promoted run
   could never MATCH its own package. */
const CANDIDATE_HYGIENE = [/^\.git(\/|$)/, /^node_modules(\/|$)/, /^\.locai(\/|$)/, /^\.cache(\/|$)/, /(^|\/)\.DS_Store$/, /^coverage(\/|$)/, /\.tsbuildinfo$/];
export function isQualificationOutputPath(rel) {
  return rel === 'src/data/qualificationSummary.ts' || rel.startsWith('docs/qualification/');
}
export function isCandidateSource(rel) {
  return !isQualificationOutputPath(rel) && !CANDIDATE_HYGIENE.some(re => re.test(rel));
}
