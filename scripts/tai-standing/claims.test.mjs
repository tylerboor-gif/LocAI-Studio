// v6.8.8.6 session 2 (Gate A5) — one claim per action that changes something, across windows and restarts.
// Real claims module and the real standing service routes on a temp dir; a fake clock; made-up ids. No Mac, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createActionClaims, CLAIM_HELD_MS } from './claims.mjs';
import { createStandingService } from './service.mjs';

const T0 = 1_700_000_000_000;
const tmp = () => mkdtempSync(join(tmpdir(), 'locai-claims-'));
const A = { actionId: 'act-save-note-1', capabilityId: 'notes.save', title: 'Save to Apple Notes', paramsDigest: 'p-abc', page: 'win-a' };

test('the first claim wins; a second claim from another window gets the first one\'s record and no claim', () => {
  const c = createActionClaims({ dir: tmp(), now: () => T0, boot: 'boot-1' });
  const first = c.claim(A);
  assert.equal(first.ok, true, 'the first claim is granted');
  assert.equal(first.claim.reading, 'in-progress');
  const second = c.claim({ ...A, page: 'win-b' });
  assert.equal(second.ok, false, 'OLD: each browser kept its own record, so a second window ran the action again; now the launcher refuses it');
  assert.equal(second.existing.page, 'win-a', "the second window is handed the first one's record");
  assert.equal(second.existing.title, 'Save to Apple Notes');
  assert.equal(c.claim({ actionId: '' }).ok, false, 'a claim needs an action id');
});

test('after a restart an unfinished claim reads uncertain and the same id is still refused', () => {
  const dir = tmp();
  createActionClaims({ dir, now: () => T0, boot: 'boot-1' }).claim(A);
  const after = createActionClaims({ dir, now: () => T0 + 1000, boot: 'boot-2' });
  assert.equal(after.read(A.actionId).reading, 'uncertain', 'OLD: nothing at the launcher said whether it ran; now an unfinished claim from another boot is uncertain, not in progress');
  const again = after.claim(A);
  assert.equal(again.ok, false, 'a retry after the restart is refused (it would run a possibly-done action twice)');
  assert.equal(again.existing.reading, 'uncertain');
  assert.equal(after.claim({ ...A, actionId: 'act-new-id' }).ok, true, 'only a new action id runs');
});

test('finish records the outcome once; a second finish keeps the first', () => {
  const c = createActionClaims({ dir: tmp(), now: () => T0, boot: 'boot-1' });
  assert.equal(c.finish({ actionId: 'nope', outcome: 'completed' }).ok, false, 'no claim, no finish');
  c.claim(A);
  assert.equal(c.finish({ actionId: A.actionId, outcome: 'bogus' }).ok, false, 'an unknown outcome is refused');
  const f1 = c.finish({ actionId: A.actionId, outcome: 'completed', detail: 'saved' });
  assert.equal(f1.ok, true); assert.equal(f1.claim.reading, 'completed');
  const f2 = c.finish({ actionId: A.actionId, outcome: 'failed', detail: 'late' });
  assert.equal(f2.claim.outcome, 'completed', 'the first outcome is kept; a later one does not rewrite it');
  assert.equal(f2.already, true);
  assert.equal(c.read(A.actionId).detail, 'saved');
  // a finished claim stays finished across a restart
  const dir = tmp(); const x = createActionClaims({ dir, now: () => T0, boot: 'b1' }); x.claim(A); x.finish({ actionId: A.actionId, outcome: 'failed' });
  assert.equal(createActionClaims({ dir, now: () => T0, boot: 'b2' }).read(A.actionId).reading, 'failed');
});

test('a claim held past CLAIM_HELD_MS with no outcome reads uncertain, even in the same boot', () => {
  let t = T0; const c = createActionClaims({ dir: tmp(), now: () => t, boot: 'boot-1' });
  c.claim(A);
  t = T0 + CLAIM_HELD_MS - 1; assert.equal(c.read(A.actionId).reading, 'in-progress', 'inside the window it is still in progress');
  t = T0 + CLAIM_HELD_MS; assert.equal(c.read(A.actionId).reading, 'uncertain', 'OLD: a claimer that died mid-action read in progress forever; now it reads uncertain');
  assert.equal(c.claim(A).ok, false, 'and it is never run again by itself');
});

test('the service routes: claim, second claim, read, finish, all guarded', async () => {
  const dir = tmp();
  const svc = createStandingService({ prefsDir: dir, platform: 'linux', now: () => T0, guardRequest: (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req) => ({ body: req.body }) });
  const call = async (method, path, body) => { let out; await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body }, (code, b) => { out = { code, body: b }; }); return out; };
  assert.equal(await svc.handle(new URL('http://x/tai/standing/claim'), { method: 'GET', headers: {} }, (code) => assert.equal(code, 403)), true, 'guarded like the other routes');
  const first = await call('POST', 'claim', A);
  assert.equal(first.code, 200); assert.equal(first.body.ok, true);
  const second = await call('POST', 'claim', { ...A, page: 'win-b' });
  assert.equal(second.code, 200); assert.equal(second.body.ok, false, 'the second window is told no'); assert.equal(second.body.existing.page, 'win-a');
  assert.equal((await call('POST', 'claim', { title: 'no id' })).code, 422, 'a claim without an id is refused');
  assert.equal((await call('GET', `claim?id=${encodeURIComponent(A.actionId)}`)).body.claim.reading, 'in-progress');
  assert.equal((await call('GET', 'claim?id=unknown')).body.claim, null);
  const fin = await call('POST', 'claim/finish', { actionId: A.actionId, outcome: 'completed', detail: 'ok' });
  assert.equal(fin.code, 200); assert.equal(fin.body.claim.reading, 'completed');
  assert.equal((await call('POST', 'claim/finish', { actionId: 'none', outcome: 'completed' })).code, 422);
  assert.equal((await call('GET', `claim?id=${encodeURIComponent(A.actionId)}`)).body.claim.reading, 'completed');
  // a second service on the same dir (a restart) still refuses the id
  const svc2 = createStandingService({ prefsDir: dir, platform: 'linux', now: () => T0, guardRequest: () => ({ ok: true }), readBoundedJson: async (req) => ({ body: req.body }) });
  let out; await svc2.handle(new URL('http://x/tai/standing/claim'), { method: 'POST', headers: {}, body: A }, (code, b) => { out = b; });
  assert.equal(out.ok, false, 'after a restart the id is still taken');
});
