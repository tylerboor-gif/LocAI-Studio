// v6.8.8 Gate M — the probe kit's side.
// Item 1: a stage is a scripted run. runStage opens a scripted window on the launcher before its first step and closes
// it after its last (also when a step throws); an unreachable launcher never fails the stage.
// Item 4c: a run with --only gets its own receipt comment; a full stage run keeps today's key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runStage, produceReceipt, KIT_ROOT } from './kit.mjs';
import { receiptKey, RECEIPT_KEY_MAX } from './receipt.mjs';
import { upsertMarker } from '../github/mutations.mjs';

const list = () => ({
  trackingIssue: 101,
  probes: {
    'kit-self-check': { kind: 'module', module: 'scripts/probe/probes/self-check.mjs', platform: 'any', timeoutSec: 30, setup: true },
    'step-a': { kind: 'module', module: 'scripts/probe/probes/a.mjs', platform: 'any', timeoutSec: 20, seatsModel: true },   // s10 (Z3): a step that seats a local model, so the kit holds the seat
    'step-b': { kind: 'module', module: 'scripts/probe/probes/b.mjs', platform: 'any', timeoutSec: 20 },
  },
  stages: { mini: ['kit-self-check', 'step-a', 'step-b'] },
});
const stage = async ({ fetchImpl, overrides, listOf = list }) => {
  const logDir = mkdtempSync(join(tmpdir(), 'locai-gate-m-'));
  try { return await runStage({ root: KIT_ROOT, stage: 'mini', list: listOf(), identity: {}, platform: 'linux', logDir, overrides, fetchImpl }); }
  finally { rmSync(logDir, { recursive: true, force: true }); }
};
/** A launcher stand-in that records the scripted-window calls in order with the steps. v6.8.8.9 s10 (Z3): it also answers the
 *  kit's seat hold (opened after the window, closed before it) and the status reads around it (an empty seat, put back as found). */
const launcherLog = (log) => async (url, init) => {
  const body = JSON.parse(init?.body ?? '{}'), path = new URL(url).pathname;
  assert.equal(init.headers['x-locai-client'], 'locai-app');
  if (path === '/tai/local/hold') { log.push(body.action === 'open' ? `hold-open:${body.by}` : `hold-close:${body.id}`); return new Response(JSON.stringify(body.action === 'open' ? { ok: true, hold: { id: 'hold-0123456789abcdef', by: body.by } } : { ok: true, closed: true })); }
  if (path === '/tai/local/status') { log.push('status'); return new Response(JSON.stringify({ state: 'stopped', configured: { profile: 'qwen3.5-4b' } })); }
  assert.equal(path, '/tai/memory/scripted');
  log.push(body.action === 'open' ? `open:${body.by}` : `close:${body.id}`);
  return new Response(JSON.stringify(body.action === 'open' ? { window: { id: 'sw-kit', by: body.by, startedAt: 1, endedAt: null } } : { window: { id: body.id, endedAt: 2 } }));
};

test('a stage opens a scripted window before its first step and closes it after its last', async () => {
  const log = [];
  const step = id => async () => { log.push(id); return { status: 'pass', code: 'OK' }; };
  const rows = await stage({ fetchImpl: launcherLog(log), overrides: { 'kit-self-check': step('kit-self-check'), 'step-a': step('step-a'), 'step-b': step('step-b') } });
  assert.deepEqual(log, ['open:probe-kit', 'hold-open:probe-kit', 'status', 'kit-self-check', 'step-a', 'step-b', 'status', 'hold-close:hold-0123456789abcdef', 'close:sw-kit'], 's10 (Z3): the seat hold inside the window, the seat read before and put back after');
  assert.deepEqual(rows.map(r => r.status), ['pass', 'pass', 'pass'], 'the window adds no row to the receipt');
});

