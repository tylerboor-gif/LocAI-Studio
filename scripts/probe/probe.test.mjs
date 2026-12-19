import './hands-native.test.mjs';
import './ci-stage.test.mjs';
import './browse-b.test.mjs';
import './pickup.test.mjs';
import './pickup-memory.test.mjs';
import './pickup-desk.test.mjs';
import './pickup-objects.test.mjs';
import './pickup-replica.test.mjs';
import './desk-1.test.mjs';
// v6.8.6.4 Gate 1b — probe kit and verifier, against fixtures (Linux CI; no Mac, no network, no GitHub).
//   node --test scripts/probe/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildReceipt, canonical, extractReceipt, payloadHash, privacyFindings, receiptKey, receiptShapeProblems, renderComment, sanitizeResult, sha256, STATUSES } from './receipt.mjs';
import { gitIdentity, loadProbeList, newestOutbox, outboxPath, probeListProblems, produceReceipt, readOutbox, KIT_ROOT } from './kit.mjs';
import { verifyReceipt, gitFacts } from './verify.mjs';
import { postEntry } from './post.mjs';
import { main as probeMain } from './probe.mjs';
import { main as verifyMain } from './verify.mjs';
import { createGitHubService } from '../github/service.mjs';
import { createGitHubMutations, upsertMarker } from '../github/mutations.mjs';
import { memoryJournal } from '../github/journal.mjs';
import { chromeSettings } from './probes/notification.mjs';
import { run as runSelfCheck } from './probes/self-check.mjs';
import { run as runLauncher, LAUNCHER_URL } from './probes/launcher.mjs';
import { run as runEcho } from './probes/echo-route.mjs';
import { run as runPocketVoice } from './probes/pocket-voice.mjs';
import { runReminders, runMail } from './probes/readers.mjs';
import { run as remindersEntry } from './probes/reminders-reader.mjs';
import { run as mailEntry } from './probes/mail-reader.mjs';

const LIST = readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'));

// ── A throwaway git repository holding the real probe list ───────────────────────────────────────────────
function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-'));
  const git = (...a) => { const r = spawnSync('git', a, { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'fixture'); git('config', 'commit.gpgsign', 'false');
  mkdirSync(join(dir, 'scripts/probe'), { recursive: true });
  writeFileSync(join(dir, 'scripts/probe/probe-list.json'), LIST);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ version: '6.8.6.4' }));
  writeFileSync(join(dir, '.gitignore'), '.locai/\n');
  git('add', '-A'); git('commit', '-q', '-m', 'fixture');
  return { dir, git, head: git('rev-parse', 'HEAD'), tree: git('rev-parse', 'HEAD^{tree}'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

// The fixture stage: self-check really runs; the launcher sees a refused connection; the notification probe is darwin-only.
const refused = async () => { const e = new TypeError('fetch failed'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
let tick = 0;
const clock = () => new Date(Date.UTC(2026, 10, 6, 12, 0, tick++));
const produce = (r, extra = {}) => produceReceipt({ root: r.dir, stage: 'fixture', platform: 'linux', fetchImpl: refused, clock, ...extra });

// ── A fake GitHub issue API that service.mjs talks to ──────────────────────────────────────────────────────
function fakeGitHub() {
  let nextId = 1000; const comments = []; const writes = [];
  const issue = { number: 101, state: 'open', title: 'Probe receipts', body: '', labels: [], updated_at: '2026-11-06T00:00:00Z', created_at: '2026-11-01T00:00:00Z' };
  const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url, init) => {
    const u = new URL(url); const path = u.pathname.replace('/repos/tylerboor-gif/LocAI-Studio', ''); const method = init.method;
    if (method === 'GET' && path === '/issues/101') return reply(200, issue);
    if (method === 'GET' && path === '/issues/101/comments') { const page = Number(u.searchParams.get('page')); return reply(200, page === 1 ? comments.map(c => ({ ...c })) : []); }
    if (method === 'POST' && path === '/issues/101/comments') { const c = { id: nextId++, body: JSON.parse(init.body).body, user: { login: 'owner' }, updated_at: new Date(Date.UTC(2026, 10, 6, 13, 0, nextId)).toISOString() }; comments.push(c); writes.push(['POST', c.id]); return reply(201, c); }
    const m = /^\/issues\/comments\/(\d+)$/.exec(path);
    if (method === 'PATCH' && m) { const c = comments.find(x => x.id === Number(m[1])); if (!c) return reply(404, {}); c.body = JSON.parse(init.body).body; c.updated_at = new Date(Date.UTC(2026, 10, 6, 14, 0, nextId++)).toISOString(); writes.push(['PATCH', c.id]); return reply(200, c); }
    return reply(404, {});
  };
  const service = createGitHubService({ credentialStore: { read: async () => 'fixture-only' }, fetchImpl });
  return { service, comments, writes, mutations: (ownerPresence = async () => true) => createGitHubMutations({ service, journal: memoryJournal(), ownerPresence }) };
}
const asVerifierComments = comments => comments.map(c => ({ id: c.id, body: c.body, author: c.user.login }));

// ── Receipt rules ─────────────────────────────────────────────────────────────────────────────────────────
test('the probe list is well formed and every stage names known probes', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(probeListProblems(list), []);
  assert.ok(list.stages['foundations-a'].includes('notification-banner'), '#88 is seeded');
  assert.ok(list.stages['foundations-a'].includes('echo-route'), 'Gate 6 echo experiment is seeded');
  assert.ok(list.stages['foundations-a'].includes('swift-speech-helper-build'), 'Swift helper build is seeded');
});

test('canonical JSON and the payload hash ignore key order and cover every field', () => {
  assert.equal(canonical({ b: 1, a: [{ d: 2, c: 3 }] }), '{"a":[{"c":3,"d":2}],"b":1}');
  const r = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false }, stage: 'fixture', probeListSha256: 'c'.repeat(64), mac: {}, results: [{ id: 'x-probe', status: 'pass', code: 'OK', durationMs: 5 }], startedAt: '2026-11-06T12:00:00.000Z', finishedAt: '2026-11-06T12:00:01.000Z' });
  assert.equal(r.payloadSha256, payloadHash(r));
  assert.deepEqual(receiptShapeProblems(r), []);
  assert.notEqual(payloadHash({ ...r, results: [{ ...r.results[0], status: 'fail' }] }), r.payloadSha256);
});

test("'not-applicable' is its own status: kept by sanitizeResult, counted only when present, shown as \"not applicable\", and older receipts still validate (v6.8.8.4 A6)", () => {
  const id = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false };
  const base = { identity: id, stage: 'fixture', probeListSha256: 'c'.repeat(64), mac: {}, startedAt: '2026-11-06T12:00:00.000Z', finishedAt: '2026-11-06T12:00:01.000Z' };
  assert.deepEqual(STATUSES, ['pass', 'fail', 'not-run', 'not-applicable']);
  const kept = sanitizeResult('evals-package-build', { status: 'not-applicable', code: 'NEEDS_FULL_XCODE', durationMs: 3, metrics: { xcodeUsed: false } });
  assert.deepEqual([kept.status, kept.code], ['not-applicable', 'NEEDS_FULL_XCODE'], 'before: an unknown status became fail / BAD_PROBE_OUTPUT');
  const r = buildReceipt({ ...base, results: [{ id: 'x-probe', status: 'pass', code: 'OK', durationMs: 5 }, kept, { id: 'y-probe', status: 'not-run', code: 'PLATFORM', durationMs: 1 }] });
  assert.deepEqual(r.counts, { pass: 1, fail: 0, notRun: 1, notApplicable: 1 });
  assert.deepEqual(receiptShapeProblems(r), [], 'a receipt with the new status is well formed');
  assert.equal(r.payloadSha256, payloadHash(r));
  const comment = renderComment(r);
  assert.match(comment, /\| NOT APPLICABLE \| `NEEDS_FULL_XCODE` \|/); assert.match(comment, /1 pass · 0 fail · 1 not run · 1 not applicable/);
  // Without one the count is absent, so every receipt made before the status existed still validates and reads the same.
  const old = buildReceipt({ ...base, results: [{ id: 'x-probe', status: 'pass', code: 'OK', durationMs: 5 }, { id: 'y-probe', status: 'not-run', code: 'PLATFORM', durationMs: 1 }] });
  assert.deepEqual(old.counts, { pass: 1, fail: 0, notRun: 1 }); assert.ok(!('notApplicable' in old.counts));
  assert.deepEqual(receiptShapeProblems(old), []);
  assert.ok(!/not applicable/i.test(renderComment(old)));
  assert.deepEqual(receiptShapeProblems({ ...old, counts: { pass: 1, fail: 0, notRun: 1, notApplicable: 0 } }).length > 0, true, 'a count that does not match the results is a problem');
  assert.ok(receiptShapeProblems({ ...r, counts: { pass: 1, fail: 0, notRun: 1 } }).length > 0, 'a receipt that hides its not-applicable count does not validate');
});

test('a probe cannot smuggle personal text into a receipt', () => {
  const r = sanitizeResult('leaky', { status: 'pass', code: 'OK', detail: '/Users/ty/Documents/secret.txt', title: 'Dentist with Dana', metrics: { count: 3, transcript: 'hello', 'bad key': 1, ok: true } });
  assert.deepEqual(r, { id: 'leaky', status: 'pass', code: 'OK', durationMs: 0, metrics: { count: 3, ok: true } });
  assert.equal(sanitizeResult('x', { status: 'pass', code: 'lower case with spaces' }).code, 'OK');
  assert.deepEqual(sanitizeResult('x', { status: 'great' }), { id: 'x', status: 'fail', code: 'BAD_PROBE_OUTPUT', durationMs: 0, metrics: {} });
  for (const [text, code] of [['/Users/ty/x', 'HOME_PATH'], ['mail ty@example.com', 'EMAIL'], ['ghp_' + 'a'.repeat(36), 'GITHUB_TOKEN'], ['Bearer abcdefghijklmnop', 'BEARER'], ['mac-mini.tail1234.ts.net', 'TAILNET_HOST']]) assert.deepEqual(privacyFindings(text), [code], text);
});

test('Mac facts only keep their expected shapes', () => {
  const r = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false }, stage: 'fixture', probeListSha256: 'c'.repeat(64), mac: { platform: 'darwin', macos: '26.1', build: '25B78', chip: 'Apple M4 Pro', locaiVersion: '6.8.6.4' }, results: [], startedAt: '2026-11-06T12:00:00Z', finishedAt: '2026-11-06T12:00:00Z' });
  assert.deepEqual(r.mac, { macos: '26.1', build: '25B78', chip: 'Apple M4 Pro', locaiVersion: '6.8.6.4', platform: 'darwin' });
  const odd = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false }, stage: 'fixture', probeListSha256: 'c'.repeat(64), mac: { platform: 'darwin', macos: "Ty's Mac", chip: '/Users/ty' }, results: [], startedAt: '2026-11-06T12:00:00Z', finishedAt: '2026-11-06T12:00:00Z' });
  assert.equal(odd.mac.macos, 'unknown'); assert.equal(odd.mac.chip, 'unknown');
});

