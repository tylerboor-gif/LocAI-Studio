// v6.8.8.13 session 3, Gate A2: who has TIA (scripts/tai-home/service.mjs), by itself. Real here: createHomeService and the launcher's
// own route guard (guardRequest). Stand-ins: the TIA Home child is a fake with no process (it answers what it is told to), the clock is
// a number this file moves, the preferences are a plain object, and a request is a plain object with a method and headers. Nothing
// is started, nothing is written but a made-up folder name, no network. The real processes are in home.test.mjs. Made-up values.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createHomeService, HOME_MODE_KEY, AFTER_CLOSE_MS, AFTER_START_MS, TAB_SILENT_MS } from './service.mjs';
import { guardRequest } from '../locai-local-services.mjs';

const H = { host: '127.0.0.1:8890', 'x-locai-client': 'locai-app' };
const W1 = 'window-11111111', W2 = 'window-22222222';
const tick = () => new Promise((r) => setImmediate(r));

function rig({ env = {}, platform = 'darwin', prefs = {}, onFork, slowPrefs, times } = {}) {
  let at = 1_000_000;
  const kids = [], log = [], stored = { ...prefs };
  const forkImpl = (file, args, options) => {
    const c = new EventEmitter();
    Object.assign(c, { pid: 4000 + kids.length, file, options, sent: [], killed: [], stderr: new EventEmitter(), gone: false });
    c.leave = () => { if (c.gone) return; c.gone = true; queueMicrotask(() => c.emit('exit', 0)); };
    c.send = (m, cb) => { c.sent.push(m); if (m.t === 'stop') c.leave(); if (m.t === 'turn') queueMicrotask(() => c.emit('message', { t: 'answer', id: m.id, result: { accepted: true, reply: 'made-up reply' } })); cb?.(null); };
    c.kill = (s) => { c.killed.push(s); c.leave(); };
    c.ready = () => c.emit('message', { t: 'ready', bootMs: 5, bundleMs: 2, awake: false, memoryMb: 1 });
    c.refuse = (code) => { c.emit('message', { t: 'refused', code, why: `made-up: ${code}` }); c.leave(); };
    kids.push(c); onFork?.(c);
    return c;
  };
  let opened = 0, mine = W1;
  const svc = createHomeService({
    selfRoot: '/made-up/locai', launcherUrl: () => 'http://127.0.0.1:8890', platform, now: () => at, forkImpl, log: (m) => log.push(m), guardRequest, times,
    envValue: (k) => env[k], readBoundedJson: async (req) => ({ body: req.body }),
    prefs: async () => { await slowPrefs?.(); return { ...stored }; }, setPref: async (k, v) => { stored[k] = v; },
  });
  const call = async (path, body, { method, headers = H } = {}) => {
    let out;
    const handled = await svc.handle(new URL(path, 'http://127.0.0.1:8890'), { method: method ?? (body === undefined ? 'GET' : 'POST'), headers, body }, (code, json) => { out = { code, body: json }; });
    return handled ? out : null;
  };
  /** The clock moves in the launcher's own steps, so a long stretch is not read as the Mac having slept. */
  const pass = async (ms) => { for (let left = ms; left > 0; left -= 5000) { at += Math.min(5000, left); await svc.look(); await tick(); } await svc.look(); await tick(); };
  return { svc, call, pass, kids, log, stored, jump: (ms) => { at += ms; }, claim: (id = (mine = opened++ ? `window-opened-${opened}` : W1)) => call('/tai/home/claim', { id }), release: (id = mine) => call('/tai/home/release', { id }) };   // each window that opens has a name of its own
}

test('she starts AFTER_CLOSE_MS after the last window lets go, and not before', async () => {
  const r = rig();
  assert.equal((await r.claim()).body.granted, true);
  await r.release(); await r.pass(AFTER_CLOSE_MS - 1000); assert.equal(r.kids.length, 0);
  await r.pass(1000); assert.equal(r.kids.length, 1);
});

