// ── scripts/heal/codeMap.mjs (v6.8.7.5 Gate 6b) — the code map and packs. A script, no model. ──
//
//   node scripts/heal/codeMap.mjs [--root <dir>] --map [--json]          purpose, exports, imports, tests per file
//   node scripts/heal/codeMap.mjs [--root <dir>] --pack [--touch <path>]… one pack (default when no --touch)
//   node scripts/heal/codeMap.mjs [--root <dir>] --prove-default-pack [--touch <path>] [--out <dir>]
//                                     copy the default pack into a clean folder, typecheck it, run its selected tests
//
// The import graph is the quick lane's (`buildGraph`, scripts/import-graph.mjs, re-exported by scripts/quick-lane.mjs);
// this file never builds a second one.
// It only adds the non-code files code imports (JSON, images) as graph nodes so those imports resolve.
//
// A PACK is a task-sized selection of the transferred tree. One format: `entries` (path, bytes, hash, purpose) are
// the files a Hub worker or a remote gate receives; `passagesOf` (src/utils/hubPacks.ts) turns the same entries into
// passages for a small model later. Its `excluded` list is what the remote lane adds to the transfer's excluded
// prefixes, and its `dirs` say where a checkpoint may create a new file.
import { existsSync, readdirSync, readFileSync, statSync, mkdirSync, copyFileSync, rmSync, symlinkSync, mkdtempSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildGraph, listFiles, directInputs, transitiveInputs } from '../import-graph.mjs';   // the quick lane's graph
import { jsFacts } from './repoIndex.mjs';
import { buildManifest } from './manifest.mjs';
import { transferredFor, currentBuildFolder } from './remote-lane.mjs';   // a cycle: neither file uses the other at load time

export const MAP_SCHEMA = 1;
export const PACK_SCHEMA = 1;
/** The cap a pack is measured against: the remote lane's SOURCE_TRANSFER_LIMITS (kept equal by a test; not imported, so
 *  remote-lane.mjs can import this file). LocAI adds TOOL_ENTRIES of its own (verify.mjs, manifest.mjs, common.mjs,
 *  transfer.json) to every transfer, so they count against the cap too. */
export const PACK_CAP = Object.freeze({ maxEntries: 2000, maxTotalBytes: 64 * 1024 * 1024 });
export const TOOL_ENTRIES = 4;
/** Left out of the default pack unless the task touches them (or kept code imports from them). */
export const PACK_LEFT_OUT = Object.freeze(['scripts/probe/', 'scripts/tai-native/']);

