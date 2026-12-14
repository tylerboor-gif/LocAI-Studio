// v6.8.8 K2 (items 1 and 2) — `--only <step id>` runs named steps with the stage's set-up steps, every other step reads
// NOT RUN · NOT_SELECTED; a step that is not in the stage stops the run before anything runs; stage `open-1` holds only
// the unproven steps plus set-up, and the old stages are unchanged.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadProbeList, onlyProblem, probeListProblems, runStage, KIT_ROOT } from './kit.mjs';
import { main as probeMain } from './probe.mjs';

const fixtureList = () => ({
  trackingIssue: 101,
  probes: {
    'kit-self-check': { kind: 'module', module: 'scripts/probe/probes/self-check.mjs', platform: 'any', timeoutSec: 30, setup: true },
    'locai-launcher': { kind: 'module', module: 'scripts/probe/probes/launcher.mjs', platform: 'any', timeoutSec: 20, setup: true },
    'step-a': { kind: 'module', module: 'scripts/probe/probes/a.mjs', platform: 'any', timeoutSec: 20 },
    'step-b': { kind: 'module', module: 'scripts/probe/probes/b.mjs', platform: 'any', timeoutSec: 20 },
    'step-c': { kind: 'module', module: 'scripts/probe/probes/c.mjs', platform: 'any', timeoutSec: 20 },
  },
  stages: { 'mini': ['kit-self-check', 'locai-launcher', 'step-a', 'step-b', 'step-c'] },
});
const ran = [];
const overrides = Object.fromEntries(Object.keys(fixtureList().probes).map(id => [id, async () => { ran.push(id); return { status: 'pass', code: 'OK' }; }]));
const run = async (only) => {
  ran.length = 0;
  const logDir = mkdtempSync(join(tmpdir(), 'locai-only-'));
  try { return await runStage({ root: KIT_ROOT, stage: 'mini', list: fixtureList(), identity: {}, platform: 'linux', logDir, overrides, only }); }
  finally { rmSync(logDir, { recursive: true, force: true }); }
};

test('--only runs the named steps and the set-up steps; every other step is NOT RUN · NOT_SELECTED, in stage order', async () => {
  const rows = await run(['step-b']);
  assert.deepEqual(ran, ['kit-self-check', 'locai-launcher', 'step-b']);
  assert.deepEqual(rows.map(r => [r.id, r.status, r.code]), [
    ['kit-self-check', 'pass', 'OK'], ['locai-launcher', 'pass', 'OK'], ['step-a', 'not-run', 'NOT_SELECTED'], ['step-b', 'pass', 'OK'], ['step-c', 'not-run', 'NOT_SELECTED']]);
  // repeatable
  await run(['step-c', 'step-a']);
  assert.deepEqual(ran, ['kit-self-check', 'locai-launcher', 'step-a', 'step-c']);
  // without it, every step runs
  const all = await run(null);
  assert.equal(all.filter(r => r.status === 'pass').length, 5);
});

test('a step that is not in the stage stops the run before anything runs, naming the stage\'s steps', async () => {
  assert.equal(onlyProblem(fixtureList(), 'mini', ['step-a']), null);
  assert.match(onlyProblem(fixtureList(), 'mini', ['step-z']), /--only step-z: not a step of stage mini\. Its steps: kit-self-check, locai-launcher, step-a, step-b, step-c/);
  ran.length = 0;
  await assert.rejects(run(['step-a', 'step-z']), /not a step of stage mini/);
  assert.deepEqual(ran, []);
});

test('probe.mjs: --only takes a step id (repeatable or a comma list); a malformed one is a usage error', async () => {
  const lines = []; const log = l => lines.push(String(l));
  assert.equal(await probeMain(['--stage', 'open-1', '--only', 'Not A Step', '--no-post'], { root: KIT_ROOT, log }), 2);
  assert.match(lines.join('\n'), /--only <step id>/);
  lines.length = 0;
  // An unknown step in a real stage stops before anything runs (exit 1, the reason said).
  assert.equal(await probeMain(['--stage', 'open-1', '--only', 'talk,no-such-step', '--no-post', '--no-ask'], { root: KIT_ROOT, log }), 1);
  assert.match(lines.join('\n'), /--only no-such-step: not a step of stage open-1/);
});

test('the probe list: setup is true or false; the set-up steps are the self-check, the launcher and the builds', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(Object.entries(list.probes).filter(([, d]) => d.setup === true).map(([id]) => id).sort(),
    ['kit-self-check', 'locai-launcher', 'native-apps-build', 'os-build', 'senses-sdk27-build']);
  const bad = fixtureList(); bad.probes['step-a'].setup = 'yes';
  assert.deepEqual(probeListProblems(bad), ['step-a: setup must be true or false']);
});

