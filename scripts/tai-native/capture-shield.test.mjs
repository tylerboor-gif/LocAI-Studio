// v6.8.7.1 D6: the capture shield. Before a TAI screen or window capture, the launcher asks the app to lock the
// Gallery and waits up to 500 ms. "Gallery open and unlocked" with no confirmation refuses the capture; nothing is
// captured. Exercised through the real native routes in fixture mode (no Mac, no capture). $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCaptureShield, isScreenCapture, SHIELD_REFUSAL } from './capture-shield.mjs';
import { createNativeServices } from './services.mjs';

test('which native calls are screen captures', () => {
  assert.equal(isScreenCapture('imageSource', 'look', { source: 'screen' }), true);
  assert.equal(isScreenCapture('imageSource', 'look', { source: 'camera' }), false);
  for (const op of ['inspect', 'interpret', 'verify']) assert.equal(isScreenCapture('hands', op, {}), true, op);
  assert.equal(isScreenCapture('hands', 'availability', {}), false);
  assert.equal(isScreenCapture('calendar', 'events', {}), false);
});

test('the app confirms the lock: the capture proceeds, confirmed', async () => {
  const events = [];
  const shield = createCaptureShield({ waitMs: 500, onEvent: (n) => events.push(n) });
  shield.report({ open: true, unlocked: true });
  const ac = new AbortController();
  // The app's long poll receives the lock request and confirms it.
  void shield.poll(ac.signal).then(({ lock }) => { if (lock) shield.report({ open: true, unlocked: false, ack: lock }); });
  const t0 = Date.now();
  const r = await shield.beforeCapture({ purpose: 'hands.inspect' });
  assert.deepEqual(r, { ok: true, confirmed: true, id: 1 });
  assert.ok(Date.now() - t0 < 400, 'a prompt confirmation does not wait out the deadline');
  assert.deepEqual(events, ['gallery.shield.locked']);
  ac.abort();
});

test('open and unlocked, no confirmation within 500 ms: refused with that reason', async () => {
  const events = [];
  const shield = createCaptureShield({ waitMs: 500, onEvent: (n) => events.push(n) });
  shield.report({ open: true, unlocked: true });
  const t0 = Date.now();
  const r = await shield.beforeCapture({ purpose: 'imageSource.look' });
  const waited = Date.now() - t0;
  assert.equal(r.ok, false);
  assert.equal(r.code, 'GALLERY_OPEN_UNLOCKED');
  assert.equal(r.error, SHIELD_REFUSAL);
  assert.ok(waited >= 480 && waited < 1500, `waited ${waited} ms`);
  assert.deepEqual(events, ['gallery.shield.refused']);
});

test('Gallery closed or already locked, no app answering: the capture proceeds, unconfirmed', async () => {
  for (const s of [{ open: false, unlocked: true }, { open: true, unlocked: false }, {}]) {
    const shield = createCaptureShield({ waitMs: 50 });
    shield.report(s);
    assert.deepEqual(await shield.beforeCapture(), { ok: true, confirmed: false, id: 1 }, JSON.stringify(s));
  }
});

test('a lock asked while no poll is open is delivered to the next poll', async () => {
  const shield = createCaptureShield({ waitMs: 300 });
  shield.report({ open: true, unlocked: true });
  const pending = shield.beforeCapture();
  const { lock } = await shield.poll();
  assert.equal(typeof lock, 'number');
  shield.report({ open: true, unlocked: false, ack: lock });
  assert.deepEqual(await pending, { ok: true, confirmed: true, id: 1 });
});

// Through the real /tai/native routes (fixture mode): the state route, the poll route, and a hands inspect refused
// before LocAI Senses is ever asked, because the Gallery is open and unlocked.
function call(services, path, { method = 'GET', body } = {}) {
  return new Promise((resolve) => {
    const headers = { host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173', 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
    const chunks = body ? [Buffer.from(JSON.stringify(body))] : [];
    const req = { method, headers, url: path, socket: { remoteAddress: '127.0.0.1' }, on(ev, fn) { if (ev === 'data') for (const c of chunks) fn(c); if (ev === 'end') fn(); return req; }, [Symbol.asyncIterator]: async function* () { for (const c of chunks) yield c; } };
    const res = { on() { return res; }, writeHead() {}, flushHeaders() {}, write() { return true; }, end() { resolve({ status: 200, body: null }); }, writableEnded: false, writableFinished: false };
    const json = (status, b) => resolve({ status, body: b });
    void services.handle(new URL(`http://127.0.0.1:5173${path}`), req, json, res);
  });
}

test('native routes: an unconfirmed lock refuses a Hands inspect before LocAI Senses is asked', async () => {
  const services = createNativeServices({ selfRoot: process.cwd(), envValue: (k) => (k === 'LOCAI_TAI_NATIVE_FIXTURE' ? '1' : ''), platform: 'linux', supervisorOptions: { shieldWaitMs: 200 } });
  try {
    let invoked = 0;
    const realInvoke = services.supervisor.invoke; services.supervisor.invoke = (...a) => { invoked++; return realInvoke.apply(services.supervisor, a); };
    services.consent.authorize = () => ({ ok: true, args: { operation: 'inspect' }, consume() {} });
    services.supervisor.ensure = async () => ({ ok: true });
    const state = await call(services, '/tai/native/gallery-shield/state', { method: 'POST', body: { open: true, unlocked: true } });
    assert.equal(state.status, 200);
    const r = await call(services, '/tai/native/invoke', { method: 'POST', body: { app: 'senses', module: 'hands', op: 'inspect', args: {} } });
    assert.equal(r.status, 423);
    assert.equal(r.body.code, 'GALLERY_OPEN_UNLOCKED');
    assert.equal(invoked, 0, 'nothing was captured');
    assert.equal(services.shield.state().open, true);
  } finally { await services.shutdown(); }
});

test('after the capture, the app is told it is over (release), delivered to a waiting or the next poll', async () => {
  const events = [];
  const shield = createCaptureShield({ waitMs: 200, onEvent: (n) => events.push(n) });
  shield.report({ open: true, unlocked: true });
  const ac = new AbortController();
  void shield.poll(ac.signal).then(({ lock }) => { if (lock) shield.report({ open: true, unlocked: false, ack: lock }); });
  const r = await shield.beforeCapture();
  assert.equal(r.confirmed, true); assert.equal(typeof r.id, 'number');
  const waiting = shield.poll(ac.signal);
  shield.afterCapture(r.id);
  assert.deepEqual(await waiting, { lock: null, release: r.id });
  shield.afterCapture(r.id + 1);
  assert.deepEqual(await shield.poll(), { lock: null, release: r.id + 1 }, 'a release with no poll open waits for the next one');
  assert.ok(events.includes('gallery.shield.released'));
  ac.abort();
});