// ── The kit against a real git checkout ───────────────────────────────────────────────────────────────────
test('clean checkout: VALID receipt, written to the outbox before any post, and it verifies', async () => {
  const r = repo();
  try {
    const { entry, path } = await produce(r);
    assert.equal(path, outboxPath(r.dir, r.head, 'fixture', entry.receipt.startedAt), 'v6.8.8.9 s9 (0.1): the outbox file is named for this run (its start time)');
    assert.equal(readOutbox(path).state, 'pending');
    const { receipt } = entry;
    assert.equal(receipt.validity, 'VALID');
    assert.equal(receipt.commit, r.head); assert.equal(receipt.tree, r.tree);
    assert.equal(receipt.probeListSha256, sha256(LIST));
    assert.deepEqual(receipt.results.map(x => [x.id, x.status, x.code]), [['kit-self-check', 'pass', 'OK'], ['locai-launcher', 'not-run', 'LOCAI_NOT_RUNNING'], ['notification-banner', 'not-run', 'PLATFORM']]);
    assert.deepEqual(entry.privacyFindings, []);
    assert.equal(gitIdentity(r.dir).dirty, false, 'the outbox never dirties the tree');
    const comment = entry.comment + '\n\n' + upsertMarker(entry.key);
    const v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body: comment }], facts: gitFacts(r.dir) });
    assert.equal(v.verdict, 'VERIFIED', JSON.stringify(v.checks));
  } finally { r.cleanup(); }
});

test('dirty tree: the receipt is INVALID, says so in the comment, and never verifies as passing', async () => {
  const r = repo();
  try {
    writeFileSync(join(r.dir, 'package.json'), JSON.stringify({ version: '6.8.6.4', edited: true }));
    const { entry } = await produce(r);
    assert.equal(entry.receipt.validity, 'INVALID');
    assert.deepEqual(entry.receipt.invalidReasons, ['DIRTY_TREE']);
    assert.match(entry.comment, /^### INVALID LocAI probe receipt/);
    assert.match(entry.comment, /INVALID — not evidence of passing/);
    const v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body: entry.comment + upsertMarker(entry.key) }], facts: gitFacts(r.dir) });
    assert.equal(v.verdict, 'LABELED_INVALID');
  } finally { r.cleanup(); }
});

test('an untracked file also makes the receipt INVALID', async () => {
  const r = repo();
  try {
    writeFileSync(join(r.dir, 'stray.txt'), 'x');
    assert.deepEqual((await produce(r)).entry.receipt.invalidReasons, ['DIRTY_TREE']);
  } finally { r.cleanup(); }
});

test('wrong SHA: HEAD differs from the SHA the stage names, so the receipt is INVALID', async () => {
  const r = repo();
  try {
    const named = 'f'.repeat(40);
    const { entry } = await produce(r, { expectedCommit: named });
    assert.deepEqual(entry.receipt.invalidReasons, ['HEAD_MISMATCH']);
    assert.equal(entry.receipt.expectedCommit, named);
    // Verifying the named SHA finds nothing: the receipt is keyed to the commit that actually ran.
    const v = await verifyReceipt({ sha: named, stage: 'fixture', comments: [{ id: 1, body: entry.comment + upsertMarker(entry.key) }], facts: gitFacts(r.dir) });
    assert.equal(v.verdict, 'NOT_FOUND');
  } finally { r.cleanup(); }
});

test('a probe that changes the tree while running cannot produce a VALID receipt', async () => {
  const r = repo();
  try {
    const { entry } = await produce(r, { overrides: { 'kit-self-check': async () => { writeFileSync(join(r.dir, 'built.o'), 'x'); return { status: 'pass', code: 'OK' }; } } });
    assert.deepEqual(entry.receipt.invalidReasons, ['DIRTY_TREE']);
  } finally { r.cleanup(); }
});

test('a crashing or hanging probe is a FAIL with a code, never a pass', async () => {
  const r = repo();
  try {
    const { entry } = await produce(r, { overrides: { 'kit-self-check': async () => { throw new Error('/Users/ty/secret'); } } });
    assert.deepEqual(entry.receipt.results[0], { id: 'kit-self-check', status: 'fail', code: 'PROBE_THREW', durationMs: entry.receipt.results[0].durationMs, metrics: {} });
    assert.doesNotMatch(entry.comment, /Users/);
  } finally { r.cleanup(); }
});

// ── Verifier rejections ───────────────────────────────────────────────────────────────────────────────────
async function postedFixture(r) {
  const { entry } = await produce(r);
  return { entry, body: entry.comment + '\n\n' + upsertMarker(entry.key) };
}

test('verifier rejects a tampered result, a wrong tree, a wrong probe list and a mislabeled stage', async () => {
  const r = repo();
  try {
    const { entry, body } = await postedFixture(r);
    const facts = gitFacts(r.dir);
    const swap = (fn) => { const { receipt } = extractReceipt(body); fn(receipt); return body.replace(/```json\n[\s\S]*\n```/, '```json\n' + JSON.stringify(receipt, null, 2) + '\n```'); };
    const tampered = swap(x => { x.results[1].status = 'pass'; x.results[1].code = 'OK'; x.counts = { pass: 2, fail: 0, notRun: 1 }; });
    let v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body: tampered }], facts });
    assert.equal(v.verdict, 'REJECTED'); assert.ok(v.checks.find(c => c.name === 'payload-hash' && !c.ok));
    v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body }], facts: { ...facts, treeOf: async () => 'e'.repeat(40) } });
    assert.equal(v.verdict, 'REJECTED'); assert.ok(v.checks.find(c => c.name === 'tree' && !c.ok));
    v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body }], facts: { ...facts, probeListAt: async () => Buffer.from('{}') } });
    assert.equal(v.verdict, 'REJECTED'); assert.ok(v.checks.find(c => c.name === 'probe-list-hash' && !c.ok));
    const rehashed = swap(x => { x.stage = 'other-stage'; x.payloadSha256 = payloadHash(x); });
    v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body: rehashed }], facts });
    assert.equal(v.verdict, 'REJECTED'); assert.ok(v.checks.find(c => c.name === 'stage' && !c.ok));
    const extra = swap(x => { x.note = 'free text'; x.payloadSha256 = payloadHash(x); });
    v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body: extra }], facts });
    assert.equal(v.verdict, 'REJECTED'); assert.ok(v.checks.find(c => c.name === 'schema' && !c.ok));
    assert.equal(entry.receipt.validity, 'VALID');
  } finally { r.cleanup(); }
});

test('verifier reports two comments with one key as DUPLICATE', async () => {
  const r = repo();
  try {
    const { body } = await postedFixture(r);
    const v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: [{ id: 1, body }, { id: 2, body }], facts: gitFacts(r.dir) });
    assert.equal(v.verdict, 'DUPLICATE');
  } finally { r.cleanup(); }
});

// ── Posting through the existing mutation flow ────────────────────────────────────────────────────────────
test('two runs of the same SHA and stage each post their own comment (0.1); the verifier reads the newest', async () => {
  const r = repo(); const gh = fakeGitHub();
  try {
    const first = await produce(r);
    const a = await postEntry({ service: gh.service, mutations: gh.mutations(), entry: first.entry, confirm: async p => { assert.equal(p.target, null); return true; } });
    assert.equal(a.posted, true); assert.equal(a.updated, false);
    const second = await produce(r);
    assert.notEqual(second.entry.receipt.payloadSha256, first.entry.receipt.payloadSha256, 'a new run, new timings');
    assert.notEqual(second.entry.key, first.entry.key, 'each run has its own comment key, or the second would replace the first');
    assert.notEqual(second.path, first.path, 'each run has its own outbox file, or the second would replace the first');
    const b = await postEntry({ service: gh.service, mutations: gh.mutations(), entry: second.entry, confirm: async p => { assert.equal(p.target, null, 'the second run is a new comment, not an edit of the first'); return true; } });
    assert.equal(b.posted, true); assert.equal(b.updated, false); assert.notEqual(b.commentId, a.commentId);
    assert.equal(gh.comments.length, 2, 'two runs, two comments');
    assert.deepEqual(gh.writes.map(w => w[0]), ['POST', 'POST']);
    const v = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: asVerifierComments(gh.comments), facts: gitFacts(r.dir) });
    assert.equal(v.verdict, 'VERIFIED', 'two runs of one commit are not a duplicate');
    // The verifier is given the comments in the opposite order and still picks the newest run's.
    const flipped = asVerifierComments(gh.comments).reverse();
    const v2 = await verifyReceipt({ sha: r.head, stage: 'fixture', comments: flipped, facts: gitFacts(r.dir) });
    assert.equal(v2.verdict, 'VERIFIED');
    assert.ok(v2.checks.some(c => c.name === 'comment' && String(c.detail).includes(String(b.commentId))), 'the newest run\'s comment (the second) is the one checked: ' + JSON.stringify(v2.checks[0]));
    // The same run posted again (a resend) edits its own comment.
    const again = await postEntry({ service: gh.service, mutations: gh.mutations(), entry: second.entry, confirm: async p => { assert.equal(p.target, b.commentId); return true; } });
    assert.equal(again.updated, true); assert.equal(gh.comments.length, 2, 'a resend of one run never adds a comment');
  } finally { r.cleanup(); }
});

test('a different stage on the same SHA gets its own comment', async () => {
  const r = repo(); const gh = fakeGitHub();
  try {
    const one = await produce(r);
    await postEntry({ service: gh.service, mutations: gh.mutations(), entry: one.entry, confirm: async () => true });
    const other = { ...one.entry, key: receiptKey(r.head, 'other-stage') };
    await postEntry({ service: gh.service, mutations: gh.mutations(), entry: other, confirm: async () => true });
    assert.equal(gh.comments.length, 2);
  } finally { r.cleanup(); }
});

test('nothing is written when the owner declines in Terminal or denies the native approval', async () => {
  const r = repo(); const gh = fakeGitHub();
  try {
    const { entry } = await produce(r);
    assert.deepEqual(await postEntry({ service: gh.service, mutations: gh.mutations(), entry, confirm: async () => false }), { posted: false, reason: 'OWNER_DECLINED' });
    const denied = gh.mutations(async () => { throw new Error('denied'); });
    await assert.rejects(() => postEntry({ service: gh.service, mutations: denied, entry, confirm: async () => true }));
    assert.equal(gh.writes.length, 0);
  } finally { r.cleanup(); }
});

test('a privacy finding blocks posting and nothing leaves the Mac', async () => {
  const r = repo(); const gh = fakeGitHub();
  try {
    const { entry } = await produce(r);
    const leaky = { ...entry, comment: entry.comment + '\n/Users/ty/Desktop' };
    assert.deepEqual(await postEntry({ service: gh.service, mutations: gh.mutations(), entry: leaky, confirm: async () => true }), { posted: false, reason: 'PRIVACY_BLOCKED' });
    assert.equal(gh.writes.length, 0);
  } finally { r.cleanup(); }
});

test('the upsert operation refuses a malformed key and a stale target', async () => {
  const gh = fakeGitHub(); const m = gh.mutations();
  const version = (await gh.service.detail(101, { fresh: true })).version;
  await assert.rejects(() => m.handle({ action: 'preview', operationId: 'probe-badkey-0001', expectedVersion: version, operation: { kind: 'upsert-comment', number: 101, key: 'Bad Key!', comment: 'x' } }));
  const p = await m.handle({ action: 'preview', operationId: 'probe-stale-00001', expectedVersion: version, operation: { kind: 'upsert-comment', number: 101, key: 'probe:abc:stage', comment: 'x' } });
  assert.equal(p.target, null);
  // Someone else posts a comment with the same key between preview and approval: the issue version moves.
  gh.comments.push({ id: 5, body: 'y ' + upsertMarker('probe:abc:stage'), user: { login: 'other' }, updated_at: '2026-11-06T15:00:00Z' });
  await assert.rejects(() => m.handle({ action: 'approve', previewId: p.previewId, ownerApproved: true }));
  assert.equal(gh.writes.length, 0);
});

