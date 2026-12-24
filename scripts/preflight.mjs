// Early metadata/readiness gate for the existing suite runner. No provider calls.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import ts from 'typescript';
import { runsCiHygieneProblem } from './check-no-artifacts.mjs';
import { resumeProbeProblems } from './probe/resume-commands.mjs';
const BASE = '9b9152cf9db157c0ece2f2b65c2d00f630976d09';
const read = p => readFileSync(p, 'utf8');
/* v6.8.8.6 session 1 close (Ty, 12-05): the commit meant to run the CI Mac (fb296759) said GitHub's skip marker in its
   body, in passing, and GitHub skipped the push. A push meant to run CI is checked first: `--runs-ci` refuses when the
   commit to be pushed (HEAD) has a skip marker anywhere in its message, title or body. GitHub's markers, any case:
   the five bracketed ones and a `skip-checks: true` trailer. */
const SKIP_MARKERS = [/\[skip ci\]/i, /\[ci skip\]/i, /\[no ci\]/i, /\[skip actions\]/i, /\[actions skip\]/i, /^skip-checks:\s*true\s*$/im];
/** The skip markers in a commit message, as written. Pure. */
export function skipMarkersIn(message) { return SKIP_MARKERS.map(re => String(message ?? '').match(re)?.[0]).filter(Boolean); }
/** Refuse a push meant to run CI whose commit message would make GitHub skip it. */
export function runsCiProblem(message, sha = 'HEAD') {
  const found = skipMarkersIn(message);
  return found.length ? `PREFLIGHT_SKIP_MARKER: ${sha} is meant to run CI but its message contains ${found.map(m => JSON.stringify(m)).join(', ')}; GitHub would skip the push. Say "the skip marker" in words, in a new commit.` : null;
}
/* v6.8.8.8 session 9 (Y10, Ty 12-12: "Those sorts of issues should be watched for by the sub agents in advance of pushes").
   Session 8's PAUSE run went red on two test files that read source files the push had changed (a guard on
   sessionProtocol.ts's imports, a coverage test on the sleep dry run). Before a push that runs CI, every test file that
   reads a source file the push changes is run by a Sonnet agent (house rule 20), and the push waits for those. `--runs-ci`
   lists them: a test file reads a source file when it names its path, as `<folder>/<name>` without the extension (an
   import such as '../../src/utils/tai/router/commandRead' or a read of 'src/utils/tai/router/commandRead.ts'). */
const TEST_FILE = /(^tests\/.*\.(ts|tsx|mjs)$)|(\.test\.mjs$)/;
/** The test files that name a changed source file's `<folder>/<name>` (sorted; a changed test file is listed itself). Pure. */
export function testsReadingChanged(changed, testFiles, read) {
  const keys = changed.filter(f => /\.(ts|tsx|mjs|js|json|swift|css)$/.test(f) && !TEST_FILE.test(f)).map(f => f.replace(/\.[a-z]+$/, '').split('/').slice(-2).join('/'));
  const out = new Set(changed.filter(f => TEST_FILE.test(f) && testFiles.includes(f)));
  /* v6.8.8.8 s10: a test beside the source names it by its own relative path ("./nightReport.mjs"), never by its folder: the
     key "tai-store/nightReport" missed scripts/tai-store/night-report.test.mjs and sleep-read.test.mjs, and CI found them
     (run 49169694697). A test also reads a changed file when it names the file's path relative to its own folder. */
  const sources = changed.filter(f => /\.(ts|tsx|mjs|js|json|swift|css)$/.test(f) && !TEST_FILE.test(f));
  const relative = (t, f) => { const r = posix.relative(posix.dirname(t), f).replace(/\.[a-z]+$/, ''); return r.startsWith('.') ? r : `./${r}`; };
  for (const t of testFiles) {
    let text = ''; try { text = read(t); } catch { continue; }
    if (keys.some(k => text.includes(k)) || sources.some(f => { const r = relative(t, f); return text.includes(`'${r}.`) || text.includes(`"${r}.`) || text.includes(`'${r}'`) || text.includes(`"${r}"`); })) out.add(t);
  }
  return [...out].sort();
}
function listFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.name === 'node_modules' || e.name.startsWith('.')) continue; if (e.isDirectory()) out.push(...listFiles(p)); else out.push(p); }
  return out;
}
/** The commit the push's CI run covers from: the newest commit before HEAD whose message has no skip marker (the branch's
 *  last run; `[skip ci]` pushes after it are covered by the next run, house rule 20). Null when none in the last 300. */
