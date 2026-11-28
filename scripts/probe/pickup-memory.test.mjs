// v6.8.7.3 Gate 2 — the pickup-memory probe against a stand-in launcher made of the PRODUCTION memory store and the
// PRODUCTION notice queue (a scripted typed decision in place of Apple's model), in a temp folder. Also the guard on
// /tai/memory/probe-expire: it ages only a probe's own memories. No Mac, no model, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore, isProbeMarked, PROBE_AGING_OFF } from '../tai-store/memory.mjs';
import { createNoticeQueue } from '../tai-store/noticer.mjs';
import { run as pickupMemory, isMarked } from './probes/pickup-memory.mjs';
import { sanitizeResult } from './receipt.mjs';

const H = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' };
/** A scripted decision: keep the probe's statements as a distilled sentence opening with Ty (v6.8.8.3 G3: a raw "Ty said: …" is refused 'not-distilled'); never anything else. */
const keepProbeLines = async (prompt, _instructions, schema) => {
  if (schema?.name === 'Episode') return { values: { summary: 'A short probe conversation about cables, a dashboard theme and cable tags in the probe studio.' } };
  const said = prompt.replace(/^Ty said: /, '');
  if (!/cobalt/.test(said)) return { values: { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' } };
  return { values: { keep: true, text: `Ty ${said.replace(/^I\s+/, '').replace(/[.]+$/, '')}.`, kind: 'fact', category: /prefer/.test(said) ? 'preference' : /decided/.test(said) ? 'decision' : 'about-you', subject: said.split(' ').slice(-3).join(' ') } };
};

/** The launcher's memory routes (memory.mjs `handle`) and noticing routes (as locai-tai-services.mjs routes them). */
function standIn({ decide = keepProbeLines, active = false } = {}) {
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-probe-mem-')), embedder: null });
  const queue = createNoticeQueue({ decide, store, idleMs: 60_000 });
  if (active) queue.setActive(true);
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(String(url)), method = init.method ?? 'GET', body = init.body ? JSON.parse(init.body) : null;
    const p = u.pathname.slice('/tai/memory/'.length);
    calls.push(p);
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (p === 'notice-status') return json(queue.status());
    if (p === 'session-ended') return json(queue.enqueue(body.session));
    if (p === 'notice-now') { await queue.runNow(); return json(queue.status()); }
    const req = Object.assign(new EventEmitter(), { method, headers: H });
    let out;
    const done = store.handle(u, req, (code, b) => { out = { code, b }; });
    if (method === 'POST') { req.emit('data', Buffer.from(init.body)); req.emit('end'); }
    await done;
    return json(out.b, out.code);
  };
  return { store, queue, calls, fetchImpl };
}
const ctx = (s, extra = {}) => ({ platform: 'linux', twin: true, fetchImpl: s.fetchImpl, nonce: 'abc123', ...extra });

test('pickup-memory: noticed, explicit-only refused, promoted, expired, and nothing of the probe left behind', async () => {
  const s = standIn();
  const owner = s.store.put({ text: 'A memory of the owner that the probe must never touch.', kind: 'fact', source: 'owner', sourceRefs: [] }).memory;
  const r = await pickupMemory(ctx(s));
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'MEMORY_OK');
  assert.equal(r.metrics.noticedKept, 3); assert.equal(r.metrics.explicitOnlyRefused, true);
  assert.equal(r.metrics.promotedToKnown, true); assert.equal(r.metrics.expiredDeleted, true);
  assert.equal(r.metrics.episodeSaved, true, 'the session\'s summary was saved as a past conversation (and removed with the rest)');
  assert.equal(r.metrics.leftBehind, 0);
  assert.equal(s.store.list({ limit: 10000 }).filter(isMarked).length, 0, 'every marked memory and episode is gone');
  assert.equal(s.store.get(owner.id).text, owner.text, 'the owner\'s memory is untouched');
  assert.ok(s.calls.includes('probe-expire') && s.calls.includes('used'));
  // The receipt carries numbers, true/false and a code only.
  const clean = sanitizeResult('pickup-memory', r, { allowDetail: true });
  assert.deepEqual(Object.keys(clean.metrics).sort(), Object.keys(r.metrics).sort(), 'every metric survives sanitizing');
  assert.ok(Object.values(clean.metrics).every(v => typeof v === 'number' || typeof v === 'boolean'));
  assert.ok(!JSON.stringify(clean).includes('cobalt'), 'no memory text in the receipt');
});

