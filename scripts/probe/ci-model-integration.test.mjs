// v6.8.8.5 session 2, Gate B (B2): the ci-model-integration probe names each model's own request-shape test result.
//   node --test scripts/probe/ci-model-integration.test.mjs
// A Hub job that integrates several models requires "ci-model-integration:<model>" per model (hubCiLane.requiredChecksFor) and reads each from this
// probe's row: `model1`..`modelN` (the id) and `modelNResult` (passed | failed | missing), first in the detail, kept on a pass too. Fixture trees and a
// stubbed runFile (as ci-stage.test.mjs does): nothing runs a real test, $0.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { buildReceipt, receiptShapeProblems, renderComment, privacyFindings } from './receipt.mjs';
import { KIT_ROOT, loadProbeList, produceReceipt } from './kit.mjs';
import { run, requestShapeEntries, integrationTestFiles } from './probes/ci-model-integration.mjs';

/** A tree with src/utils/modelIntegration.ts naming `entries` ([file, [models]]) and the completeness test; `present` files exist. */
function tree(entries, { present = null, completeness = 'tests/a/complete.ts' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-cimi-b-'));
  const src = [
    "export const REQUEST_SHAPE_TESTS: ReadonlyArray<{ file: string; provider: Provider; models: readonly string[] }> = [",
    ...entries.map(([file, models]) => `  { file: '${file}', provider: 'gemini', models: [${models.map(m => `'${m}'`).join(', ')}] },`),
    '];',
    `export const COMPLETENESS_TEST = '${completeness}';`,
  ].join('\n');
  mkdirSync(join(dir, 'src/utils'), { recursive: true });
  writeFileSync(join(dir, 'src/utils/modelIntegration.ts'), src);
  for (const f of present ?? [completeness, ...entries.map(e => e[0])]) { mkdirSync(join(dir, dirname(f)), { recursive: true }); writeFileSync(join(dir, f), ''); }
  return dir;
}
const outcomes = failing => async f => (failing[f] ? { exitCode: 1, timedOut: false, output: `PASS earlier\nFAIL ${f.replace(/\W+/g, '.')} — expected 'a' to equal 'b'\nAssertionError: the last line of ${f}` } : { exitCode: 0, timedOut: false, output: '' });
const ENTRIES = [['tests/a/one.ts', ['gemini-4-neon', 'gemini-4-argon']], ['tests/a/two.ts', ['gemini-9.9-xenon-fixture']]];

test('requestShapeEntries reads each entry: its file and its models, in order', () => {
  const dir = tree(ENTRIES);
  try {
    assert.deepEqual(requestShapeEntries(dir), [{ file: 'tests/a/one.ts', models: ['gemini-4-neon', 'gemini-4-argon'] }, { file: 'tests/a/two.ts', models: ['gemini-9.9-xenon-fixture'] }]);
    assert.deepEqual(integrationTestFiles(dir), ['tests/a/complete.ts', 'tests/a/one.ts', 'tests/a/two.ts'], 'the completeness test first');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a tree with no modelIntegration.ts has no entries to read: it throws rather than reporting no models', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-cimi-empty-'));
  try { assert.throws(() => requestShapeEntries(dir), /ENOENT/); } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(requestShapeEntries(KIT_ROOT).filter(e => e.models.length === 0), [], 'every entry of the real source names at least one model');
  assert.ok(requestShapeEntries(KIT_ROOT).flatMap(e => e.models).includes('gemini-4-hydrogen'), 'and the real source names gemini-4-hydrogen');
});

