// v6.8.8.9 s9 Gate 0 (0.1) — every probe run keeps its own receipt. Linux, no Mac, no network, no GitHub (a stand-in issue API).
// Proves: runStamp / outboxPath name a file for the run (two runs of one commit and stage are two files; outboxRuns lists them
// newest first; newestOutbox is the newest); receiptKey ends with the run's stamp (and an `--only` key names its steps before it);
// fullStageKeyPattern reads a key with or without a stamp; the verifier checks the newest run's comment and two comments with the
// very same key are still a duplicate; --resend sends the newest run; the receipt names the steps asked for and the flags
// (`run`, sanitized, optional so an older receipt still validates).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildReceipt, fullStageKeyPattern, receiptKey, receiptShapeProblems, renderComment, sanitizeRun, RECEIPT_KEY_MAX } from './receipt.mjs';
import { newestOutbox, outboxPath, outboxRuns, produceReceipt, readOutbox, runStamp, writeOutbox, KIT_ROOT } from './kit.mjs';
import { main as probeMain } from './probe.mjs';
import { verifyReceipt, gitFacts } from './verify.mjs';
import { createGitHubService } from '../github/service.mjs';
import { createGitHubMutations, upsertMarker } from '../github/mutations.mjs';
import { memoryJournal } from '../github/journal.mjs';