test('the window is closed even when a step throws', async () => {
  const log = [];
  const rows = await stage({ fetchImpl: launcherLog(log), overrides: { 'kit-self-check': async () => ({ status: 'pass', code: 'OK' }), 'step-a': async () => { throw new Error('boom'); }, 'step-b': async () => ({ status: 'pass', code: 'OK' }) } });
  assert.equal(rows[1].code, 'PROBE_THREW');
  assert.deepEqual([log[0], log.at(-2), log.at(-1)], ['open:probe-kit', 'hold-close:hold-0123456789abcdef', 'close:sw-kit']);
});

test('an unreachable launcher (Linux CI) never fails the stage', async () => {
  let calls = 0;
  const refused = async () => { calls++; const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
  const rows = await stage({ fetchImpl: refused, overrides: { 'kit-self-check': async () => ({ status: 'pass', code: 'OK' }), 'step-a': async () => ({ status: 'pass', code: 'OK' }), 'step-b': async () => ({ status: 'pass', code: 'OK' }) } });
  assert.deepEqual(rows.map(r => [r.id, r.status]), [['kit-self-check', 'pass'], ['step-a', 'pass'], ['step-b', 'pass']]);
  assert.equal(calls, 2, 'tried to open the window once and the seat hold once (s10, Z3); neither opened, so nothing to close or put back');
  // A launcher that answers with an error is the same.
  const rows2 = await stage({ fetchImpl: async () => new Response('{}', { status: 500 }), overrides: { 'kit-self-check': async () => ({ status: 'pass', code: 'OK' }), 'step-a': async () => ({ status: 'pass', code: 'OK' }), 'step-b': async () => ({ status: 'pass', code: 'OK' }) } });
  assert.equal(rows2.length, 3);
});

test('--only gets its own receipt key; a full stage run keeps today\'s', () => {
  const sha = 'a'.repeat(40);
  assert.equal(receiptKey(sha, 'open-1'), `probe:${sha}:open-1`, 'unchanged without --only');
  assert.equal(receiptKey(sha, 'open-1', null), `probe:${sha}:open-1`);
  assert.equal(receiptKey(sha, 'open-1', []), `probe:${sha}:open-1`);
  const one = receiptKey(sha, 'open-1', ['afm2-picture-compare']);
  assert.equal(one, `probe:${sha}:open-1:only.afm2-picture-compare`);
  assert.notEqual(one, receiptKey(sha, 'open-1'), 'never the full stage\'s key, so posting it never replaces the full receipt');
  assert.equal(receiptKey(sha, 'open-1', ['talk-waits', 'talk']), receiptKey(sha, 'open-1', ['talk', 'talk-waits', 'talk']), 'the same selection, in any order, is the same key');
  assert.notEqual(receiptKey(sha, 'open-1', ['talk']), receiptKey(sha, 'open-1', ['talk', 'talk-waits']));
  const many = receiptKey(sha, 'open-1', ['talk', 'talk-waits', 'light-facts', 'afm2-picture-compare', 'desk2-what-is-this']);
  assert.ok(many.length <= RECEIPT_KEY_MAX && /^probe:a{40}:open-1:only\.[0-9a-f]{16}$/.test(many), 'too long to name: a short hash of the steps');
  // Every key is one GitHub's upsert accepts (scripts/github/mutations.mjs UPSERT_KEY) and makes a valid HTML comment.
  for (const k of [one, many, receiptKey(sha, 'open-1')]) { assert.match(k, /^[a-z][a-z0-9:._-]{2,119}$/); assert.ok(!upsertMarker(k).slice(4, -3).includes('--')); }
});

test('produceReceipt writes the --only key into the outbox entry it posts from', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-gate-m-repo-'));
  const git = (...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  try {
    git('init', '-q', '-b', 'main'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'fixture'); git('config', 'commit.gpgsign', 'false');
    mkdirSync(join(dir, 'scripts/probe'), { recursive: true });
    writeFileSync(join(dir, 'scripts/probe/probe-list.json'), readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json')));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '6.8.8' })); writeFileSync(join(dir, '.gitignore'), '.locai/\n');
    git('add', '-A'); git('commit', '-q', '-m', 'fixture');
    const head = git('rev-parse', 'HEAD');
    const refused = async () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
    const ok = async () => ({ status: 'pass', code: 'OK' });
    const overrides = { 'kit-self-check': ok, 'locai-launcher': ok, 'notification-banner': ok };
    const full = await produceReceipt({ root: dir, stage: 'fixture', platform: 'linux', fetchImpl: refused, overrides });
    assert.match(full.entry.key, new RegExp(`^probe:${head}:fixture:run\\.\\d{8}-\\d{9}$`), 'v6.8.8.9 s9 (0.1): a full run\'s key ends with its run stamp');
    const only = await produceReceipt({ root: dir, stage: 'fixture', platform: 'linux', fetchImpl: refused, overrides, only: ['notification-banner'] });
    assert.match(only.entry.key, new RegExp(`^probe:${head}:fixture:only\\.notification-banner:run\\.\\d{8}-\\d{9}$`), 'a --only run names its steps, then its run stamp');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/* v6.8.8.4 Gate H (H3): a step marked stopsStageOnFail (the typecheck) that fails ends the stage; a pass does not. */
const stopsList = (stops) => () => { const l = list(); l.probes['step-a'] = { ...l.probes['step-a'], ...(stops === undefined ? {} : { stopsStageOnFail: stops }) }; return l; };
const ok = async () => ({ status: 'pass', code: 'OK' });
test('a failed step marked stopsStageOnFail makes every later step not-run, STAGE_STOPPED after it', async () => {
  const ran = [];
  const mark = (id, r) => async () => { ran.push(id); return r; };
  const rows = await stage({ listOf: stopsList(true), fetchImpl: async () => new Response('{}', { status: 500 }), overrides: { 'kit-self-check': mark('kit-self-check', { status: 'pass', code: 'OK' }), 'step-a': mark('step-a', { status: 'fail', code: 'TYPECHECK_FAILED' }), 'step-b': mark('step-b', { status: 'pass', code: 'OK' }) } });
  assert.deepEqual(ran, ['kit-self-check', 'step-a'], 'the step after the failed one never ran');
  assert.deepEqual(rows.map(r => [r.id, r.status, r.code]), [['kit-self-check', 'pass', 'OK'], ['step-a', 'fail', 'TYPECHECK_FAILED'], ['step-b', 'not-run', 'STAGE_STOPPED']]);
  assert.deepEqual(rows[2].detail, { after: 'step-a' }, 'it names the step that stopped the stage');
});
test('a passing stopsStageOnFail step, an unmarked failure, and stopsStageOnFail false do not stop the stage', async () => {
  const pass = await stage({ listOf: stopsList(true), fetchImpl: async () => new Response('{}', { status: 500 }), overrides: { 'kit-self-check': ok, 'step-a': ok, 'step-b': ok } });
  assert.deepEqual(pass.map(r => r.status), ['pass', 'pass', 'pass']);
  for (const stops of [undefined, false]) {
    const rows = await stage({ listOf: stopsList(stops), fetchImpl: async () => new Response('{}', { status: 500 }), overrides: { 'kit-self-check': ok, 'step-a': async () => ({ status: 'fail', code: 'X' }), 'step-b': ok } });
    assert.deepEqual(rows.map(r => r.status), ['pass', 'fail', 'pass'], `stopsStageOnFail ${stops}: the later step still runs`);
  }
});
test('the shipped probe list marks only the typecheck, and the sandbox stage has steps after it', async () => {
  const l = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  assert.equal(l.probes['ci-typecheck'].stopsStageOnFail, true);
  assert.deepEqual(Object.entries(l.probes).filter(([, d]) => d.stopsStageOnFail).map(([id]) => id), ['ci-typecheck']);
  const ids = Object.values(l.stages).find(st => st.includes('ci-typecheck'));
  assert.ok(ids.length > ids.indexOf('ci-typecheck') + 1, 'steps follow it, so the stop saves time');
});
