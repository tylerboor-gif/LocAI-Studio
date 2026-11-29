// ── scripts/quick-lane.mjs (v6.8.6.4 Gate 3) — the quick lane: always-on + change-impact, fail closed ──
//
//   npm run test:quick                          plan against origin/main, then run
//   npm run test:quick -- --base <ref>          plan against another base (CI passes the PR base or the pushed "before")
//   npm run test:quick -- --plan-only [--json]  print the plan; run nothing
//   npm run test:quick -- --report <file>       also write the verdict and every row (with its first assertion and
//                                               last line of output) as JSON; the probe kit's ci stage reads it
//   npm run test:quick -- --pre-push            the builder's verdict before a push (v6.8.8, Ty's option A): hygiene,
//                                               the boot check (it builds, so typecheck too), the 25 always-on tests and
//                                               the tests that import a changed file directly, inside 240 s. Transitive
//                                               (E2, E3) and over-budget tests are LEFT TO THE PUSH and listed; E1,
//                                               UNCOVERED and deleted code are listed for the milestone run. Exit 0
//                                               PRE-PUSH PASS, 1 a check failed, 3 not complete (boot check NOT RUN).
//   npm run test:quick -- --no-budget           the full selection, no 240 s cap (sandbox-ci on a push runs this, so
//                                               what --pre-push left to the push is run there)
//
// Tiers and holds are data in src/utils/bench/suites.ts; timings and protected tags in scripts/quick-lane-data.json;
// the disposition of every file is in docs/TEST_DISPOSITION.md. Rules (docs/TESTING.md):
//   always-on      the 25 ALWAYS_ON_TESTS run on every build
//   change-impact  a test runs when the change touches the test itself, a file it imports by name (or through a
//                  tests/support helper), or a path it reads by name (incl. a folder it walks, e.g. 'src')
//   hygiene        scripts/check-no-artifacts.mjs runs first; a hygiene problem fails the lane (house rules 8, 11)
//   E1 broad       package files, runner, suites.ts, shared harness, tsconfig/vite config → ESCALATED (milestone run)
//                  except a suites.ts change that only adds test paths to a regression list (REGISTERED): those tests run
//   PROBE          a changed probe-kit step (scripts/probe/probes/*.mjs) no lane test reaches is covered by the probe
//                  kit on Ty's Mac: noted, not UNCOVERED (grid modernization, 2026-11-17, Ty's yes)
//   E2 no direct   a changed code file no test imports directly → run its transitive set; none → UNCOVERED
//   E3 protected   a protected module changed → also run its transitive protected tests
//   E4 budget      selection over 240 s → protected tests first, the rest deferred → ESCALATED
//   deleted code   a deleted src/scripts code file → ESCALATED (typecheck + milestone)
// Exit: 0 PASS (known failures listed), 1 a test failed, 3 ESCALATED / UNCOVERED (never a pass), 2 usage error.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BROAD_TRIGGERS, CRITICAL_TRIGGERS } from './test-impact.mjs';
import { CODE, SCAN_ROOTS, stripComments, listFiles as listFilesIn, buildGraph as buildGraphIn, graphFromTexts, directInputs, transitiveInputs } from './import-graph.mjs';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BUDGET_MS = 240_000;
export const DEFAULT_TEST_MS = 5_000;
const CODE_ROOTS = /^(src|scripts|tests|server|migrations|public)\//;

/** Modules whose change also runs every protected test that reaches them (E3). */
export const PROTECTED_MODULES = [
  ...CRITICAL_TRIGGERS,
  /^scripts\/(launcher-boundary|check-auth-invariant)\.mjs$/, /^scripts\/github\//, /^scripts\/remote\//,
  /^scripts\/tai-native\/consent\.mjs$/, /^scripts\/tai-store\/(activity|telemetry|triggers)\.mjs$/,
  /^src\/utils\/tai\/(capabilities|activity|triggers|remote)\//,
  /^src\/utils\/(durableBudget|budgetErrors|fullSendAuthority|hubSpendTruth|launcherCredential|pricing|spendPosture|creativeSpend|roundtableSpend|ledgerHistory)\.ts$/,
  /(^|\/)[^/]*(egress|consent|approval|credential|keychain|Consent|Approval|Credential|Egress)[^/]*$/,
];