test('a pass names every model, passed, first in the detail, and the file counts are in the metrics', async () => {
  const dir = tree(ENTRIES);
  try {
    const ran = [];
    const r = await run({ root: dir }, { runFile: async f => { ran.push(f); return { exitCode: 0, timedOut: false, output: '' }; } });
    assert.equal(r.status, 'pass'); assert.equal(r.code, 'OK');
    assert.deepEqual(r.detail, { model1: 'gemini-4-neon', model2: 'gemini-4-argon', model3: 'gemini-9.9-xenon-fixture', model1Result: 'passed', model2Result: 'passed', model3Result: 'passed' }, 'the probe returns its detail on a pass');
    assert.deepEqual(r.metrics, { files: 3, passed: 3, failed: 0, missing: 0 });
    assert.deepEqual(ran, ['tests/a/complete.ts', 'tests/a/one.ts', 'tests/a/two.ts'], 'each file ran once');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('one model\'s test fails: that model is failed, the other passed, and the failing file follows with its first assertion', async () => {
  const dir = tree(ENTRIES);
  try {
    const r = await run({ root: dir }, { runFile: outcomes({ 'tests/a/two.ts': true }) });
    assert.equal(r.status, 'fail'); assert.equal(r.code, 'INTEGRATION_TESTS_FAILED');
    assert.equal(r.detail.model3, 'gemini-9.9-xenon-fixture'); assert.equal(r.detail.model3Result, 'failed', 'xenon: its request-shape test failed');
    assert.equal(r.detail.model1Result, 'passed', 'neon passed'); assert.equal(r.detail.model2Result, 'passed', 'argon passed');
    assert.deepEqual(Object.keys(r.detail), ['model1', 'model2', 'model3', 'model1Result', 'model2Result', 'model3Result', 'file1', 'file1Assertion', 'file1LastLine'], 'the models first, then the failing files');
    assert.equal(r.detail.file1, 'tests/a/two.ts'); assert.match(r.detail.file1Assertion, /^FAIL tests\.a\.two\.ts — expected 'a' to equal 'b'/); assert.match(r.detail.file1LastLine, /the last line of tests\/a\/two\.ts/);
    assert.deepEqual([r.metrics.files, r.metrics.passed, r.metrics.failed, r.metrics.missing], [3, 2, 1, 0]);
    /* a file two models share fails both of them: they are told apart only by the file, so each model has its own file in a real integration */
    const shared = await run({ root: dir }, { runFile: outcomes({ 'tests/a/one.ts': true }) });
    assert.deepEqual([shared.detail.model1Result, shared.detail.model2Result, shared.detail.model3Result], ['failed', 'failed', 'passed']);
    /* the completeness test failing is no model's failure */
    const complete = await run({ root: dir }, { runFile: outcomes({ 'tests/a/complete.ts': true }) });
    assert.equal(complete.status, 'fail'); assert.deepEqual([complete.detail.model1Result, complete.detail.model2Result, complete.detail.model3Result], ['passed', 'passed', 'passed']);
    assert.equal(complete.detail.file1, 'tests/a/complete.ts');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a model whose test file is not in the tree is "missing", nothing is run for it, and the code says so', async () => {
  const dir = tree(ENTRIES, { present: ['tests/a/complete.ts', 'tests/a/one.ts'] });
  try {
    const seen = [];
    const r = await run({ root: dir }, { runFile: async f => { seen.push(f); return { exitCode: 0, timedOut: false, output: '' }; } });
    assert.equal(r.status, 'fail'); assert.equal(r.code, 'INTEGRATION_TEST_MISSING'); assert.equal(r.metrics.missing, 1);
    assert.equal(r.detail.model3Result, 'missing'); assert.equal(r.detail.model1Result, 'passed');
    assert.deepEqual(seen, ['tests/a/complete.ts', 'tests/a/one.ts'], 'the missing file was never run');
    assert.equal(r.detail.file1, 'tests/a/two.ts'); assert.equal(r.detail.file1Assertion, 'the file does not exist');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a model named twice is listed once, in its first place; at most 12 models are named', async () => {
  const dup = tree([['tests/a/one.ts', ['gemini-4-neon']], ['tests/a/two.ts', ['gemini-4-neon', 'gemini-9.9-xenon-fixture']]]);
  const many = tree([['tests/a/big.ts', Array.from({ length: 14 }, (_, i) => `m-${String(i + 1).padStart(2, '0')}`)]]);
  try {
    const d = await run({ root: dup }, { runFile: outcomes({}) });
    assert.deepEqual([d.detail.model1, d.detail.model2, d.detail.model3], ['gemini-4-neon', 'gemini-9.9-xenon-fixture', undefined], 'neon once, in first place');
    const m = await run({ root: many }, { runFile: outcomes({}) });
    assert.equal(m.detail.model12, 'm-12'); assert.equal(m.detail.model12Result, 'passed'); assert.equal(m.detail.model13, undefined, 'the 13th is not named');
    assert.equal(Object.keys(m.detail).filter(k => /^model\d+$/.test(k)).length, 12);
  } finally { rmSync(dup, { recursive: true, force: true }); rmSync(many, { recursive: true, force: true }); }
});

test('the real tree: every model the source names has a result, and ci-model-integration (with close-9\'s detail steps) are the only probes with detailOnPass', async () => {
  const names = [...new Set(requestShapeEntries(KIT_ROOT).flatMap(e => e.models))].slice(0, 12);
  const r = await run({ root: KIT_ROOT }, { runFile: outcomes({}) });
  names.forEach((m, i) => { assert.equal(r.detail[`model${i + 1}`], m); assert.equal(r.detail[`model${i + 1}Result`], 'passed'); });
  const { list } = loadProbeList(KIT_ROOT);
  // v6.8.8.9 s9 (0.11), rule 19: the close-9 probe's four detail steps keep their detail on a pass too (the planner's addendum is written from it); no other probe does.
  assert.deepEqual(Object.entries(list.probes).filter(([, p]) => p.detailOnPass).map(([id]) => id).sort(), ['ci-model-integration', 'close9-conversations', 'close9-documents', 'close9-her-words', 'close9-loads', 'close9-records', 'close9-says', 'close9-says-g06', 'close9-says-q03', 'close9-says-q06'], 'only this probe and close-9\'s detail steps keep detail on a pass (s10 Z4: its codes and tools by name in every part)');
  assert.equal(list.probes['ci-model-integration'].detail, true);
  assert.ok(list.probes['ci-typecheck'].detail === true && !list.probes['ci-typecheck'].detailOnPass, 'a plain detail probe (the typecheck) keeps its detail for a failure only');
});

/* The kit's own mapping (probe-list `detail` / `detailOnPass` → the receipt): a fixture repository, a fixture list, steps stubbed at overrides. */
test('produceReceipt: a detailOnPass probe keeps its detail on a pass and the receipt validates; a plain detail probe drops it on a pass', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-cimi-repo-'));
  const git = (...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  try {
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'fixture'); git('config', 'commit.gpgsign', 'false');
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '6.8.8' })); writeFileSync(join(dir, '.gitignore'), '.locai/\n');
    git('add', '-A'); git('commit', '-q', '-m', 'fixture');
    const real = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
    const list = { ...real, stages: { ...real.stages, bfix: ['kit-self-check', 'ci-model-integration', 'ci-typecheck'] } };
    const bytes = Buffer.from(JSON.stringify(list));
    const ok = detail => async () => ({ status: 'pass', code: 'OK', metrics: { files: 3 }, detail });
    const overrides = { 'kit-self-check': async () => ({ status: 'pass', code: 'OK' }),
      'ci-model-integration': ok({ model1: 'gemini-4-neon', model1Result: 'passed', model2: 'gemini-9.9-xenon-fixture', model2Result: 'passed' }),
      'ci-typecheck': ok({ error1: 'never kept: a pass' }) };
    const refused = async () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
    const made = await produceReceipt({ root: dir, stage: 'bfix', platform: 'linux', fetchImpl: refused, overrides, readList: () => bytes });
    const receipt = made.entry.receipt ?? made.receipt;
    const row = id => receipt.results.find(r => r.id === id);
    assert.deepEqual(row('ci-model-integration').detail, { model1: 'gemini-4-neon', model1Result: 'passed', model2: 'gemini-9.9-xenon-fixture', model2Result: 'passed' }, 'the detailOnPass probe keeps each model\'s result on a pass row');
    assert.ok(!('detail' in row('ci-typecheck')), 'a plain detail probe drops its detail on a pass');
    assert.ok(!('detail' in row('kit-self-check')));
    assert.deepEqual(receiptShapeProblems(receipt), [], 'the receipt validates');
    assert.deepEqual(privacyFindings(renderComment(receipt)), [], 'and its comment passes the post-time privacy check');
    /* the same probe failing keeps its detail either way */
    const failed = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false, expectedCommit: 'a'.repeat(40) }, stage: 'sandbox-ci', probeListSha256: 'c'.repeat(64), mac: { macos: '27.2', build: '26B123', chip: 'x', locaiVersion: '6.8.8', platform: 'darwin' },
      results: [{ id: 'ci-typecheck', status: 'fail', code: 'TYPECHECK_FAILED', detail: { error1: 'src/a.ts(1,1): error TS6133: unused' } }], startedAt: '2026-12-02T10:00:00.000Z', finishedAt: '2026-12-02T10:05:00.000Z', detailFor: () => true });
    assert.equal(failed.results[0].detail.error1, 'src/a.ts(1,1): error TS6133: unused');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
