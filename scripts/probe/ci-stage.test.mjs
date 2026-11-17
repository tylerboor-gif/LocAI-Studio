// v6.8.7.1 owner directive 2026-11-12 — the `ci` stage and failure detail in receipts (Linux CI; fixtures only).
//   node --test scripts/probe/probe.test.mjs   (imports this file)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildReceipt, COMMENT_BUDGET, extractReceipt, payloadHash, privacyFindings, receiptShapeProblems, renderComment, sanitizeResult, scrubText } from './receipt.mjs';
import { KIT_ROOT, loadProbeList, runModuleProbe, runNpmProbe } from './kit.mjs';
import { simFields, metricKey } from './probes/browser-sim-mac.mjs';
import { summarize as quickSummary } from './probes/ci-quick-lane.mjs';
import { tscErrors, firstError } from './probes/ci-lib.mjs';
import { run as runSwiftTests, requiresSwiftFiles } from './probes/ci-swift-tests.mjs';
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

test('swift tests probe: reads REQUIRES_SWIFT_TESTS and names each failing file', async () => {
  const files = requiresSwiftFiles(KIT_ROOT);
  assert.ok(files.length >= 7 && files.every(f => f.startsWith('tests/')));
  const r = await runSwiftTests({ root: KIT_ROOT }, { runFile: async f => f.endsWith('v686-mic.ts') ? { exitCode: 1, timedOut: true, output: 'PASS a\nFAIL v686.e.input_choice_sim — swiftc: error: no such module\nlast thing' } : { exitCode: 0, output: '' } });
  assert.equal(r.code, 'SWIFT_TESTS_FAILED'); assert.equal(r.metrics.failed, 1); assert.equal(r.metrics.timedOut, 1);
  assert.equal(r.detail.file1, 'tests/live-session/v686-mic.ts'); assert.match(r.detail.file1Assertion, /^FAIL v686\.e\.input_choice_sim/); assert.equal(r.detail.file1LastLine, 'last thing');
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
  for (const id of ['ci-typecheck', 'ci-build', 'native-apps-build', 'browser-sim-mac', 'ci-swift-tests', 'ci-quick-lane', ...list.stages['browse-a']]) assert.ok(ci.includes(id), `ci runs ${id}`);
  for (const id of ci) assert.equal(list.probes[id].detail === true || id === 'kit-self-check', true, `${id} reports failure detail`);
  for (const id of ['locai-launcher', 'capture-shield-gallery']) assert.ok(!sb.includes(id), `sandbox-ci leaves out ${id}`);
  assert.deepEqual(sb, ci.filter(id => !['locai-launcher', 'capture-shield-gallery'].includes(id)));
  assert.equal(JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8')).probes['native-apps-build'].kind, 'module');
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
test('quick lane base: a known push "before" is used; zeros, unknown commits, junk and no variable keep origin/main', async () => {
  const { quickLaneBase } = await import('./probes/ci-quick-lane.mjs');
  const { spawnSync } = await import('node:child_process');
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: KIT_ROOT, encoding: 'utf8' }).stdout.trim();
  assert.equal(quickLaneBase({ LOCAI_QUICK_BASE: head }, KIT_ROOT), head);
  assert.equal(quickLaneBase({ LOCAI_QUICK_BASE: '0'.repeat(40) }, KIT_ROOT), null, 'first push of a branch');
  assert.equal(quickLaneBase({ LOCAI_QUICK_BASE: 'f'.repeat(40) }, KIT_ROOT), null, 'not in this checkout (a force push)');
  assert.equal(quickLaneBase({ LOCAI_QUICK_BASE: 'main; rm -rf /' }, KIT_ROOT), null);
  assert.equal(quickLaneBase({}, KIT_ROOT), null);
});