test('two windows, one closes: nothing starts', async () => {
  const r = rig();
  await r.claim(W1); await r.claim(W2); await r.release(W1);
  for (let i = 0; i < 6; i++) { await r.claim(W2); await r.pass(20_000); }
  assert.equal(r.kids.length, 0);
  assert.equal((await r.call('/tai/home/status')).body.holder, 'window');
});

test('a window silent past TAB_SILENT_MS is let go; a clock jump (the Mac asleep) is not silence', async () => {
  const r = rig();
  await r.claim();
  r.jump(60 * 60_000); await r.svc.look(); await tick();
  assert.equal(r.kids.length, 0, 'after an hour asleep the window still has her');
  assert.equal((await r.call('/tai/home/status')).body.windows, 1);
  await r.pass(TAB_SILENT_MS); assert.equal(r.kids.length, 0, 'at the limit, not past it');
  await r.pass(5000); assert.equal(r.kids.length, 1, 'past it');
});

test('at the launcher’s start a window has AFTER_START_MS to say it is here', async () => {
  const r = rig();
  r.svc.watch();
  try {
    await r.pass(AFTER_START_MS - 1000); assert.equal(r.kids.length, 0);
    await r.pass(1000); assert.equal(r.kids.length, 1);
  } finally { r.svc.shutdown(); }
});

test('mode off never starts her, and ends one that runs', async () => {
  const off = rig({ prefs: { [HOME_MODE_KEY]: 'off' } });
  await off.claim(); await off.release(); await off.pass(AFTER_CLOSE_MS * 3); assert.equal(off.kids.length, 0);
  assert.equal((await off.call('/tai/home/turn', { text: 'made-up words' })).body.code, 'HOME_OFF'); assert.equal(off.kids.length, 0);

  const r = rig();
  await r.claim(); await r.release(); await r.pass(AFTER_CLOSE_MS); r.kids[0].ready();
  assert.equal((await r.call('/tai/home/status')).body.holder, 'home');
  const after = await r.call('/tai/home/mode', { mode: 'off' });
  assert.equal(r.stored[HOME_MODE_KEY], 'off'); assert.equal(r.kids[0].gone, true); assert.equal(after.body.home.state, 'off'); assert.equal(after.body.mode, 'off');
  await r.pass(10 * 60_000); assert.equal(r.kids.length, 1);
  await r.call('/tai/home/mode', { mode: 'auto' }); await r.pass(0); assert.equal(r.kids.length, 2, 'on again, with no window: she starts');
  assert.equal((await r.call('/tai/home/mode', { mode: 'sometimes' })).code, 422);
});

test('LOCAI_TAI_HOME=off; off macOS she is not started by herself unless LOCAI_TAI_HOME=on', async () => {
  for (const [platform, env, started] of [['darwin', { LOCAI_TAI_HOME: 'off' }, 0], ['linux', {}, 0], ['linux', { LOCAI_TAI_HOME: 'on' }, 1], ['darwin', {}, 1]]) {
    const r = rig({ platform, env });
    await r.claim(); await r.release(); await r.pass(AFTER_CLOSE_MS * 2);
    assert.equal(r.kids.length, started, `${platform} ${JSON.stringify(env)}`);
  }
});

test('a crash before she is ready is tried again, more and more seldom, never past five minutes', async () => {
  const r = rig({ onFork: (c) => queueMicrotask(() => c.leave()) });
  await r.claim(); await r.release();
  const gaps = [];
  await r.pass(AFTER_CLOSE_MS); assert.equal(r.kids.length, 1);
  for (let n = 1; n <= 9; n++) {
    let waited = 0;
    while (r.kids.length === n && waited < 400_000) { await r.pass(5000); waited += 5000; }
    gaps.push(waited);
  }
  assert.deepEqual(gaps, [10_000, 20_000, 40_000, 80_000, 160_000, 300_000, 300_000, 300_000, 300_000]);
  assert.match(r.log.join('\n'), /ended by itself/);
});

