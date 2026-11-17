// v6.6.6.6 Gate B — the ONE deterministic suite runner. $0: no provider, no network.
//
//   node scripts/run-suites.mjs                    every permanent suite
//   node scripts/run-suites.mjs --release 6.6.6.6  that release's blocking suites (+ manifest check)
//   node scripts/run-suites.mjs --suite pricing    one suite
//   node scripts/run-suites.mjs --suite pricing gemini   files in that suite matching "gemini"
//
// v6.8.3.2 Gate A (TQE) — developer-gate affordances. Without these flags the
// runner behaves exactly as before: every selected file is compiled and executed.
//
//   --impacted                 run only files a change could affect (vs --changed-since, default HEAD);
//                              the rest are SKIPPED (not claimed), never counted as passed
//   --changed-since <ref>      implies --impacted against <ref>
//   --reuse-passes             reuse a previously OBSERVED PASS whose fingerprint (transitive inputs,
//                              environment, runner, lockfile, whole tree for fs/process tests) is identical
//   --compile-cache            reuse compiled bundles with identical input fingerprints (still executes)
//   --report [--report-dir D]  per-file logs + timing.json/summary.json (default .locai/test-reports/<stamp>)
//   --timeout <sec>            per-file hard timeout (SIGKILL; reported as UNKNOWN, never as a verdict)
//   --analyze                  build the dependency index only (compile, do not execute, claim nothing)
//   --no-cache                 read and write no cache at all
//   --full                     ignore --impacted/--reuse-passes (explicit full execution)
//
// Suites and release manifests are data in src/utils/bench/suites.ts, the same
// module the Test Bench UI reads. This file only lists folders and runs files.
import { readdirSync, readFileSync, existsSync, statSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { statfsSync } from 'node:fs';
import { freemem } from 'node:os';
import { runBundledTest, runBundledTestDetailed, optionsKeyFor } from './run-bundled-test.mjs';
import { NOT_RUN_MACOS, NOT_RUN_MACOS_LABEL, onlySwiftMissing, swiftPresent } from './test-verdict.mjs';
import { RUNNER_VERSION, changedFiles, environmentKey, loadIndex, passFingerprint, recordExecution, reuseDecision, saveIndex, selectImpacted, treeHash } from './test-impact.mjs';

const argv = process.argv.slice(2);
const VALUE_FLAGS = new Set(['release', 'suite', 'changed-since', 'report-dir', 'timeout']);
const flag = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
const has = (n) => argv.includes(`--${n}`);
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--') && VALUE_FLAGS.has(argv[i - 1].slice(2))));

const { PERMANENT_SUITES, releaseManifest, releaseManifestProblems, isExecutableTestPath, UNQUALIFIED_EXIT, KNOWN_NONDETERMINISTIC = [], DEVELOPMENT_RELEASE, requiresSwift = () => false } = await loadSuites();

export function suiteFiles(dir) {
  const root = `tests/${dir}`;
  if (!existsSync(root)) return [];
  return readdirSync(root).sort().map(f => `${root}/${f}`).filter(p => isExecutableTestPath(p) && statSync(p).isFile());
}
const allFiles = () => readdirSync('tests').filter(d => d !== 'support' && statSync(`tests/${d}`).isDirectory())
  .flatMap(d => readdirSync(`tests/${d}`).filter(f => /\.tsx?$/.test(f)).map(f => `tests/${d}/${f}`));

let suites = PERMANENT_SUITES;
let release = flag('release');
if (release === 'current') release = DEVELOPMENT_RELEASE ?? JSON.parse(readFileSync('package.json', 'utf8')).version;
if (release) {
  const m = releaseManifest(release);
  if (!m) { console.error(`No release manifest for ${release} in src/utils/bench/suites.ts`); process.exit(2); }
  const problems = releaseManifestProblems(m, allFiles());
  if (problems.length) { console.error(`Release manifest ${release} is invalid:\n  - ${problems.join('\n  - ')}`); process.exit(2); }
  suites = PERMANENT_SUITES.filter(s => m.releaseBlocking.includes(s.id));
  console.log(`Release ${release}: ${suites.length} release-blocking suites · ${m.newRegressions.length} new regressions`);
}
const only = flag('suite');
if (only) suites = suites.filter(s => s.id === only);
if (!suites.length) { console.error('No suites selected.'); process.exit(2); }
const matchedFiles = suites.flatMap(s => suiteFiles(s.dir)).filter(f => !positional.length || positional.some(p => f.includes(p)));
if (positional.length && !matchedFiles.length) {
  console.error('UNQUALIFIED: requested test filter matched zero files; no PASS is claimed.');
  process.exit(UNQUALIFIED_EXIT);
}
/* Grid modernization (2026-11-17): a native simulation that does not pass no longer stops the grid before any test runs
   (attempt 2 stopped this way, run 43738723676). Every simulation is tried, each failure is printed with its evidence and
   recorded in summary.json (`nativePreflight`), the run's exit is a failure, and the grid's verify step refuses it.
   Metadata problems (a wrong test inventory) still stop here. */
let nativePreflight = null;
if (release) {
  const { runPreflight } = await import('./preflight.mjs');
  const receipt = await runPreflight({ native: true, collectNative: true });
  const failed = receipt.native.filter(r => r.status === 'FAIL');
  nativePreflight = { status: failed.length ? 'FAIL' : 'PASS', simulations: receipt.native.map(r => ({ simulation: r.simulation, status: r.status, compiler: r.compiler, error: r.error })) };
  for (const r of failed) console.error(`\nNATIVE PREFLIGHT FAIL (blocking; the grid continues so every test still reports): ${r.error}`);
}

const full = has('full');
const noCache = has('no-cache');
const since = flag('changed-since');
const impacted = !full && (has('impacted') || since !== undefined);
const reusePasses = !full && !noCache && has('reuse-passes');
const compileCache = !noCache && (has('compile-cache') || reusePasses || impacted);
const analyzeOnly = has('analyze');
const report = has('report') || flag('report-dir') !== undefined;
const timeoutMs = flag('timeout') ? Number(flag('timeout')) * 1000 : 0;
const knownFlaky = KNOWN_NONDETERMINISTIC.map(k => k.file);
const enhanced = impacted || reusePasses || compileCache || analyzeOnly || report || timeoutMs > 0;

/* Legacy path: byte-for-byte the v6.8.3.1 behavior when no Gate A flag is given. */
if (!enhanced) {
  const failed = [];
  const unqualified = [];
  let ran = 0;
  for (const s of suites) {
    const files = suiteFiles(s.dir).filter(f => !positional.length || positional.some(p => f.includes(p)));
    console.log(`\n══ suite ${s.id} — ${s.label} (${files.length} file${files.length === 1 ? '' : 's'}) ══`);
    if (!files.length && !positional.length) { console.error(`  UNQUALIFIED: suite ${s.id} is empty — it cannot pass until populated`); unqualified.push(s.id); continue; }
    for (const f of files) {
      console.log(`\n━━ ${f} ━━`);
      ran++;
      let code = 1;
      try { code = await runBundledTest(f, `${s.id}-${f.replace(/\W+/g, '-')}`); }
      catch (e) { console.error(`  could not build ${f}: ${e?.message ?? e}`); }
      if (code !== 0) failed.push(f);
    }
  }
  if (failed.length) console.log(`\nBench suites: FAILED ${failed.join(', ')}`);
  if (unqualified.length) console.log(`\nBench suites: UNQUALIFIED (empty) ${unqualified.join(', ')}`);
  if (nativePreflight?.status === 'FAIL') console.log(`\nBench suites: NATIVE PREFLIGHT FAILED ${nativePreflight.simulations.filter(x => x.status === 'FAIL').map(x => x.simulation).join(', ')} (blocking)`);
  else if (!failed.length && !unqualified.length) console.log(`\nBench suites: all ${ran} files in ${suites.length} suites passed.`);
  process.exit(failed.length || nativePreflight?.status === 'FAIL' ? 1 : unqualified.length ? UNQUALIFIED_EXIT : 0);
}

// ── Gate A enhanced path ─────────────────────────────────────────────────────
const { version: esbuildVersion } = await import('esbuild');
const env = environmentKey(process.env, esbuildVersion);
const index = noCache ? { version: RUNNER_VERSION, tests: {} } : loadIndex();
if (index.version !== RUNNER_VERSION) { index.version = RUNNER_VERSION; index.tests = {}; }
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const reportDir = report ? (flag('report-dir') ?? join('.locai', 'test-reports', stamp)) : null;
if (reportDir) mkdirSync(join(reportDir, 'logs'), { recursive: true });
const gitOut = (a) => { const r = spawnSync('git', a, { encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
const changed = impacted ? changedFiles('.', since ?? 'HEAD') : null;
const meta = {
  nativePreflight: nativePreflight ?? undefined,
  runner: RUNNER_VERSION, startedAt: new Date().toISOString(), commit: gitOut(['rev-parse', 'HEAD']), dirty: (gitOut(['status', '--porcelain']) ?? '') !== '',
  treeHash: treeHash('.'), env, argv, mode: { impacted, since: since ?? (impacted ? 'HEAD' : null), reusePasses, compileCache, analyzeOnly, noCache, timeoutMs },
  changed: impacted ? changed : undefined, knownNondeterministic: KNOWN_NONDETERMINISTIC,
};
const rows = [];
const counts = { EXECUTED: 0, PASSED: 0, REUSED: 0, SKIPPED: 0, FAILED: 0, UNKNOWN: 0, NOT_RUN: 0, ANALYZED: 0, FLAKY: 0, NOT_RUN_MACOS: 0 };
const swift = swiftPresent();
/* v6.8.3.2 reissue — the grid collects every independent result. An isolated FAIL/UNKNOWN never stops it. The run stops
   early ONLY when continuing would compromise evidence integrity or environment stability (see safetyStop); every file
   not executed after such a stop is recorded NOT RUN with the reason — never a pass, never silently omitted. */
let stopReason = null;
let consecutiveSignals = 0;
const SIGNAL_STOP_AFTER = 3;
function classifyFailure(r, status) {
  if (status === 'PASS') return undefined;
  const text = `${r.buildError ?? ''}\n${r.stderr ?? ''}\n${r.stdout ?? ''}`;
  if (r.buildError) return 'build-failed';
  if (r.timedOut) return 'timeout';
  if (/heap out of memory|Ineffective mark-compacts|Allocation failed/i.test(text)) return 'heap-exhausted';
  if (/\b(EPERM|EACCES)\b/.test(text) && /spawn|execFile|child_process|spawnSync/i.test(text)) return 'process-launch-denied';
  if (/repo-intel failed|Unexpected end of JSON input/.test(text) && preflight.nestedNode !== 'ok') return 'process-launch-denied';
  if (r.signal) return `signal:${r.signal}`;
  return 'assertion';
}
const ENV_CLASSES = new Set(['process-launch-denied', 'heap-exhausted', 'timeout']);
function environmentProbe() {
  const probe = { at: new Date().toISOString(), node: process.version, execPath: process.execPath };
  const n = spawnSync(process.execPath, ['-e', 'process.stdout.write("ok")'], { encoding: 'utf8', timeout: 15000 });
  probe.nestedNode = n.error ? `denied: ${n.error.code ?? n.error.message}` : n.stdout === 'ok' ? 'ok' : `unexpected: status ${n.status} stdout ${JSON.stringify(n.stdout).slice(0, 40)}`;
  try { const st = statfsSync('.'); probe.freeDiskMb = Math.round(st.bavail * st.bsize / 1048576); } catch { probe.freeDiskMb = null; }
  probe.freeMemMb = Math.round(freemem() / 1048576);
  return probe;
}
const preflight = environmentProbe();
function safetyStop(where) {
  if (reportDir) { try { appendFileSync(join(reportDir, '.write-probe'), '.'); } catch (e) { return `evidence directory not writable (${e.code ?? e.message}) ${where}`; } }
  if (consecutiveSignals >= SIGNAL_STOP_AFTER) return `${consecutiveSignals} consecutive test processes were killed by signals — environment unstable ${where}`;
  try { const st = statfsSync('.'); if (st.bavail * st.bsize < 200 * 1048576) return `free disk below 200 MB ${where}`; } catch { /* unknown is not a stop reason */ }
  return null;
}
const unqualified = [];
const writeReceipt = (done) => {
  if (!reportDir) return;
  const summary = { ...meta, finishedAt: done ? new Date().toISOString() : null, complete: done, counts, unqualified, totals: totals(), environment: preflight, stopReason, failureClasses: rows.filter(x => x.failureClass).reduce((m, x) => ({ ...m, [x.failureClass]: (m[x.failureClass] ?? 0) + 1 }), {}) };
  writeFileSync(join(reportDir, 'summary.json'), JSON.stringify(summary, null, 1));
  writeFileSync(join(reportDir, 'timing.json'), JSON.stringify(rows, null, 1));
  if (done) writeFileSync(join(reportDir, 'done.json'), JSON.stringify({ exit: exitCode(), counts }, null, 1));
};
const totals = () => rows.reduce((t, r) => ({ compileMs: t.compileMs + (r.compileMs ?? 0), runMs: t.runMs + (r.runMs ?? 0), totalMs: t.totalMs + (r.totalMs ?? 0) }), { compileMs: 0, runMs: 0, totalMs: 0 });
const exitCode = () => (counts.FAILED || counts.UNKNOWN || counts.NOT_RUN || nativePreflight?.status === 'FAIL') ? 1 : unqualified.length ? UNQUALIFIED_EXIT : 0;
const wall0 = Date.now();

if (impacted) {
  console.log(changed === null
    ? `Impact: ref ${since ?? 'HEAD'} not resolvable — every selected file runs (no narrowing on unknown).`
    : `Impact vs ${since ?? 'HEAD'}: ${changed.length} changed path(s)${changed.length ? ` — ${changed.slice(0, 8).join(', ')}${changed.length > 8 ? ' …' : ''}` : ''}`);
}

for (const s of suites) {
  const files = suiteFiles(s.dir).filter(f => !positional.length || positional.some(p => f.includes(p)));
  console.log(`\n══ suite ${s.id} — ${s.label} (${files.length} file${files.length === 1 ? '' : 's'}) ══`);
  if (!files.length && !positional.length) { console.error(`  UNQUALIFIED: suite ${s.id} is empty — it cannot pass until populated`); unqualified.push(s.id); continue; }
  const selection = impacted ? selectImpacted({ files, changed, index }) : null;
  for (const f of files) {
    const row = { suite: s.id, file: f, kind: f.endsWith('.tsx') ? 'mounted/tsx' : 'node/ts' };
    if (stopReason) {
      Object.assign(row, { status: 'NOT_RUN', reason: `not executed: run stopped early — ${stopReason}` });
      counts.NOT_RUN++; rows.push(row); if (reportDir) appendFileSync(join(reportDir, 'results.ndjson'), `${JSON.stringify(row)}\n`); continue;
    }
    if (selection && !selection.has(f)) {
      Object.assign(row, { status: 'SKIPPED', reason: 'no changed path reaches this file (not claimed)' });
      counts.SKIPPED++; rows.push(row); console.log(`  SKIPPED  ${f} — not impacted (not claimed)`); continue;
    }
    if (selection) row.impactReason = selection.get(f);
    if (reusePasses && !analyzeOnly) {
      const d = reuseDecision(index, f, { env, cwd: '.', knownNondeterministic: knownFlaky, optionsKey: optionsKeyFor(f) });
      if (d.reuse) {
        Object.assign(row, { status: 'REUSED', reason: d.reason, fingerprint: d.fingerprint, originalIdentity: d.originalIdentity });
        counts.REUSED++; rows.push(row); console.log(`  REUSED   ${f} — ${d.reason}`); writeReceipt(false); continue;
      }
      row.reuseRejected = d.reason;
    }
    if (analyzeOnly) {
      const r = await runBundledTestDetailed(f, `${s.id}-${f.replace(/\W+/g, '-')}`, [], { compileCache, previous: index.tests[f], analyzeOnly: true });
      if (r.analysis && !noCache) { const rec = index.tests[f] ?? {}; Object.assign(rec, { inputs: r.analysis.inputs, scope: r.analysis.scope, scopeReasons: r.analysis.scopeReasons, literalTokens: r.analysis.literalTokens, declaredDeps: r.analysis.declaredDeps ?? [], repoWalk: r.analysis.repoWalk, compile: r.compile }); index.tests[f] = rec; }
      Object.assign(row, { status: r.analysis ? 'ANALYZED' : 'UNKNOWN', scope: r.analysis?.scope, inputs: r.analysis?.inputs.length, compileMs: r.compileMs, reason: r.buildError ?? 'dependency graph recorded; not executed, not claimed', dependencies: r.analysis ? { inputs: r.analysis.inputs, scope: r.analysis.scope, scopeReasons: r.analysis.scopeReasons, literalTokens: r.analysis.literalTokens, declaredDeps: r.analysis.declaredDeps ?? [], repoWalk: r.analysis.repoWalk } : undefined });
      r.analysis ? counts.ANALYZED++ : counts.UNKNOWN++; rows.push(row); console.log(`  ${row.status} ${f} — scope ${row.scope ?? '?'} · ${row.inputs ?? 0} inputs`); continue;
    }
    console.log(`\n━━ ${f} ━━${row.impactReason ? `  (impacted: ${row.impactReason})` : ''}`);
    counts.EXECUTED++;
    /* v6.8.7.1 Gate 0: a Swift-only file without a toolchain is NOT RUN (needs macOS) when its only failures are the
       missing toolchain; a failing file is rerun once and, if it then passes, reported FLAKY by name (not a failure). */
    const swiftExcused = requiresSwift(f) && !swift;
    const capture = !!reportDir || swiftExcused;
    const runOnce = () => runBundledTestDetailed(f, `${s.id}-${f.replace(/\W+/g, '-')}`, [], { compileCache, previous: index.tests[f], timeoutMs, capture });
    const statusOf = x => {
      const st = x.buildError ? 'FAILED' : x.exitCode === 0 ? 'PASS' : (x.signal || x.timedOut) ? 'UNKNOWN' : 'FAILED';
      return st === 'FAILED' && swiftExcused && onlySwiftMissing(`${x.stderr ?? ''}${x.stdout ?? ''}`) ? NOT_RUN_MACOS : st;
    };
    let r = await runOnce();
    let status = statusOf(r), flaky = false, firstAttempt = null;
    if (capture && !reportDir) process.stdout.write(`${r.stdout ?? ''}${r.stderr ?? ''}`);
    if (status === 'FAILED' || status === 'UNKNOWN') {
      firstAttempt = { status, exitCode: r.exitCode, signal: r.signal, excerpt: `${r.buildError ?? ''}${r.stderr ?? ''}${r.stdout ?? ''}`.split('\n').filter(l => /fail|error|assert/i.test(l)).slice(0, 6).join('\n').slice(0, 1000) };
      console.log(`  ${f} ${status} once; rerunning it once (v6.8.7.1 rerun-once rule)`);
      const r2 = await runOnce();
      if (capture && !reportDir) process.stdout.write(`${r2.stdout ?? ''}${r2.stderr ?? ''}`);
      const s2 = statusOf(r2);
      if (s2 === 'PASS') { flaky = true; status = 'PASS'; }
      else { r = r2; status = s2; }
    }
    if (status === 'PASS') counts.PASSED++; else counts[status]++;
    if (flaky) { counts.FLAKY++; console.log(`  FLAKY   ${f} failed once and passed on its rerun`); }
    if (status === NOT_RUN_MACOS) console.log(`  ${NOT_RUN_MACOS_LABEL} ${f} — no Swift toolchain here; GitHub's Mac runs it (native-preflight-macos.yml)`);
    consecutiveSignals = r.signal ? consecutiveSignals + 1 : 0;
    const failureClass = classifyFailure(r, status);
    Object.assign(row, {
      status, exitCode: r.exitCode, signal: r.signal, timedOut: r.timedOut, compileMs: r.compileMs, runMs: r.runMs, totalMs: r.totalMs,
      compileCache: r.compileCache, heapLimitMb: r.heapLimitMb, scope: r.analysis?.scope, inputs: r.analysis?.inputs.length, userCpuMs: r.rusage?.userCpuMs ?? null,
      systemCpuMs: r.rusage?.systemCpuMs ?? null, maxRssKb: r.rusage?.maxRssKb ?? null, knownNondeterministic: knownFlaky.includes(f) || undefined,
      flaky: flaky || undefined, firstAttempt: firstAttempt ?? undefined,
      failureClass, environmentSuspect: failureClass ? ENV_CLASSES.has(failureClass) || undefined : undefined,
    });
    if (reportDir) {
      const log = join(reportDir, 'logs', `${f.replace(/\W+/g, '-')}.log`);
      writeFileSync(log, `${r.stdout}${r.stderr ? `\n── stderr ──\n${r.stderr}` : ''}${r.buildError ? `\n── build error ──\n${r.buildError}` : ''}`);
      row.log = log;
      if (status !== 'PASS') row.failureExcerpt = `${r.buildError ?? ''}${r.stderr}${r.stdout}`.split('\n').filter(l => /fail|error|assert|signal|✗|×/i.test(l)).slice(0, 12).join('\n').slice(0, 2000);
      console.log(`  ${status.padEnd(7)} ${f} · compile ${r.compileMs} ms${r.compileCache === 'hit' ? ' (cached)' : ''} · run ${r.runMs} ms${r.signal ? ` · signal ${r.signal}` : ''}${r.timedOut ? ' · TIMEOUT' : ''}`);
    } else if (r.buildError) console.error(`  could not build ${f}: ${r.buildError}`);
    if (!noCache) {
      const fingerprint = r.analysis && r.compile ? passFingerprint({ compile: r.compile, scope: r.analysis.scope, env, declaredDeps: r.analysis.declaredDeps ?? [], cwd: '.' }) : null;
      recordExecution(index, f, { analysis: r.analysis, compile: r.compile, fingerprint, outcome: { status, exitCode: r.exitCode, signal: r.signal, timedOut: r.timedOut, runMs: r.runMs }, knownNondeterministic: knownFlaky, sourceIdentity: { sourceCommit: meta.commit, workingTreeHash: meta.treeHash, dirty: meta.dirty, runId: stamp } });
      saveIndex(index);
    }
    rows.push(row);
    if (reportDir) appendFileSync(join(reportDir, 'results.ndjson'), `${JSON.stringify(row)}\n`);
    writeReceipt(false);
    const stop = safetyStop(`after ${f}`);
    if (stop) { stopReason = stop; console.error(`\n  SAFETY STOP: ${stop}. Remaining files are recorded NOT RUN.`); }
  }
}
if (!noCache) saveIndex(index);
meta.wallMs = Date.now() - wall0;
writeReceipt(true);

const failedFiles = rows.filter(r => r.status === 'FAILED').map(r => r.file);
const notRunFiles = rows.filter(r => r.status === 'NOT_RUN').map(r => r.file);
console.log(`\nEnvironment: nested Node ${preflight.nestedNode} · free disk ${preflight.freeDiskMb ?? '?'} MB · free memory ${preflight.freeMemMb} MB`);
for (const x of rows.filter(x => x.environmentSuspect)) console.log(`  environment-suspect ${x.status} ${x.file} · ${x.failureClass}`);
if (stopReason) console.log(`\nBench suites: STOPPED EARLY — ${stopReason}. NOT RUN ${notRunFiles.length}: ${notRunFiles.slice(0, 20).join(', ')}${notRunFiles.length > 20 ? ' …' : ''}`);
const unknownFiles = rows.filter(r => r.status === 'UNKNOWN').map(r => r.file);
console.log(`\nEXECUTED ${counts.EXECUTED} (PASS ${counts.PASSED}${counts.FLAKY ? `, ${counts.FLAKY} flaky` : ''}${counts.NOT_RUN_MACOS ? ` · ${NOT_RUN_MACOS_LABEL} ${counts.NOT_RUN_MACOS}` : ''}) · REUSED ${counts.REUSED} · SKIPPED (not claimed) ${counts.SKIPPED} · FAILED ${counts.FAILED} · UNKNOWN ${counts.UNKNOWN} · NOT RUN ${counts.NOT_RUN}${analyzeOnly ? ` · ANALYZED ${counts.ANALYZED} (not executed, not claimed)` : ''} · wall ${Math.round(meta.wallMs / 1000)} s`);
if (nativePreflight?.status === 'FAIL') console.log(`\nBench suites: NATIVE PREFLIGHT FAILED ${nativePreflight.simulations.filter(x => x.status === 'FAIL').map(x => x.simulation).join(', ')} (blocking)`);
if (failedFiles.length) console.log(`\nBench suites: FAILED ${failedFiles.join(', ')}`);
if (unknownFiles.length) console.log(`\nBench suites: UNKNOWN (signal/timeout, no verdict) ${unknownFiles.join(', ')}`);
if (unqualified.length) console.log(`\nBench suites: UNQUALIFIED (empty) ${unqualified.join(', ')}`);
if (!failedFiles.length && !unknownFiles.length && !notRunFiles.length && !unqualified.length && !analyzeOnly && nativePreflight?.status !== 'FAIL') {
  console.log(counts.REUSED || counts.SKIPPED
    ? `\nBench suites: ${counts.PASSED} executed passed · ${counts.REUSED} reused (fingerprint-identical prior PASS) · ${counts.SKIPPED} skipped (not claimed). This is a development gate, not a full qualification.`
    : counts.NOT_RUN_MACOS
      ? `\nBench suites: ${counts.PASSED} files passed · ${counts.NOT_RUN_MACOS} ${NOT_RUN_MACOS_LABEL} (not passed, not failed).`
      : `\nBench suites: all ${counts.EXECUTED} files in ${suites.length} suites passed.`);
}
if (reportDir) console.log(`Report: ${reportDir}/summary.json`);
process.exit(analyzeOnly ? (counts.UNKNOWN ? 1 : 0) : exitCode());

async function loadSuites() {
  const esbuild = await import('esbuild');
  const r = await esbuild.build({ entryPoints: ['src/utils/bench/suites.ts'], bundle: true, format: 'esm', platform: 'node', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(r.outputFiles[0].text).toString('base64')}`);
}