/** v6.8.8.3 G5 (item 4): the slowest timed rows, slowest first. */
export const slowestRows = (rows, n = 20) => rows.filter(r => Number.isFinite(r.ms)).sort((a, b) => b.ms - a.ms).slice(0, n);

/** v6.8.8.3 corrective G5 (item 1): for deleted code files, the tests that imported each one directly at the base commit
 *  (their own imports, plus through tests/support helpers there), read from git. A deleted file then runs only those
 *  tests (the code that imported it changed too, so it selects its own tests), instead of escalating the whole lane.
 *  Returns Map<deleted path, test paths>; null when the base cannot be read (the caller escalates as before). */
export function deletedImporters(deleted, tests, base, root = ROOT) {
  if (!deleted.length) return new Map();
  const ls = spawnSync('git', ['ls-tree', '-r', '--name-only', base, '--', ...SCAN_ROOTS], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ls.status !== 0) return null;
  const atBase = ls.stdout.split('\n').filter(f => f && CODE.test(f));
  const readers = atBase.filter(f => f.startsWith('tests/support/') || tests.includes(f));
  const text = new Map();
  const batch = spawnSync('git', ['cat-file', '--batch'], { cwd: root, input: readers.map(f => `${base}:${f}`).join('\n') + '\n', maxBuffer: 256 * 1024 * 1024 });
  if (batch.status !== 0) return null;
  const buf = batch.stdout; let at = 0;
  for (const f of readers) {
    const nl = buf.indexOf(10, at); const head = buf.slice(at, nl).toString('utf8'); at = nl + 1;
    const size = Number(head.split(' ')[2]); if (!Number.isFinite(size)) continue;
    text.set(f, buf.slice(at, at + size).toString('utf8')); at += size + 1;
  }
  const graph = graphFromTexts(atBase, text);
  const out = new Map();
  for (const path of deleted) out.set(path, tests.filter(t => text.has(t) && directInputs(graph, t).has(path)));
  return out;
}

// ── import graph: scripts/import-graph.mjs (one graph, shared with the code map); ROOT is the default root here ──
export const listFiles = (root = ROOT, dirs = SCAN_ROOTS) => listFilesIn(root, dirs);
export const buildGraph = (root = ROOT, files = listFiles(root)) => buildGraphIn(root, files);
export { directInputs, transitiveInputs };

/** Repository paths a test names in string literals (comments stripped): 'docs/x.md', 'src/styles', join('scripts','tai-native') …
 *  A bare top folder ('src', 'scripts', …) counts only where the test walks it (readdirSync/walk/files/glob). */
