// v6.8.3.2 Gate A (TQE) — dependency-aware impact selection and fingerprinted
// passing-result reuse for the ONE suite runner (`scripts/run-suites.mjs`).
//
// This is a companion module, not a second test framework. It never decides a
// test PASSED: it only (a) says which tests a change could affect and (b) says
// whether a previously *observed* PASS is still valid for byte-identical inputs.
//
// Safety rules (owner plan §4):
//   - Unknown dependencies are never narrowed. A test with no analysis record,
//     or one that touches the filesystem / spawns processes / imports
//     dynamically, is fingerprinted against the WHOLE working tree.
//   - Only clean PASS observations are stored. Failures, signals, timeouts,
//     builds that did not complete and KNOWN_NONDETERMINISTIC files are never
//     reusable.
//   - Dirty worktrees are fingerprinted by content (tracked + untracked).
//   - `--no-cache` reads and writes nothing.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';

/** Bump when the fingerprint recipe or runner semantics change: invalidates every stored PASS. */
export const RUNNER_VERSION = 'tqe-3';

/** Changes here can alter every test's runtime or the runner itself → select every file. */
export const BROAD_TRIGGERS = [
  /^scripts\/run-suites\.mjs$/, /^scripts\/run-bundled-test\.mjs$/, /^scripts\/test-impact\.mjs$/, /^scripts\/test-rusage-hook\.mjs$/,
  /* Global bootstrap/harness only; other tests/support files are bundle inputs and follow the dependency graph. */
  /^package\.json$/, /^package-lock\.json$/, /^tests\/support\/(setup|evidence)\.ts$/, /^tests\/support\/fixtures\//, /^src\/utils\/bench\/suites\.ts$/,
  /^tsconfig[^/]*\.json$/, /^vite\.config\.ts$/, /^node-shims\.d\.ts$/,
];

/** Shared financial / Hub authority: a change also runs the critical suites in full. */
export const CRITICAL_TRIGGERS = [
  /^src\/utils\/inferenceBroker\.ts$/, /^src\/utils\/durableBudget\.ts$/, /^src\/utils\/billingEnvelope\.ts$/,
  /^src\/utils\/executionReservation\.ts$/, /^src\/utils\/servicePricing\.ts$/, /^src\/utils\/exactPricing\.ts$/,
  /^src\/utils\/pricingRegistry\.ts$/, /^src\/utils\/billingReceipt\.ts$/, /^src\/utils\/requestTrace\.ts$/,
  /^src\/utils\/ledger\.ts$/, /^src\/utils\/frontierBilling\.ts$/, /^src\/utils\/hub\.ts$/, /^src\/utils\/hubCost\.ts$/,
  /^src\/utils\/roundtableAdmission\.ts$/, /^src\/data\/exactModelContracts\.ts$/,
];
export const CRITICAL_SUITE_DIRS = ['provider-wire', 'pricing', 'hub-execution'];