// ── Command lines ─────────────────────────────────────────────────────────────────────────────────────────
test('npm run probe --no-post prints the SHA and saves to the outbox; probe:verify reads a saved comment', async () => {
  const r = repo();
  try {
    const lines = []; const log = l => lines.push(String(l));
    const cwd = process.cwd();
    assert.equal(await probeMain(['--stage', 'fixture', '--no-post', '--no-ask'], { root: r.dir, log }), 0);
    assert.ok(lines.some(l => l === `Checked-out commit: ${r.head}`));
    const entry = readOutbox(newestOutbox(r.dir, r.head, 'fixture'));
    assert.equal(entry.state, 'pending');
    const file = join(r.dir, '.locai', 'comment.md');
    writeFileSync(file, entry.comment + '\n\n' + upsertMarker(entry.key));
    process.chdir(r.dir);
    try {
      const out = [];
      assert.equal(await verifyMain(['--sha', r.head, '--stage', 'fixture', '--comment-file', file], { log: l => out.push(l) }), 0);
      assert.match(out[0], /VERIFIED/);
      assert.equal(await verifyMain(['--sha', 'a'.repeat(40), '--stage', 'fixture', '--comment-file', file], { log: () => {} }), 1);
      assert.equal(await verifyMain(['--sha', 'short', '--stage', 'fixture'], { log: () => {} }), 2);
    } finally { process.chdir(cwd); }
    assert.equal(await probeMain(['--stage', 'BAD STAGE'], { root: r.dir, log: () => {} }), 2);
  } finally { r.cleanup(); }
});

test('npm run probe shows the exact text and posts only after a yes', async () => {
  const r = repo(); const gh = fakeGitHub();
  try {
    const lines = [];
    const answers = ['y'];
    assert.equal(await probeMain(['--stage', 'fixture', '--no-ask'], { root: r.dir, log: l => lines.push(String(l)), prompt: async () => answers.shift(), postWith: async () => ({ service: gh.service, mutations: gh.mutations() }) }), 0);
    const entry = readOutbox(newestOutbox(r.dir, r.head, 'fixture'));
    assert.ok(lines.includes(entry.comment), 'the exact comment was shown');
    assert.equal(entry.state, 'posted');
    assert.equal(gh.comments.length, 1);
    // Resend posts the saved receipt again without re-running: still one comment.
    assert.equal(await probeMain(['--stage', 'fixture', '--resend'], { root: r.dir, log: () => {}, prompt: async () => 'y', postWith: async () => ({ service: gh.service, mutations: gh.mutations() }) }), 0);
    assert.equal(gh.comments.length, 1);
  } finally { r.cleanup(); }
});

test('#88 settings reader reports numbers only', () => {
  assert.deepEqual(chromeSettings({ apps: [{ 'bundle-id': 'com.google.Chrome', flags: (1 << 25) | (1 << 3) }] }), { chromeListed: true, chromeFlags: (1 << 25) | (1 << 3), chromeAllowed: true, chromeAlertStyle: 1 });
  assert.deepEqual(chromeSettings({ apps: [] }), { chromeListed: false });
});

