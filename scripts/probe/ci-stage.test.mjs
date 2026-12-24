// v6.8.7.1 owner directive 2026-11-12 — the `ci` stage and failure detail in receipts (Linux CI; fixtures only).
//   node --test scripts/probe/probe.test.mjs   (imports this file)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildReceipt, COMMENT_BUDGET, extractReceipt, payloadHash, privacyFindings, receiptShapeProblems, renderComment, sanitizeResult, scrubText } from './receipt.mjs';
import { KIT_ROOT, loadProbeList, runModuleProbe, runNpmProbe } from './kit.mjs';
import { simFields, metricKey } from './probes/browser-sim-mac.mjs';
import { summarize as quickSummary, carriedFiles, failedFiles, freeGiB } from './probes/ci-quick-lane.mjs';
import { tscErrors, firstError } from './probes/ci-lib.mjs';
import { failedFilesOf } from '../ci-last-failed.mjs';
import { run as runNativeBuild } from './probes/native-apps-build.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false, expectedCommit: 'a'.repeat(40) };
const mac = { macos: '27.2.1', build: '26B131', chip: 'Apple M2 Pro', locaiVersion: '6.8.7', platform: 'darwin' };
const at = ['2026-11-12T10:00:00.000Z', '2026-11-12T10:05:00.000Z'];
const receiptOf = (results, detailFor = () => true) => buildReceipt({ identity, stage: 'ci', probeListSha256: 'c'.repeat(64), mac, results, startedAt: at[0], finishedAt: at[1], detailFor });

test('detail: kept only for a failing or not-run result of a detail probe, scrubbed, and it round-trips the verifier shape', () => {
  const failing = { id: 'browser-sim-mac', status: 'fail', code: 'DIALOG_ANSWERED', metrics: { simSteps: 25 }, detail: { fail1: 'dialogs-refused=DIALOG_ANSWERED', fail1TitleAtLoad: 'Fixture dialogs page cancelled answered:"":string', where: '/Users/ty/LocAI/x.swift', mail: 'ty@example.com', nested: { no: 1 } } };
  const passing = { id: 'design-lint', status: 'pass', code: 'OK', detail: { anything: 'never posted' } };
  const notAllowed = { id: 'mail-reader', status: 'fail', code: 'X', detail: { subject: 'Private' } };
  const r = receiptOf([failing, passing, notAllowed], id => id !== 'mail-reader');
  const [a, b, c] = r.results;
  assert.equal(a.detail.fail1TitleAtLoad, 'Fixture dialogs page cancelled answered:"":string');
  assert.equal(a.detail.where, '[home]/LocAI/x.swift'); assert.equal(a.detail.mail, '[email]'); assert.ok(!('nested' in a.detail));
  assert.ok(!('detail' in b), 'a passing result never carries text'); assert.ok(!('detail' in c), 'a probe without "detail": true never carries text');
  assert.deepEqual(receiptShapeProblems(r), []);
  assert.equal(r.payloadSha256, payloadHash(r));
  /* v6.8.8.5 session 2 (Gate B, B2): only a probe marked detailOnPass (detailFor returns 'always') keeps its scrubbed detail on a pass row. */
  const kept = receiptOf([{ id: 'ci-model-integration', status: 'pass', code: 'OK', detail: { model1: 'gpt-9', model1Result: 'passed', where: '/Users/ty/x' } }, passing], id => id === 'ci-model-integration' ? 'always' : true);
  assert.deepEqual(kept.results[0].detail, { model1: 'gpt-9', model1Result: 'passed', where: '[home]/x' }, 'a pass of a detailOnPass probe carries its detail, scrubbed');
  assert.ok(!('detail' in kept.results[1]), 'any other passing result still carries no text');
  assert.deepEqual(receiptShapeProblems(kept), []);
  const comment = renderComment(r);
  assert.deepEqual(privacyFindings(comment), [], 'scrubbed detail never trips the post-time privacy check');
  assert.match(comment, /\*\*Failure detail\*\*/); assert.match(comment, /fail1TitleAtLoad: Fixture dialogs page cancelled answered/);
  assert.deepEqual(extractReceipt(comment).receipt, r);
  // Tampering: a detail string that was not scrubbed is a shape problem.
  const bad = structuredClone(r); bad.results[0].detail.where = '/Users/ty/secret';
  assert.ok(receiptShapeProblems(bad).includes('RESULT_SHAPE:browser-sim-mac'));
  // The old rule stands: string metrics are still dropped.
  assert.deepEqual(sanitizeResult('x', { status: 'fail', code: 'X', metrics: { transcript: 'hello', n: 2 } }, { allowDetail: true }).metrics, { n: 2 });
});

test('scrubText is idempotent and caps length', () => {
  const s = scrubText(`/home/runner/work ~/Library ${'x'.repeat(400)} Bearer abcdefghijklmnopq`);
  assert.equal(scrubText(s), s); assert.ok(s.length <= 240); assert.ok(s.startsWith('[home]/work [home]/Library'));
});