test('pickup-memory: each step names its own failure; cleanup still runs', async () => {
  const none = standIn({ decide: async () => ({ values: { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' } }) });
  const a = await pickupMemory(ctx(none));
  assert.equal(a.code, 'NOTHING_NOTICED'); assert.equal(a.metrics.explicitOnlyRefused, true); assert.equal(a.metrics.leftBehind, 0);
  assert.match(a.detail.refused, /not-worth-keeping/);

  const one = standIn({ decide: async (p) => (/drawer/.test(p) ? keepProbeLines(p) : { values: { keep: false, text: '', kind: 'note', category: 'small-talk', subject: '' } }) });
  assert.equal((await pickupMemory(ctx(one))).code, 'TOO_FEW_NOTICED');

  const live = standIn({ active: true });
  const b = await pickupMemory(ctx(live));
  assert.equal(b.status, 'not-run'); assert.equal(b.code, 'CONVERSATION_LIVE');
  assert.ok(!live.calls.includes('session-ended'), 'nothing is posted while a conversation is live');

  assert.deepEqual(await pickupMemory({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
  const down = await pickupMemory({ platform: 'darwin', fetchImpl: async () => { throw Object.assign(new Error('x'), { cause: { code: 'ECONNREFUSED' } }); } });
  assert.equal(down.code, 'LOCAI_NOT_RUNNING');
});

test('the aging setting: off, the launcher refuses the route with its own code and the probe is NOT RUN; on, it works', async () => {
  const s = standIn();
  const post = async (path, body) => { const r = await s.fetchImpl(`http://127.0.0.1:8890/tai/memory/${path}`, { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const marked = () => s.store.put({ text: `The owner keeps spare cables in the cobalt drawer ${Math.random()}.`, kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:locai-probe-memory-y-u1', 'session:locai-probe-memory-y'] }, { by: 'noticer' }).memory;
  // Allowed until the owner turns it off; the setting is the store's own (on the Mac), so it holds without the page.
  assert.equal(s.store.status().probeAging, true);
  assert.equal((await post('probe-aging', { allowed: 'no' })).status, 422, 'only true or false');
  const off = await post('probe-aging', { allowed: false });
  assert.equal(off.status, 200); assert.equal(off.body.probeAging, false); assert.equal(s.store.status().probeAging, false);
  const mine = marked();
  assert.throws(() => s.store.probeExpire(mine.id), e => e.code === PROBE_AGING_OFF);
  const refused = await post('probe-expire', { id: mine.id });
  assert.equal(refused.status, 403); assert.equal(refused.body.code, 'probe-aging-off');
  assert.equal(s.store.get(mine.id).text, mine.text); assert.equal(s.store.get(mine.id).expiresAt, mine.expiresAt, 'not aged, not deleted');
  s.store.remove(mine.id);
  // The probe: the first three steps run, the aging step is NOT RUN with its code, nothing of the probe is left behind.
  const r = await pickupMemory(ctx(s));
  assert.equal(r.status, 'not-run', JSON.stringify(r)); assert.equal(r.code, 'AGING_ROUTE_OFF');
  assert.deepEqual([r.metrics.agingRouteOff, r.metrics.expiredDeleted, r.metrics.promotedToKnown, r.metrics.leftBehind], [true, false, true, 0]);
  assert.equal(sanitizeResult('pickup-memory', r).status, 'not-run', 'never a pass');
  assert.equal(s.store.list({ limit: 10000 }).filter(isMarked).length, 0);
  // The setting survives the store being reopened (it is in the store's settings on disk), then on again: it works.
  const dir = mkdtempSync(join(tmpdir(), 'locai-probe-mem-'));
  const first = createMemoryStore({ dir, embedder: null }); first.setProbeAging(false); first.close();
  const again = createMemoryStore({ dir, embedder: null });
  assert.equal(again.status().probeAging, false); again.close();
  assert.equal((await post('probe-aging', { allowed: true })).body.probeAging, true);
  const back = marked();
  assert.equal((await post('probe-expire', { id: back.id })).body.expired, true);
  const pass = await pickupMemory(ctx(s));
  assert.equal(pass.status, 'pass', JSON.stringify(pass)); assert.equal(pass.metrics.agingRouteOff, false);
});

test('probe-expire ages only a probe\'s own noticed memory; the owner\'s memories are refused', async () => {
  const t = Date.parse('2026-11-13T12:00:00Z');
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-probe-mem-')), embedder: null, now: () => t });
  const mine = store.put({ text: 'The owner keeps spare cables in the cobalt drawer.', kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:locai-probe-memory-x-u1', 'session:locai-probe-memory-x'] }, { by: 'noticer' }).memory;
  const owners = store.put({ text: 'The owner mixes on a 16 GB MacBook Pro.', kind: 'fact', source: 'tai-noticed', category: 'about-you', sourceRefs: ['turn:tai-abc-u1', 'session:tai-abc'] }, { by: 'noticer' }).memory;
  const core = store.put({ text: 'The studio door code is on the whiteboard.', kind: 'fact', source: 'owner', sourceRefs: [] }).memory;
  assert.equal(isProbeMarked(mine), true); assert.equal(isProbeMarked(owners), false); assert.equal(isProbeMarked(core), false);
  assert.throws(() => store.probeExpire(owners.id), /probe/); assert.throws(() => store.probeExpire(core.id), /probe/);
  assert.equal(store.get(owners.id).text, owners.text); assert.equal(store.get(owners.id).expiresAt, owners.expiresAt, 'not aged');
  assert.deepEqual(store.probeExpire('mem-nope'), { expired: false, reason: 'no-such-memory' });
  assert.equal(store.probeExpire(mine.id).expired, true);
  assert.equal(store.get(mine.id).text, '', 'deleted, text included');
  assert.ok(store.learnedLog(5).some(l => l.memoryId === mine.id && l.action === 'expired'));
  // Over HTTP the refusal is a 422 and changes nothing.
  const req = Object.assign(new EventEmitter(), { method: 'POST', headers: H });
  let out; const done = store.handle(new URL('http://127.0.0.1/tai/memory/probe-expire'), req, (code, b) => { out = { code, b }; });
  req.emit('data', Buffer.from(JSON.stringify({ id: owners.id }))); req.emit('end'); await done;
  assert.equal(out.code, 422); assert.equal(store.get(owners.id).deletedAt, undefined);
});