test('stage open-1: set-up, then only the unproven steps; talk-1 and afm-2 are unchanged', () => {
  const { list } = loadProbeList(KIT_ROOT);
  // v6.8.8 Gate M (item 4a, Ty's ruling): a cold "where do I start?" needs context; desk2-where-to-start leaves both stages (its file stays).
  assert.deepEqual(list.stages['open-1'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'talk', 'talk-waits', 'light-facts', 'afm2-picture-compare']);
  assert.deepEqual(list.stages['talk-1'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'talk', 'talk-turns', 'talk-waits', 'light-facts', 'desk2-what-is-this']);
  assert.ok(list.probes['desk2-where-to-start'], 'the step itself stays in the probe list');
  assert.ok(list.stages['afm-2'].includes('afm2-picture-compare'));
  for (const id of list.stages['open-1']) assert.ok(list.probes[id].setup === true || ['talk', 'talk-waits', 'light-facts', 'afm2-picture-compare'].includes(id), id);
});

/* ── v6.8.8.7 session 2, Gate A4: a step that spends Apple's cloud runs only when asked for ── */
const callsList = () => { const l = fixtureList(); l.probes['step-b'].withCalls = true; return l; };
const runWith = async ({ only = null, withCalls } = {}) => {
  ran.length = 0;
  const logDir = mkdtempSync(join(tmpdir(), 'locai-withcalls-'));
  try { return await runStage({ root: KIT_ROOT, stage: 'mini', list: callsList(), identity: {}, platform: 'linux', logDir, overrides, only, ...(withCalls === undefined ? {} : { withCalls }) }); }
  finally { rmSync(logDir, { recursive: true, force: true }); }
};

test('a withCalls step is NOT RUN · ASKED_FOR_ONLY by default and nothing of it runs; the other steps are unchanged', async () => {
  const rows = await runWith();
  assert.deepEqual(ran, ['kit-self-check', 'locai-launcher', 'step-a', 'step-c'], 'step-b never ran');
  assert.deepEqual(rows.map(r => [r.id, r.status, r.code]), [
    ['kit-self-check', 'pass', 'OK'], ['locai-launcher', 'pass', 'OK'], ['step-a', 'pass', 'OK'], ['step-b', 'not-run', 'ASKED_FOR_ONLY'], ['step-c', 'pass', 'OK']]);
  assert.equal((await runWith({ withCalls: false })).find(r => r.id === 'step-b').code, 'ASKED_FOR_ONLY', 'false is the default');
});

test('a withCalls step runs with withCalls: true, and runs when --only names it (without withCalls)', async () => {
  const all = await runWith({ withCalls: true });
  assert.deepEqual(ran, ['kit-self-check', 'locai-launcher', 'step-a', 'step-b', 'step-c']);
  assert.ok(all.every(r => r.status === 'pass'));
  const named = await runWith({ only: ['step-b'] });
  assert.deepEqual(ran, ['kit-self-check', 'locai-launcher', 'step-b'], '--only step-b is asking for it');
  assert.deepEqual(named.map(r => r.code), ['OK', 'OK', 'NOT_SELECTED', 'OK', 'NOT_SELECTED']);
  const other = await runWith({ only: ['step-a'] });
  assert.equal(other.find(r => r.id === 'step-b').code, 'NOT_SELECTED', 'naming another step does not ask for it: the --only rule says why it did not run');
  assert.deepEqual(ran, ['kit-self-check', 'locai-launcher', 'step-a']);
});

test('the probe list: withCalls must be true or false; the replay-1 steps that spend Apple\'s cloud carry it', () => {
  const bad = fixtureList(); bad.probes['step-a'].withCalls = 'yes';
  assert.deepEqual(probeListProblems(bad), ['step-a: withCalls must be true or false']);
  const bad2 = fixtureList(); bad2.probes['step-a'].withCalls = 1;
  assert.deepEqual(probeListProblems(bad2), ['step-a: withCalls must be true or false']);
  assert.deepEqual(probeListProblems(callsList()), []);
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  const withCalls = Object.entries(list.probes).filter(([, d]) => d.withCalls === true).map(([id]) => id);
  for (const id of ['replay-today', 'replay-pcc']) assert.ok(withCalls.includes(id), id);   // v6.8.8.9 s1 Gate D: replay-qwen makes no private-cloud call, so it is not behind --with-calls
  assert.equal(withCalls.includes('replay-qwen'), false, 'replay-qwen asks no private-cloud call');
  assert.ok(withCalls.some(id => id.startsWith('replay-lane-')), 'the replay lanes');
  assert.ok(Object.entries(list.probes).filter(([, d]) => d.setup === true).every(([id]) => !withCalls.includes(id)), 'a set-up step is never asked for');
});