test('a receipt stays under the comment budget: passing metrics go first, then the longest detail', () => {
  const big = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`.padEnd(3, 'x'), status: i % 2 ? 'pass' : 'fail', code: 'X', metrics: Object.fromEntries(Array.from({ length: 64 }, (_, k) => [`m${k}`, k])), detail: Object.fromEntries(Array.from({ length: 48 }, (_, k) => [`d${k}`, 'y'.repeat(230)])) }));
  const r = receiptOf(big);
  assert.ok(renderComment(r).length <= COMMENT_BUDGET);
  assert.deepEqual(receiptShapeProblems(r), []);
  assert.equal(r.results[0].code, 'X'); assert.equal(r.counts.fail, 20);
});

test('npm probe: a failure carries the first error line, the last line and the exit code', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-npm-'));
  try {
    const spawnImpl = () => {
      const c = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
      c.stdout.pipe = () => {}; c.stderr.pipe = () => {};
      setTimeout(() => { c.stdout.emit('data', 'checking 412 files\nsrc/a.tsx: error: raw <input type="checkbox">\n'); c.stderr.emit('data', '1 design violation\n'); c.emit('close', 1); }, 5);
      return c;
    };
    const r = await runNpmProbe({ script: 'check:design', timeoutSec: 5 }, { root: dir, logFile: join(dir, 'log'), spawnImpl });
    assert.equal(r.code, 'EXIT_1'); assert.equal(r.detail.firstError, 'src/a.tsx: error: raw <input type="checkbox">'); assert.equal(r.detail.lastLine, '1 design violation'); assert.equal(r.detail.exitCode, 1);
    // The log exists as soon as the result does, and a log that cannot be written does not lose the result.
    assert.ok(existsSync(join(dir, 'log')));
    assert.equal((await runNpmProbe({ script: 'check:design', timeoutSec: 5 }, { root: dir, logFile: join(dir, 'gone', 'log'), spawnImpl })).code, 'EXIT_1');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('npm probe: 3 MB of output never stalls it, and a writable log holds all of it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-npm-big-'));
  try {
    const bytes = 3 * 2 ** 20, end = '\nlast words\n';
    const spawnImpl = (_cmd, _args, opts) => spawn(process.execPath, ['-e', `process.stdout.write('x'.repeat(${bytes}) + ${JSON.stringify(end)}); process.exitCode = 3;`], opts);
    const probe = logFile => runNpmProbe({ script: 'check:design', timeoutSec: 20 }, { root: dir, logFile, spawnImpl });
    const unwritable = await probe(join(dir, 'gone', 'log'));
    assert.equal(unwritable.code, 'EXIT_3', 'its own result, not TIMEOUT');
    assert.equal(unwritable.detail.lastLine, 'last words');
    // The command ends with the whole output still on its way to the log.
    const atOnce = () => {
      const c = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter(), kill() {} });
      setImmediate(() => { c.stdout.emit('data', 'x'.repeat(bytes) + end); c.emit('close', 3); });
      return c;
    };
    const log = join(dir, 'log');
    assert.equal((await runNpmProbe({ script: 'check:design', timeoutSec: 20 }, { root: dir, logFile: log, spawnImpl: atOnce })).code, 'EXIT_3');
    assert.equal(statSync(log).size, bytes + end.length, 'all of it is there when the result arrives');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('module probe: a timeout or a throw still says where it was (last event, notes)', async () => {
  const hang = { run: async ctx => { ctx.event('waiting for LocAI Browser to answer open'); ctx.note('port', 51234); await new Promise(() => {}); } };
  const keepAlive = setInterval(() => {}, 1000);   // the kit's timer is unref'd; keep the loop alive for the test
  const t = await runModuleProbe({ module: 'x', timeoutSec: 0.05 }, {}, { load: async () => hang }).finally(() => clearInterval(keepAlive));
  assert.equal(t.code, 'TIMEOUT'); assert.equal(t.detail.lastEvent, 'waiting for LocAI Browser to answer open'); assert.equal(t.detail.port, 51234); assert.ok(t.detail.lastEventAgoMs >= 0);
  const boom = { run: async ctx => { ctx.event('reading fixture'); throw new Error('ENOENT fixture.html'); } };
  const b = await runModuleProbe({ module: 'x', timeoutSec: 5 }, {}, { load: async () => boom });
  assert.equal(b.code, 'PROBE_THREW'); assert.match(b.detail.error, /ENOENT fixture\.html/); assert.equal(b.detail.lastEvent, 'reading fixture');
});

test('browser-sim-mac: valid metric keys, and each failing step names itself and its own explanation', () => {
  assert.equal(metricKey('open-search-results', 'loadMs'), 'openSearchResultsLoadMs');
  const sim = { steps: [
    { id: 'build', status: 'pass', code: 'BUILT', metrics: { ms: 4000 } },
    { id: 'dialogs-refused', status: 'fail', code: 'DIALOG_ANSWERED', metrics: { alerts: 1, confirms: 1, prompts: 1 }, detail: { titleAtLoad: 'Fixture dialogs page cancelled answered:"":string', titleNow: 'x' } },
  ] };
  const { metrics, detail } = simFields(sim);
  const r = sanitizeResult('browser-sim-mac', { status: 'fail', code: 'DIALOG_ANSWERED', metrics, detail }, { allowDetail: true });
  assert.deepEqual(Object.keys(r.metrics).sort(), Object.keys(metrics).sort(), 'no metric is dropped by the receipt rules');
  assert.equal(r.metrics.dialogsRefusedPrompts, 1);
  assert.equal(r.detail.fail1, 'dialogs-refused=DIALOG_ANSWERED'); assert.equal(r.detail.fail1TitleAtLoad, 'Fixture dialogs page cancelled answered:"":string');
});

test('quick lane summary: verdict, counts, escalations and each failing file with its first assertion and last line', () => {
  const s = quickSummary({ verdict: 'FAIL', escalations: [{ code: 'E1' }, { code: 'E1' }, { code: 'UNCOVERED' }], deferred: 2, rows: [
    { file: 'tests/live-session/apple-bridge.ts', status: 'FAILED', firstAssertion: 'Error: timed out: mic granted', lastLine: 'Error: timed out: mic granted', timedOut: false },
    { file: 'tests/a.ts', status: 'PASS' }, { file: 'tests/b.ts', status: 'FLAKY' }] });
  assert.deepEqual(s.metrics, { files: 3, passed: 1, failed: 1, flaky: 1, known: 0, notRunMacos: 0, escalations: 3, deferred: 2 });
  assert.equal(s.detail.escalationCodes, 'E1,UNCOVERED'); assert.equal(s.detail.fail1, 'tests/live-session/apple-bridge.ts'); assert.equal(s.detail.fail1Assertion, 'Error: timed out: mic granted'); assert.equal(s.detail.flaky, 'tests/b.ts');
  assert.equal(s.detail.fail1Waiting, 'timed out: mic granted', 'v6.8.7.1.1: what a timed-out wait waited for, on its own line');
});

test('typecheck parsing and first error line', () => {
  assert.deepEqual(tscErrors('src/a.ts(3,7): error TS2322: Type \'string\' is not assignable to type \'number\'.\nfoo'), [{ file: 'src/a.ts', line: 3, code: 'TS2322', message: 'Type \'string\' is not assignable to type \'number\'.' }]);
  assert.equal(firstError('ok\nFAIL v1.x — expected 2\nmore'), 'FAIL v1.x — expected 2');
});

test('native build probe: names the app, its compiler error lines and the toolchain', async () => {
  const build = async () => ({ ok: false, toolchain: { swiftVersion: 'Apple Swift version 6.4', sdkVersion: '27.2', signing: { identity: 'ad-hoc' } }, apps: {
    voice: { built: true, skipped: true }, senses: { built: true, ms: 9000, rebuildReason: 'os' },
    browser: { built: false, ms: 3000, compilerExit: 1, error: 'Swift compile failed; compilerOutput has the details.', compilerOutput: 'note: x\n~/LocAI/scripts/tai-native/Browser/BrowserModule.swift:12:5: error: cannot find WKFoo in scope\n' } } });
  const r = await runNativeBuild({ root: KIT_ROOT }, { build });
  assert.equal(r.status, 'fail'); assert.equal(r.metrics.browserBuilt, false); assert.equal(r.metrics.browserCompilerExit, 1); assert.equal(r.metrics.voiceSkipped, true);
  assert.match(r.detail.browserCompilerError1, /BrowserModule\.swift:12:5: error: cannot find WKFoo/); assert.equal(r.detail.sensesRebuildReason, 'os');
  const clean = sanitizeResult('native-apps-build', r, { allowDetail: true });
  assert.deepEqual(privacyFindings(JSON.stringify(clean)), []);
});

test('the ci and sandbox-ci stages: every directive step, detail on, and sandbox-ci without anything needing Apple\'s model, audio or Ty', () => {
  const { list } = loadProbeList(KIT_ROOT);
  const ci = list.stages.ci, sb = list.stages['sandbox-ci'];
  for (const id of ['ci-typecheck', 'ci-build', 'native-apps-build', 'browser-sim-mac', 'ci-quick-lane', ...list.stages['browse-a']]) assert.ok(ci.includes(id), `ci runs ${id}`);
  for (const id of ci) assert.equal(list.probes[id].detail === true || id === 'kit-self-check', true, `${id} reports failure detail`);
  for (const id of ['locai-launcher', 'capture-shield-gallery']) assert.ok(!sb.includes(id), `sandbox-ci leaves out ${id}`);
  // v6.8.8.5 Gate X (X5, 40e1c693) added the CI VM browser lane to sandbox-ci only: every `ci-browser-` step, and none in ci.
  const browser = sb.filter(id => id.startsWith('ci-browser-'));
  assert.deepEqual(browser.slice().sort(), ['ci-browser-hub-entry', 'ci-browser-ownership']);
  assert.ok(!ci.some(id => id.startsWith('ci-browser-')), 'ci has no browser-lane step');
  assert.deepEqual(sb.filter(id => !id.startsWith('ci-browser-')), ci.filter(id => !['locai-launcher', 'capture-shield-gallery'].includes(id)));
  assert.equal(JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8')).probes['native-apps-build'].kind, 'module');
});

/* v6.8.8.11: the quick lane is the Swift tests' only owner; a second step ran them all again on every push. */
test('every stage names only listed steps, and neither ci nor sandbox-ci runs the Swift tests outside the quick lane', () => {
  const { list } = loadProbeList(KIT_ROOT);
  for (const [stage, ids] of Object.entries(list.stages)) for (const id of ids) assert.ok(list.probes[id], `${stage} names ${id}, which is not in the list`);
  for (const stage of ['ci', 'sandbox-ci']) {
    assert.ok(list.stages[stage].includes('ci-quick-lane'), `${stage} runs the quick lane`);
    for (const id of list.stages[stage]) {
      const { module } = list.probes[id];
      assert.ok(!/swift[-_]?tests?/i.test(id), `${stage}: ${id}`);
      if (module) assert.doesNotMatch(readFileSync(join(KIT_ROOT, module), 'utf8'), /REQUIRES_SWIFT_TESTS|requiresSwiftFiles/, `${stage}: ${id} runs the Swift tests itself`);
    }
  }
});

/* ci-build passes --typechecked, so its build does not typecheck: ci-typecheck has to have, and to have stopped the stage. */
test('every stage with ci-build runs ci-typecheck before it, and a failed typecheck stops the stage', () => {
  const { list } = loadProbeList(KIT_ROOT);
  const stages = Object.entries(list.stages).filter(([, ids]) => ids.includes('ci-build'));
  assert.ok(stages.length >= 2);
  for (const [stage, ids] of stages) assert.ok(ids.includes('ci-typecheck') && ids.indexOf('ci-typecheck') < ids.indexOf('ci-build'), stage);
  assert.equal(list.probes['ci-typecheck'].stopsStageOnFail, true);
});

test('build-local typechecks unless it is told --typechecked', () => {
  // The real script in a made-up root whose tsc, Vite wrapper and checks only say that they ran.
  const dir = mkdtempSync(join(tmpdir(), 'locai-build-'));
  try {
    const put = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
    put('scripts/build-local.mjs', readFileSync(join(KIT_ROOT, 'scripts/build-local.mjs'), 'utf8'));
    put('scripts/native-preflight.mjs', 'export async function nativePreflight() {}\n');
    put('scripts/check-version.mjs', '');
    put('scripts/with-app-env.mjs', "console.log('vite ran');\n");
    put('node_modules/typescript/package.json', '{}');
    put('node_modules/typescript/bin/tsc', "console.log('tsc ran ' + process.argv.slice(2).join(' '));\n");
    put('node_modules/vite/package.json', '{}');
    const build = (...args) => spawnSync(process.execPath, [join(dir, 'scripts/build-local.mjs'), ...args], { encoding: 'utf8' }).stdout.trim().split('\n');
    assert.deepEqual(build(), ['tsc ran -b', 'vite ran']);
    assert.deepEqual(build('--typechecked'), ['vite ran']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('v6.8.7.1.2 quick lane: a Python traceback\'s last line (the exception) is in the receipt detail', async () => {
  const { tracebackLastLine } = await import('../test-verdict.mjs');
  const out = 'starting worker\nTraceback (most recent call last):\n  File "/Users/runner/w/scripts/locai-qwen-worker.py", line 305, in vision_probe_images\n    from PIL import Image, ImageDraw\nModuleNotFoundError: No module named \'PIL\'\nnot ok 1 - Qwen ready';
  assert.equal(tracebackLastLine(out), "ModuleNotFoundError: No module named 'PIL'");
  assert.equal(tracebackLastLine('FAIL x — expected 1'), null);
  const { detail } = quickSummary({ verdict: 'FAIL', rows: [{ file: 'tests/live-session/v684-qwen-runtime.ts', status: 'FAILED', firstAssertion: 'FAIL a', lastLine: 'b', traceback: tracebackLastLine(out) }] });
  assert.equal(detail.fail1Traceback, "ModuleNotFoundError: No module named 'PIL'");
});

test('ci-quick-lane: the timed-out wait comes from the full output, past the capped assertion line (v6.8.7.2)', async () => {
  const { timedOutWait } = await import('../test-verdict.mjs');
  const long = `FAIL v683.b.apple_end_to_end — ${'claim, '.repeat(40)}: timed out: TAI speaking (state thinking; turns 1; last events: a, b)`;
  assert.equal(timedOutWait(long), 'timed out: TAI speaking (state thinking; turns 1; last events: a, b)');
  assert.equal(timedOutWait('all good'), null);
});

// Grid modernization (2026-11-17, Ty's answer 6a): the sandbox plans the quick lane against the push's "before".
// v6.8.8.3 corrective G5: the branch's last green run (an ancestor of HEAD) comes first.
test('quick lane base: green (ancestor of HEAD) first, then the push before, then origin/main (null); junk refused', async () => {
  const { quickLaneBase } = await import('./probes/ci-quick-lane.mjs');
  const { spawnSync } = await import('node:child_process');
  const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' }).stdout.trim();
  const head = git(KIT_ROOT, 'rev-parse', 'HEAD'), parent = git(KIT_ROOT, 'rev-parse', 'HEAD~1');
  assert.deepEqual(quickLaneBase({ LOCAI_QUICK_BASE: head }, KIT_ROOT), { sha: head, from: 'before' });
  assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: parent, LOCAI_QUICK_BASE: head }, KIT_ROOT), { sha: parent, from: 'green' }, 'green wins over the before');
  assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: parent }, KIT_ROOT), { sha: parent, from: 'green' }, 'green alone');
  assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: ` ${head}\n`, LOCAI_QUICK_BASE: parent }, KIT_ROOT), { sha: head, from: 'green' }, 'trimmed');
  for (const bad of ['0'.repeat(40), 'f'.repeat(40), 'abc123', parent.toUpperCase(), 'main; rm -rf /', '$(touch /tmp/x)', `${parent}; id`, '--help', '']) {
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: bad, LOCAI_QUICK_BASE: head }, KIT_ROOT), { sha: head, from: 'before' }, `bad green ${JSON.stringify(bad)} falls back to the before`);
    assert.equal(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: bad }, KIT_ROOT), null, `bad green alone ${JSON.stringify(bad)}`);
    assert.equal(quickLaneBase({ LOCAI_QUICK_BASE: bad }, KIT_ROOT), null, `bad before ${JSON.stringify(bad)}`);
  }
  assert.equal(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: '0'.repeat(40), LOCAI_QUICK_BASE: '0'.repeat(40) }, KIT_ROOT), null, 'first push of a branch');
  assert.equal(quickLaneBase({}, KIT_ROOT), null);
  // A green commit in the checkout but not an ancestor of HEAD (a sibling branch): the before is used. Throwaway repo.
  const dir = mkdtempSync(join(tmpdir(), 'locai-base-'));
  try {
    git(dir, 'init', '-q', '-b', 'main'); git(dir, 'commit', '-q', '--allow-empty', '-m', 'a');
    const a = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'b');
    git(dir, 'checkout', '-q', '-b', 'side', a); git(dir, 'commit', '-q', '--allow-empty', '-m', 'c'); const c = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', 'main');   // HEAD = b; c is not its ancestor
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: c, LOCAI_QUICK_BASE: a }, dir), { sha: a, from: 'before' }, 'not an ancestor of HEAD');
    assert.equal(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: c }, dir), null, 'not an ancestor, no before');
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: a, LOCAI_QUICK_BASE: c }, dir), { sha: a, from: 'green' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('quick lane base: `none` plans from where the branch left main (fork), else the before; a usable green still wins; baseCovers', async () => {
  const { quickLaneBase, baseCovers, BASE_WORDS } = await import('./probes/ci-quick-lane.mjs');
  const { spawnSync } = await import('node:child_process');
  const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8' }).stdout.trim();
  const dir = mkdtempSync(join(tmpdir(), 'locai-fork-'));
  try {
    git(dir, 'init', '-q', '-b', 'main'); git(dir, 'commit', '-q', '--allow-empty', '-m', 'a');
    const a = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', '-b', 'work'); git(dir, 'commit', '-q', '--allow-empty', '-m', 'b'); const b = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'commit', '-q', '--allow-empty', '-m', 'c'); const c = git(dir, 'rev-parse', 'HEAD');
    // No origin/main yet: `none` falls back to the push's before (or null).
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: 'none', LOCAI_QUICK_BASE: c }, dir), { sha: c, from: 'before' }, 'none without origin/main: the before');
    assert.equal(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: 'none' }, dir), null, 'none without origin/main or before');
    git(dir, 'update-ref', 'refs/remotes/origin/main', a);
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: 'none', LOCAI_QUICK_BASE: c }, dir), { sha: a, from: 'fork' }, 'none with origin/main: the merge-base, not the before');
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: 'none' }, dir), { sha: a, from: 'fork' }, 'none alone');
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: b, LOCAI_QUICK_BASE: c }, dir), { sha: b, from: 'green' }, 'a usable green wins');
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_BASE: c }, dir), { sha: c, from: 'before' }, 'no green variable: the before, fork unused');
    assert.deepEqual(quickLaneBase({ LOCAI_QUICK_GREEN_BASE: '', LOCAI_QUICK_BASE: c }, dir), { sha: c, from: 'before' }, 'empty green (history unreadable): the before');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(baseCovers({ sha: 'x', from: 'green' }), true);
  assert.equal(baseCovers({ sha: 'x', from: 'fork' }), true);
  assert.equal(baseCovers({ sha: 'x', from: 'before' }), false, 'a push before covers that push alone');
  assert.equal(baseCovers(null), true, 'origin/main covers it all');
  assert.deepEqual(Object.keys(BASE_WORDS).sort(), ['before', 'fork', 'green']);
});

test('ci-quick-lane metrics: baseLastGreen and slow1Ms..slow20Ms (slowest first, numbers only) survive the receipt', async () => {
  const { summarize } = await import('./probes/ci-quick-lane.mjs');
  const rows = Array.from({ length: 25 }, (_, i) => ({ file: `tests/t${i}.ts`, status: 'PASS', ms: (i * 37) % 101 + 1 })).concat([{ file: 'tests/noms.ts', status: 'PASS' }, { file: 'tests/nan.ts', status: 'PASS', ms: 'x' }]);
  const s = summarize({ verdict: 'PASS', rows });
  assert.equal(s.metrics.files, 27);
  // run() adds these on top of summarize(); mirror its rule.
  const metrics = { ...s.metrics, ms: 1234, baseLastGreen: 1 };
  rows.filter(x => Number.isFinite(x.ms)).sort((a, b) => b.ms - a.ms).slice(0, 20).forEach((x, i) => { metrics[`slow${i + 1}Ms`] = x.ms; });
  const slow = Array.from({ length: 20 }, (_, i) => metrics[`slow${i + 1}Ms`]);
  assert.ok(!('slow21Ms' in metrics));
  assert.deepEqual(slow, rows.map(r => r.ms).filter(Number.isFinite).sort((a, b) => b - a).slice(0, 20), 'slowest first');
  assert.ok(Object.values(metrics).every(Number.isFinite) && Object.keys(metrics).length <= 64);
  const r = receiptOf([{ id: 'ci-quick-lane', status: 'pass', code: 'OK', metrics }]);
  assert.deepEqual(r.results[0].metrics, metrics, 'the receipt keeps every metric');
  assert.deepEqual(receiptShapeProblems(r), []);
});

// v6.8.8.5 Gate 0: the preflight and the native simulations as named sandbox-ci steps (v6.8.8.13 s1 adds LocAI Vault's: five).
const NATIVE_STEPS = { 'ci-native-bargein': 'bargein', 'ci-native-ambient': 'ambient', 'ci-native-voice-input': 'voice-input', 'ci-native-shortcuts': 'shortcuts', 'ci-native-vault': 'vault' };

test('v6.8.8.5 G0: ci and sandbox-ci both run the preflight and the five native simulations, detail on, each naming a real simulation', async () => {
  const { NATIVE_SIMULATIONS } = await import('../preflight.mjs');
  const { list } = loadProbeList(KIT_ROOT);
  for (const stage of ['ci', 'sandbox-ci']) {
    const ids = list.stages[stage];
    for (const id of ['ci-preflight', ...Object.keys(NATIVE_STEPS)]) {
      assert.ok(ids.includes(id), `${stage} runs ${id}`);
      assert.equal(list.probes[id].detail, true, `${id} reports failure detail`);
    }
    assert.ok(Object.keys(NATIVE_STEPS).every(id => ids.indexOf(id) < ids.indexOf('ci-quick-lane')), `${stage}: native steps come before the quick lane`);
  }
  for (const [id, sim] of Object.entries(NATIVE_STEPS)) {
    assert.ok(Object.hasOwn(NATIVE_SIMULATIONS, list.probes[id].simulation), `${id} names a known simulation`);
    assert.equal(list.probes[id].simulation, sim);
  }
  const named = Object.entries(list.probes).filter(([, d]) => d.module === 'scripts/probe/probes/ci-native-sim.mjs').map(([, d]) => d.simulation).sort();
  assert.deepEqual(named, ['ambient', 'bargein', 'shortcuts', 'vault', 'voice-input']);
  const sb = list.stages['sandbox-ci'], ci = list.stages.ci;
  assert.deepEqual(sb.filter(id => !id.startsWith('ci-browser-')), ci.filter(id => !['locai-launcher', 'capture-shield-gallery'].includes(id)));
});

test('v6.8.8.5 G0: probeListProblems rejects a bad simulation value and accepts a good one', async () => {
  const { probeListProblems } = await import('./kit.mjs');
  const make = simulation => ({ trackingIssue: null, probes: { 'ci-x': { kind: 'module', module: 'scripts/probe/probes/ci-native-sim.mjs', platform: 'any', timeoutSec: 60, detail: true, simulation } }, stages: { 'sandbox-ci': ['ci-x'] } });
  assert.deepEqual(probeListProblems(make('voice-input')), []);
  for (const bad of ['Bargein', '../x', 'a b', 'x', 5, null, '']) assert.ok(probeListProblems(make(bad)).some(p => /simulation must be a simulation name/.test(p)), `rejects ${JSON.stringify(bad)}`);
  assert.deepEqual(probeListProblems(loadProbeList(KIT_ROOT).list), [], 'the shipped list is valid');
});

test('v6.8.8.5 G0 ci-preflight: pass reads the test count; a metadata failure names each problem; a timeout is TIMEOUT', async () => {
  const { run, preflightProblems } = await import('./probes/ci-preflight.mjs');
  const ctx = { root: KIT_ROOT };
  const pass = await run(ctx, { exec: async () => ({ code: 0, output: 'noise\n' + JSON.stringify({ status: 'PREFLIGHT_METADATA_PASS', tests: 123 }, null, 2), timedOut: false, ms: 50 }) });
  assert.equal(pass.status, 'pass'); assert.equal(pass.metrics.tests, 123);
  let called;
  await run(ctx, { exec: async (cmd, args) => { called = [cmd, args]; return { code: 0, output: '{}', timedOut: false, ms: 1 }; } });
  assert.equal(called[0], process.execPath); assert.ok(called[1][0].endsWith('preflight.mjs'));
  const fail = await run(ctx, { exec: async () => ({ code: 1, output: 'PREFLIGHT_METADATA:\nunregistered new executable tests/a/x.ts\nmissing declared current regression tests/b/y.ts\n', timedOut: false, ms: 70 }) });
  assert.equal(fail.status, 'fail'); assert.equal(fail.code, 'PREFLIGHT_METADATA'); assert.equal(fail.metrics.problems, 2);
  assert.equal(fail.detail.problem1, 'unregistered new executable tests/a/x.ts'); assert.equal(fail.detail.problem2, 'missing declared current regression tests/b/y.ts'); assert.ok(!('problem3' in fail.detail));
  assert.deepEqual(preflightProblems('PREFLIGHT_VERSION\n'), ['PREFLIGHT_VERSION']);
  const other = await run(ctx, { exec: async () => ({ code: 1, output: 'PREFLIGHT_VERSION\n', timedOut: false, ms: 5 }) });
  assert.equal(other.code, 'PREFLIGHT_VERSION');
  const slow = await run(ctx, { exec: async () => ({ code: null, output: '', timedOut: true, ms: 600000 }) });
  assert.equal(slow.status, 'fail'); assert.equal(slow.code, 'TIMEOUT');
});

test('v6.8.8.5 G0 nativeChanged: a changed native file, no change, an unreadable diff (counts as changed), and the origin/main base text', async () => {
  const { nativeChanged, NATIVE_PATH } = await import('./probes/ci-native-sim.mjs');
  assert.equal(NATIVE_PATH, 'scripts/tai-native/');
  let args;
  const changed = nativeChanged(KIT_ROOT, {}, a => { args = a; return { status: 0, stdout: 'scripts/tai-native/bargein-sim.mjs\nscripts/tai-native/x.swift\n' }; });
  assert.equal(changed.changed, true); assert.equal(changed.files, 2); assert.match(changed.base, /origin\/main/);
  assert.ok(args.includes('scripts/tai-native/'), 'the diff is limited to the native folder');
  const same = nativeChanged(KIT_ROOT, {}, () => ({ status: 0, stdout: '' }));
  assert.equal(same.changed, false); assert.equal(same.files, 0);
  const unreadable = nativeChanged(KIT_ROOT, {}, () => ({ status: 1, stdout: '', stderr: 'bad revision' }));
  assert.equal(unreadable.changed, true); assert.match(unreadable.base, /unreadable/);
});

test('v6.8.8.5 G0 ci-native-sim run: unchanged is not-applicable and runs nothing; changed passes with scenarios; a failure names the simulation; no name fails', async () => {
  const { run } = await import('./probes/ci-native-sim.mjs');
  let ran = 0;
  const step = { simulation: 'bargein' };
  const na = await run({ root: KIT_ROOT, step }, { changed: () => ({ changed: false, base: 'origin/main', files: 0 }), runSim: () => { ran++; } });
  assert.equal(na.status, 'not-applicable'); assert.equal(na.code, 'NATIVE_UNCHANGED'); assert.equal(na.detail.base, 'origin/main'); assert.equal(ran, 0, 'runSim is never called');
  let got;
  const ok = await run({ root: KIT_ROOT, step: { simulation: 'ambient' } }, { changed: () => ({ changed: true, base: 'x', files: 1 }), runSim: (sim, o) => { got = [sim, o.root]; return { simulation: sim, scenarios: 9, status: 'SCRIPTED_PASS', known_limits: ['a'] }; } });
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.scenarios, 9); assert.equal(ok.metrics.knownLimits, 1); assert.deepEqual(got, ['ambient', KIT_ROOT]);
  const bad = await run({ root: KIT_ROOT, step }, { changed: () => ({ changed: true, base: 'x', files: 1 }), runSim: () => { throw new Error('PREFLIGHT_NATIVE_CURRENT_FAILURE: bargein\nAssertionError: expected yield\nlast line'); } });
  assert.equal(bad.status, 'fail'); assert.equal(bad.code, 'NATIVE_CURRENT_FAILURE'); assert.equal(bad.detail.simulation, 'bargein'); assert.equal(bad.detail.lastLine, 'last line');
  const none = await run({ root: KIT_ROOT }, { changed: () => ({ changed: true }), runSim: () => { ran++; } });
  assert.equal(none.status, 'fail'); assert.equal(none.code, 'NO_SIMULATION_NAMED');
});

test('v6.8.8.5 G0 runNativeSimulation: unknown, failed process, malformed output, and a valid result', async () => {
  const { runNativeSimulation } = await import('../preflight.mjs');
  const spawnOf = r => () => r;
  assert.throws(() => runNativeSimulation('nope', { spawn: spawnOf({}) }), /PREFLIGHT_NATIVE_UNKNOWN/);
  assert.throws(() => runNativeSimulation('shortcuts', { spawn: spawnOf({ status: 1, stdout: '', stderr: 'boom' }) }), /PREFLIGHT_NATIVE_EXECUTION: shortcuts\nboom/);
  assert.throws(() => runNativeSimulation('shortcuts', { spawn: spawnOf({ status: 0, stdout: 'not json', stderr: '' }) }), /PREFLIGHT_NATIVE_MALFORMED/);
  let seen;
  const good = { ran: true, compiler: 'Apple Swift 6', rows: [{ scenario: 'a', correct: true }, { scenario: 'b', correct: true }] };
  const r = runNativeSimulation('shortcuts', { root: '/somewhere', spawn: (cmd, a, o) => { seen = [a.join(' '), o.cwd]; return { status: 0, stdout: JSON.stringify(good), stderr: '' }; } });
  assert.equal(r.status, 'SCRIPTED_PASS'); assert.equal(r.scenarios, 2); assert.equal(r.simulation, 'shortcuts');
  assert.match(seen[0], /shortcuts-sim\.mjs.*runShortcutsSim/); assert.equal(seen[1], '/somewhere');
  const failing = { ...good, rows: [{ scenario: 'a', correct: false }] };
  assert.throws(() => runNativeSimulation('shortcuts', { spawn: spawnOf({ status: 0, stdout: JSON.stringify(failing) }) }), /PREFLIGHT_NATIVE_CURRENT_FAILURE/);
});

test('v6.8.8.5 G0 runModuleProbe: the probe-list definition reaches a module probe as ctx.step', async () => {
  const mod = { run: async ctx => ({ status: 'pass', code: ctx.step.simulation, metrics: { n: 1 } }) };
  const r = await runModuleProbe({ module: 'x', timeoutSec: 5, simulation: 'ambient' }, {}, { load: async () => mod });
  assert.equal(r.code, 'ambient');
});

// v6.8.8.5 Gate A (A7): the model integration tests as their own named sandbox-ci step.
test('v6.8.8.5 A7 ci-model-integration: integrationTestFiles reads the completeness test first, then each request-shape file once', async () => {
  const { integrationTestFiles } = await import('./probes/ci-model-integration.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'locai-cimi-'));
  try {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(join(dir, 'src/utils'), { recursive: true });
    writeFileSync(join(dir, 'src/utils/modelIntegration.ts'), [
      "export const REQUEST_SHAPE_TESTS: ReadonlyArray<{ file: string }> = [",
      "  { file: 'tests/a/one.ts', provider: 'x', models: ['m1'] },",
      "  { file: 'tests/a/one.ts', provider: 'y', models: ['m2'] },",
      "  { file: 'tests/b/two.ts', provider: 'z', models: ['m3'] },",
      "];",
      "export const COMPLETENESS_TEST = 'tests/c/complete.ts';"].join('\n'));
    assert.deepEqual(integrationTestFiles(dir), ['tests/c/complete.ts', 'tests/a/one.ts', 'tests/b/two.ts'], 'the completeness test first, a file shared by two entries once');
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const real = integrationTestFiles(KIT_ROOT);
  assert.equal(real[0], 'tests/exact-models/v6884-integration-gaps.ts');
  assert.ok(real.length >= 2 && new Set(real).size === real.length);
});

test('v6.8.8.5 A7 ci-model-integration run: pass; a failing file names its first assertion; a missing file is INTEGRATION_TEST_MISSING', async () => {
  const { run, integrationTestFiles, requestShapeEntries } = await import('./probes/ci-model-integration.mjs');
  const files = integrationTestFiles(KIT_ROOT);
  const ran = [];
  const ok = await run({ root: KIT_ROOT }, { runFile: async f => { ran.push(f); return { exitCode: 0, timedOut: false, output: '' }; } });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'OK'); assert.deepEqual(ran, files, 'every file ran once, in order');
  /* v6.8.8.5 session 2 (Gate B, B2): the detail names each model (id) and its own result, first, and it comes back on a pass too. */
  const entries = requestShapeEntries(KIT_ROOT);
  const names = [...new Set(entries.flatMap(e => e.models))].slice(0, 12);
  assert.ok(names.length >= 2, 'the real source names several models');
  names.forEach((m, i) => { assert.equal(ok.detail[`model${i + 1}`], m); assert.equal(ok.detail[`model${i + 1}Result`], 'passed', `${m} passed`); });
  assert.deepEqual(Object.keys(ok.detail).slice(0, 2), ['model1', 'model2'], 'the model keys come first');
  assert.deepEqual([ok.metrics.files, ok.metrics.passed, ok.metrics.failed, ok.metrics.missing], [files.length, files.length, 0, 0]);
  const failing = await run({ root: KIT_ROOT }, { runFile: async f => f === files[1] ? { exitCode: 1, timedOut: false, output: 'PASS a\nFAIL v687.x.body — expected 2 got 3\nlast line' } : { exitCode: 0, output: '' } });
  assert.equal(failing.status, 'fail'); assert.equal(failing.code, 'INTEGRATION_TESTS_FAILED'); assert.equal(failing.metrics.failed, 1); assert.equal(failing.metrics.passed, files.length - 1);
  const failedModels = entries.filter(e => e.file === files[1]).flatMap(e => e.models);
  for (const m of failedModels) assert.equal(failing.detail[`model${names.indexOf(m) + 1}Result`], 'failed', `${m}: its request-shape test failed`);
  assert.ok(Object.keys(failing.detail).findIndex(k => k.startsWith('file')) > Object.keys(failing.detail).findLastIndex(k => /^model\d+/.test(k)), 'the model keys come before the failing files');
  assert.equal(failing.detail.file1, files[1]); assert.match(failing.detail.file1Assertion, /^FAIL v687\.x\.body/); assert.equal(failing.detail.file1LastLine, 'last line');
  /* A file the source names but the tree does not have: nothing is run for it, and it is not a pass. */
  const dir = mkdtempSync(join(tmpdir(), 'locai-cimi-'));
  try {
    const { mkdirSync, writeFileSync } = await import('node:fs');
    mkdirSync(join(dir, 'src/utils'), { recursive: true }); mkdirSync(join(dir, 'tests/a'), { recursive: true });
    writeFileSync(join(dir, 'src/utils/modelIntegration.ts'), "export const REQUEST_SHAPE_TESTS = [\n  { file: 'tests/a/there.ts' },\n  { file: 'tests/a/gone.ts' },\n];\nexport const COMPLETENESS_TEST = 'tests/a/there.ts';");
    writeFileSync(join(dir, 'tests/a/there.ts'), '');
    const seen = [];
    const missing = await run({ root: dir }, { runFile: async f => { seen.push(f); return { exitCode: 0, output: '' }; } });
    assert.equal(missing.status, 'fail'); assert.equal(missing.code, 'INTEGRATION_TEST_MISSING'); assert.equal(missing.metrics.missing, 1);
    assert.equal(missing.detail.file1, 'tests/a/gone.ts'); assert.deepEqual(seen, ['tests/a/there.ts'], 'the missing file was never run');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('v6.8.8.5 A7: the ci and sandbox-ci stages both list ci-model-integration, detail on', () => {
  const { list } = loadProbeList(KIT_ROOT);
  for (const stage of ['ci', 'sandbox-ci']) assert.ok(list.stages[stage].includes('ci-model-integration'), `${stage} runs ci-model-integration`);
  assert.equal(list.probes['ci-model-integration'].detail, true);
  assert.equal(list.probes['ci-model-integration'].detailOnPass, true, 'its detail (which model passed) is kept on a pass row');
  assert.equal(list.probes['ci-model-integration'].module, 'scripts/probe/probes/ci-model-integration.mjs');
});

// ── v6.8.8.6 Gate 0 (items 1 and 6): carried files, failed files, free disk ──────────────────────────────────────
test('carriedFiles: commas and whitespace, de-duplicated, only paths under tests/ or scripts/', () => {
  const env = { LOCAI_QUICK_CARRY: 'tests/a/one.ts, tests/b/two.tsx\nscripts/x.test.mjs,tests/a/one.ts ../etc src/x.ts /tests/abs.ts' };
  assert.deepEqual(carriedFiles(env), ['tests/a/one.ts', 'tests/b/two.tsx', 'scripts/x.test.mjs']);
  assert.deepEqual(carriedFiles({}), []);
  assert.deepEqual(carriedFiles({ LOCAI_QUICK_CARRY: '' }), []);
});

test('failedFiles: FAILED and NOT_RUN_MACOS rows, never the hygiene or boot-check rows', () => {
  const rows = [
    { file: 'tests/a.ts', status: 'FAILED' }, { file: 'tests/b.ts', status: 'FLAKY' }, { file: 'tests/c.ts', status: 'KNOWN' }, { file: 'tests/d.ts', status: 'PASS' },
    { file: 'scripts/check-no-artifacts.mjs', status: 'FAILED' }, { file: 'scripts/boot-check.mjs', status: 'FAILED' }, { file: 'scripts/q.test.mjs', status: 'FAILED' },
    { file: 'tests/swift.ts', status: 'NOT_RUN_MACOS' },
  ];
  assert.deepEqual(failedFiles({ rows }), ['tests/a.ts', 'scripts/q.test.mjs', 'tests/swift.ts']);
  assert.ok(failedFilesOf({ failedList: { files: failedFiles({ rows }) } }).includes('tests/swift.ts'), 'the next run carries it');
  assert.deepEqual(failedFiles(null), []);
});

test('freeGiB: GiB to one decimal from an injected statfs, null when statfs throws', () => {
  assert.equal(freeGiB('/x', () => ({ bavail: 3 * 2 ** 18, bsize: 4096 })), 3);
  assert.equal(freeGiB('/x', () => ({ bavail: 1.26 * 2 ** 30 / 4096, bsize: 4096 })), 1.3);
  assert.equal(freeGiB('/x', () => { throw new Error('nope'); }), null);
});