export function lastCiCommit() {
  const log = spawnSync('git', ['log', '--format=%H%x1f%B%x1e', '-n', '300', 'HEAD~1'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (log.status !== 0) return null;
  for (const rec of log.stdout.split('\x1e')) { const [sha, body] = rec.replace(/^\n/, '').split('\x1f'); if (sha && !skipMarkersIn(body).length) return sha.trim(); }
  return null;
}
/** The test files a push meant to run CI must run first: those reading what changed since the branch's last CI run
 *  (committed or not, and new files not yet added). */
export function pushTestFiles() {
  const base = lastCiCommit() ?? '@{upstream}';
  const diff = spawnSync('git', ['diff', '--name-only', base], { encoding: 'utf8' }), added = spawnSync('git', ['ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' });
  const changed = [...new Set([...(diff.status === 0 ? diff.stdout.split('\n') : []), ...(added.status === 0 ? added.stdout.split('\n') : [])].filter(Boolean))];
  const tests = [...listFiles('tests'), ...listFiles('scripts')].filter(f => TEST_FILE.test(f));
  return { base, changed: changed.length, files: testsReadingChanged(changed, tests, read) };
}
function original(path) {
  const r = spawnSync('git', ['show', BASE + ':' + path], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new Error('PREFLIGHT_SOURCE_UNAVAILABLE: ' + path);
  return r.stdout;
}
export function claimsFromSource(path, text) {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
  if (source.parseDiagnostics.length) throw new Error('PREFLIGHT_PARSE: ' + path);
  const claims = [], dynamic = [];
  const unwrap = n => ts.isAsExpression(n) || ts.isParenthesizedExpression(n) || ts.isTypeAssertionExpression(n) ? unwrap(n.expression) : n;
  const values = n => {
    n = unwrap(n);
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
    if (ts.isArrayLiteralExpression(n)) return n.elements.flatMap(values);
    if (n.kind === ts.SyntaxKind.UndefinedKeyword || (ts.isIdentifier(n) && n.text === 'undefined')) return [];
    dynamic.push(n.getText(source)); return [];
  };
  const visit = n => {
    if (ts.isPropertyAssignment(n) && ((ts.isIdentifier(n.name) || ts.isStringLiteral(n.name)) && n.name.text === 'claim')) claims.push(...values(n.initializer));
    ts.forEachChild(n, visit);
  };
  visit(source);
  return { claims: [...new Set(claims)].sort(), dynamic: [...new Set(dynamic)].sort() };
}
export function claimProblems(path, current, baseline, declared, retired = []) {
  return [
    ...current.claims.filter(c => !baseline.claims.includes(c) && !declared.includes(c)).map(c => path + ': undeclared claim ' + c),
    ...current.dynamic.filter(c => !baseline.dynamic.includes(c)).map(c => path + ': new unresolved dynamic claim ' + c),
    ...baseline.claims.filter(c => !current.claims.includes(c) && !retired.includes(c)).map(c => path + ': removed claim requires reviewed supersession ' + c),
  ];
}
/** The retired claims that apply: with no path, the ones retired everywhere (a suite may stop declaring those); with a
 *  test file's path, those plus the ones retired for that file only (v6.8.7.3: `file` on a retirement). */
export function retiredClaimsFor(retired, path) {
  return retired.filter(r => !r.file || (path !== undefined && r.file === path)).map(r => r.claim);
}
/** v6.8.7.3: what the simulator captured (compiler version, whether it compiled, the last 4000 characters of the compiler's
 *  or the simulation's own output). It used to be dropped, so a failed Swift compile said only "Swift compile failed". */
export function nativeEvidence(out) {
  if (!out || typeof out !== 'object') return '';
  const parts = [];
  if (typeof out.compiler === 'string') parts.push('compiler: ' + out.compiler);
  if (typeof out.compiled === 'boolean') parts.push('compiled: ' + out.compiled);
  if (typeof out.output === 'string' && out.output.trim()) parts.push('--- output (last 4000 characters) ---\n' + out.output.trim());
  return parts.length ? '\n' + parts.join('\n') : '';
}
export function validateNativeResult(sim, out) {
  if (!out || out.ran !== true || typeof out.compiler !== 'string' || !Array.isArray(out.rows) || !out.rows.length) throw new Error('PREFLIGHT_NATIVE_NOT_RUN_OR_EMPTY: ' + sim + ' ' + (out?.reason ?? '') + nativeEvidence(out));
  const seen = new Set();
  for (const row of out.rows) {
    const key = row.scenario + ':' + (row.listener ?? '');
    if (typeof row.scenario !== 'string' || seen.has(key)) throw new Error('PREFLIGHT_NATIVE_BAD_SCENARIOS: ' + sim);
    seen.add(key);
  }
  if (sim === 'bargein') {
    const engine = out.rows.filter(r => r.listener === 'voice-turn-engine');
    if (!engine.length) throw new Error('PREFLIGHT_NATIVE_NO_CURRENT_ENGINE');
    const limits = new Set(['Y5-very-quiet-mic-defaults','S8-music-in-room-5s','S8-music-in-room-60s']);
    for (const row of engine) {
      if (row.knownLimit && !limits.has(row.scenario)) throw new Error('PREFLIGHT_NATIVE_NEW_LIMIT: ' + row.scenario);
      if (!row.knownLimit && row.correct !== true) throw new Error('PREFLIGHT_NATIVE_CURRENT_FAILURE: ' + row.scenario);
    }
    for (const [key,count] of [['turnBoundaries',4],['yields',7]]) {
      if (!Array.isArray(out[key]) || out[key].length !== count || out[key].some(r => r.correct !== true)) throw new Error('PREFLIGHT_NATIVE_REQUIRED_SCENARIOS: ' + key);
    }
  } else if (out.rows.some(r => r.correct !== true)) throw new Error('PREFLIGHT_NATIVE_CURRENT_FAILURE: ' + sim);
  return { simulation: sim, compiler: out.compiler, scenarios: out.rows.length, status: 'SCRIPTED_PASS', known_limits: sim === 'bargein' ? out.rows.filter(r => r.listener === 'voice-turn-engine' && r.knownLimit).map(r=>r.scenario) : [], evidence: 'not owner-device or acoustic acceptance' };
}
/** The native simulations and the function each module exports. v6.8.8.5 Gate 0: one list, so the grid's preflight and
 *  the sandbox CI's per-simulation steps (scripts/probe/probes/ci-native-sim.mjs) run the same thing the same way. */
export const NATIVE_SIMULATIONS = Object.freeze({ bargein:'runSim', ambient:'runAmbientSim', 'voice-input':'runVoiceInputSim', shortcuts:'runShortcutsSim', 'screen-geometry':'runScreenGeometrySim', scribe:'runScribeSim', playback:'runPlaybackSim', 'apple-tools':'runAppleToolsSim', vault:'runVaultSim' });
/** Run one native simulation in its own process and judge it (validateNativeResult). Throws with the evidence when it does
 *  not pass. `root` is the repository (default: the current folder, as the grid runs it). */
export function runNativeSimulation(sim, { root = process.cwd(), spawn = spawnSync } = {}) {
  const fn = NATIVE_SIMULATIONS[sim];
  if (!fn) throw new Error('PREFLIGHT_NATIVE_UNKNOWN: ' + sim);
  const code = 'const m=await import("./scripts/tai-native/'+sim+'-sim.mjs"); console.log(JSON.stringify(m.'+fn+'()));';
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
  if (child.status !== 0 || child.signal || child.error) throw new Error('PREFLIGHT_NATIVE_EXECUTION: ' + sim + '\n' + child.stderr);
  let out;
  try { out = JSON.parse(child.stdout); } catch { throw new Error('PREFLIGHT_NATIVE_MALFORMED: ' + sim); }
  return validateNativeResult(sim, out);
}
/**
 * `collectNative` (grid modernization, 2026-11-17): the milestone grid used to stop at the first native simulation that
 * did not pass, before any test ran (attempt 2, run 43738723676). With `collectNative` every simulation is tried and
 * each failure is recorded with its full evidence instead of thrown; the caller must treat any failure as blocking
 * (run-suites.mjs fails the run and the grid's verify step refuses it). What counts as a pass is unchanged.
 * Metadata problems still throw: they mean the test inventory itself is wrong.
 */
export async function runPreflight({ native = false, collectNative = false } = {}) {
  const started = Date.now(), pkg = JSON.parse(read('package.json')), lock = JSON.parse(read('package-lock.json'));
  if (lock.version !== pkg.version || lock.packages?.['']?.version !== pkg.version) throw new Error('PREFLIGHT_VERSION');
  const r = await build({ entryPoints: ['src/utils/bench/suites.ts', 'src/utils/bench/planIntent.ts'], bundle: true, format: 'esm', platform: 'node', outdir: '/unused', write: false });
  const mod = text => import('data:text/javascript;base64,' + Buffer.from(text).toString('base64'));
  const suites = await mod(r.outputFiles.find(f => f.path.endsWith('/suites.js')).text);
  const intent = await mod(r.outputFiles.find(f => f.path.endsWith('/planIntent.js')).text);
  const priorBuild = await build({ stdin: { contents: original('src/utils/bench/planIntent.ts'), resolveDir: resolve('src/utils/bench'), sourcefile: 'planIntent.ts', loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', write: false });
  const priorIntent = await mod(priorBuild.outputFiles[0].text);
  const files = readdirSync('tests', { withFileTypes: true }).filter(d => d.isDirectory() && d.name !== 'support').flatMap(d => readdirSync('tests/' + d.name).map(f => 'tests/' + d.name + '/' + f)).filter(suites.isExecutableTestPath);
  // v6.8.6.4: the development manifest (suites.DEVELOPMENT_RELEASE) is current while package.json keeps the shipped version.
  const manifest = suites.releaseManifest(suites.DEVELOPMENT_RELEASE ?? pkg.version);
  if (!manifest) throw new Error('PREFLIGHT_MANIFEST_MISSING');
  const problems = suites.releaseManifestProblems(manifest, files);
  const baseline = JSON.parse(read('docs/engineering/modernization/BASELINE.json'));
  const expected = new Set(baseline.release_tests.map(f => f.path));
  // Preserve every originally qualified v6.8.6 executable while admitting only
  // *explicitly version-registered* additions. New tests cannot bypass discovery
  // merely because their suite is release blocking; a missing regression
  // registration is a prequalification failure, not a reason to hide a test.
  const currentRegressions = new Set(manifest.newRegressions ?? []);
  for (const p of files) if (!expected.has(p) && !currentRegressions.has(p)) problems.push('unregistered new executable ' + p);
  // v6.8.6.4 Gate 3: a baseline test may be absent only when it is an owner-authorized retirement (suites.RETIRED_TESTS).
  const retired = new Set((suites.RETIRED_TESTS ?? []).map(r => r.file));
  for (const p of expected) if (!files.includes(p) && !retired.has(p)) problems.push('missing protected executable ' + p);
  for (const p of retired) if (files.includes(p)) problems.push('retired test still present ' + p);
  for (const p of currentRegressions) if (!files.includes(p) && !retired.has(p)) problems.push('missing declared current regression ' + p);
  const added = files.filter(p => !expected.has(p));
  const retiredBaseline = [...expected].filter(p => retired.has(p)).length;
  if (files.length !== expected.size - retiredBaseline + added.length) problems.push('protected or added test inventory mismatch');
  // v6.8.6.5 Gate 1b: a claim of a removed feature may leave a baseline test and its suite's declaration (suites.RETIRED_CLAIMS).
  const retiredClaims = retiredClaimsFor(suites.RETIRED_CLAIMS ?? []);
  const retiredFor = path => retiredClaimsFor(suites.RETIRED_CLAIMS ?? [], path);
  for (const [suite, claims] of Object.entries(priorIntent.SUITE_INTENT)) for (const claim of claims) if (!(intent.SUITE_INTENT[suite] ?? []).includes(claim) && !retiredClaims.includes(claim)) problems.push('removed suite declaration requires reviewed supersession: ' + suite + ':' + claim);
  const inherited = [];
  let dynamic = 0;
  for (const path of files) {
    const suite = suites.PERMANENT_SUITES.find(s => path.startsWith('tests/' + s.dir + '/'));
    if (!suite) { problems.push('unregistered suite ' + path); continue; }
    // A new registered test has no baseline file; its claims must be declared
    // in the current suite intent, not invented as a historical baseline.
    const current = claimsFromSource(path, read(path));
    const prior = expected.has(path) ? claimsFromSource(path, original(path)) : { claims: [], dynamic: [] };
    const declared = intent.SUITE_INTENT[suite.id] ?? [];
    problems.push(...claimProblems(path, current, prior, declared, retiredFor(path)));
    dynamic += current.dynamic.length;
    for (const c of current.claims) if (!declared.includes(c)) inherited.push({ path, claim: c, status: 'INHERITED_UNRESOLVED_REGISTRY_BINDING', source: BASE });
  }
  for (const path of baseline.additional_script_tests.map(x => x.path)) if (!existsSync(path)) problems.push('missing script test ' + path);
  // v6.8.8.9 s1 Gate 0.4: every probe command RESUME.md gives Ty names a real stage and real steps of it.
  for (const p of resumeProbeProblems()) problems.push('RESUME.md probe command: ' + p);
  if (problems.length) throw new Error('PREFLIGHT_METADATA:\n' + problems.join('\n'));
  const nativeRows = [];
  if (native) {
    for (const sim of Object.keys(NATIVE_SIMULATIONS)) {
      try { nativeRows.push(runNativeSimulation(sim)); }
      catch (e) {
        if (!collectNative) throw e;
        nativeRows.push({ simulation: sim, status: 'FAIL', error: e.message });
      }
    }
  }
  const receipt = { status: 'PREFLIGHT_METADATA_PASS', assessed_source: spawnSync('git', ['rev-parse','HEAD'], {encoding:'utf8'}).stdout.trim(), original_source: BASE, tests: files.length, inherited_unresolved_bindings: inherited.length, inherited_dynamic_expressions: dynamic, registry_reconciliation: inherited.length || dynamic ? 'PENDING_SEMANTIC_REVIEW; no new unknown or removed binding allowed' : 'COMPLETE', native: native ? nativeRows : 'NOT_RUN', native_failures: nativeRows.filter(r => r.status === 'FAIL').map(r => r.simulation), product_grid: 'NOT_RUN', ms: Date.now() - started };
  console.log(JSON.stringify(receipt, null, 2));
  return receipt;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // --collect-native: try every native simulation and print each failure's evidence (exit 1 if any failed).
  const collectNative = process.argv.includes('--collect-native');
  if (process.argv.includes('--runs-ci')) {
    const head = spawnSync('git', ['log', '-1', '--format=%H%n%B'], { encoding: 'utf8' });
    const [sha, ...body] = String(head.stdout ?? '').split('\n');
    const problem = head.status !== 0 ? 'PREFLIGHT_SKIP_MARKER: the commit message could not be read.' : runsCiProblem(body.join('\n'), sha.slice(0, 8));
    if (problem) { console.error(problem); process.exit(1); }
    // v6.8.8.8 s7B (C1): the repository hygiene check the CI Mac runs first, run here too, so a push meant to run CI is
    // refused before it goes up (run 48997211178 went red on DOC_SIZE alone).
    const hygiene = runsCiHygieneProblem();
    if (hygiene) { console.error(hygiene); process.exit(1); }
    // s9 (Y10): the test files a Sonnet agent runs before this push (house rule 20).
    const push = pushTestFiles();
    console.log(`PUSH_TEST_FILES (${push.files.length}, reading ${push.changed} files changed since ${String(push.base).slice(0, 8)}; run each before the push):\n${push.files.join('\n')}`);
  }
  runPreflight({ native: collectNative || process.argv.includes('--native'), collectNative })
    .then(r => { if (r.native_failures?.length) { for (const n of r.native.filter(x => x.status === 'FAIL')) console.error(n.error); process.exitCode = 1; } })
    .catch(e => { console.error(e.message); process.exitCode = 1; });
}