test('a claim that arrives after its window let go does not count: TIA Home still starts', async () => {
  const r = rig();
  await r.claim(W1); await r.release(W1);
  const late = await r.claim(W1);
  assert.equal(late.body.granted, false); assert.equal(late.body.windows, 0);
  await r.pass(AFTER_CLOSE_MS); assert.equal(r.kids.length, 1);
});

test('needs-window is not tried again until a window has come and gone', async () => {
  const r = rig();
  await r.claim(); await r.release(); await r.pass(AFTER_CLOSE_MS);
  r.kids[0].refuse('needs-window'); await tick();
  await r.pass(60 * 60_000); assert.equal(r.kids.length, 1);
  const s = (await r.call('/tai/home/status')).body; assert.equal(s.last.code, 'needs-window'); assert.equal(s.home.startsInMs, null);
  await r.claim(); await r.release(); await r.pass(AFTER_CLOSE_MS); assert.equal(r.kids.length, 2);
});

test('the child is given none of the launcher’s variables beyond the few named', async () => {
  const made = { OPENAI_API_KEY: 'made-up-provider-key', ANTHROPIC_API_KEY: 'made-up-other-key', LOCAI_MADE_UP_SECRET: 'x', NODE_OPTIONS: '--no-warnings' };
  const was = Object.fromEntries(Object.keys(made).map((k) => [k, process.env[k]]));
  Object.assign(process.env, made);
  try {
    const r = rig({ env: { LOCAI_TAI_HOME_DIR: '/made-up/home' } });
    await r.claim(); await r.release(); await r.pass(AFTER_CLOSE_MS);
    const { env, execArgv, stdio } = r.kids[0].options;
    for (const k of Object.keys(made)) assert.equal(env[k], undefined, k);
    assert.ok(!JSON.stringify(env).includes('made-up-provider-key'));
    const allowed = ['PATH', 'HOME', 'TMPDIR', 'USER', 'LANG', 'TZ', 'LOCAI_HOME_ROOT', 'LOCAI_HOME_LAUNCHER', 'LOCAI_TAI_HOME_DIR'];
    assert.deepEqual(Object.keys(env).filter((k) => !allowed.includes(k)), []);
    assert.equal(env.LOCAI_HOME_LAUNCHER, 'http://127.0.0.1:8890'); assert.equal(env.LOCAI_TAI_HOME_DIR, '/made-up/home');
    assert.deepEqual(execArgv, []); assert.ok(stdio.includes('ipc'));
  } finally { for (const [k, v] of Object.entries(was)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
});

test('the routes refuse what the launcher’s guard refuses', async () => {
  const r = rig();
  assert.equal((await r.call('/tai/home/status', undefined, { headers: { host: H.host } })).code, 403, 'no client header');
  assert.equal((await r.call('/tai/home/claim', { id: W1 }, { headers: { ...H, origin: 'https://made-up.example' } })).code, 403, 'a foreign page');
  assert.equal((await r.call('/tai/home/status', undefined, { headers: { ...H, host: 'made-up.example' } })).code, 403, 'not a loopback host');
  assert.equal((await r.call('/tai/home/turn', { text: 'x' }, { method: 'PUT' })).code, 405);
  assert.equal((await r.call('/tai/home/claim', undefined, { method: 'GET' })).code, 404, 'a GET claims nothing');
  assert.equal((await r.call('/tai/home/claim', { id: 'x' })).code, 422);
  assert.equal((await r.call('/tai/home/turn', { text: '  ' })).code, 422);
  assert.equal((await r.call('/tai/home/state')).code, 409);
  assert.equal(await r.call('/tai/other', { text: 'x' }), null, 'not its route');
  assert.equal(r.kids.length, 0);
});

test('a changed preference is forwarded to a TIA Home that is starting or running, and to nothing else', async () => {
  const r = rig();
  r.svc.prefChanged('locai:tai:made-up:v1', 'a');
  await r.claim(); await r.release(); await r.pass(AFTER_CLOSE_MS);
  r.svc.prefChanged('locai:tai:made-up:v1', 'b'); r.kids[0].ready(); r.svc.prefChanged('locai:tai:made-up:v1', undefined);
  assert.deepEqual(r.kids[0].sent.filter((m) => m.t === 'pref'), [{ t: 'pref', key: 'locai:tai:made-up:v1', value: 'b' }, { t: 'pref', key: 'locai:tai:made-up:v1', value: null }]);
});

test('a turn starts her; a window’s claim is answered only once she has ended', async () => {
  const r = rig({ platform: 'linux', onFork: (c) => queueMicrotask(() => c.ready()) });
  const a = await r.call('/tai/home/turn', { text: 'made-up words' });
  assert.equal(a.code, 200); assert.equal(a.body.reply, 'made-up reply'); assert.equal(r.kids.length, 1);
  const c = r.kids[0]; c.send = (m, cb) => { c.sent.push(m); cb?.(null); };   // she does not leave when told
  let answered = false; const claim = r.claim().then((x) => { answered = true; return x; });
  await tick(); await tick(); assert.equal(answered, false);
  c.leave(); assert.equal((await claim).body.granted, true);
  assert.equal((await r.call('/tai/home/turn', { text: 'made-up words' })).body.code, 'WINDOW_HAS_HER');
});

test('one mind: a window that claims her while a turn is being taken in does not get TIA Home started behind it', async () => {
  let gate = null;
  const r = rig({ onFork: (c) => queueMicrotask(() => c.ready()), slowPrefs: () => gate });
  let open; gate = new Promise((f) => { open = f; });
  const turn = r.call('/tai/home/turn', { text: 'made-up words' });   // past the "a window has her" check, reading his switch
  await tick();
  assert.equal((await r.claim()).body.granted, true);
  open(); gate = null;
  const a = await turn;
  assert.deepEqual({ started: r.kids.filter((c) => !c.gone).length, code: a.body.code }, { started: 0, code: 'WINDOW_HAS_HER' });
});

/* v6.8.8.13 session 4: a phone's message over TIA Link while no window is open (scripts/remote/tia-link.mjs). */
const answersLink = (c) => { const send = c.send; c.send = (m, cb) => { send(m, cb); if (m.t === 'link') queueMicrotask(() => c.emit('message', { t: 'answer', id: m.id, result: { ok: true, result: { kind: m.kind } } })); }; };
test('TIA Link asks her while a page reloads: she is not woken beside the window that is coming back', async () => {
  const r = rig({ onFork: answersLink, times: { grace: 1 } });
  await r.claim(W1); await r.release(W1);
  assert.equal(r.svc.link.available(), true);
  const asked = r.svc.link.ask('turn', { id: 'made-up' }, 1000);
  await r.pass(5000); assert.equal(r.kids.length, 0, 'nothing starts within the grace');
  await r.claim(W2);
  assert.deepEqual([(await asked).code, r.kids.length, r.svc.link.available()], ['tia-not-available', 0, false]);
});
test('TIA Link asks her and no window comes back: she starts once, after the grace, and answers', async () => {
  const r = rig({ onFork: answersLink, times: { grace: 1 } });
  await r.claim(W1); await r.release(W1);
  const asked = r.svc.link.ask('stop', { responseId: 'made-up' }, 1000);
  await r.pass(AFTER_CLOSE_MS + 1000); for (let i = 0; i < 50 && !r.kids.length; i++) await tick();
  assert.equal(r.kids.length, 1); r.kids[0].ready();
  assert.deepEqual(await asked, { ok: true, result: { kind: 'stop' } }); assert.equal(r.kids.length, 1);
});
test('switched off, she is not there for TIA Link; and with a window open she is not either', async () => {
  const off = rig({ prefs: { [HOME_MODE_KEY]: 'off' } }); await tick();
  assert.equal(off.svc.link.available(), false); assert.equal((await off.svc.link.ask('turn', {}, 1000)).code, 'tia-not-available'); assert.equal(off.kids.length, 0);
  const w = rig(); await w.claim(W1); assert.equal(w.svc.link.available(), false);
});