test('the kit files never import the model, provider or UI code', () => {
  for (const f of ['receipt.mjs', 'kit.mjs', 'post.mjs', 'verify.mjs', 'probe.mjs']) {
    const src = readFileSync(join(KIT_ROOT, 'scripts/probe', f), 'utf8');
    assert.doesNotMatch(src, /from '\.\.\/\.\.\/src\//, f);
  }
});

test('seeded probes: self-check, launcher states, echo pending', async () => {
  assert.deepEqual(await runSelfCheck({ identity: null }), { status: 'fail', code: 'NO_GIT_IDENTITY', metrics: { nodeMajor: Number(process.versions.node.split('.')[0]) } });
  assert.equal((await runSelfCheck({ identity: { commit: 'a'.repeat(40), dirty: false } })).status, 'pass');
  assert.deepEqual(await runLauncher({ fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING', detail: { url: LAUNCHER_URL, errorCode: 'ECONNREFUSED' } });   // v6.8.7.1: where it looked
  let asked;
  const ok = await runLauncher({ fetchImpl: async (u, init) => { asked = [u, init.headers['x-locai-client']]; return new Response(JSON.stringify({ repo: true })); } });
  assert.equal(ok.status, 'pass'); assert.deepEqual(asked, [LAUNCHER_URL, 'locai-app']); assert.equal('ollamaUp' in ok.metrics, false);
  assert.equal((await runLauncher({ fetchImpl: async () => new Response('{}', { status: 403 }) })).code, 'HTTP_403');
  // v6.8.6.4 Gate 6: the echo experiment is real now. Without LocAI it is NOT RUN; without the owner it is NOT RUN.
  assert.deepEqual(await runEcho({ fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await runEcho({ fetchImpl: async () => new Response('{}'), ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
});

test('Gate 6 probes: echo routes compared from LocAI Voice counters; Pocket numbers reported, never gated', async () => {
  // A scripted launcher: counters grow while TAI speaks; the listening route self-triggers less.
  let route = null, self = 0, echo = 0;
  const fetchImpl = async (u, init) => {
    const path = new URL(u).pathname, body = init?.body ? JSON.parse(init.body) : null;
    if (path === '/tai/speech/retained-stats') return new Response(JSON.stringify({ bargeIn: { bargeIn: self, echoSuppressed: echo }, voiceProcessing: { requested: true, enabled: true }, playbackRoute: route }));
    if (path === '/tai/speech/command' && body.cmd === 'start') { route = body.playbackRoute; return new Response('{}'); }
    if (path === '/tai/speech/command' && (body.cmd === 'speak' || body.cmd === 'speakGenerated')) { if (route === 'separate') self += 2; else echo += 1; return new Response('{}'); }
    if (path === '/tai/pocket/voices') return new Response(JSON.stringify({ ok: false }));
    return new Response('{}');
  };
  const realSetTimeout = globalThis.setTimeout; globalThis.setTimeout = (f) => realSetTimeout(f, 0);
  try {
    const r = await runEcho({ fetchImpl, ask: async () => 'y' });
    assert.equal(r.status, 'pass'); assert.equal(r.code, 'LISTENING_FEWER_SELF_TRIGGERS');
    assert.equal(r.metrics.separate_selfTriggers, 8); assert.equal(r.metrics.listening_selfTriggers, 0); assert.equal(r.metrics.listening_echoRejected, 4);
    assert.equal(r.metrics.vpEnabled, true); assert.equal(r.metrics.listeningRouteUsed, true); assert.equal(r.metrics.pocketVoice, false);
    assert.deepEqual(await runEcho({ fetchImpl, ask: async () => 's' }), { status: 'not-run', code: 'OWNER_SKIPPED' });
  } finally { globalThis.setTimeout = realSetTimeout; }
  // Owner Stop B: the run counts generated sentences per route, so a NOT-USED result names its cause.
  const counted = ({ refuse = null, apple = false }) => { let r = null, vp = true, starts = { separate: 0, listening: 0 }, fb = {};
    return async (u, init) => { const path = new URL(u).pathname, body = init?.body ? JSON.parse(init.body) : null;
      if (path === '/tai/speech/retained-stats') return new Response(JSON.stringify({ bargeIn: {}, voiceProcessing: { requested: true, enabled: vp }, playbackRoute: null, playbackRoutes: { ...starts }, generatedFallbacks: { ...fb }, routeRefused: refuse }));
      if (path === '/tai/pocket/voices') return new Response(JSON.stringify({ ok: true, voices: [{ id: 'pocket:paul', installed: true }] }));
      if (path === '/tai/pocket/readiness') return new Response(JSON.stringify({ state: 'ready' }));
      if (path === '/tai/speech/command' && body.cmd === 'start') { r = body.playbackRoute; return new Response('{}'); }
      if (path === '/tai/speech/command' && body.cmd === 'speakGenerated') { if (apple) fb['pocket-not-ready'] = (fb['pocket-not-ready'] ?? 0) + 1; else starts[refuse ? 'separate' : r]++; return new Response('{}'); }
      return new Response('{}'); }; };
  globalThis.setTimeout = (f) => realSetTimeout(f, 0);
  try {
    const ok = await runEcho({ fetchImpl: counted({}), ask: async () => 'y' });
    assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'NO_DIFFERENCE'); assert.equal(ok.metrics.listening_onListening, 4); assert.equal(ok.metrics.pocketWarm, true);
    const appleOnly = await runEcho({ fetchImpl: counted({ apple: true }), ask: async () => 'y' });
    assert.equal(appleOnly.status, 'fail'); assert.equal(appleOnly.code, 'NO_GENERATED_SPEECH'); assert.equal(appleOnly.metrics.listening_appleStoodIn, 4);
    const refused = await runEcho({ fetchImpl: counted({ refuse: 'listening-engine-stopped' }), ask: async () => 'y' });
    assert.equal(refused.status, 'fail'); assert.equal(refused.code, 'LISTENING_REFUSED_ENGINE_STOPPED');
  } finally { globalThis.setTimeout = realSetTimeout; }
  const pocketLauncher = (measure) => async (u) => { const path = new URL(u).pathname;
    if (path === '/tai/pocket/voices') return new Response(JSON.stringify({ ok: true, voices: [{ id: 'pocket:jane', installed: true }, { id: 'pocket:vera', installed: false }] }));
    if (path === '/tai/pocket/measure') return new Response(JSON.stringify(measure));
    return new Response('{}'); };
  const pv = await runPocketVoice({ fetchImpl: pocketLauncher({ ok: true, coldLoadMs: 1800, warmFirstAudioMs: 210, rtf: 0.31, rssMb: 410, cancelToStopMs: 40, streaming: true }) });
  assert.deepEqual(pv, { status: 'pass', code: 'OK', metrics: { coldLoadMs: 1800, warmFirstAudioMs: 210, rtf: 0.31, rssMb: 410, cancelToStopMs: 40, streaming: true, voicesInstalled: 1, voicesListed: 2 } });
  assert.equal((await runPocketVoice({ fetchImpl: async () => new Response(JSON.stringify({ ok: false })) })).code, 'POCKET_NOT_SET_UP');
  assert.deepEqual(await runPocketVoice({ fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

test('Gate 7 probes: Reminders and Mail readers report permission, switch, latency and counts only', async () => {
  const launcherWith = ({ remPerm = 'granted', consent = {}, mailCode = null }) => async (u, init) => {
    const url = new URL(u), body = init?.body ? JSON.parse(init.body) : null;
    if (url.pathname === '/tai/native/capabilities') return new Response(JSON.stringify({ apps: { senses: { state: 'ready', modules: [{ id: 'reminders', permission: { reminders: remPerm } }, { id: 'mail', permission: { automation: 'asked-on-first-use' } }] } } }));
    if (url.pathname === '/tai/native/consent') return new Response(JSON.stringify({ capabilities: Object.entries(consent).map(([id, v]) => ({ id, armed: true, ...v })) }));
    if (url.pathname === '/tai/native/invoke') {
      if (body.module === 'mail' && mailCode) return new Response(JSON.stringify({ t: 'error', code: mailCode }));
      if (body.module === 'reminders') return new Response(JSON.stringify({ t: 'result', result: { items: [{ title: 'Secret plan' }], counts: { open: 4, overdue: 1, today: 2 }, lists: 3 } }));
      if (body.op === 'accounts') return new Response(JSON.stringify({ t: 'result', result: { accounts: [{ kind: 'icloud', name: 'ty@icloud.com', supported: true }, { kind: 'other', name: 'Work', supported: false }] } }));
      return new Response(JSON.stringify({ t: 'result', result: { unread: 3, messages: [{ subject: 'Private', from: 'Sam' }], failures: [], coverage: body.args?.coverage ?? 'complete' } }));
    }
    return new Response('{}');
  };
  assert.deepEqual(await runReminders({ fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.equal((await runReminders({ fetchImpl: launcherWith({ remPerm: 'not-requested' }) })).code, 'PERMISSION_NOT_REQUESTED');
  assert.equal((await runReminders({ fetchImpl: launcherWith({}) })).code, 'READER_OFF', 'switched off is NOT RUN, never a pass');
  const rem = await runReminders({ fetchImpl: launcherWith({ consent: { 'reminders-read': { exclude: ['x'] } } }) });
  assert.equal(rem.status, 'pass'); assert.equal(rem.metrics.open, 4); assert.equal(rem.metrics.overdue, 1); assert.equal(rem.metrics.dueToday, 2); assert.equal(rem.metrics.listsLeftOut, 1);
  assert.equal((await runMail({ fetchImpl: launcherWith({ mailCode: 'mail-not-open' }) })).code, 'MAIL_NOT_OPEN');
  assert.equal((await runMail({ fetchImpl: launcherWith({ mailCode: 'permission' }) })).code, 'AUTOMATION_NOT_ALLOWED');
  const mail = await runMail({ fetchImpl: launcherWith({ consent: { 'mail-read': { accounts: ['icloud'] } } }) });
  assert.equal(mail.status, 'pass'); assert.equal(mail.metrics.unread, 3); assert.equal(mail.metrics.icloudOn, true); assert.equal(mail.metrics.gmailInMail, false); assert.equal(mail.metrics.otherAccounts, 1);
  // Only numbers and booleans: no title, subject, sender or account name can reach the receipt.
  const flat = JSON.stringify([rem, mail]);
  for (const secret of ['Secret plan', 'Private', 'Sam', 'icloud.com', 'Work']) assert.ok(!flat.includes(secret), secret);
  for (const v of Object.values({ ...rem.metrics, ...mail.metrics })) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  assert.equal(remindersEntry, runReminders); assert.equal(mailEntry, runMail);   // the probe list's entry files
  const { list } = loadProbeList(KIT_ROOT);   // throws if the list is invalid
  assert.deepEqual(probeListProblems(list), []);
  assert.ok(['reminders-reader', 'mail-reader', 'echo-route', 'pocket-voice'].every(id => list.stages['foundations-c'].includes(id)));
});

// v6.8.8.1 (Ty, 11-24): desk-scan-1's receipt was VALID but blocked-privacy (HOME_PATH) because its probe title named a
// home path. Titles are rendered into every receipt comment, so no title may trip the privacy check.
test('every probe title renders into a comment the privacy check lets post', () => {
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  const bad = Object.entries(list.probes).filter(([, p]) => privacyFindings(String(p.title ?? '')).length).map(([id]) => id);
  assert.deepEqual(bad, []);
});

// v6.8.6.5 Gate 1c: the knowing-a stage. A probe whose gate is not built yet is NOT RUN, never a pass.
test('knowing-a: stage seeded; unbuilt probes are NOT RUN; the fixture probe counts files and never passes on none', async () => {
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  for (const id of ['background-presence-retired', 'knowing-fixtures', 'knowing-responsiveness']) assert.ok(list.stages['knowing-a'].includes(id), id);
  const fixtures = await import('./probes/knowing-fixtures.mjs');
  assert.deepEqual(await fixtures.run({}, { files: [] }), { status: 'not-run', code: 'NOT_BUILT_YET', metrics: { files: 0 } });
  const ran = [];
  const r = await fixtures.run({}, { files: ['a.ts', 'b.ts'], runTest: async f => { ran.push(f); return f === 'b.ts' ? 1 : 0; } });
  assert.deepEqual(ran, ['a.ts', 'b.ts']);
  assert.equal(r.status, 'fail'); assert.equal(r.code, 'FIXTURE_FAILED'); assert.deepEqual(r.metrics, { files: 2, passed: 1, failed: 1 });
  const resp = await import('./probes/knowing-responsiveness.mjs');
  const refused = async () => { const e = new Error('refused'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
  assert.deepEqual(await resp.run({ fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

test('background-presence-retired: passes only when the old route is gone and the notice route answers a boolean', async () => {
  const { run } = await import('./probes/background-presence-retired.mjs');
  const fake = routes => async url => { const path = new URL(url).pathname; const r = routes[path]; return r ? new Response(JSON.stringify(r.body), { status: r.status }) : new Response('{}', { status: 404 }); };
  assert.deepEqual(await run({ fetchImpl: fake({ '/tai/retired/background-presence': { status: 200, body: { wasOn: true } } }) }), { status: 'pass', code: 'OK', metrics: { savedStateWasOn: true } });
  assert.equal((await run({ fetchImpl: fake({ '/tai/retired/background-presence': { status: 200, body: { wasOn: false } }, '/tai/background/status': { status: 200, body: {} } }) })).code, 'OLD_ROUTE_STILL_ANSWERS');
  assert.equal((await run({ fetchImpl: fake({}) })).code, 'NOTICE_HTTP_404');
  const refused = async () => { const e = new Error('refused'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
  assert.deepEqual(await run({ fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

// v6.8.6.5 Gate 6: the knowing-b stage and the Shelf launcher probe (counts only; the home folder must stay refused).
test('knowing-b: stage seeded; shelf-launcher posts counts only and fails if the home folder is accepted', async () => {
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  for (const id of ['knowing-fixtures', 'shelf-launcher', 'knowing-responsiveness']) assert.ok(list.stages['knowing-b'].includes(id), id);
  const { run } = await import('./probes/shelf-launcher.mjs');
  const fake = (status, preview) => async (url) => { const path = new URL(url).pathname; return path === '/tai/shelf/status' ? new Response(JSON.stringify(status), { status: 200 }) : path === '/tai/shelf/preview' ? new Response(JSON.stringify(preview.body), { status: preview.status }) : new Response('{}', { status: 404 }); };
  const folders = [{ id: 'shf-1', label: 'Private Docs', path: '/Users/x/Private Docs', state: 'active', availability: 'online' }, { id: 'shf-2', label: 'Old', path: '/Volumes/Old', state: 'paused', availability: 'offline' }];
  const ok = await run({ fetchImpl: fake({ policyRevision: 'shelf@1', folders, loadError: null }, { status: 400, body: { reason: 'refused-location' } }) });
  assert.deepEqual(ok, { status: 'pass', code: 'OK', metrics: { folders: 2, active: 1, paused: 1, unavailable: 1 } });
  assert.ok(!JSON.stringify(ok).includes('Private') && !JSON.stringify(ok).includes('/Users'));
  assert.equal((await run({ fetchImpl: fake({ policyRevision: 'shelf@1', folders: [], loadError: null }, { status: 200, body: {} }) })).code, 'HOME_NOT_REFUSED');
  assert.equal((await run({ fetchImpl: fake({ policyRevision: 'shelf@1', folders: [], loadError: null }, { status: 400, body: { reason: 'refused-location' } }) })).code, 'OK_NO_FOLDERS_YET');
  const refused = async () => { const e = new Error('refused'); e.cause = { code: 'ECONNREFUSED' }; throw e; };
  assert.deepEqual(await run({ fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

// v6.8.6.5 close: knowing-b, "Keep TAI ready". A fake LocAI that warms each part after a delay, then answers the first reply.
// The real `appleModel availability` response (AppleModelModule.swift): a `state` word, never an `available` flag.
const APPLE_AVAILABLE = { state: 'available', detail: "Apple's on-device model is ready.", osBuild: '26A5000', guardrailModes: ['default'], contextTokens: 4096 };
const APPLE_UNAVAILABLE = { state: 'modelNotReady', detail: 'The model is still downloading.', osBuild: '26A5000' };
test('knowing-b: Apple readiness reads the real `state` field, not a nonexistent `available`', async () => {
  const { appleAvailable } = await import('./probes/knowing-ready.mjs');
  assert.equal(appleAvailable(APPLE_AVAILABLE), true);
  assert.equal(appleAvailable(APPLE_UNAVAILABLE), false);
  assert.equal(appleAvailable({ available: true }), false, 'the old shape does not exist and must not count');
  assert.equal(appleAvailable(undefined), false);
});

test('knowing-b: stage seeded; cold start per part, which engine spoke the first reply, memory with everything warm (numbers only)', async () => {
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  assert.deepEqual(probeListProblems(list), []);
  assert.ok(list.stages['knowing-b'].includes('knowing-ready'), 'the readiness probe is in knowing-b');
  assert.ok(list.stages['knowing-b'].indexOf('knowing-ready') < list.stages['knowing-b'].indexOf('native-check'), 'it runs before anything restarts a helper');
  const { run } = await import('./probes/knowing-ready.mjs');
  let clock = 1_000_000;
  const world = (spokenBy, { selected = 'pocket:paul', trace = 'pass', voiceSource = 'manifest-default', lastWarm = null, pocketStuck = false } = {}) => { const t0 = clock, at = { senses: 500, voice: 900, apple: 1500, pocket: 4000, qwen: 7000 }; const up = k => clock - t0 >= at[k]; const receipts = [];
    return async (u, init) => { const url = new URL(u), body = init?.body ? JSON.parse(init.body) : null, p = url.pathname;
      const json = (b, ok = true) => new Response(JSON.stringify(b), { status: ok ? 200 : 500 });
      if (p === '/tai/native/status') return json({ startedAt: t0 - 2000, apps: { senses: { state: up('senses') ? 'ready' : 'starting', pid: 11 }, voice: { state: up('voice') ? 'ready' : 'starting', pid: 12 } } });
      if (p === '/tai/native/invoke') return json({ result: up('apple') ? APPLE_AVAILABLE : APPLE_UNAVAILABLE });
      if (p === '/tai/local/status') return json({ state: up('qwen') ? 'ready' : 'loading', pid: 13, coldStartMs: 6800, configured: { pythonExists: true, modelExists: true } });
      if (p === '/tai/pocket/voices') return json({ ok: true, voices: [{ id: 'pocket:jane', installed: true }, { id: 'pocket:paul', installed: true }] });
      if (p === '/tai/pocket/readiness') { assert.equal(url.searchParams.get('voiceId'), selected, 'the voice the APP selected is the voice measured (not a hardcoded one)'); return json({ state: up('pocket') && !pocketStuck ? 'ready' : 'cold' }); }
      if (p === '/tai/pocket/status') return json({ worker: { rssMb: 410, modelLoaded: up('pocket'), voices: up('pocket') ? [selected.slice(7)] : [] }, receipts, lastWarm, appTrace: trace === 'none' ? [] : trace === 'pass' ? [{ kind: 'pass', prepared: true, mode: 'qwen-apple', voiceId: selected, voiceSource, rosterLoaded: true, keepReadyOn: true }] : [{ kind: 'skip', why: trace, mode: null, voiceSource: 'none', rosterLoaded: false, keepReadyOn: trace !== 'off' }] });
      if (p === '/tai/speech/command') { assert.equal(body.voiceId, selected); assert.equal(body.whenNotReady, 'apple'); assert.equal(body.text, 'Ready.'); receipts.push({ id: 'pocket-1', utteranceId: body.utteranceId, voice: selected.slice(7), outcome: 'completed', spokenBy, warmAtEnqueue: true, ttfaMs: 180 }); return json({ ok: true }); }
      return json({}); }; };
  const sleep = async ms => { clock += ms; };
  const exec = (c, a) => c === 'ps' ? { stdout: ({ 13: '2097152', 11: '204800', 12: '102400' })[a[a.length - 1]] + '\n' } : { stdout: 'The system has 16 GB. System-wide memory free percentage: 41%\n' };
  const ok = await run({ fetchImpl: world('pocket') }, { sleep, exec, now: () => clock, pollMs: 500, maxWaitMs: 60_000 });
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'OK');
  assert.equal(ok.metrics.coldStart, true); assert.equal(ok.metrics.launcherAgeAtStartMs, 2000);
  assert.equal(ok.metrics.partsExpected, 5); assert.equal(ok.metrics.partsReady, 5);
  for (const [k, lo] of [['sensesReadyMs', 500], ['voiceAppReadyMs', 900], ['appleReadyMs', 1500], ['pocketReadyMs', 4000], ['qwenReadyMs', 7000]]) assert.ok(ok.metrics[k] >= lo && ok.metrics[k] < lo + 1500, `${k} ${ok.metrics[k]}`);
  assert.equal(ok.metrics.allReadyMs, ok.metrics.qwenReadyMs);
  assert.equal(ok.metrics.firstReplySpokenByPocket, true); assert.equal(ok.metrics.firstReplySpokenByApple, false); assert.equal(ok.metrics.firstReplyFirstAudioMs, 180);
  assert.deepEqual([ok.metrics.pocketRssMb, ok.metrics.qwenRssMb, ok.metrics.sensesRssMb, ok.metrics.voiceRssMb, ok.metrics.totalWarmRssMb, ok.metrics.systemFreePercent], [410, 2048, 200, 100, 2758, 41]);
  for (const v of Object.values(ok.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean');
  // The first reply was spoken by Apple: the probe fails (expected: Pocket).
  clock = 1_000_000; assert.deepEqual([(await run({ fetchImpl: world('apple') }, { sleep, exec, now: () => clock, maxWaitMs: 60_000 })).code], ['FIRST_REPLY_NOT_POCKET']);
  // Nothing prepared TAI (LocAI not open in a browser): a part never gets ready.
  clock = 1_000_000; const base = world('pocket'); const stuck = await run({ fetchImpl: async (u, i) => { const r = await base(u, i); return new URL(u).pathname === '/tai/pocket/readiness' ? new Response(JSON.stringify({ state: 'cold' })) : r; } }, { sleep, exec, now: () => clock, maxWaitMs: 20_000 });
  assert.equal(stuck.status, 'fail'); assert.equal(stuck.code, 'PARTS_NOT_READY'); assert.equal(stuck.metrics.partsReady, 4); assert.equal(stuck.metrics.pocketReadyMs, undefined);
  // Everything already warm at the first look: a pass that says it is not a cold measurement.
  clock = 1_000_000; const w = world('pocket'); clock += 60_000;
  const warm = await run({ fetchImpl: w }, { sleep, exec, now: () => clock, maxWaitMs: 5_000 });
  assert.equal(warm.code, 'OK_ALREADY_WARM'); assert.equal(warm.metrics.coldStart, false); assert.equal(warm.metrics.pocketReadyMs, 0);
  // Checkpoint B: the probe measures the voice the APP selected (here Jane, not Paul), and still needs it ready plus a Pocket-spoken reply in that voice.
  clock = 1_000_000; const jane = await run({ fetchImpl: world('pocket', { selected: 'pocket:jane', voiceSource: 'saved' }) }, { sleep, exec, now: () => clock, pollMs: 500, maxWaitMs: 60_000 });
  assert.equal(jane.code, 'OK'); assert.equal(jane.metrics.appVoiceIsPocket, true); assert.equal(jane.metrics.appVoiceSaved, true); assert.equal(jane.metrics.appVoiceIsPaul, false); assert.equal(jane.metrics.receiptVoiceMatchesReadiness, true); assert.equal(jane.metrics.selectedVoiceLoaded, true);
  // It stops within seconds, with the app's own reason, instead of waiting out the whole time (the 4-minute timeout of the first receipts).
  const fast = async (opts, expected) => { clock = 1_000_000; const t = clock; const r = await run({ fetchImpl: world('pocket', opts) }, { sleep, exec, now: () => clock, pollMs: 500, maxWaitMs: 240_000 }); assert.equal(r.status, 'fail'); assert.equal(r.code, expected); assert.ok(clock - t <= 25_000, `${expected} came after ${clock - t} ms`); for (const v of Object.values(r.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean'); return r; };
  const none = await fast({ trace: 'none' }, 'APP_NEVER_PREPARED'); assert.equal(none.metrics.appTraceSeen, false);
  await fast({ trace: 'off' }, 'APP_SKIPPED_OFF');
  await fast({ trace: 'mode-not-local' }, 'APP_SKIPPED_MODE_NOT_LOCAL');
  const sys = await fast({ selected: 'apple.ava', voiceSource: 'system-default' }, 'APP_VOICE_NOT_POCKET'); assert.equal(sys.metrics.appVoiceSystemDefault, true); assert.equal(sys.metrics.appVoiceIsPocket, false);
  await fast({ selected: 'pocket:gone', voiceSource: 'saved' }, 'APP_VOICE_NOT_INSTALLED');
  await fast({ lastWarm: { voice: 'paul', ok: false, code: 'voice-missing' }, pocketStuck: true }, 'POCKET_WARM_FAILED');
  // A transient warm failure (a worker crash) is NOT terminal: the app retries it, so the probe keeps waiting for it.
  clock = 1_000_000; const retrying = await run({ fetchImpl: world('pocket', { lastWarm: { voice: 'paul', ok: false, code: 'worker-crash' } }) }, { sleep, exec, now: () => clock, pollMs: 500, maxWaitMs: 60_000 }); assert.equal(retrying.code, 'OK');
  assert.deepEqual(await run({ fetchImpl: refused }, {}), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

// ── v6.8.6.6 ready-a: the voice acceptance pass rules (plan Gate 1a) ─────────────────────────────────────────────────
import { judge, overlapMs, stepMetrics } from './probes/ready-voice-lib.mjs';
test('Desk Lab owner gesture probe separates observed success, failure, partial and no owner', async () => {
  const { run, CASES } = await import('./probes/desk-gesture-owner.mjs');
  const { run: fixtures, DESK_GESTURE_FIXTURES } = await import('./probes/desk-gesture-fixtures.mjs');
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  assert.ok(list.stages['desk-gestures'].includes('desk-gesture-owner'));
  assert.equal((await run({})).status, 'not-run');
  assert.equal((await run({ ask: async () => 's' })).code, 'OWNER_SKIPPED');
  for (const [answers, status] of [
    [['y', ...CASES.map(() => 'y')], 'pass'],
    [['y', 'n', ...CASES.slice(1).map(() => 'y')], 'fail'],
    [['y', 's', ...CASES.slice(1).map(() => 'y')], 'not-run'],
  ]) {
    const queue = [...answers]; const result = await run({ ask: async () => queue.shift() });
    assert.equal(result.status, status);
    assert.equal(result.metrics.checks, CASES.length);
    assert.equal(result.metrics.passed + result.metrics.failed + result.metrics.notRun, CASES.length);
    for (const value of Object.values(result.metrics)) assert.ok(typeof value === 'number' || typeof value === 'boolean');
  }
  const seen = []; const good = await fixtures({}, { runTest: async file => { seen.push(file); return 0; } });
  assert.deepEqual(seen, [...DESK_GESTURE_FIXTURES]); assert.equal(good.metrics.passed, 2);
  assert.equal((await fixtures({}, { runTest: async () => 1 })).status, 'fail');
  const timeout = await fixtures({}, { runTest: async () => ({ exitCode: null, timedOut: true }) });
  assert.equal(timeout.status, 'fail'); assert.equal(timeout.code, 'FIXTURE_TIMEOUT'); assert.equal(timeout.metrics.timedOut, 2);
});
test('ready-a: the selected voice must speak in normal steps; the failure step needs a reasoned fallback; not exercised is not a pass', () => {
  const pocket = { spokenBy: 'pocket', outcome: 'completed', voice: 'jean', timings: { waitForWorkerMs: 3, synthesisMs: 410, playbackStartMs: 22 } };
  const apple = { spokenBy: 'apple', fallbackReason: 'slow-first-audio', slowPhase: 'waiting-for-worker', outcome: 'cancelled', voice: 'jean' };
  assert.equal(judge('warm', { rec: pocket }).status, 'pass');
  assert.deepEqual(judge('warm', { rec: apple }), { status: 'fail', code: 'FELL_BACK_SLOW_FIRST_AUDIO' });
  assert.equal(judge('failure', { rec: apple }).status, 'pass', 'the worker failure step requires the fallback with its reason, not Jean');
  assert.equal(judge('failure', { rec: { spokenBy: 'apple' } }).code, 'FALLBACK_WITHOUT_REASON');
  assert.equal(judge('overlap', { rec: pocket, exercised: false }).status, 'not-run', 'no overlap is reported as not exercised');
  assert.equal(judge('next', { rec: pocket, lateAudio: true }).code, 'STOPPED_REPLY_PLAYED');
  assert.equal(overlapMs(0, 100, 50, 200), 50); assert.equal(overlapMs(0, 10, 20, 30), 0);
  const m = stepMetrics('s2', 'pocket:jean', pocket);
  assert.deepEqual([m.s2SelectedSpoke, m.s2WaitForWorkerMs, m.s2SynthesisMs, m.s2PlaybackStartMs], [true, 3, 410, 22]);
  const f = stepMetrics('s1', 'pocket:jean', apple);
  assert.equal(f.s1Fallback_slow_first_audio, true); assert.equal(f.s1SlowWhile_waiting, true); assert.equal(f.s1SelectedSpoke, false);
  for (const k of Object.keys({ ...m, ...f })) assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, `metric name ${k} survives the receipt sanitizer`);
});

// v6.8.6.6 ready-a: each step module against a scripted launcher (no Mac, no audio). Proves the wiring and the codes.
import { run as readyColdWarm } from './probes/ready-voice-cold-warm.mjs';
import { run as readyOverlap } from './probes/ready-voice-overlap.mjs';
import { run as readyBackground } from './probes/ready-voice-background.mjs';
import { run as readyFailure } from './probes/ready-voice-failure.mjs';
import { run as readyStop } from './probes/ready-voice-stop.mjs';
import { run as readyExtra } from './probes/ready-voice-extra.mjs';
function scriptedLauncher({ spoken = 'pocket', folders = [], qwen = 'stopped' } = {}) {
  const receipts = []; let n = 0;
  const json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace(/^http:\/\/127\.0\.0\.1:8890/, '').split('?')[0];
    const body = init.body ? JSON.parse(init.body) : {};
    if (path === '/tai/pocket/status') return json({ appTrace: [{ kind: 'pass', voiceId: 'pocket:jean', voiceSource: 'saved' }], receipts, worker: { pid: 4242, rssMb: 400 } });
    if (path === '/tai/pocket/voices') return json({ ok: true, voices: [{ id: 'pocket:jean', installed: true }, { id: 'pocket:paul', installed: true }] });
    if (path === '/tai/pocket/readiness') return json({ state: 'ready' });
    if (path === '/tai/pocket/warm') return json({ ok: true, loadMs: 900 });
    if (path === '/tai/local/status') return json({ state: qwen });
    if (path === '/tai/shelf/status') return json({ folders });
    if (path === '/tai/shelf/scan') return json({ ok: true });
    if (path === '/tai/speech/command' && body.cmd === 'speakGenerated') {
      receipts.unshift({ id: `r${++n}`, utteranceId: body.utteranceId, replyId: body.replyId, voice: 'jean', warmAtEnqueue: true, outcome: spoken === 'pocket' ? 'completed' : 'cancelled', spokenBy: spoken, playAckMs: 40, ...(spoken === 'apple' ? { fallbackReason: 'worker-crash' } : {}), timings: { waitForWorkerMs: 2, synthesisMs: 380, playbackStartMs: 20 } });
      return json({ ok: true });
    }
    return json({ ok: true });
  };
  return { fetchImpl, sleep: async () => {} };
}
test('ready-a step modules: codes and metrics from a scripted launcher', async () => {
  const cw = await readyColdWarm(scriptedLauncher());
  assert.equal(cw.status, 'pass'); assert.equal(cw.metrics.s1SelectedSpoke, true); assert.equal(cw.metrics.s2SynthesisMs, 380);
  assert.equal((await readyColdWarm(scriptedLauncher({ spoken: 'apple' }))).code, 'S1_FELL_BACK_WORKER_CRASH');
  assert.deepEqual(await readyOverlap(scriptedLauncher()), { status: 'not-run', code: 'QWEN_NOT_READY' });
  assert.deepEqual(await readyBackground(scriptedLauncher()), { status: 'not-run', code: 'NO_SHELF_FOLDER' });
  const bg = await readyBackground(scriptedLauncher({ folders: [{ id: 'f1', state: 'active' }] }));
  assert.equal(bg.status, 'pass');
  const killed = [];
  const fail = await readyFailure(scriptedLauncher({ spoken: 'apple' }), { kill: pid => killed.push(pid) });
  assert.equal(fail.status, 'pass', 'the failure step passes on a reasoned fallback'); assert.deepEqual(killed, [4242]);
  const stop = await readyStop(scriptedLauncher());
  assert.equal(stop.status, 'fail'); assert.equal(stop.code, 'S6_STOPPED_REPLY_PLAYED', 'a scripted launcher that plays the late sentence fails the stop step');
  const extra = await readyExtra(scriptedLauncher());
  assert.equal(extra.metrics.otherVoices, 1); assert.equal(extra.metrics.otherVoiceLoadP50Ms, 900);
});

// v6.8.6.6 corrective: the repaired probes (their verdict rules are unchanged; the measurement and the codes are fixed).
test('knowing-responsiveness: the first Qwen text is found in the worker\'s real NDJSON (a space after the colon)', async () => {
  const { qwenFirstText } = await import('./probes/knowing-responsiveness.mjs');
  const stream = lines => new Response(new ReadableStream({ start(c) { for (const l of lines) c.enqueue(new TextEncoder().encode(l + '\n')); c.close(); } }), { status: 200 });
  const fake = lines => async (url, init = {}) => {
    const path = String(url).replace(/^http:\/\/127\.0\.0\.1:8890/, '');
    if (path === '/tai/local/status') return new Response(JSON.stringify({ state: 'ready' }));
    if (path === '/tai/local/generate') return stream(lines);
    return new Response('{}');
  };
  const spaced = await qwenFirstText({ fetchImpl: fake(['{"type": "text", "text": "The", "requestId": "x"}', '{"type": "metrics"}']) });
  assert.equal(typeof spaced.first, 'number', 'Python json.dumps output counts as a Qwen sample');
  const compact = await qwenFirstText({ fetchImpl: fake(['{"type":"text","text":"The"}']) });
  assert.equal(typeof compact.first, 'number');
  const none = await qwenFirstText({ fetchImpl: fake(['{"type": "metrics"}']) });
  assert.equal(none.first, undefined); assert.equal(none.refused, 0, 'a stream with no text is still reported, never counted as a sample');
});

test('desk-lab-tracking: per-camera codes, a longer first-frame wait, and the owner can skip a camera', async () => {
  const m = await import('./probes/desk-lab-tracking.mjs');
  assert.ok(m.FIRST_FRAME_WAIT_MS > 4000, 'the first frame gets longer than the 4 s measuring window');
  assert.equal(m.cameraCode({ frames: 0, sensesError: 'permission' }), 'PERMISSION');
  assert.equal(m.cameraCode({ frames: 0, sensesError: 'busy' }), 'DEVICE_BUSY');
  assert.equal(m.cameraCode({ frames: 0, sensesError: 'camera' }), 'DEVICE_BUSY');
  assert.equal(m.cameraCode({ frames: 0, sensesError: 'camera-gone' }), 'CAMERA_GONE');
  assert.equal(m.cameraCode({ frames: 0, sensesError: null }), 'NO_FRAMES');
  assert.equal(m.cameraCode({ frames: 30, detectPct: 0 }), 'NO_HANDS_IN_VIEW');
  assert.equal(m.cameraCode({ frames: 30, detectPct: 80 }), null);
  const chunk = { captureToSendMs: 10, sentAt: Date.now(), analyzeMs: 5, cpuPercent: 3, hands: [{}] };
  const fetchImpl = (behave) => async (url, init = {}) => {
    const path = String(url).replace(/^http:\/\/127\.0\.0\.1:8890/, ''); const body = init.body ? JSON.parse(init.body) : {};
    if (path === '/tai/native/consent/grant') return new Response(JSON.stringify({ consentRef: 'c1' }));
    if (path === '/tai/native/invoke' && body.op === 'cameras') return new Response(JSON.stringify({ result: { cameras: [{ id: 'a', name: 'Webcam', kind: 'built-in' }, { id: 'b', name: 'Desk View', kind: 'desk-view' }] } }));
    if (path === '/tai/native/invoke' && body.op === 'track') {
      const lines = behave[body.args.deviceId]; return new Response(new ReadableStream({ start(c) { for (const l of lines) c.enqueue(new TextEncoder().encode(JSON.stringify(l) + '\n')); c.close(); } }));
    }
    return new Response('{}');
  };
  const frames = Array.from({ length: 8 }, () => ({ t: 'stream', chunk }));
  // Camera 1 measures; camera 2 is not in position: the owner skips it, and a skipped camera is not a failure.
  const answers = ['y', 'y', 's']; const ask = async () => answers.shift();
  const ok = await m.run({ fetchImpl: fetchImpl({ a: frames, b: [] }), ask });
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.cam2Skipped, true); assert.equal(ok.metrics.measured, 1);
  // A permission error on camera 2 is named for that camera.
  const a2 = ['y', 'y', 'y']; const bad = await m.run({ fetchImpl: fetchImpl({ a: frames, b: [{ t: 'error', code: 'permission' }] }), ask: async () => a2.shift() });
  assert.deepEqual([bad.status, bad.code], ['fail', 'CAM2_PERMISSION']);
  const a3 = ['y', 's', 's']; assert.equal((await m.run({ fetchImpl: fetchImpl({}), ask: async () => a3.shift() })).code, 'OWNER_SKIPPED_ALL');
});

test('ready-voice-stop: Pocket must be warm and audible again after the worker kill before Stop is tested', async () => {
  const { ensurePocketRecovered } = await import('./probes/ready-voice-lib.mjs');
  const json = b => new Response(JSON.stringify(b));
  let states = ['cold', 'warming', 'ready'], warms = 0;
  const receipts = [];
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace(/^http:\/\/127\.0\.0\.1:8890/, '').split('?')[0]; const body = init.body ? JSON.parse(init.body) : {};
    if (path === '/tai/pocket/readiness') return json({ state: states.length > 1 ? states.shift() : states[0] });
    if (path === '/tai/pocket/warm') { warms++; return json({ ok: true }); }
    if (path === '/tai/pocket/status') return json({ receipts });
    if (path === '/tai/speech/command') { receipts.unshift({ id: `r${receipts.length}`, utteranceId: body.utteranceId, replyId: body.replyId, voice: 'jean', outcome: 'completed', spokenBy: 'pocket', playAckMs: 40 }); return json({ ok: true }); }
    return json({});
  };
  const r = await ensurePocketRecovered({ fetchImpl, sleep: async () => {} }, 'pocket:jean');
  assert.equal(r.ok, true); assert.equal(warms, 1, 'a cold Pocket is warmed once, then waited for'); assert.equal(r.metrics.recoveredAudible, true);
  const never = await ensurePocketRecovered({ fetchImpl: async (u, i) => String(u).includes('readiness') ? json({ state: 'cold' }) : fetchImpl(u, i), sleep: async () => {} }, 'pocket:jean', { timeoutMs: 60_000, now: (() => { let t = 0; return () => (t += 20_000); })() });  // v6.8.7.3 D10: the fake clock goes in the options (it sat in ctx and the test waited 60 real seconds)
  assert.equal(r.ok && never.ok, false); assert.equal(never.code, 'POCKET_NOT_RECOVERED');
  const silent = await ensurePocketRecovered({ fetchImpl: async (u, i) => { const x = await fetchImpl(u, i); if (String(u).includes('/tai/pocket/status')) { const b = await x.json(); return json({ receipts: b.receipts.map(({ playAckMs, ...rest }) => rest) }); } return x; }, sleep: async () => {} }, 'pocket:jean', { now: (() => { let t = 0; return () => (t += 1000); })() });
  assert.equal(silent.ok, false);
});

test('mail-reader: cold and warm reads have their own deadlines and report where the time goes', async () => {
  const { MAIL_COLD_DEADLINE_MS, MAIL_WARM_DEADLINE_MS } = await import('./probes/readers.mjs');
  assert.ok(MAIL_COLD_DEADLINE_MS > MAIL_WARM_DEADLINE_MS);
  const deadlines = [];
  let partial = false;
  const mk = (listFail) => async (u, init) => {
    const url = new URL(u), body = init?.body ? JSON.parse(init.body) : null;
    if (url.pathname === '/tai/native/capabilities') return new Response(JSON.stringify({ apps: { senses: { state: 'ready', modules: [{ id: 'mail' }] } } }));
    if (url.pathname === '/tai/native/consent') return new Response(JSON.stringify({ capabilities: [{ id: 'mail-read', armed: true, accounts: ['icloud'] }] }));
    if (body.op === 'accounts') return new Response(JSON.stringify({ t: 'result', result: { accounts: [{ kind: 'icloud', supported: true }] } }));
    deadlines.push(body.deadlineMs);
    if (listFail && deadlines.length === listFail.at) return new Response(JSON.stringify({ t: 'error', code: 'deadline' }));
    return new Response(JSON.stringify({ t: 'result', result: { unread: 2, messages: [], failures: body.args?.kind === undefined && partial ? ['mailbox-unresolved'] : [], coverage: body.args?.kind === undefined && partial ? 'partial' : 'complete', accountResults: partial ? [{ status: 'mailbox-unresolved' }] : [], windowed: true, timings: { accountsMs: 300, fetchMs: 900, totalMs: 1200 } } }));
  };
  const ok = await runMail({ fetchImpl: mk(null) });
  assert.equal(ok.status, 'pass'); assert.deepEqual(deadlines, [MAIL_COLD_DEADLINE_MS, MAIL_WARM_DEADLINE_MS, MAIL_WARM_DEADLINE_MS, MAIL_WARM_DEADLINE_MS, MAIL_WARM_DEADLINE_MS], 'cold, warm, then the iCloud, Gmail and today scopes, each on the warm deadline');
  assert.equal(ok.metrics.coldFetchMs, 900); assert.equal(ok.metrics.warmAccountsMs, 300); assert.equal(ok.metrics.windowed, true);
  assert.equal(ok.metrics.coverageComplete, true); assert.equal(ok.metrics.accountFailures, 0);
  // The conversational deadline is the real contract; the probe never raises it, and the cold allowance cannot excuse a read over it.
  const { MAIL_CONVERSATIONAL_DEADLINE_MS } = await import('./probes/readers.mjs');
  assert.equal(MAIL_CONVERSATIONAL_DEADLINE_MS, 30_000);
  // Partial coverage / account failures are never an unqualified PASS.
  partial = true; deadlines.length = 0;
  const part = await runMail({ fetchImpl: mk(null) });
  assert.equal(part.status, 'fail'); assert.equal(part.code, 'PARTIAL_COVERAGE'); assert.equal(part.metrics.accountFailures, 1); assert.equal(part.metrics.coverageComplete, false);
  partial = false;
  deadlines.length = 0; assert.equal((await runMail({ fetchImpl: mk({ at: 1 }) })).code, 'COLD_DEADLINE');
  deadlines.length = 0; assert.equal((await runMail({ fetchImpl: mk({ at: 2 }) })).code, 'WARM_DEADLINE', 'a slow warm read is its own failure, not hidden by the cold allowance');
});

// v6.8.6.6: the os-check stage (run on macOS 26 before an upgrade and again after; see docs/OS_UPGRADE.md).
test('os-check: stage is seeded, probes read without asking, and nothing hard-fails on a newer macOS', async () => {
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  assert.deepEqual(probeListProblems(list), []);
  const ids = list.stages['os-check']; for (const id of ['os-build', 'native-apps-build', 'os-permissions', 'os-apple-model', 'os-engines', 'os-remote', 'os-diff']) assert.ok(ids.includes(id), id);
  assert.equal(ids.at(-1), 'os-diff', 'the diff runs last, over the rows before it');
  const json = b => new Response(JSON.stringify(b));
  // os-build: 26 and later (27.2 included) are supported; below 26 and a missing toolchain are named.
  const { run: osBuild } = await import('./probes/os-build.mjs');
  const mac = (ver, { sdk = '27.2', swift = 'Apple Swift version 6.4 (swiftlang)' } = {}) => (cmd, args) => cmd === 'sw_vers' ? { status: 0, stdout: args[0] === '-productVersion' ? ver : '26A123' } : cmd === 'xcrun' ? (sdk ? { status: 0, stdout: sdk } : { status: 1, stdout: '' }) : cmd === 'swiftc' ? (swift ? { status: 0, stdout: swift } : { status: 1, stdout: '' }) : { status: 0, stdout: '/Library/Developer/CommandLineTools' };
  const ok = await osBuild({ exec: mac('27.2') });
  assert.deepEqual([ok.status, ok.code, ok.metrics.osMajor, ok.metrics.osMinor, ok.metrics.supported, ok.metrics.swiftMajor], ['pass', 'OK', 27, 2, true, 6]);
  assert.equal((await osBuild({ exec: mac('26.5.2', { sdk: '26.5' }) })).metrics.osPatch, 2);
  assert.equal((await osBuild({ exec: mac('15.6') })).code, 'OS_BELOW_26');
  assert.equal((await osBuild({ exec: mac('27.2', { sdk: null }) })).code, 'TOOLCHAIN_NEEDS_REINSTALL');
  assert.equal((await osBuild({ exec: () => ({ status: 1, stdout: '' }) })).code, 'NOT_MACOS');
  // os-permissions: numbers only, never asks.
  const { run: osPerms, permissionStates, PERMISSION_STATE } = await import('./probes/os-permissions.mjs');
  const caps = { apps: { voice: { state: 'ready', modules: [{ id: 'voice', permission: { microphone: 'granted' } }] }, senses: { state: 'ready', modules: [{ id: 'imageSource', permission: { screen: 'denied', camera: 'not-requested' } }, { id: 'calendar', permission: { calendar: 'write-only' } }, { id: 'reminders', permission: { reminders: 'granted' } }, { id: 'contacts', permission: { contacts: 'granted' } }, { id: 'mail', permission: { automation: 'asked-on-first-use' } }] } } };
  assert.equal(permissionStates(caps).screen, 'denied'); assert.equal(PERMISSION_STATE.granted, 2);
  const p = await osPerms({ fetchImpl: async () => json(caps) });
  assert.deepEqual([p.status, p.metrics.micState, p.metrics.screenState, p.metrics.cameraState, p.metrics.calendarState, p.metrics.automationState, p.metrics.permissionsNeedAttention], ['pass', 2, 3, 1, 5, 7, 2]);
  assert.deepEqual(await osPerms({ fetchImpl: async () => { const e = new Error('r'); e.cause = { code: 'ECONNREFUSED' }; throw e; } }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  // os-apple-model: unavailable is a fact (pass with its reason), not a probe failure.
  const { run: osModel } = await import('./probes/os-apple-model.mjs');
  const model = state => async () => json({ t: 'result', result: { state, guardrailModes: ['default'] } });
  assert.deepEqual([(await osModel({ fetchImpl: model('available') })).code, (await osModel({ fetchImpl: model('model-not-ready') })).code, (await osModel({ fetchImpl: model('model-not-ready') })).status], ['AVAILABLE', 'UNAVAILABLE_MODEL_NOT_READY', 'pass']);
  // os-remote: Remote access on while Tailscale is down is named.
  const { run: osRemote } = await import('./probes/os-remote.mjs');
  const remote = (enabled, ts) => ({ fetchImpl: async () => json({ enabled, listening: enabled, devices: [{}, {}], relayOnline: false, loadError: null }), exec: () => ({ status: 0, stdout: JSON.stringify({ BackendState: ts }) }) });
  assert.deepEqual([(await osRemote(remote(false, 'Stopped'))).code, (await osRemote(remote(true, 'Running'))).code, (await osRemote(remote(true, 'Stopped'))).code, (await osRemote(remote(true, 'Running'))).metrics.remoteDevices], ['OFF', 'ON', 'REMOTE_ON_TAILSCALE_NOT_RUNNING', 2]);
  // os-engines: imports and MLX device, through a scripted interpreter.
  const { run: osEngines } = await import('./probes/os-engines.mjs');
  const engines = ({ pocketOut = '{"torch":"2.8.0","mps":true}', mlxOut = '{"device":"Device(gpu, 0)","vlm":true,"ms":120,"mlx":"0.30.1"}', warm = true } = {}) => ({
    exists: () => true,
    exec: (cmd, args) => ({ status: 0, stdout: String(args[2]).includes('pocket_tts') ? pocketOut : mlxOut }),
    fetchImpl: async (u, init = {}) => { const path = new URL(u).pathname; return json(path === '/tai/pocket/status' ? { manifest: { path: '/nonexistent/manifest.json' } } : path === '/tai/pocket/voices' ? { defaultVoice: 'pocket:paul', voices: [{ id: 'pocket:paul', installed: true }] } : path === '/tai/pocket/warm' ? { ok: warm, warmupMs: 80 } : path === '/tai/local/status' ? { state: 'stopped', configured: { python: '/q/python', pythonExists: true } } : {}); } });
  // The Pocket interpreter is read from the manifest on disk; with no manifest it is NOT SET UP: say so.
  assert.equal((await osEngines(engines())).code, 'POCKET_NOT_SET_UP');
  const mdir = mkdtempSync(join(tmpdir(), 'locai-os-engines-')); writeFileSync(join(mdir, 'manifest.json'), JSON.stringify({ python: '/p/python' }));
  const withManifest = o => { const e = engines(o); const f = e.fetchImpl; return { ...e, fetchImpl: async (u, i) => new URL(u).pathname === '/tai/pocket/status' ? json({ manifest: { path: join(mdir, 'manifest.json') } }) : f(u, i) }; };
  const good = await osEngines(withManifest());
  assert.deepEqual([good.status, good.code, good.metrics.pocketImports, good.metrics.pocketWarmOk, good.metrics.mlxGpu, good.metrics.mlxRan, good.metrics.torchMajor, good.metrics.mlxMinor, good.metrics.pocketWarmupMs], ['pass', 'OK', true, true, true, true, 2, 30, 80]);
  assert.equal((await osEngines(withManifest({ mlxOut: '{"device":"Device(cpu, 0)","vlm":true,"ms":9,"mlx":"0.30.1"}' }))).code, 'MLX_NOT_ON_GPU');
  assert.equal((await osEngines(withManifest({ pocketOut: 'ImportError' }))).code, 'POCKET_IMPORT_FAILED');
  assert.equal((await osEngines(withManifest({ warm: false }))).code, 'POCKET_WARM_FAILED');
  // os-diff: baseline, then a changed permission after the "upgrade" is reported, and a regression fails.
  const { run: osDiff, diffRows } = await import('./probes/os-diff.mjs');
  const root = mkdtempSync(join(tmpdir(), 'locai-os-check-')); let n = 0; const stamp = () => `2026-11-0${++n}T00-00-00-000Z`;
  const rowsA = [{ id: 'os-build', status: 'pass', code: 'OK', metrics: { osMajor: 26, osMinor: 5, osPatch: 2, darwinMajor: 25, sdkMajor: 26 } }, { id: 'os-permissions', status: 'pass', code: 'OK', metrics: { micState: 2, screenState: 2, pocketWarmMs: 900 } }];
  const logs = []; const log = l => logs.push(l);
  assert.deepEqual(await osDiff({ root, results: rowsA }, { log, stamp }), { status: 'not-run', code: 'NO_BASELINE', metrics: { previousFound: false, rows: 2 } });
  const rowsB = [{ id: 'os-build', status: 'pass', code: 'OK', metrics: { osMajor: 27, osMinor: 2, osPatch: 0, darwinMajor: 26, sdkMajor: 27 } }, { id: 'os-permissions', status: 'pass', code: 'OK', metrics: { micState: 2, screenState: 1, pocketWarmMs: 4000 } }];
  const d = await osDiff({ root, results: rowsB }, { log, stamp });
  assert.equal(d.status, 'pass'); assert.equal(d.code, 'CHANGED_NO_REGRESSION'); assert.equal(d.metrics.osChanged, true); assert.equal(d.metrics.differences, 6, 'timings are not differences; the five OS fields and the screen state are');
  assert.ok(logs.some(l => /os-permissions · metric screenState 2 → 1/.test(l)), 'the screen permission reset is shown on the screen');
  const reg = await osDiff({ root, results: [{ id: 'os-build', status: 'fail', code: 'TOOLCHAIN_NEEDS_REINSTALL', metrics: rowsB[0].metrics }, rowsB[1]] }, { log, stamp });
  assert.deepEqual([reg.status, reg.code, reg.metrics.regressions], ['fail', 'REGRESSED_SINCE_LAST_RUN', 1]);
  assert.deepEqual(diffRows(rowsB, rowsB), []);
  // Receipts carry only numbers and booleans.
  for (const v of Object.values({ ...ok.metrics, ...p.metrics, ...d.metrics })) assert.ok(typeof v === 'number' || typeof v === 'boolean');
});

test('hands-a: bounded fixtures, truthful native gaps and partial owner observations', async () => {
  const { run: fixtures, HANDS_FIXTURES } = await import('./probes/hands-fixtures.mjs');
  const seen = [];
  const ok = await fixtures({}, { runTest: async file => { seen.push(file); return { exitCode: 0, timedOut: false }; } });
  assert.equal(ok.status, 'pass'); assert.equal(ok.metrics.passed, HANDS_FIXTURES.length); assert.deepEqual(seen, [...HANDS_FIXTURES]);
  const bad = await fixtures({}, { runTest: async file => ({ exitCode: file.includes('hands-pilot') ? 1 : 0 }) });
  assert.equal(bad.status, 'fail'); assert.equal(bad.metrics.failed, 1);
  const timeout = await fixtures({}, { runTest: async () => ({ exitCode: null, timedOut: true }) });
  assert.equal(timeout.code, 'FIXTURE_TIMEOUT'); assert.equal(timeout.metrics.timedOut, HANDS_FIXTURES.length);
  const { run: readiness } = await import('./probes/hands-native-readiness.mjs');
  const ready = await readiness({ fetchImpl: async () => Response.json({ apps: { senses: { state: 'ready', modules: [{ id: 'appleModel' }, { id: 'handPose' }] } } }) });
  assert.equal(ready.status, 'not-run'); assert.equal(ready.code, 'NATIVE_MODEL_GATES_PENDING');
  assert.equal(ready.metrics.appleModelListed, true); assert.equal(ready.metrics.nativeExecutorWired, false);
  assert.equal((await readiness({ fetchImpl: async () => Response.json({ ok: true }) })).status, 'fail');
  const { run: owner, CASES } = await import('./probes/hands-owner-rehearsal.mjs');
  assert.equal((await owner({})).status, 'not-run');
  for (const [answer, expected] of [['y', 'pass'], ['n', 'fail'], ['s', 'not-run']]) {
    const replies = ['y', ...CASES.map(() => answer)]; const result = await owner({ ask: async () => replies.shift() });
    assert.equal(result.status, expected); assert.equal(result.metrics.checks, CASES.length);
    for (const value of Object.values(result.metrics)) assert.ok(typeof value === 'number' || typeof value === 'boolean');
  }
  const list = JSON.parse(readFileSync(join(KIT_ROOT, 'scripts/probe/probe-list.json'), 'utf8'));
  assert.deepEqual(probeListProblems(list), []);
  for (const id of ['hands-fixtures', 'hands-native-readiness', 'hands-owner-rehearsal', 'desk-gesture-owner']) assert.ok(list.stages['hands-a'].includes(id));
});

test('hands-workspace: exact built source, missing evidence and separate task chains fail closed', async () => {
  const { sourceRows, classifyDemo, demo, camera } = await import('./probes/hands-workspace-evidence.mjs');
  const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) }, at = Date.now();
  const source = { ...identity, dirty: false };
  const row = (event, metrics = {}, runId = 'run-one') => ({ id: event, suiteId: 'hands-workspace', source, at, event, runId, metrics });
  const events = [row('started'), row('paused'), row('observed'), row('proposed'), row('approved'), row('dispatch', {commitment:true}), row('result', {confirmed:true}), row('receipt', {result:true,persisted:true,confirmed:true}), row('restored', {confirmed:true})];
  assert.equal(sourceRows(events, identity, at).length, events.length);
  for (const source of [{ ...identity, dirty: true }, { ...identity, commit: 'c'.repeat(40), dirty:false }, { ...identity, tree:'c'.repeat(40), dirty:false }]) assert.equal(sourceRows([{...events[0],source}], identity, at).length, 0);
  for (const claim of ['progression','stop','approval','persistence','recovery']) assert.equal(classifyDemo(events,claim).status,'pass');
  assert.equal(classifyDemo([], 'progression').code,'UNKNOWN_APP_EVIDENCE');
  assert.notEqual(classifyDemo(events.map(r=>r.event==='receipt'?{...r,metrics:{persisted:false}}:r),'persistence').status,'pass');
  assert.equal(classifyDemo([...events,row('dispatch',{commitment:true})],'approval').status,'fail');
  assert.notEqual(classifyDemo(events.filter(r=>r.event!=='restored'),'recovery').status,'pass');
  assert.notEqual(classifyDemo(events.map(r=>({...r,runId:r.event})), 'progression').status,'pass');
  assert.equal((await demo({ask:null})).code,'OWNER_CHECK_NEEDED');
  assert.equal((await camera({ask:async()=> 'n notes that never leave the Mac'})).status,'fail');
  const list=JSON.parse(LIST);
  assert.equal(list.stages['hands-workspace'].includes('desk-gesture-owner'),false);
  assert.equal(list.stages['hands-workspace'].includes('hands-owner-rehearsal'),false);
});

test('hands-workspace: SDK declaration discovery never claims feature/runtime implementation', async () => {
  const { run } = await import('./probes/hands-sdk-surface.mjs');
  const dir=mkdtempSync(join(tmpdir(),'locai-sdk-surface-'));
  try {
    assert.equal((await run({exec:()=>({status:1})})).status,'not-run');
    const module=join(dir,'System/Library/Frameworks/FoundationModels.framework/Modules/FoundationModels.swiftmodule');
    mkdirSync(module,{recursive:true});
    writeFileSync(join(module,'arm64e-apple-macos.swiftinterface'),'public var contextSize: Int { get }\npublic struct ImageContent {}');
    const result=await run({root:dir,exec:()=>({status:0,stdout:dir})});
    assert.equal(result.status,'not-run');
    assert.equal(result.code,'SDK_DISCOVERED_NATIVE_FEATURES_PENDING');
    assert.equal(result.metrics.contextSizeDeclared,true);
    assert.equal(result.metrics.imageDeclarationMentioned,true);
    assert.equal(result.metrics.nativeImageRuntimeVerified,false);
    assert.ok(readFileSync(join(dir,'.locai/probe/logs/hands-sdk-declarations.txt'),'utf8').includes('not runtime acceptance'));
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test('SDK API probe separates compile binding from native runtime acceptance', async()=>{
 const {run,API_CASES}=await import('./probes/hands-sdk-api.mjs');
 const dir=mkdtempSync(join(tmpdir(),'locai-sdk-api-'));
 try {
  const result=await run({root:dir,exec:(cmd,args)=>({status:args.includes('--show-sdk-version')?0:args.at(-1).includes('modelContextSize')?1:0,stdout:args.includes('--show-sdk-version')?'27.2':'',stderr:''})});
  assert.equal(result.status,'not-run');assert.equal(result.metrics.runtimeExercised,false);
  assert.equal(result.metrics.modelContextSize,false);assert.equal(result.metrics.compiled,Object.keys(API_CASES).length-1);
  assert.equal((await run({exec:()=>({status:0,stdout:'26.5'})})).code,'SDK_27_REQUIRED');
 } finally {rmSync(dir,{recursive:true,force:true});}
});

test('AFM native context probe requires real component counts and keeps model quality separate',async()=>{
 const {run}=await import('./probes/afm-native-context.mjs');
 const calls=[];
 const fetchImpl=async(_url,init)=>{
  const b=JSON.parse(init.body);calls.push(b.op);
  return Response.json({t:'result',result:b.op==='availability'?{state:'available'}:b.op==='respond'?{text:'Not four',contextAccounting:{basis:'native-components',promptTokens:8,instructionTokens:0,toolTokens:0,contextTokens:32768,countMs:3}}:{}});
 };
 const r=await run({fetchImpl});assert.equal(r.status,'pass');assert.equal(r.metrics.replyMatches,false);assert.equal(r.metrics.retainedHistoryKnown,false);assert.equal(calls.at(-1),'close');
 const ndjson=await run({fetchImpl:async(url,init)=>{const result=await fetchImpl(url,init);return new Response(JSON.stringify({t:'stream',chunk:{delta:'4'}})+'\n'+await result.text()+'\n');}});assert.equal(ndjson.status,'pass');
 const unavailable=await run({fetchImpl:async()=>Response.json({t:'result',result:{state:'unavailable'}})});
 assert.equal(unavailable.status,'not-run');
});

// ── v6.8.8.4 Gate C (C3): a stage may declare that a dirty folder is what it measures (build-0's allowance) ──────────
{
  const withStages = extra => { const l = JSON.parse(String(LIST)); l.stages.allowed = ['kit-self-check']; l.stages.plain = ['kit-self-check']; l.stageAllowances = { allowed: ['DIRTY_TREE'] }; Object.assign(l, extra); return Buffer.from(JSON.stringify(l)); };
  const produceAllow = (r, stage, extra = {}) => produceReceipt({ root: r.dir, stage, platform: 'linux', fetchImpl: refused, clock, readList: () => withStages({}), ...extra });
  const selfCheckThen = fn => ({ 'kit-self-check': async () => { fn(); return { status: 'pass', code: 'OK' }; } });

  test('allowance: a folder dirty BEFORE a stage that declares DIRTY_TREE is VALID; the same folder is INVALID for a stage that does not', async () => {
    const r = repo();
    try {
      writeFileSync(join(r.dir, 'stray.txt'), 'x'); writeFileSync(join(r.dir, 'package.json'), JSON.stringify({ version: '6.8.6.4', edited: true }));
      const allowed = (await produceAllow(r, 'allowed')).entry;
      assert.equal(allowed.receipt.validity, 'VALID'); assert.deepEqual(allowed.receipt.invalidReasons ?? [], []);
      assert.equal(allowed.receipt.commit, r.head);
      const plain = (await produceAllow(r, 'plain')).entry;
      assert.equal(plain.receipt.validity, 'INVALID'); assert.deepEqual(plain.receipt.invalidReasons, ['DIRTY_TREE'], 'an undeclared stage stays INVALID');
    } finally { r.cleanup(); }
  });

  test('allowance: a stage that dirties the folder itself is INVALID even when it declares DIRTY_TREE', async () => {
    const clean = repo();
    try {
      assert.deepEqual((await produceAllow(clean, 'allowed', { overrides: selfCheckThen(() => writeFileSync(join(clean.dir, 'made-by-stage.txt'), 'x')) })).entry.receipt.invalidReasons, ['DIRTY_TREE'], 'a clean folder the stage dirtied');
    } finally { clean.cleanup(); }
    const dirty = repo();
    try {
      writeFileSync(join(dirty.dir, 'stray.txt'), 'x');
      assert.deepEqual((await produceAllow(dirty, 'allowed', { overrides: selfCheckThen(() => writeFileSync(join(dirty.dir, 'more.txt'), 'y')) })).entry.receipt.invalidReasons, ['DIRTY_TREE'], 'a folder dirty before that the stage changed further');
    } finally { dirty.cleanup(); }
  });

  test('allowance: a moved HEAD is INVALID whatever the allowance says', async () => {
    const r = repo();
    try {
      writeFileSync(join(r.dir, 'stray.txt'), 'x');
      const moved = () => { r.git('add', 'package.json'); r.git('commit', '-q', '--allow-empty', '-m', 'moved by the stage'); };
      const { entry } = await produceAllow(r, 'allowed', { overrides: selfCheckThen(moved) });
      assert.equal(entry.receipt.validity, 'INVALID');
    } finally { r.cleanup(); }
  });

  test('allowance: only DIRTY_TREE, only for a listed stage, only as a list', () => {
    const base = () => JSON.parse(String(LIST));
    assert.deepEqual(probeListProblems(base()), [], 'the real list, with its build-0 allowance, is well formed');
    assert.deepEqual(base().stageAllowances, { 'build-0': ['DIRTY_TREE'], 'build-1': ['DIRTY_TREE'] });
    const bad = a => { const l = base(); l.stageAllowances = a; return probeListProblems(l); };
    assert.match(bad({ 'no-such-stage': ['DIRTY_TREE'] }).join('\n'), /unknown stage no-such-stage/);
    assert.match(bad({ fixture: ['HEAD_MISMATCH'] }).join('\n'), /only DIRTY_TREE may be allowed/);
    assert.match(bad({ fixture: ['DIRTY_TREE', 'ANYTHING'] }).join('\n'), /only DIRTY_TREE/);
    assert.match(bad({ fixture: 'DIRTY_TREE' }).join('\n'), /only DIRTY_TREE/);
    assert.deepEqual(bad({ fixture: ['DIRTY_TREE'] }), [], 'a declared, listed stage is accepted');
    assert.deepEqual(bad({}), []);
    assert.throws(() => loadProbeList('/', { read: () => Buffer.from(JSON.stringify({ ...base(), stageAllowances: { fixture: ['X'] } })) }), /Probe list is invalid/);
  });
}