const ROOT_DIR = '(?:src|scripts|tests|docs|public|server)';
export function pathTokens(source) {
  const code = stripComments(source), tokens = new Set();
  for (const m of code.matchAll(new RegExp(`['"\`](${ROOT_DIR}/[A-Za-z0-9._@\\-/]*)['"\`]`, 'g'))) { const t = m[1].replace(/\/+$/, ''); if (t.includes('/')) tokens.add(t); }   // 'docs/' alone is a prefix check, not a read
  for (const m of code.matchAll(new RegExp(`\\b(?:join|resolve)\\(\\s*((?:['"\`][A-Za-z0-9._@\\-/]+['"\`]\\s*,\\s*)+['"\`][A-Za-z0-9._@\\-/]+['"\`])`, 'g'))) {
    const parts = [...m[1].matchAll(/['"`]([^'"`]+)['"`]/g)].map(x => x[1]);
    if (new RegExp(`^${ROOT_DIR}$`).test(parts[0])) tokens.add(parts.join('/').replace(/\/+/g, '/').replace(/\/+$/, ''));
  }
  for (const m of code.matchAll(new RegExp(`\\b(?:readdirSync|readdir|walk\\w*|files|listFiles|sourceFiles|glob\\w*)\\(\\s*['"\`](${ROOT_DIR})['"\`]`, 'g'))) tokens.add(m[1]);
  return tokens;
}
const tokenCovers = (token, file) => file === token || file.startsWith(token + '/');

// ── suites.ts: a change that only registers tests (grid modernization, 2026-11-17, Ty's answer 6b) ──────────────────
/**
 * The test paths a suites.ts change registers, or null when the change does anything else. `diff` is
 * `git diff -U0 <base> -- src/utils/bench/suites.ts`; `text` is the new file. A registration adds only lines that are a
 * quoted `tests/…` path (optionally followed by a comment) or a pure comment, each inside a `*_REGRESSIONS` list or a
 * manifest's `newRegressions`. Removing or changing any line, or adding to any other list (always-on, milestone,
 * held, known failing, Swift-only, retired), is not a registration and stays E1.
 */
export function suitesRegistrationOnly(diff, text) {
  const lines = text.split('\n'), added = [];
  for (const hunk of String(diff).split('\n@@').slice(1)) {
    const m = /^ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(hunk);
    if (!m) return null;
    if ((m[1] === undefined ? 1 : Number(m[1])) !== 0) return null;          // something was removed or changed
    const start = Number(m[2]), count = m[3] === undefined ? 1 : Number(m[3]);
    for (let i = 0; i < count; i++) added.push(start - 1 + i);
  }
  if (!added.length) return null;
  const paths = [];
  for (const i of added) {
    const line = lines[i] ?? '';
    if (/^\s*(\/\/.*|\/\*.*\*\/)?\s*$/.test(line)) continue;                   // a comment or blank line
    const entry = /^\s*'(tests\/[^']+)',?\s*(\/\/.*)?$/.exec(line);
    if (!entry) return null;
    let owner = null;
    for (let j = i; j >= 0 && !owner; j--) {
      if (/\bnewRegressions\s*:/.test(lines[j])) owner = 'newRegressions';
      else if (/^(?:export\s+)?const\s+(\w+)/.test(lines[j])) owner = /^(?:export\s+)?const\s+(\w+)/.exec(lines[j])[1];
    }
    if (!owner || !(owner === 'newRegressions' || /_REGRESSIONS$/.test(owner))) return null;
    paths.push(entry[1]);
  }
  return paths;
}
const PROBE_STEP = /^scripts\/probe\/probes\/[^/]+\.(mjs|d\.mts)$/;

// ── the plan ────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * @param changed  [{ path, deleted? }] repository-relative
 * @param suites   { ALWAYS_ON_TESTS, MILESTONE_ONLY_TESTS, HELD_TESTS, KNOWN_FAILING, RETIRED_TESTS }
 * @param tests    executable test files on disk
 * @param data     { timingsMs, protected }
 */
export function planQuickLane({ changed, suites, tests, graph, data, budgetMs = BUDGET_MS, suitesRegistered = null, prePush = false, deletedTests = null }) {
  const tier = f => suites.ALWAYS_ON_TESTS.includes(f) ? 'always-on' : suites.MILESTONE_ONLY_TESTS.includes(f) ? 'milestone' : 'change-impact';
  const held = new Set(suites.HELD_TESTS.map(h => h.file));
  const ms = f => data.timingsMs[f] ?? DEFAULT_TEST_MS;
  const isProtected = f => (data.protected[f] ?? []).length > 0;
  const memo = new Map();
  const direct = new Map(tests.map(t => [t, directInputs(graph, t)]));
  // Script tests (*.test.mjs) carry paths as fixture data, so they are selected by import only.
  const tokens = new Map(tests.map(t => [t, t.endsWith('.test.mjs') ? new Set() : pathTokens(graph.text.get(t) ?? '')]));
  const selected = new Map();   // test → reason
  const deferred = new Map();   // milestone-tier or held tests the change touches (not run here)
  const onPush = new Map();     // pre-push only: tests left to the push (sandbox-ci runs them with no budget)
  const leave = (t, why) => { if (!held.has(t) && tier(t) === 'change-impact' && !selected.has(t) && !onPush.has(t)) onPush.set(t, why); };
  const escalations = [];
  const notes = [];
  const pick = (t, why) => {
    if (held.has(t)) { deferred.set(t, `held: ${why}`); return; }
    if (tier(t) === 'milestone') { deferred.set(t, `milestone tier: ${why}`); return; }
    if (tier(t) === 'always-on') return;   // already running
    if (!selected.has(t)) selected.set(t, why);
  };
  for (const { path, deleted } of changed) {
    const broad = BROAD_TRIGGERS.find(r => r.test(path));
    if (broad && path === 'src/utils/bench/suites.ts' && Array.isArray(suitesRegistered) && !deleted) {
      notes.push({ code: 'REGISTERED', path, detail: `only registers ${suitesRegistered.length} test(s); they run` });
      for (const t of suitesRegistered) if (tests.includes(t)) pick(t, 'registered in suites.ts');
      continue;
    }
    if (broad) { escalations.push({ code: 'E1', path, detail: 'broad change: every test may be affected' }); continue; }
    if (deleted && CODE_ROOTS.test(path) && CODE.test(path) && !path.startsWith('tests/')) {
      // v6.8.8.3 G5 (item 1): the tests that imported it at the base run (deletedTests, read from git); only when the base
      // cannot be read does a deleted file escalate as before.
      const importers = deletedTests?.get(path);
      if (!importers) { escalations.push({ code: 'DELETED', path, detail: 'deleted code file: rely on typecheck and the milestone lane' }); continue; }
      for (const t of importers) pick(t, `imported ${path} at the base`);
      notes.push({ code: 'DELETED_IMPORTERS', path, detail: importers.length ? `deleted; ${importers.length} test(s) imported it at the base and run` : 'deleted; no test imported it at the base (typecheck covers the rest)' });
      continue;
    }
    // A changed test file always runs (held ones too, as information; milestone ones too, because they changed).
    if (tests.includes(path)) { if (held.has(path)) deferred.set(path, 'held test changed'); else selected.set(path, 'test file changed'); continue; }
    let hits = 0;   // tests that run in this lane (always-on or change-impact) and touch the file
    for (const t of tests) {
      const runnable = !held.has(t) && tier(t) !== 'milestone';
      if (direct.get(t).has(path)) { pick(t, `imports ${path}`); if (runnable) hits++; continue; }
      const tok = [...tokens.get(t)].find(k => tokenCovers(k, path));
      // A folder walk ('src', 'src/styles') selects the test but is not coverage of this file, so E2 can still apply.
      // Exception: a stylesheet has no import graph, so tests that read the whole cascade folder (src/styles) cover it.
      if (tok) { pick(t, `reads ${tok === path ? path : `${tok}/`} by path`); if (runnable && (tok === path || (path.endsWith('.css') && tok.includes('/')))) hits++; }
    }
    const code = CODE_ROOTS.test(path) && CODE.test(path) && !deleted;
    if (code && hits === 0) {
      const reach = tests.filter(t => !held.has(t) && tier(t) !== 'milestone' && transitiveInputs(graph, t, memo).has(path));
      if (!reach.length && PROBE_STEP.test(path)) notes.push({ code: 'PROBE', path, detail: 'a probe-kit step: covered by the probe kit on Ty\'s Mac, not by a lane test' });
      else if (!reach.length) escalations.push({ code: 'UNCOVERED', path, detail: 'no always-on or change-impact test reaches this file' });
      else if (prePush) { notes.push({ code: 'E2', path, detail: `no direct test; its ${reach.length} transitive tests run on the push` }); for (const t of reach) leave(t, `transitively reaches ${path} (E2)`); }
      else { notes.push({ code: 'E2', path, detail: `no direct test; running ${reach.length} transitive` }); for (const t of reach) pick(t, `transitively reaches ${path} (E2)`); }
    }
    if (code && PROTECTED_MODULES.some(r => r.test(path))) {
      const reach = tests.filter(t => isProtected(t) && transitiveInputs(graph, t, memo).has(path));
      if (prePush) { notes.push({ code: 'E3', path, detail: `protected module; its ${reach.length} protected tests that reach it run on the push (direct importers run now)` }); for (const t of reach) leave(t, `protected test reaching ${path} (E3)`); }
      else {
        notes.push({ code: 'E3', path, detail: `protected module; running ${reach.length} protected tests that reach it` });
        for (const t of reach) pick(t, `protected test reaching ${path} (E3)`);
      }
    }
  }
  let run = [...selected.keys()];
  const total = run.reduce((s, t) => s + ms(t), 0);
  if (total > budgetMs) {
    const prot = run.filter(isProtected).sort((a, b) => ms(a) - ms(b));
    const kept = []; let spent = 0;
    for (const t of prot) { if (spent + ms(t) > budgetMs && kept.length) break; kept.push(t); spent += ms(t); }
    if (prePush) {
      // Protected tests first, then the quickest of the rest, while the budget lasts; everything else runs on the push.
      for (const t of run.filter(t => !isProtected(t)).sort((a, b) => ms(a) - ms(b))) { if (spent + ms(t) > budgetMs) break; kept.push(t); spent += ms(t); }
      for (const t of run.filter(t => !kept.includes(t))) { onPush.set(t, `over the ${budgetMs / 1000} s budget: ${selected.get(t)}`); }
      notes.push({ code: 'E4', path: null, detail: `selection ${Math.round(total / 1000)} s > ${budgetMs / 1000} s budget; running ${kept.length} now, ${run.length - kept.length} on the push` });
    } else {
      for (const t of run.filter(t => !kept.includes(t))) deferred.set(t, `over budget (E4): ${selected.get(t)}`);
      escalations.push({ code: 'E4', path: null, detail: `selection ${Math.round(total / 1000)} s > ${budgetMs / 1000} s budget; ran ${kept.length} protected tests, deferred ${run.length - kept.length}` });
    }
    run = kept;
  }
  const alwaysOn = [...suites.ALWAYS_ON_TESTS];
  return {
    alwaysOn,
    changeImpact: run.map(t => ({ file: t, why: selected.get(t), protected: isProtected(t) })),
    deferred: [...deferred].map(([file, why]) => ({ file, why })),
    onPush: [...onPush].map(([file, why]) => ({ file, why })),
    escalations, notes,
    estimateMs: [...alwaysOn, ...run].reduce((s, t) => s + ms(t), 0),
    verdictCap: prePush ? 'PRE_PUSH' : escalations.length ? (escalations.every(e => e.code === 'UNCOVERED') ? 'UNCOVERED' : 'ESCALATED') : 'PASS_ELIGIBLE',
  };
}

// ── inputs from git and the suites module ───────────────────────────────────────────────────────────────────────
export function changedFiles(base, { root = ROOT, includeWorkingTree = true } = {}) {
  const git = args => { const r = spawnSync('git', args, { cwd: root, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr.trim()}`); return r.stdout; };
  const rows = git(['diff', '--name-status', '--no-renames', `${base}...HEAD`]).split('\n').filter(Boolean).map(l => l.split('\t'));
  const out = new Map(rows.map(([s, p]) => [p, { path: p, deleted: s === 'D' }]));
  if (includeWorkingTree) for (const l of git(['status', '--porcelain', '--no-renames', '--untracked-files=all']).split('\n').filter(Boolean)) { const p = l.slice(3); out.set(p, { path: p, deleted: l.slice(0, 2).includes('D') }); }
  return [...out.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export async function loadSuites(root = ROOT) {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: [join(root, 'src/utils/bench/suites.ts')], bundle: true, format: 'esm', platform: 'node', write: false });
  return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64'));
}
export const executableTests = (suites, root = ROOT) => listFiles(root, ['tests']).filter(f => suites.isExecutableTestPath(f));
/** Node test files beside the scripts they test (`node --test`); change-impact like any other test. */
export const scriptTests = (root = ROOT) => listFiles(root, ['scripts']).filter(f => f.endsWith('.test.mjs'));

// ── CLI ─────────────────────────────────────────────────────────────────────────────────────────────────────────
async function main(argv = process.argv.slice(2)) {
  const flag = n => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
  const base = flag('base') ?? 'origin/main';
  const suites = await loadSuites();
  const data = JSON.parse(readFileSync(join(ROOT, 'scripts/quick-lane-data.json'), 'utf8'));
  const tests = [...executableTests(suites), ...scriptTests()];
  const changed = changedFiles(base, { includeWorkingTree: !argv.includes('--committed-only') });
  let suitesRegistered = null;
  if (changed.some(c => c.path === 'src/utils/bench/suites.ts' && !c.deleted)) {
    // The same comparison changedFiles makes: from the merge base, to HEAD (committed only) or to the working tree.
    const mb = spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
    const d = spawnSync('git', ['diff', '-U0', ...(argv.includes('--committed-only') ? [`${mb}..HEAD`] : [mb]), '--', 'src/utils/bench/suites.ts'], { cwd: ROOT, encoding: 'utf8' });
    if (d.status === 0) suitesRegistered = suitesRegistrationOnly(d.stdout, readFileSync(join(ROOT, 'src/utils/bench/suites.ts'), 'utf8'));
  }
  const prePush = argv.includes('--pre-push');
  if (prePush && argv.includes('--no-budget')) { console.error('--pre-push and --no-budget cannot be combined.'); return 2; }
  const deletedCode = changed.filter(c => c.deleted && CODE_ROOTS.test(c.path) && CODE.test(c.path) && !c.path.startsWith('tests/')).map(c => c.path);
  const mergeBase = deletedCode.length ? spawnSync('git', ['merge-base', base, 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim() : '';
  const deletedTests = deletedCode.length && mergeBase ? deletedImporters(deletedCode, tests, mergeBase) : null;
  const plan = planQuickLane({ changed, suites, tests, graph: buildGraph(), data, suitesRegistered, prePush, deletedTests, budgetMs: argv.includes('--no-budget') ? Infinity : BUDGET_MS });
  if (argv.includes('--json')) console.log(JSON.stringify({ base, changed, ...plan }, null, 2));
  else {
    console.log(`Quick lane vs ${base}: ${changed.length} changed file(s) · ${plan.alwaysOn.length} always-on · ${plan.changeImpact.length} change-impact · ~${Math.round(plan.estimateMs / 1000)} s`);
    for (const n of plan.notes) console.log(`  ${n.code}${n.path ? ` ${n.path}:` : ''} ${n.detail}`);
    for (const e of plan.escalations) console.log(`  ${e.code} ${e.path ?? ''} ${e.detail}`);
    for (const c of plan.changeImpact) console.log(`  + ${c.file}  (${c.why})`);
    for (const d of plan.deferred) console.log(`  · deferred ${d.file}  (${d.why})`);
    for (const d of plan.onPush) console.log(`  · on the push ${d.file}  (${d.why})`);
  }
  if (argv.includes('--plan-only')) return plan.verdictCap === 'PASS_ELIGIBLE' || plan.verdictCap === 'PRE_PUSH' ? 0 : 3;
  const { runBundledTestDetailed } = await import('./run-bundled-test.mjs');
  const { NOT_RUN_MACOS, NOT_RUN_MACOS_LABEL, onlySwiftMissing, swiftPresent, publishVerdict, firstAssertion, lastOutputLine, tracebackLastLine, timedOutWait } = await import('./test-verdict.mjs');
  const swift = swiftPresent(), requiresSwift = suites.requiresSwift ?? (() => false);
  const known = new Map(suites.KNOWN_FAILING.map(k => [k.file, k]));
  const failed = [], knownFailed = [], nowPassing = [], flaky = [], notRunMac = [], rows = [];
  // One run: { exitCode, output }. Output is captured (and echoed) so the verdict can name the first assertion.
  const runOnce = async f => {
    if (f.endsWith('.test.mjs')) { const r = spawnSync(process.execPath, ['--test', f], { cwd: ROOT, encoding: 'utf8', timeout: 600_000, maxBuffer: 64 * 1024 * 1024 }); process.stdout.write(`${r.stdout ?? ''}${r.stderr ?? ''}`); return { exitCode: r.status ?? 1, output: `${r.stdout ?? ''}${r.stderr ?? ''}` }; }
    try {
      const r = await runBundledTestDetailed(f, `quick-${f.replace(/\W+/g, '-')}`, [], { capture: true });
      const output = `${r.buildError ? `could not build ${f}: ${r.buildError}\n` : ''}${r.stdout ?? ''}${r.stderr ?? ''}`;
      process.stdout.write(output);
      return { exitCode: r.buildError ? 1 : (r.exitCode ?? 1), output, timedOut: !!r.timedOut };
    } catch (e) { console.error(`  could not build ${f}: ${e?.message ?? e}`); return { exitCode: 1, output: `could not build ${f}: ${e?.message ?? e}` }; }
  };
  const statusOf = (f, r) => r.exitCode === 0 ? 'PASS' : requiresSwift(f) && !swift && onlySwiftMissing(r.output) ? NOT_RUN_MACOS : 'FAILED';
  // v6.8.7.3 D10: repository hygiene first (house rules 8 and 11): a size-and-type check on the tracked tree, < 1 s.
  {
    const HYGIENE = 'scripts/check-no-artifacts.mjs';
    console.log(`\n━━ ${HYGIENE} (repository hygiene) ━━`);
    const h = spawnSync(process.execPath, [HYGIENE], { cwd: ROOT, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
    const output = `${h.stdout ?? ''}${h.stderr ?? ''}`;
    process.stdout.write(output);
    rows.push({ file: HYGIENE, status: h.status === 0 ? 'PASS' : 'FAILED', message: h.status === 0 ? undefined : output, exitCode: h.status ?? 1, timedOut: false });
    if (h.status !== 0) failed.push(HYGIENE);
  }
  /* v6.8.8 — before a push, the built app opened in a real browser (scripts/boot-check.mjs; its build runs the typecheck). */
  let bootNotRun = false;
  if (prePush) {
    const BOOT = 'scripts/boot-check.mjs';
    console.log(`\n━━ ${BOOT} (the built app in headless Chromium) ━━`);
    const b = spawnSync(process.execPath, [BOOT], { cwd: ROOT, encoding: 'utf8', timeout: 1_200_000, maxBuffer: 64 * 1024 * 1024 });
    const output = `${b.stdout ?? ''}${b.stderr ?? ''}`;
    process.stdout.write(output);
    bootNotRun = b.status === 2;
    rows.push({ file: BOOT, status: b.status === 0 ? 'PASS' : bootNotRun ? 'NOT_RUN' : 'FAILED', message: b.status === 0 ? undefined : output, exitCode: b.status ?? 1, timedOut: !!b.error });
    if (b.status !== 0 && !bootNotRun) failed.push(BOOT);
  }
  for (const f of [...plan.alwaysOn, ...plan.changeImpact.map(c => c.file)]) {
    console.log(`\n━━ ${f} ━━`);
    const startedMs = Date.now();
    let r = await runOnce(f), status = statusOf(f, r);
    // v6.8.7.1 Gate 0: a failing file runs once more; a pass the second time is FLAKY (named, not a failure).
    if (status === 'FAILED' && !known.has(f)) {
      console.log(`  ${f} failed once; rerunning it once`);
      const r2 = await runOnce(f), s2 = statusOf(f, r2);
      if (s2 === 'PASS') status = 'FLAKY'; else { status = s2; r = { exitCode: r2.exitCode, output: r2.output || r.output }; }
    }
    rows.push({ file: f, status: known.has(f) && status === 'FAILED' ? 'KNOWN' : status, message: status === 'FAILED' ? r.output : undefined, exitCode: r.exitCode, timedOut: !!r.timedOut, ms: Date.now() - startedMs });
    if (status === NOT_RUN_MACOS) { notRunMac.push(f); continue; }
    if (status === 'FLAKY') { flaky.push(f); continue; }
    if (status !== 'PASS') (known.has(f) ? knownFailed : failed).push(f);
    else if (known.has(f)) nowPassing.push(f);
  }
  const verdict = failed.length ? 'FAIL' : prePush ? (bootNotRun ? 'NOT COMPLETE' : 'PRE-PUSH PASS') : plan.verdictCap !== 'PASS_ELIGIBLE' ? 'ESCALATED' : 'PASS';
  const sha = (() => { const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : 'unknown'; })();
  publishVerdict({ title: prePush ? 'Quick lane (pre-push)' : 'Quick lane', sha, verdict, rows, held: [...new Set(plan.deferred.filter(d => d.why.startsWith('held')).map(d => d.file))], escalations: plan.escalations.map(e => e.code) });
  const reportPath = flag('report');
  if (reportPath) {
    const { writeFileSync } = await import('node:fs');
    writeFileSync(reportPath, JSON.stringify({
      schema: 'locai-quick-lane-report/1', sha, base, verdict, verdictCap: plan.verdictCap,
      escalations: plan.escalations.map(e => ({ code: e.code, path: e.path ?? null })),
      deferred: plan.deferred.length, onPush: plan.onPush.length, known: knownFailed, flaky, notRunMac,
      rows: rows.map(r => ({ file: r.file, status: r.status, exitCode: r.exitCode, timedOut: r.timedOut, ...(Number.isFinite(r.ms) ? { ms: r.ms } : {}), ...(r.message ? { firstAssertion: firstAssertion(r.message), lastLine: lastOutputLine(r.message), ...(tracebackLastLine(r.message) ? { traceback: tracebackLastLine(r.message) } : {}), ...(timedOutWait(r.message) ? { waiting: timedOutWait(r.message) } : {}) } : {}) })),
    }, null, 2));
  }
  // v6.8.8.3 corrective G5 (item 4): the 20 slowest files, so the lane's time can be read and trimmed.
  const slowest = slowestRows(rows);
  if (slowest.length) { console.log('\nSlowest files:'); slowest.forEach((r, i) => console.log(`  slow${i + 1} ${r.file}:${r.ms}`)); }
  for (const f of flaky) console.log(`FLAKY ${f}: failed once, passed on its rerun.`);
  for (const f of notRunMac) console.log(`${NOT_RUN_MACOS_LABEL} ${f}: no Swift toolchain here; neither pass nor fail.`);
  console.log('\n══ Quick lane ══');
  for (const f of knownFailed) console.log(`KNOWN FAIL ${f} (until ${known.get(f).until}): ${known.get(f).reason}`);
  for (const f of nowPassing) console.log(`NOTE ${f} is listed in KNOWN_FAILING but passed; remove it from the list.`);
  if (failed.length) { console.log(`FAIL: ${failed.join(', ')}`); return 1; }
  if (prePush) {
    if (bootNotRun) { console.log('NOT COMPLETE: the boot check could not run here (no Playwright or Chromium). Not a pass.'); return 3; }
    const ran = plan.alwaysOn.length + plan.changeImpact.length - notRunMac.length;
    console.log(`PRE-PUSH PASS: the boot check and ${ran} test files${notRunMac.length ? ` (${notRunMac.length} ${NOT_RUN_MACOS_LABEL})` : ''}${knownFailed.length ? ` (${knownFailed.length} known failure listed above)` : ''}.`);
    if (plan.onPush.length) console.log(`  ${plan.onPush.length} test file(s) left to the push: sandbox-ci runs the full selection with no budget. Read its verdict before Ty pulls.`);
    if (plan.escalations.length) console.log(`  For the milestone run before merge: ${plan.escalations.map(e => `${e.code}${e.path ? ` ${e.path}` : ''}`).join(', ')}.`);
    console.log('  This is the pre-push verdict only: not a quick-lane PASS for the whole change.');
    return 0;
  }
  if (plan.verdictCap !== 'PASS_ELIGIBLE') { console.log(`${plan.verdictCap}: the tests that ran passed, but this change needs a milestone run (${plan.escalations.map(e => e.code).join(', ')}). Not a pass.`); return 3; }
  console.log(`PASS: ${plan.alwaysOn.length + plan.changeImpact.length - notRunMac.length} files${notRunMac.length ? ` (${notRunMac.length} ${NOT_RUN_MACOS_LABEL})` : ''}${knownFailed.length ? ` (${knownFailed.length} known failure listed above)` : ''}${plan.deferred.length ? `; ${plan.deferred.length} milestone/held files touched, run before merge` : ''}.`);
  return 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(await main());