const FS_IMPORT = /\bfrom\s*['"](?:node:)?(?:fs|fs\/promises|child_process|worker_threads)['"]|\b\w*[rR]equire\(\s*['"](?:node:)?(?:fs|fs\/promises|child_process|worker_threads)['"]\s*\)|\bprocess\.binding\(|\bimport\(\s*['"](?:node:)?(?:fs|fs\/promises|child_process)['"]/;
const DYNAMIC_IMPORT = /\bimport\(\s*(?!['"])/;
const REPO_WALK = /\breaddirSync\(|\breaddir\(|\bglobSync\(|\bgit\s+ls-files\b|\bwalk\w*\(/;
/**
 * Declared runtime dependencies. A first-party source that touches the
 * filesystem may declare exactly what it reads, e.g.
 *   // @locai-test-deps none — why          (writes/instruments only, reads no repo file)
 *   // @locai-test-deps src/styles docs/X.md (reads only these repo paths)
 * Declared paths are content-hashed into the pass fingerprint. Undeclared
 * filesystem use keeps the whole-tree scope.
 */
const DECLARED_DEPS = /@locai-test-deps\s+([^\n*]+)/;

const sha = (data) => createHash('sha256').update(data).digest('hex');
const posix = (p) => p.split(sep).join('/');

export function cacheRoot(cwd = '.') { return resolve(cwd, '.locai', 'test-cache'); }

// ── content hashing (memoized per process) ───────────────────────────────────
const fileHashMemo = new Map();
export function fileHash(abs) {
  if (fileHashMemo.has(abs)) return fileHashMemo.get(abs);
  let h;
  try {
    const st = statSync(abs);
    h = st.isDirectory() ? `dir:${dirHash(abs)}` : sha(readFileSync(abs));
  } catch { h = 'missing'; }
  fileHashMemo.set(abs, h);
  return h;
}
function dirHash(abs) {
  const parts = [];
  for (const name of readdirSync(abs).sort()) {
    if (name === 'node_modules' || name === '.git' || name === '.locai') continue;
    parts.push(`${name}=${fileHash(join(abs, name))}`);
  }
  return sha(parts.join('\n'));
}
const listingMemo = new Map();
function dirListing(abs) {
  if (!listingMemo.has(abs)) { try { listingMemo.set(abs, readdirSync(abs).sort().join('|')); } catch { listingMemo.set(abs, 'missing'); } }
  return listingMemo.get(abs);
}
export function resetMemo() { fileHashMemo.clear(); listingMemo.clear(); treeMemo.clear(); }

function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

/** Every tracked + untracked-not-ignored file. Falls back to a filesystem walk outside git. */
export function workingTreeFiles(cwd = '.') {
  const out = git(cwd, ['ls-files', '-co', '--exclude-standard', '-z']);
  if (out !== null) return out.split('\0').filter(Boolean).filter(f => existsSync(join(cwd, f))).sort();
  const files = [];
  const walk = (d) => { for (const n of readdirSync(join(cwd, d))) { if (['node_modules', '.git', '.locai', 'dist'].includes(n)) continue; const r = d ? `${d}/${n}` : n; statSync(join(cwd, r)).isDirectory() ? walk(r) : files.push(r); } };
  walk('');
  return files.sort();
}
const treeMemo = new Map();
/** Content hash of the whole working tree (dirty and untracked included). */
export function treeHash(cwd = '.') {
  const key = resolve(cwd);
  if (!treeMemo.has(key)) treeMemo.set(key, sha(workingTreeFiles(cwd).map(f => `${f}=${fileHash(resolve(cwd, f))}`).join('\n')));
  return treeMemo.get(key);
}

/** Changed paths relative to `ref` (default HEAD), including unstaged and untracked files. */
export function changedFiles(cwd = '.', ref = 'HEAD') {
  const tracked = git(cwd, ['diff', '--name-only', ref, '--']);
  if (tracked === null) return null; // unknown ref / not a repo → caller must not narrow
  const untracked = git(cwd, ['ls-files', '-o', '--exclude-standard']) ?? '';
  return [...new Set([...tracked.split('\n'), ...untracked.split('\n')].map(s => s.trim()).filter(Boolean))].sort();
}

// ── per-test dependency analysis ─────────────────────────────────────────────
/**
 * From an esbuild metafile: first-party inputs, runtime scope and the literal
 * path tokens of filesystem-using sources. `scope: 'tree'` means the test may
 * read or execute files that the bundle graph cannot see.
 */
export function analyzeMetafile(metafile, cwd = '.') {
  const inputs = Object.keys(metafile.inputs).filter(p => !p.includes('node_modules') && !p.includes(':')).map(p => posix(relative(resolve(cwd), resolve(cwd, p)))).sort();
  const reasons = [];
  const tokens = new Set();
  const declared = new Set();
  let repoWalk = false;
  for (const rel of inputs) {
    let text = '';
    try { text = readFileSync(resolve(cwd, rel), 'utf8'); } catch { reasons.push(`unreadable input ${rel}`); continue; }
    const fsUse = FS_IMPORT.test(text);
    const decl = DECLARED_DEPS.exec(text);
    if (fsUse && decl) {
      const paths = decl[1].split(/\s[—–]\s|\s--\s|;/)[0].trim().split(/\s+/).filter(p => p && p !== 'none');
      // Declarations are useful selection edges, not proof that all reads are known.
      reasons.push(`unvalidated runtime dependency declaration in ${rel}`);
      for (const p of paths) { declared.add(p); tokens.add(p); }
      if (DYNAMIC_IMPORT.test(text)) reasons.push(`non-literal dynamic import in ${rel}`);
      continue;
    }
    if (fsUse) reasons.push(`filesystem/process access in ${rel}`);
    if (DYNAMIC_IMPORT.test(text)) reasons.push(`non-literal dynamic import in ${rel}`);
    if (fsUse) {
      if (REPO_WALK.test(text)) repoWalk = true;
      for (const t of literalPathTokens(text)) tokens.add(t);
    }
  }
  return { inputs, scope: reasons.length ? 'tree' : 'bundle', scopeReasons: reasons.slice(0, 12), literalTokens: [...tokens].sort(), declaredDeps: [...declared].sort(), repoWalk };
}

/** String literals that look like repo paths/fragments ("src/styles", "docs/X.md", "../fixtures/a.json"). */
export function literalPathTokens(text) {
  const out = new Set();
  const re = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g;
  let m;
  while ((m = re.exec(text))) {
    for (let piece of m[2].split(/\$\{[^}]*\}/)) {
      piece = piece.replace(/^(?:\.\.?\/)+/, '').replace(/\/+$/, '');
      if (piece.length < 3 || /\s/.test(piece) || /^[a-z]+:/.test(piece) || piece.startsWith('@') || /^\.[a-z0-9]+$/i.test(piece)) continue;
      if (!piece.includes('/') && !/\.[a-z0-9]{1,6}$/i.test(piece)) continue;
      out.add(piece);
    }
  }
  return out;
}

// ── fingerprints ─────────────────────────────────────────────────────────────
const ENV_KEYS = /^(LOCAI_|PATH$|SDKROOT$|DEVELOPER_DIR$|SWIFT_EXEC$|SWIFTFLAGS$|TZ$|LANG$|LC_ALL$|NODE_OPTIONS$|NODE_ENV$)/;
export function environmentKey(env = process.env, esbuildVersion = 'unknown') {
  const vars = Object.keys(env).filter(k => ENV_KEYS.test(k) && !/KEY|TOKEN|SECRET/i.test(k)).sort().map(k => `${k}=${env[k]}`);
  return { node: process.version, platform: process.platform, arch: process.arch, esbuild: esbuildVersion, runner: RUNNER_VERSION, vars };
}

/** Compilation key: identical bundle inputs + resolution neighbourhood + compiler/options. */
export function compileKey(inputs, entry, optionsKey, env, cwd = '.') {
  const lines = inputs.map(rel => `${rel}=${fileHash(resolve(cwd, rel))}`);
  const dirs = [...new Set(inputs.map(rel => dirname(resolve(cwd, rel))))].sort();
  for (const d of dirs) lines.push(`ls:${posix(relative(resolve(cwd), d))}=${sha(dirListing(d))}`);
  return sha(JSON.stringify({ entry: posix(entry), optionsKey, esbuild: env.esbuild, runner: env.runner, lines }));
}

/** Pass fingerprint: compile key + runtime scope + environment + lockfile (+ whole tree when scope is 'tree'). */
export function passFingerprint({ compile, scope, env, args = [], declaredDeps = [], cwd = '.' }) {
  const declared = declaredDeps.map(p => `${p}=${fileHash(resolve(cwd, p))}`);
  return sha(JSON.stringify({ compile, scope, env, args, declared, lock: fileHash(resolve(cwd, 'package-lock.json')), tree: scope === 'tree' ? treeHash(cwd) : null }));
}

// ── the result store ─────────────────────────────────────────────────────────
export function loadIndex(cwd = '.') {
  const p = join(cacheRoot(cwd), 'index.json');
  try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return { version: RUNNER_VERSION, tests: {} }; }
}
export function saveIndex(index, cwd = '.') {
  const dir = cacheRoot(cwd);
  mkdirSync(dir, { recursive: true });
  const p = join(dir, 'index.json');
  writeFileSync(`${p}.tmp`, JSON.stringify(index, null, 1));
  renameSync(`${p}.tmp`, p);
}

/**
 * Record one execution. Analysis (inputs/scope) is stored whenever the build
 * completed; a PASS fingerprint ONLY for a clean exit-0 run of a reusable file.
 * Anything else erases a previous pass for that file.
 */
export function recordExecution(index, file, { analysis, compile, fingerprint, outcome, knownNondeterministic = [], sourceIdentity = null }) {
  const prev = index.tests[file] ?? {};
  const rec = { ...prev };
  if (analysis) Object.assign(rec, { inputs: analysis.inputs, scope: analysis.scope, scopeReasons: analysis.scopeReasons, literalTokens: analysis.literalTokens, declaredDeps: analysis.declaredDeps ?? [], repoWalk: analysis.repoWalk, compile });
  const clean = outcome.status === 'PASS' && outcome.exitCode === 0 && !outcome.signal && !outcome.timedOut;
  const identity = sourceIdentity && { ...sourceIdentity, testPath: file, testSha256: fileHash(resolve(file)) };
  const attributable = identity && /^[a-f0-9]{40}$/.test(identity.sourceCommit ?? '') && /^[a-f0-9]{64}$/.test(identity.workingTreeHash ?? '') && /^[a-f0-9]{64}$/.test(identity.testSha256) && typeof identity.runId === 'string' && identity.runId.length > 0;
  if (clean && fingerprint && rec.scope === 'bundle' && attributable && !knownNondeterministic.includes(file)) rec.lastPass = { fingerprint, at: new Date().toISOString(), runMs: outcome.runMs, identity };
  else delete rec.lastPass;
  rec.lastOutcome = { status: outcome.status, exitCode: outcome.exitCode ?? null, signal: outcome.signal ?? null, timedOut: !!outcome.timedOut, at: new Date().toISOString() };
  index.tests[file] = rec;
  return rec;
}

/** May this file's PASS be reused right now? Returns a reason either way. */
export function reuseDecision(index, file, { env, args = [], cwd = '.', knownNondeterministic = [], optionsKey }) {
  if (knownNondeterministic.includes(file)) return { reuse: false, reason: 'known nondeterministic — always executed, never reused' };
  const rec = index.tests[file];
  // Runtime/native I/O declarations have not yet been independently validated.
  // Never reuse their result merely because a bundle or literal token matches.
  if (rec?.scope !== 'bundle') return { reuse: false, reason: 'unknown runtime/native dependencies — execute, never reuse' };
  if (!rec?.lastPass) return { reuse: false, reason: rec ? `no clean pass on record (last ${rec.lastOutcome?.status ?? 'unknown'})` : 'no analysis record' };
  if (!rec.inputs?.length) return { reuse: false, reason: 'no dependency record' };
  const identity = rec.lastPass.identity;
  if (!identity || identity.testPath !== file || !/^[a-f0-9]{40}$/.test(identity.sourceCommit ?? '') || !/^[a-f0-9]{64}$/.test(identity.workingTreeHash ?? '') || typeof identity.runId !== 'string' || !identity.runId || identity.testSha256 !== fileHash(resolve(cwd, file))) return { reuse: false, reason: 'exact original source/run/test identity missing or changed — execute' };
  if (git(cwd, ['cat-file', '-t', identity.sourceCommit])?.trim() !== 'commit') return { reuse: false, reason: 'original source commit unavailable — execute' };
  const compile = compileKey(rec.inputs, file, optionsKey, env, cwd);
  const fp = passFingerprint({ compile, scope: rec.scope, env, args, declaredDeps: rec.declaredDeps ?? [], cwd });
  if (fp !== rec.lastPass.fingerprint) return { reuse: false, reason: rec.scope === 'tree' ? 'fingerprint changed (tree-scoped: any working-tree change invalidates)' : 'fingerprint changed (an input, environment or runner changed)' };
  return { reuse: true, reason: `fingerprint ${fp.slice(0, 12)} matches PASS at ${rec.lastPass.at} from source ${identity.sourceCommit}, run ${identity.runId}, test ${identity.testPath}@${identity.testSha256}`, fingerprint: fp, originalIdentity: identity };
}

// ── impact selection ─────────────────────────────────────────────────────────
export function dependencyPathsOverlap(a, b) {
  const valid = p => typeof p === 'string' && p.length > 0 && !p.startsWith('/') && !p.includes(String.fromCharCode(92)) && !p.split('/').includes('..') && !/^[a-z]+:/i.test(p);
  if (!valid(a) || !valid(b)) return true; // invalid declarations cannot prove exclusion
  const x = a.endsWith('/') ? a.slice(0, -1) : a, y = b.endsWith('/') ? b.slice(0, -1) : b;
  return x === y || x.startsWith(y + '/') || y.startsWith(x + '/');
}
function tokenMatches(token, file) {
  return file === token || file.startsWith(`${token}/`) || file.endsWith(`/${token}`);
}

/**
 * Which test files a set of changed paths could affect. Never narrows on
 * missing information: no record → run; unknown ref → run everything.
 */
export function selectImpacted({ files, changed, index }) {
  const out = new Map();
  if (changed === null) { for (const f of files) out.set(f, 'changed set unknown (ref not resolvable) — run'); return out; }
  const broad = changed.find(c => BROAD_TRIGGERS.some(r => r.test(c)));
  const critical = changed.filter(c => CRITICAL_TRIGGERS.some(r => r.test(c)));
  const recorded = new Set(Object.values(index.tests).flatMap(r => r.inputs ?? []));
  const unknown = changed.find(c => !recorded.has(c) && !files.includes(c));
  for (const f of files) {
    const rec = index.tests[f];
    const suiteDir = f.split('/')[1];
    if (broad) { out.set(f, `broad trigger ${broad}`); continue; }
    if (changed.includes(f)) { out.set(f, 'test file changed'); continue; }
    if (!rec?.inputs?.length) { out.set(f, 'no dependency record — run'); continue; }
    // Ancestor changes/deletions can invalidate resolution as well as exact files.
    const hit = changed.find(c => rec.inputs.some(p => dependencyPathsOverlap(p, c)));
    // A newly added resolver neighbour or glob member is not in the old graph.
    // Until before/after graph proof exists, unknown paths expand selection.
    if (hit) { out.set(f, `imports ${hit}`); continue; }
    if (critical.length && CRITICAL_SUITE_DIRS.includes(suiteDir)) { out.set(f, `critical authority ${critical[0]} → critical suite ${suiteDir}`); continue; }
    if (unknown) { out.set(f, `unrecorded changed path ${unknown} — run`); continue; }
    const declared = changed.find(c => (rec.declaredDeps ?? []).some(d => dependencyPathsOverlap(d, c)));
    if (declared) { out.set(f, `declared runtime dependency ${declared}`); continue; }
    if (rec.scope !== 'bundle' && changed.length) {
      out.set(f, 'unknown runtime dependencies — fail closed and run'); continue;
    }
    if (rec.scope === 'tree') {
      if (rec.repoWalk && changed.length) { out.set(f, `walks the repository (${changed[0]} changed)`); continue; }
      const tok = changed.map(c => [c, (rec.literalTokens ?? []).find(t => tokenMatches(t, c))]).find(([, t]) => t);
      if (tok) { out.set(f, `reads ${tok[0]} (literal "${tok[1]}")`); continue; }
    }
  }
  return out;
}