const SCAN_ROOTS = ['src', 'scripts', 'tests', 'server'];
const IMPORTABLE = /\.(json|svg|png|jpe?g|gif|webp|wasm|txt|wav|mp3)$/i;
const isTest = rel => (rel.startsWith('tests/') && !rel.startsWith('tests/support/') && !/(^|\/)fixtures?[^/]*\//.test(rel) && /\.(ts|tsx|mjs|js)$/.test(rel) && !rel.endsWith('.d.ts'))
  || /^scripts\/.+\.test\.mjs$/.test(rel);

/** Non-code files code can import, so `import x from './data.json'` resolves in the quick lane's graph. */
function importableFiles(root) {
  const out = [];
  const walk = d => { if (!existsSync(join(root, d))) return; for (const n of readdirSync(join(root, d))) { if (n === 'node_modules' || n.startsWith('.')) continue; const r = `${d}/${n}`; const st = statSync(join(root, r)); if (st.isDirectory()) walk(r); else if (IMPORTABLE.test(n) && st.size <= 2_000_000) out.push(r); } };
  for (const d of SCAN_ROOTS) walk(d);
  return out;
}

/** The first comment line that says what the file is, without comment marks or rules. */
export function purposeLine(text) {
  for (const raw of String(text).split('\n').slice(0, 40)) {
    const line = raw.trim();
    if (!line || line.startsWith('#!') || /^['"]use (strict|client)['"]/.test(line)) continue;
    if (!/^(\/\/|\/\*|\*)/.test(line)) { if (/^(import|export|const|let|var|function|class|type|interface)\b/.test(line)) return null; continue; }
    const words = line.replace(/^(\/\/+|\/\*+|\*+)\s*/, '').replace(/\*\/\s*$/, '').replace(/[─━═—–-]{2,}/g, ' ').replace(/\s+/g, ' ').trim();
    if (/[A-Za-z]{3}/.test(words)) return words.slice(0, 160);
  }
  return null;
}

/**
 * For each source file under src/, scripts/, tests/ and server/: its purpose line, its exports, its imports (resolved,
 * from the quick lane's graph) and the tests that reach it (directly, as the quick lane selects them, and transitively).
 */
export function buildCodeMap(root) {
  const code = listFiles(root);
  const graph = buildGraph(root, [...code, ...importableFiles(root)]);
  const tests = code.filter(isTest);
  const direct = new Map(), reach = new Map(), memo = new Map();
  const add = (m, f, t) => { if (!m.has(f)) m.set(f, new Set()); m.get(f).add(t); };
  for (const t of tests) {
    for (const f of directInputs(graph, t)) add(direct, f, t);
    for (const f of transitiveInputs(graph, t, memo)) add(reach, f, t);
  }
  const files = {};
  for (const f of code) {
    const text = graph.text.get(f) ?? '';
    files[f] = {
      purpose: purposeLine(text),
      exports: /\.(ts|tsx|mts|js|mjs|cjs|jsx)$/.test(f) ? jsFacts(text).exports : [],
      imports: graph.edges.get(f) ?? [],
      test: tests.includes(f),
      directTests: [...(direct.get(f) ?? [])].sort(),
      tests: [...(reach.get(f) ?? [])].sort(),
    };
  }
  return { schema: MAP_SCHEMA, files, graph, tests, memo };
}

/** A JavaScript file's sibling declaration (x.mjs → x.d.mts, x.js → x.d.ts): TypeScript reads it for the import's types. */
const declarationOf = f => /\.(mjs|js|cjs)$/.test(f) ? f.replace(/\.mjs$/, '.d.mts').replace(/\.cjs$/, '.d.cts').replace(/\.js$/, '.d.ts') : null;
/** Everything `seeds` import, transitively (the seeds included), with each JavaScript file's declaration beside it. */
function closure(graph, seeds) {
  const out = new Set(), stack = [...seeds];
  while (stack.length) {
    const f = stack.pop(); if (out.has(f)) continue; out.add(f);
    const d = declarationOf(f); if (d && graph.files.has(d)) stack.push(d);
    stack.push(...(graph.edges.get(f) ?? []));
  }
  return out;
}

/** The smallest list of prefixes that leaves out exactly `universe − kept`: a folder with nothing kept is one prefix. */
export function excludedPrefixes(universe, kept) {
  const tree = { dirs: new Map(), files: [] };
  for (const rel of universe) { const parts = rel.split('/'); let node = tree; for (const p of parts.slice(0, -1)) { if (!node.dirs.has(p)) node.dirs.set(p, { dirs: new Map(), files: [] }); node = node.dirs.get(p); } node.files.push(rel); }
  const anyKept = node => node.files.some(f => kept.has(f)) || [...node.dirs.values()].some(anyKept);
  const out = [];
  const walk = (node, prefix) => {
    for (const f of node.files) if (!kept.has(f)) out.push(f);
    for (const [name, child] of node.dirs) { const p = `${prefix}${name}/`; if (anyKept(child)) walk(child, p); else out.push(p); }
  };
  walk(tree, '');
  return out.sort();
}

/** Folders that hold pack files; `whole` when nothing under them was left out (a checkpoint may add a file there). */
function packDirs(universe, kept) {
  const dirs = new Map();
  for (const rel of universe) {
    const parts = rel.split('/');
    for (let i = 0; i < parts.length; i++) {
      const d = parts.slice(0, i).join('/');
      const row = dirs.get(d) ?? { kept: 0, left: 0 };
      if (kept.has(rel)) row.kept++; else row.left++;
      dirs.set(d, row);
    }
  }
  return [...dirs].filter(([, r]) => r.kept > 0).map(([path, r]) => ({ path, whole: r.left === 0 })).sort((a, b) => a.path.localeCompare(b.path));
}

/** The folder rows Ty sees: top-level files as one row, then each folder two levels deep (src/utils, scripts/probe …). */
export function folderOf(rel) { const parts = rel.split('/'); return parts.length === 1 ? '' : parts.slice(0, Math.min(2, parts.length - 1)).join('/'); }

/**
 * Build a pack over the staged tree at `root`.
 *   transferred  the remote lane's own filter (what may leave the Mac at all); a pack never widens it
 *   touches      files the task changes. Empty → the DEFAULT pack: everything transferred except PACK_LEFT_OUT.
 *                Non-empty → a TASK pack: the touched files, what they import, the tests that import them directly
 *                (the quick lane's rule) and what those tests import, plus top-level files and type declarations.
 *   omit / add   folder rows Ty unticked or ticked (a touched file always stays)
 */
export function buildPack(root, { touches = [], omit = [], add = [], transferred = () => true, map = null, manifest = null, leftOutFolders = PACK_LEFT_OUT } = {}) {
  const m = map ?? buildCodeMap(root);
  const files = (manifest ?? buildManifest(root)).files;
  const universe = Object.keys(files).filter(transferred);
  const inUniverse = new Set(universe);
  const touched = [...new Set(touches.map(String))].filter(t => inUniverse.has(t) || !existsSync(join(root, t)));   // a new file is a touch too
  const kind = touched.length ? 'task' : leftOutFolders.length ? 'default' : 'whole';
  const kept = new Set();
  const topLevel = universe.filter(r => !r.includes('/'));
  const declarations = universe.filter(r => /^src\/.*\.d\.ts$/.test(r));
  let tests = [];
  if (kind === 'task') {
    tests = [...new Set(touched.flatMap(t => m.files[t]?.test ? [t] : (m.files[t]?.directTests ?? [])))].sort();
    for (const f of closure(m.graph, [...touched, ...tests, ...declarations])) kept.add(f);
    for (const f of [...topLevel, ...declarations]) kept.add(f);
  } else {
    const leftOut = rel => leftOutFolders.some(p => rel.startsWith(p));
    const seeds = universe.filter(r => !leftOut(r) && !m.files[r]?.test);
    const need = closure(m.graph, seeds);        // kept code that imports from a left-out folder pulls that file back
    for (const r of universe) if (!leftOut(r) || need.has(r)) kept.add(r);
    // A test that needs a left-out file it cannot have stays out with that folder: it could not run in the pack.
    for (const t of m.tests) if (kept.has(t) && [...transitiveInputs(m.graph, t, m.memo)].some(f => leftOut(f) && !kept.has(f))) kept.delete(t);
  }
  const under = (rel, folder) => folder === '' ? !rel.includes('/') : rel === folder || rel.startsWith(folder.replace(/\/?$/, '/'));
  for (const folder of add) for (const r of universe) if (under(r, folder)) kept.add(r);
  for (const folder of omit) for (const r of universe) if (under(r, folder) && !touched.includes(r)) kept.delete(r);
  for (const t of touched) if (inUniverse.has(t)) kept.add(t);
  for (const r of [...kept]) if (!inUniverse.has(r)) kept.delete(r);

  const entries = [...kept].sort().map(path => ({ path, bytes: files[path].size, hash: files[path].hash, purpose: m.files[path]?.purpose ?? null }));
  const bytes = entries.reduce((s, e) => s + e.bytes, 0);
  const rows = new Map();
  for (const r of universe) {
    const f = folderOf(r), row = rows.get(f) ?? { path: f, entries: 0, bytes: 0, total: 0 };
    row.total++; if (kept.has(r)) { row.entries++; row.bytes += files[r].size; }
    rows.set(f, row);
  }
  const folders = [...rows.values()].map(r => ({ ...r, ticked: r.entries > 0, partial: r.entries > 0 && r.entries < r.total })).sort((a, b) => a.path.localeCompare(b.path));
  const count = entries.length + TOOL_ENTRIES;
  return {
    schema: PACK_SCHEMA, kind, touches: touched, tests: tests.filter(t => kept.has(t)),
    entries, files: entries.length, count, bytes, cap: PACK_CAP,
    overCap: count > PACK_CAP.maxEntries || bytes > PACK_CAP.maxTotalBytes,
    whole: { entries: universe.length + TOOL_ENTRIES, bytes: universe.reduce((s, r) => s + files[r].size, 0) },
    folders, excluded: excludedPrefixes(universe, kept), dirs: packDirs(universe, kept),
  };
}

/** May a checkpoint write `rel`? An existing pack file, or a new file in a folder of the pack (or under a whole one). */
/**
 * v6.8.7.5 Gate 7 corrective 2 — the part of the map a Lead plans from, with no file contents: for the files the brief
 * names (the candidates that exist in the copy), what they import and the tests that import them directly, each as its
 * purpose line, its exports and the tests that reach it; and the tree at the folder level (counts only).
 * `candidates` are path-like strings taken from the brief; only real files are kept. No model, no phrase list.
 */
/* v6.8.7.5 Gate 7 corrective 3 — the lines a Lead is handed with the map, so planning needs no tool. For each file path
   the issue names that is in the copy: its first PLAN_HEAD_LINES lines. For each quoted string in the issue (backticks or
   quotes, 4 to 120 characters, not a path) found in the mapped code files by a plain fixed-string search: PLAN_AROUND
   lines before and after the first PLAN_HITS_PER_STRING hits. Everything together stops at PLAN_EXCERPT_CAP characters. */
export const PLAN_HEAD_LINES = 40, PLAN_AROUND = 12, PLAN_HITS_PER_STRING = 2, PLAN_STRINGS_MAX = 8, PLAN_EXCERPT_CAP = 16_000, PLAN_LINE_MAX = 240, PLAN_PART_MIN = 8;
export function quotedStrings(text) {
  const out = [];
  for (const m of String(text ?? '').matchAll(/`([^`\n]{4,120})`|"([^"\n]{4,120})"|\u201c([^\u201d\n]{4,120})\u201d|(?:^|[\s(])'([^'\n]{4,120})'(?=$|[\s),.:;])/gm)) {
    const s = (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (s.length >= 4 && !out.includes(s)) out.push(s);
  }
  return out;
}
export function planExcerpts(root, text, { map = null, touches = [] } = {}) {
  const m = map ?? buildCodeMap(root);
  /* Product code is searched before tests, so a test that quotes the same message does not take the place of the code that prints it. */
  const names = Object.keys(m.files).sort(), files = [...names.filter(f => !m.files[f].test), ...names.filter(f => m.files[f].test)];
  const lines = new Map();
  const read = f => { if (!lines.has(f)) { let t = ''; try { t = readFileSync(join(root, f), 'utf8'); } catch { /* unreadable: no lines */ } lines.set(f, t.split('\n')); } return lines.get(f); };
  const out = []; let used = 0, cut = false;
  const push = (path, from, to, why) => {
    if (cut) return false;
    const src = read(path), a = Math.max(1, from), b = Math.min(src.length, to);
    if (out.some(e => e.path === path && a <= e.to && b >= e.from)) return true;   // already shown
    const body = src.slice(a - 1, b).map(l => (l.length > PLAN_LINE_MAX ? `${l.slice(0, PLAN_LINE_MAX)} …` : l)).join('\n');
    if (used + body.length > PLAN_EXCERPT_CAP) { cut = true; return false; }
    used += body.length; out.push({ path, from: a, to: b, of: src.length, why, text: body }); return true;
  };
  for (const t of touches) if (m.files[t]) push(t, 1, PLAN_HEAD_LINES, 'named in the issue');
  const strings = quotedStrings(text).filter(s => !m.files[s.replace(/^\.?\//, '')]).slice(0, PLAN_STRINGS_MAX);
  const found = [], missing = [];
  for (const s of strings) {
    let hits = 0;
    for (const f of files) {
      if (hits >= PLAN_HITS_PER_STRING || cut) break;
      const src = read(f);
      for (let i = 0; i < src.length && hits < PLAN_HITS_PER_STRING; i++) if (src[i].includes(s)) { hits += 1; push(f, i + 1 - PLAN_AROUND, i + 1 + PLAN_AROUND, `contains ${JSON.stringify(s)}`); i += PLAN_AROUND; }
    }
    /* Corrective 3 — an issue often quotes a message with an ellipsis in the middle, which is never in the code whole
       (the example is in codeMap.test.mjs). Not found whole: split on "…" and "..." and search for each part of
       PLAN_PART_MIN characters or more; the lines around the FIRST match are shown. */
    if (!hits && /…|\.\.\./.test(s)) {
      const parts = s.split(/…|\.\.\./).map(x => x.trim()).filter(x => x.length >= PLAN_PART_MIN);
      search: for (const part of parts) for (const f of files) {
        if (cut) break search;
        const src = read(f), i = src.findIndex(l => l.includes(part));
        if (i >= 0) { hits = 1; push(f, i + 1 - PLAN_AROUND, i + 1 + PLAN_AROUND, `contains ${JSON.stringify(part)}, part of ${JSON.stringify(s)}`); break search; }
      }
    }
    (hits ? found : missing).push(s);
  }
  return { excerpts: out, chars: used, cut, found, missing, limits: { headLines: PLAN_HEAD_LINES, around: PLAN_AROUND, hitsPerString: PLAN_HITS_PER_STRING, strings: PLAN_STRINGS_MAX, capChars: PLAN_EXCERPT_CAP } };
}

export function planMap(root, { candidates = [], limit = 40, map = null, text = null } = {}) {
  const m = map ?? buildCodeMap(root);
  const all = Object.keys(m.files).sort();
  const touches = [...new Set((Array.isArray(candidates) ? candidates : []).map(c => String(c).replace(/^\.?\//, '')).filter(c => m.files[c]))].slice(0, 12);
  const picked = new Set(touches);
  for (const t of touches) for (const i of m.files[t].imports ?? []) if (m.files[i]) picked.add(i);
  for (const t of touches) for (const d of m.files[t].directTests ?? []) picked.add(d);
  const order = [...touches, ...[...picked].filter(p => !touches.includes(p)).sort()].slice(0, Math.max(1, limit));
  const entries = order.map(path => {
    const f = m.files[path];
    return { path, touched: touches.includes(path), purpose: f.purpose ?? null, exports: (f.exports ?? []).slice(0, 12), moreExports: Math.max(0, (f.exports ?? []).length - 12),
      test: !!f.test, directTests: (f.directTests ?? []).slice(0, 4), tests: (f.tests ?? []).length };
  });
  const folders = new Map();
  for (const f of all) { const k = folderOf(f); folders.set(k, (folders.get(k) ?? 0) + 1); }
  return { ok: true, schema: 1, files: all.length, touches, entries, left: Math.max(0, picked.size - order.length),
    ...(text != null ? { context: planExcerpts(root, text, { map: m, touches }) } : {}),
    folders: [...folders.entries()].map(([path, files]) => ({ path, files })).sort((a, b) => b.files - a.files).slice(0, 30) };
}

export function insidePack(pack, rel, existing) {
  if (existing.has(rel)) return true;
  const dirs = new Map((pack.dirs ?? []).map(d => [d.path, d.whole]));
  const parts = rel.split('/');
  if (dirs.has(parts.slice(0, -1).join('/'))) return true;
  for (let i = parts.length - 2; i >= 0; i--) if (dirs.get(parts.slice(0, i).join('/')) === true) return true;
  return false;
}

/** The tests a pack runs for its task: the quick lane's direct selection, only those inside the pack. */
export const packTests = (pack, map) => [...new Set((pack.touches ?? []).flatMap(t => map.files[t]?.test ? [t] : (map.files[t]?.directTests ?? [])))].filter(t => pack.entries.some(e => e.path === t)).sort();

/**
 * Copy a pack into a clean folder (dependencies linked, never copied), typecheck it and run its selected tests there.
 * Returns { dir, typecheck: {exitCode, ms}, tests: [{file, exitCode, ms}] }. Nothing here leaves the machine.
 */
export function provePack(root, pack, { out = null, tests = [], typecheck = ['npx', ['tsc', '-b', '--pretty', 'false']], runTest = file => file.endsWith('.test.mjs') ? [process.execPath, ['--test', file]] : [process.execPath, ['--input-type=module', '-e', `const m = await import('./scripts/run-bundled-test.mjs'); process.exit(await m.runBundledTest(${JSON.stringify(file)}, 'pack'));`]] } = {}) {
  const dir = out ?? mkdtempSync(join(tmpdir(), 'locai-pack-'));
  if (out) { rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); }
  for (const e of pack.entries) { const to = join(dir, e.path); mkdirSync(dirname(to), { recursive: true }); copyFileSync(join(root, e.path), to); }
  if (existsSync(join(root, 'node_modules'))) symlinkSync(join(root, 'node_modules'), join(dir, 'node_modules'), 'dir');
  const run = ([cmd, args]) => { const t = Date.now(); const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', timeout: 15 * 60_000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CI: '1' } }); return { exitCode: r.status, ms: Date.now() - t, tail: `${r.stdout ?? ''}${r.stderr ?? ''}`.slice(-1500) }; };
  const tc = typecheck ? run(typecheck) : null;
  return { dir, typecheck: tc, tests: tests.map(file => ({ file, ...run(runTest(file)) })) };
}

// ── command line ─────────────────────────────────────────────────────────────────────────────────────────────────
async function main(argv) {
  const arg = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
  const root = resolve(arg('--root') ?? resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'));
  const touches = argv.flatMap((a, i) => a === '--touch' ? [argv[i + 1]] : []);
  const transferred = transferredFor(currentBuildFolder(root));
  if (argv.includes('--map')) {
    const m = buildCodeMap(root);
    if (argv.includes('--json')) { console.log(JSON.stringify({ schema: m.schema, files: m.files }, null, 1)); return 0; }
    for (const [f, e] of Object.entries(m.files)) console.log(`${f}\n  ${e.purpose ?? '(no purpose line)'}\n  exports ${e.exports.length} · imports ${e.imports.length} · tests ${e.tests.length} (${e.directTests.length} direct)`);
    return 0;
  }
  const map = buildCodeMap(root);
  const pack = buildPack(root, { touches, transferred, map });
  const line = `${pack.kind} pack: ${pack.count} of ${pack.cap.maxEntries} entries (${pack.files} files + ${TOOL_ENTRIES} LocAI tools), ${(pack.bytes / 1048576).toFixed(1)} MiB of ${pack.cap.maxTotalBytes / 1048576} MiB${pack.overCap ? ' — OVER THE CAP' : ''}. Whole tree: ${pack.whole.entries} entries, ${(pack.whole.bytes / 1048576).toFixed(1)} MiB.`;
  if (argv.includes('--pack')) { console.log(line); for (const f of pack.folders) console.log(`  ${f.ticked ? (f.partial ? '[~]' : '[x]') : '[ ]'} ${f.path || '(top-level files)'}  ${f.entries}/${f.total}`); return pack.overCap ? 1 : 0; }
  if (argv.includes('--prove-default-pack')) {
    const def = touches.length ? buildPack(root, { transferred, map }) : pack;   // the DEFAULT pack, plus the touched files' tests
    const selected = [...new Set(touches.flatMap(t => map.files[t]?.directTests ?? []))].filter(t => def.entries.some(e => e.path === t)).sort();
    console.log(`default pack: ${def.count} of ${def.cap.maxEntries} entries (${def.files} files + ${TOOL_ENTRIES} LocAI tools), ${(def.bytes / 1048576).toFixed(1)} MiB; tests selected for ${touches.join(', ') || 'no touch'}: ${selected.length}`);
    const r = provePack(root, def, { out: arg('--out'), tests: selected });
    console.log(`clean folder ${r.dir}`);
    console.log(`typecheck exit ${r.typecheck.exitCode} in ${Math.round(r.typecheck.ms / 1000)} s${r.typecheck.exitCode ? `\n${r.typecheck.tail}` : ''}`);
    for (const t of r.tests) console.log(`${t.exitCode === 0 ? 'PASS' : 'FAIL'} ${t.file} (${Math.round(t.ms / 1000)} s)${t.exitCode ? `\n${t.tail}` : ''}`);
    return r.typecheck.exitCode === 0 && r.tests.every(t => t.exitCode === 0) ? 0 : 1;
  }
  console.log('usage: --map [--json] | --pack [--touch <path>]… | --prove-default-pack [--touch <path>] [--out <dir>]');
  return 2;
}
// The file-name check keeps a bundle that inlines this module (a test, the launcher) from running the command line.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href && /[\\/]heal[\\/]codeMap\.mjs$/.test(process.argv[1] ?? '')) process.exit(await main(process.argv.slice(2)));
