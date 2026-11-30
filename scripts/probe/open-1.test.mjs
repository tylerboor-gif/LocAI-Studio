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