const SHA = 'a'.repeat(40);
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'locai-runs-'));
  const git = (...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'fixture'); git('config', 'commit.gpgsign', 'false');
  mkdirSync(join(dir, 'scripts/probe'), { recursive: true });
  writeFileSync(join(dir, 'scripts/probe/probe-list.json'), readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json')));
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '6.8.8.9' })); writeFileSync(join(dir, '.gitignore'), '.locai/\n');
  git('add', '-A'); git('commit', '-q', '-m', 'fixture');
  return { dir, head: git('rev-parse', 'HEAD'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
const refused = async () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
let tick = 0;
const clock = () => new Date(Date.UTC(2026, 10, 6, 12, 0, tick++, 7));
const ok = async () => ({ status: 'pass', code: 'OK' });
const overrides = { 'kit-self-check': ok, 'locai-launcher': ok, 'notification-banner': ok };
const produce = (r, extra = {}) => produceReceipt({ root: r.dir, stage: 'fixture', platform: 'linux', fetchImpl: refused, clock, overrides, ...extra });

function fakeGitHub() {
  let nextId = 1000; const comments = []; const writes = [];
  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url, init) => {
    const u = new URL(url); const path = u.pathname.replace('/repos/tylerboor-gif/LocAI-Studio', ''); const method = init.method;
    if (method === 'GET' && path === '/issues/101') return reply(200, { number: 101, state: 'open', title: 'Probe receipts', body: '', labels: [], updated_at: '2026-11-06T00:00:00Z', created_at: '2026-11-01T00:00:00Z' });
    if (method === 'GET' && path === '/issues/101/comments') return reply(200, Number(u.searchParams.get('page')) === 1 ? comments.map(c => ({ ...c })) : []);
    if (method === 'POST' && path === '/issues/101/comments') { const c = { id: nextId++, body: JSON.parse(init.body).body, user: { login: 'owner' }, updated_at: new Date(Date.UTC(2026, 10, 6, 13, 0, nextId)).toISOString() }; comments.push(c); writes.push(['POST', c.id]); return reply(201, c); }
    const m = /^\/issues\/comments\/(\d+)$/.exec(path);
    if (method === 'PATCH' && m) { const c = comments.find(x => x.id === Number(m[1])); if (!c) return reply(404, {}); c.body = JSON.parse(init.body).body; writes.push(['PATCH', c.id]); return reply(200, c); }
    return reply(404, {});
  };
  const service = createGitHubService({ credentialStore: { read: async () => 'fixture-only' }, fetchImpl });
  return { service, comments, writes, mutations: () => createGitHubMutations({ service, journal: memoryJournal(), ownerPresence: async () => true }) };
}

test('runStamp is the start time\'s digits (to the millisecond) and nothing for a time that is not one', () => {
  assert.equal(runStamp('2026-12-19T18:13:25.042Z'), '20261219-181325042', 'a stamp that drops the milliseconds would make two runs in one second one file');
  assert.equal(runStamp('2026-12-19T18:13:25Z'), '20261219-181325000');
  assert.equal(runStamp('not a time'), null); assert.equal(runStamp(undefined), null);
});

test('two runs of one commit and stage are two outbox files, listed newest first, and the newest is the one a resend uses', () => {
  const root = mkdtempSync(join(tmpdir(), 'locai-runs-box-'));
  try {
    const a = outboxPath(root, SHA, 'close-9', '2026-12-19T10:00:00.000Z'), b = outboxPath(root, SHA, 'close-9', '2026-12-19T11:30:00.000Z');
    assert.notEqual(a, b, 'two runs must not share a file (the second would replace the first receipt)');
    writeOutbox(a, { state: 'posted', n: 1 }); writeOutbox(b, { state: 'pending', n: 2 });
    writeOutbox(outboxPath(root, SHA, 'close-9-x', '2026-12-19T12:00:00.000Z'), { n: 3 });   // another stage whose name starts the same
    writeOutbox(outboxPath(root, 'b'.repeat(40), 'close-9', '2026-12-19T12:00:00.000Z'), { n: 4 });   // another commit
    writeOutbox(outboxPath(root, SHA, 'close-9'), { n: 0 });   // a file from before 0.1: no stamp, the oldest
    const runs = outboxRuns(root, SHA, 'close-9');
    assert.deepEqual(runs.map(x => readOutbox(x.path).n), [2, 1, 0], 'newest first, only this commit and stage, the old unstamped file last');
    assert.equal(newestOutbox(root, SHA, 'close-9'), b);
    assert.equal(newestOutbox(root, 'c'.repeat(40), 'close-9'), null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the comment key ends with the run stamp, an --only key names its steps first, and every key fits what GitHub\'s upsert accepts', () => {
  const stamp = '20261219-181325042';
  assert.equal(receiptKey(SHA, 'close-9'), `probe:${SHA}:close-9`, 'without a stamp the key is as it was (receipts from before 0.1)');
  assert.equal(receiptKey(SHA, 'close-9', null, stamp), `probe:${SHA}:close-9:run.${stamp}`);
  assert.notEqual(receiptKey(SHA, 'close-9', null, stamp), receiptKey(SHA, 'close-9', null, '20261219-181326042'), 'two runs, two keys: two comments');
  assert.equal(receiptKey(SHA, 'close-9', ['read', 'loads'], stamp), `probe:${SHA}:close-9:only.loads.read:run.${stamp}`);
  assert.equal(receiptKey(SHA, 'close-9', null, 'junk'), `probe:${SHA}:close-9`, 'a stamp of the wrong shape is ignored, never put in a key');
  const long = receiptKey(SHA, 'close-9', ['close9-conversations', 'close9-documents', 'close9-her-words', 'close9-loads', 'close9-read', 'close9-records', 'close9-says'], stamp);
  assert.ok(long.length <= RECEIPT_KEY_MAX && long.endsWith(`:run.${stamp}`), `a long step list is shortened to a hash and still ends with the stamp: ${long}`);
  for (const k of [receiptKey(SHA, 'close-9', null, stamp), long]) { assert.match(k, /^[a-z][a-z0-9:._-]{2,119}$/); assert.ok(!upsertMarker(k).slice(4, -3).includes('--')); }
});

test('fullStageKeyPattern finds a full-stage comment with or without a stamp and never an --only one or another stage', () => {
  const p = fullStageKeyPattern(SHA, 'close-9');
  assert.equal(p.exec(`x ${upsertMarker(`probe:${SHA}:close-9:run.20261219-181325042`)}`)?.[1], '20261219-181325042');
  assert.equal(p.exec(upsertMarker(`probe:${SHA}:close-9`))?.[1], undefined);
  assert.ok(p.test(upsertMarker(`probe:${SHA}:close-9`)));
  assert.ok(!p.test(upsertMarker(`probe:${SHA}:close-9:only.read:run.20261219-181325042`)), 'a --only comment is not the stage\'s receipt');
  assert.ok(!p.test(upsertMarker(`probe:${SHA}:close-9b`)) && !p.test(upsertMarker(`probe:${'b'.repeat(40)}:close-9`)));
});

test('the receipt names the steps asked for and the flags in force, and an older receipt with no `run` still validates', () => {
  const base = { identity: { commit: SHA, tree: 'b'.repeat(40), dirty: false }, stage: 'close-9', probeListSha256: 'c'.repeat(64), mac: {}, results: [{ id: 'x-probe', status: 'pass', code: 'OK', durationMs: 5 }], startedAt: '2026-12-19T18:00:00.000Z', finishedAt: '2026-12-19T18:00:01.000Z' };
  const run = { asked: ['close9-read', 'close9-loads'], only: true, withCalls: true, onlyList: 'cases-a', model: 'gemma-4' };
  const r = buildReceipt({ ...base, run });
  assert.deepEqual(r.run, run); assert.deepEqual(receiptShapeProblems(r), []);
  const text = renderComment(r);
  assert.ok(text.includes('steps asked: close9-read, close9-loads') && text.includes('--with-calls on') && text.includes('--only-list cases-a') && text.includes('--model gemma-4'), text);
  const whole = renderComment(buildReceipt({ ...base, run: { asked: ['a-step', 'b-step'], only: false, withCalls: false } }));
  assert.ok(whole.includes('the whole stage (2)') && whole.includes('--with-calls off'), whole);
  const old = buildReceipt(base);
  assert.ok(!('run' in old) && receiptShapeProblems(old).length === 0 && !renderComment(old).includes('steps asked'), 'no run, no line, still valid');
  assert.ok(receiptShapeProblems({ ...r, run: { ...run, asked: ['Not A Step!'] } }).includes('RUN_SHAPE'), 'a run with a made-up shape is a problem, so nothing odd rides in a receipt');
  assert.deepEqual(sanitizeRun({ asked: ['ok-step', '/Users/x', 5], model: '/Users/x/y', withCalls: 'yes' }), { asked: ['ok-step'], only: false, withCalls: false, onlyList: null, model: null });
  assert.equal(sanitizeRun(null), null);
});

test('produceReceipt: the steps asked for and the flags reach the receipt, each run its own file and key; verify reads the newest; --resend sends the newest', async () => {
  const r = repo(); const gh = fakeGitHub();
  try {
    const first = await produce(r, { withCalls: true });
    const second = await produce(r, { only: ['notification-banner'] });
    assert.notEqual(first.path, second.path); assert.notEqual(first.entry.key, second.entry.key);
    assert.equal(readOutbox(first.path).receipt.startedAt, first.entry.receipt.startedAt, 'the first run\'s file is still there with its own receipt');
    assert.equal(first.entry.receipt.run.withCalls, true); assert.equal(first.entry.receipt.run.only, false);
    assert.deepEqual(second.entry.receipt.run.asked, ['notification-banner']); assert.equal(second.entry.receipt.run.only, true);
    assert.equal(newestOutbox(r.dir, r.head, 'fixture'), second.path, 'the later run is the newest');
    // --resend posts the newest run's saved receipt, not the first.
    assert.equal(await probeMain(['--stage', 'fixture', '--resend'], { root: r.dir, log: () => {}, prompt: async () => 'y', postWith: async () => ({ service: gh.service, mutations: gh.mutations() }) }), 0);
    assert.equal(gh.comments.length, 1);
    assert.ok(gh.comments[0].body.includes(upsertMarker(second.entry.key)), 'the comment sent is the newest run\'s: ' + gh.comments[0].body.slice(-120));
    assert.equal(readOutbox(second.path).state, 'posted'); assert.equal(readOutbox(first.path).state, 'pending', 'the earlier run is left as it was');
    // Two full runs: the verifier reads the newest run's comment.
    const third = await produce(r), fourth = await produce(r);
    const both = [third, fourth].map((e, i) => ({ id: 1 + i, body: e.entry.comment + '\n\n' + upsertMarker(e.entry.key) }));
    const v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: both, facts: gitFacts(r.dir) });
    assert.equal(v.verdict, 'VERIFIED'); assert.ok(String(v.checks[0].detail).includes('comment 2'), 'the newest run is the one read: ' + JSON.stringify(v.checks[0]));
    const dup = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [both[1], { ...both[1], id: 9 }], facts: gitFacts(r.dir) });
    assert.equal(dup.verdict, 'DUPLICATE', 'two comments with the very same key are still a duplicate');
  } finally { r.cleanup(); }
});
