// v6.8.8.13 session 3, Gate A2: TIA Home as it runs. Real here: the launcher (scripts/dev-local.mjs, launcher only, on a free
// 127.0.0.1 port, every record folder a temporary one), its /tai/home routes, the TIA Home process (scripts/tai-home/home.mjs, her
// mind packed by esbuild from the sources on disk), the lock file, the preferences and transcript store on disk, her session
// controller, heartbeat and automation runner. Stand-ins: the Mac apps (voice, senses, brains) are the launcher's own fixtures
// (LOCAI_TAI_SPEECH_FIXTURE=1), so no model answers; one case asks for the disclosed rehearsal brain (LOCAI_HOME_STANDIN=1);
// caffeinate is an injected spawn (holdAwake); a file made here is loaded into a TIA Home this file starts itself, only to report
// what that process has and which addresses it asked. No browser, no jsdom, no network beyond 127.0.0.1. Made-up words.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, fork } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { EventEmitter } from 'node:events';
import { takeHomeLock, readHomeLock } from './lock.mjs';
import { holdAwake, stayAwakeArgs, CAFFEINATE } from './stayAwake.mjs';
import { CLOUD_PREFS_KEY } from '../zero-egress.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
const ON = JSON.stringify({ zeroEgress: true });
const CLOUD_WORDS = /Cloud Pro is answering|MacGPT/;
const made = [], mine = new Set();
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'locai-tia-home-')); made.push(d); return d; };
after(async () => {
  for (const c of mine) if (c.exitCode === null && c.signalCode === null) { c.kill('SIGKILL'); }
  await sleep(300);
  for (const d of made) { try { rmSync(d, { recursive: true, force: true }); } catch { /* a process still leaving */ } }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Polls; fails by name rather than hanging. */
async function until(what, f, ms = 30_000) { for (const end = Date.now() + ms; ;) { const v = await f(); if (v) return v; assert.ok(Date.now() < end, `waited ${ms} ms for ${what}`); await sleep(50); } }
/** Gone, or ended and not yet reaped. */
function gone(pid) { try { process.kill(pid, 0); } catch { return true; } try { return /\) Z /.test(readFileSync(`/proc/${pid}/stat`, 'utf8')); } catch { return false; } }
const freePort = () => new Promise((r) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); }); });

const VERIFIED = { verified: true, sets: { minutes: { verified: true }, analyst: { verified: true }, choices: { verified: true } } };
function folders({ prefs, imported = VERIFIED } = {}) {
  const d = tmp(), store = join(d, 'store');
  mkdirSync(store, { recursive: true });
  if (imported) writeFileSync(join(store, 'import.json'), JSON.stringify(imported));
  if (prefs) writeFileSync(join(store, 'prefs.json'), JSON.stringify(prefs));
  return { d, store, home: join(d, 'home'), lock: join(d, 'home', 'home.lock') };
}
async function launcher(f, extra = {}) {
  const port = await freePort();
  const sub = (n) => join(f.d, n);
  const env = { ...process.env, LOCAI_LAUNCHER_TEST_PORT: String(port), LOCAI_LAUNCHER_ONLY: '1', LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_WORKER_FAKE: '1', LOCAI_TAI_STORE_DIR: f.store, LOCAI_TAI_HOME_DIR: f.home,
    LOCAI_TAI_ACTIVITY_DIR: sub('act'), LOCAI_TAI_MEMORY_DIR: sub('mem'), LOCAI_TAI_TELEMETRY_DIR: sub('tel'), LOCAI_TAI_USE_DIR: sub('use'), LOCAI_TAI_TRIGGERS_DIR_FOR_TESTS: sub('trig'), LOCAI_TAI_SLEEP_DIR: sub('sleep'),
    LOCAI_TAI_SHELF_DIR_FOR_TESTS: sub('shelf'), LOCAI_TAI_REMOTE_DIR_FOR_TESTS: sub('remote'), LOCAI_TAI_VOICE_PREVIEWS_DIR: sub('voices'), ...extra };
  delete env.LOCAI_TAI_HOME; delete env.NODE_TEST_CONTEXT;
  const c = spawn(process.execPath, ['scripts/dev-local.mjs'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  mine.add(c);
  let log = ''; c.stdout.on('data', (x) => { log += x; }); c.stderr.on('data', (x) => { log += x; });
  await until('the launcher to listen', () => { assert.equal(c.exitCode, null, log.slice(-1500)); return /listening on/.test(log); });
  const url = `http://127.0.0.1:${port}`;
  const call = async (path, body) => { const r = await fetch(`${url}${path}`, body === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(body) }); return { code: r.status, body: await r.json() }; };
  const exited = new Promise((r) => c.once('exit', r));
  return { c, url, call, log: () => log, stop: async (signal = 'SIGTERM') => { if (c.exitCode === null && c.signalCode === null) { c.kill(signal); await exited; } } };
}

/** A TIA Home this file starts itself, as the launcher starts it, with a small file of this test's loaded into it. */
async function ownHome(l, f, env = {}) {
  const probe = join(f.d, 'probe.mjs');
  writeFileSync(probe, `const asked = []; const send = globalThis.fetch;
globalThis.fetch = (i, init) => { asked.push({ url: String(i?.url ?? i), body: typeof init?.body === 'string' ? init.body.slice(0, 200) : '' }); return send(i, init); };
process.on('message', (m) => { if (m?.t === 'probe') process.send({ t: 'probe', window: typeof window, document: typeof document, indexedDB: typeof indexedDB, rssMb: Math.round(process.memoryUsage().rss / 1048576), asked: asked.splice(0) }); });
`);
  const c = fork(join(ROOT, 'scripts', 'tai-home', 'home.mjs'), [], { cwd: ROOT, execArgv: ['--import', pathToFileURL(probe).href], stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    env: { PATH: process.env.PATH, HOME: process.env.HOME, LOCAI_HOME_ROOT: ROOT, LOCAI_HOME_LAUNCHER: l.url, LOCAI_TAI_HOME_DIR: f.home, ...env } });
  mine.add(c);
  const got = [], bus = new EventEmitter(); let err = '';
  c.stderr.on('data', (x) => { err += x; });
  c.on('message', (m) => { got.push(m); bus.emit('m'); });
  const exited = new Promise((r) => c.once('exit', r));
  const wait = (pred, what) => until(what, () => got.find(pred), 30_000);
  let seq = 0;
  return {
    c, got, err: () => err, exited,
    first: () => wait((m) => m.t === 'ready' || m.t === 'refused', 'TIA Home to be ready'),
    probe: async () => { const at = got.length; c.send({ t: 'probe' }); return until('the probe', () => got.slice(at).find((m) => m.t === 'probe')); },
    ask: async (m) => { const id = ++seq; c.send({ ...m, id }); return wait((x) => x.t === 'answer' && x.id === id, 'an answer'); },
    stop: async () => { if (c.exitCode === null && c.signalCode === null) { c.send({ t: 'stop', why: 'the test is done' }); await exited; } },
  };
}
const transcripts = async (l) => {
  const { body: { keys } } = await l.call('/tai/store/kv/keys?prefix=tai%3Atranscript');
  const values = keys.length ? (await l.call('/tai/store/kv/read', { keys })).body.values : {};
  return Object.values(values).map((v) => v.value ?? '').join('\n');
};

test('(a)(b) through the launcher: she boots, a typed turn over the fixture voices is answered, and her conversation is kept after she ends', async (t) => {
  const f = folders(), l = await launcher(f);
  try {
    assert.equal((await l.call('/tai/home/status')).body.home.state, 'off', 'a test’s launcher starts her only when a turn asks');
    const a = await l.call('/tai/home/turn', { text: 'made-up question about the blue kettle' });
    assert.equal(a.code, 200, JSON.stringify(a.body)); assert.equal(a.body.accepted, true); assert.equal(a.body.done, true); assert.match(a.body.reply, /\S/); assert.notEqual(a.body.mode, 'fixture');
    const s = (await l.call('/tai/home/status')).body;
    assert.equal(s.holder, 'home'); assert.equal(s.home.state, 'running'); assert.equal(readHomeLock(f.lock)?.pid, s.home.pid);
    t.diagnostic(`boot ${s.home.bootMs} ms (packing ${s.home.bundleMs} ms), memory ${s.home.memoryMb} MB at ready`);
    assert.ok(s.home.bootMs < 20_000, `boot ${s.home.bootMs} ms`);
    const state = (await l.call('/tai/home/state')).body;
    assert.deepEqual(state.turns.map((x) => x.role), ['user', 'assistant']); assert.equal(state.turns[0].text, 'made-up question about the blue kettle'); assert.equal(state.turns[1].text, a.body.reply); assert.equal(state.zeroEgress, false);
    t.diagnostic(`memory after one turn ${state.memoryMb} MB`);
    assert.equal((await l.call('/tai/home/claim', { id: 'window-aaaaaaaa' })).body.granted, true);
    assert.equal(gone(s.home.pid), true, 'her process has ended by the time the claim is answered');
    assert.equal(existsSync(f.lock), false);
    assert.match(await transcripts(l), /made-up question about the blue kettle/);
  } finally { await l.stop(); }
});

test('(a) a TIA Home has no window, document or indexedDB, and a turn over the rehearsal brain is answered', async (t) => {
  const f = folders(), l = await launcher(f);
  const h = await ownHome(l, f, { LOCAI_HOME_STANDIN: '1' });
  try {
    const ready = await h.first(); assert.equal(ready.t, 'ready', JSON.stringify(ready) + h.err());
    const p = await h.probe();
    assert.deepEqual([p.window, p.document, p.indexedDB], ['undefined', 'undefined', 'undefined']);
    const a = await h.ask({ t: 'turn', text: 'made-up words' });
    assert.equal(a.result.accepted, true, JSON.stringify(a)); assert.equal(a.result.mode, 'fixture'); assert.equal(a.result.done, true); assert.match(a.result.reply, /\S/);
    t.diagnostic(`own TIA Home: boot ${ready.bootMs} ms, rss ${p.rssMb} MB`);
    assert.ok(ready.bootMs < 20_000);
  } finally { await h.stop(); await l.stop(); }
});

test('(c) one mind: a window takes her and gives her back; a second TIA Home on the same folder is refused; a dead one’s lock is taken over', async () => {
  const f = folders(), l = await launcher(f, { LOCAI_HOME_STANDIN: '1' });
  let other, second;
  try {
    assert.equal((await l.call('/tai/home/turn', { text: 'one' })).code, 200);
    const pid = (await l.call('/tai/home/status')).body.home.pid;
    await l.call('/tai/home/claim', { id: 'window-aaaaaaaa' });
    assert.equal(gone(pid), true); assert.equal(existsSync(f.lock), false);
    const refused = await l.call('/tai/home/turn', { text: 'two' });
    assert.equal(refused.code, 409); assert.equal(refused.body.code, 'WINDOW_HAS_HER');
    assert.equal((await l.call('/tai/home/state')).code, 409);
    await l.call('/tai/home/release', { id: 'window-aaaaaaaa' });
    assert.equal((await l.call('/tai/home/turn', { text: 'three' })).code, 200);
    const holder = readHomeLock(f.lock); assert.ok(holder);

    second = await ownHome(l, f, { LOCAI_HOME_STANDIN: '1' });
    const m = await second.first(); assert.equal(m.t, 'refused'); assert.equal(m.code, 'locked'); await second.exited;
    assert.deepEqual(readHomeLock(f.lock), holder, 'the refused one leaves the lock alone');
    other = await launcher({ ...f, d: tmp() }, { LOCAI_HOME_STANDIN: '1' });
    const o = await other.call('/tai/home/turn', { text: 'from a second copy' });
    assert.equal(o.code, 503); assert.equal(o.body.code, 'LOCKED'); assert.equal((await other.call('/tai/home/status')).body.last.code, 'locked');

    await l.call('/tai/home/claim', { id: 'window-bbbbbbbb' });
    const dead = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' }); await new Promise((r) => dead.once('exit', r));
    mkdirSync(f.home, { recursive: true }); writeFileSync(f.lock, JSON.stringify({ id: 'left-behind', pid: dead.pid, at: 1 }));
    await l.call('/tai/home/release', { id: 'window-bbbbbbbb' });
    assert.equal((await l.call('/tai/home/turn', { text: 'four' })).code, 200);
    assert.notEqual(readHomeLock(f.lock).id, 'left-behind');
  } finally { await other?.stop(); await second?.stop(); await l.stop(); }
});

test('(c) of several processes that reach for the lock at once, one gets it, also over a dead one’s', async () => {
  const d = tmp(), lockUrl = new URL('./lock.mjs', import.meta.url).href;
  const script = `import { takeHomeLock } from ${JSON.stringify(lockUrl)};
process.stdin.once('data', () => { const t = takeHomeLock(process.argv[1], { id: String(process.pid) }); process.stdout.write(t.ok ? 'won' : 'refused'); process.stdin.once('end', () => { if (t.ok) t.release(); process.exit(0); }); });
process.stdout.write('here ');`;
  const dead = spawn(process.execPath, ['-e', ''], { stdio: 'ignore' }); await new Promise((r) => dead.once('exit', r));
  for (let round = 0; round < 3; round++) {
    const path = join(d, `r${round}`, 'home.lock'); mkdirSync(dirname(path), { recursive: true });
    if (round) writeFileSync(path, JSON.stringify({ id: 'left', pid: dead.pid, at: 1 }));
    const kids = Array.from({ length: 5 }, () => { const c = spawn(process.execPath, ['--input-type=module', '-e', script, path], { stdio: ['pipe', 'pipe', 'inherit'] }); mine.add(c); c.out = ''; c.stdout.on('data', (x) => { c.out += x; }); return c; });
    await until('all of them to be there', () => kids.every((c) => c.out.startsWith('here ')));
    for (const c of kids) c.stdin.write('go');
    await until('all of them to answer', () => kids.every((c) => /won|refused/.test(c.out)));
    assert.equal(kids.filter((c) => c.out.endsWith('won')).length, 1, kids.map((c) => c.out).join(' | '));
    const exits = kids.map((c) => new Promise((r) => c.once('exit', r))); for (const c of kids) c.stdin.end(); await Promise.all(exits);
    assert.equal(existsSync(path), false, 'the winner’s release removes it');
  }
  const path = join(d, 'mine.lock'), mineLock = takeHomeLock(path, { id: 'a' });
  writeFileSync(path, JSON.stringify({ id: 'b', pid: process.pid, at: Date.now() })); mineLock.release();
  assert.equal(readHomeLock(path).id, 'b', 'release removes only its own');
  assert.equal(readHomeLock(path, { startedAt: Date.now() + 60_000 }), null, 'one from before this Mac was started is nobody’s: its number may be another program’s now');
});

/* Three that find the same dead lock, in the one order that matters, made to happen in one process: B has read the dead one's lock when
   A takes it over, and C arrives as B looks again. (B once moved A's aside to look, which let C in.) */
test('(c) three that find a dead one’s lock: still only one holds it', () => {
  const d = tmp(), path = join(d, 'home.lock'), DEAD = 999_001, A = 999_002, B = 999_003, Cc = 999_004;
  writeFileSync(path, JSON.stringify({ id: 'left', pid: DEAD, at: 1 }));
  const plain = (pid) => pid !== DEAD;
  let a, c, ranA = false, ranC = false;
  const b = takeHomeLock(path, { id: 'b', pid: B, alive: (pid) => {
    if (pid === DEAD && !ranA) { ranA = true; a = takeHomeLock(path, { id: 'a', pid: A, alive: plain }); return false; }
    if (pid === A && !ranC) { ranC = true; c = takeHomeLock(path, { id: 'c', pid: Cc, alive: plain }); return true; }
    return plain(pid);
  } });
  assert.deepEqual([a?.ok, b.ok, c?.ok].filter(Boolean).length, 1, `a ${a?.ok}, b ${b.ok}, c ${c?.ok}`);
});

test('(d) Zero-egress on before she starts: she reads it, and a turn reaches no cloud', async (t) => {
  const run = async (prefs) => {
    const f = folders({ prefs }), l = await launcher(f);
    const h = await ownHome(l, f);
    try {
      const ready = await h.first(); assert.equal(ready.t, 'ready', JSON.stringify(ready) + h.err());
      await h.probe();
      const a = await h.ask({ t: 'turn', text: 'made-up question' });
      const state = (await h.ask({ t: 'state' })).result;
      return { a: a.result, state, asked: (await h.probe()).asked };
    } finally { await h.stop(); await l.stop(); }
  };
  const off = await run(undefined), on = await run({ [CLOUD_PREFS_KEY]: ON });
  /* What sends words off the Mac in this fixture: a Shortcut run (his "TAI Cloud Pro"), or a private-cloud send. The account and
     status reads are the launcher's own records. */
  const cloud = (r) => r.asked.filter((x) => /"module":"shortcuts","op":"run"/.test(x.body) || /\/tai\/pcc\/(?!status|account|quota|use)/.test(x.url)).map((x) => new URL(x.url).pathname);
  assert.equal(off.state.zeroEgress, false); assert.match(off.a.reply, CLOUD_WORDS, 'the control: with it off, this turn goes to the cloud fixture');
  assert.equal(on.state.zeroEgress, true); assert.match(String(on.a.reply ?? on.a.reason), /Nothing may leave this Mac/);
  assert.ok(cloud(off).length > 0, 'the control: a cloud route was asked');
  assert.deepEqual(cloud(on), []);
  for (const x of on.asked) assert.equal(new URL(x.url).hostname, '127.0.0.1');
});

test('(d) Zero-egress turned on while TIA Home runs: she follows at once', async () => {
  const f = folders(), l = await launcher(f);
  try {
    const first = await l.call('/tai/home/turn', { text: 'made-up question one' });
    assert.match(first.body.reply, CLOUD_WORDS);
    const pid = (await l.call('/tai/home/status')).body.home.pid;
    assert.equal((await l.call('/tai/store/prefs/set', { key: CLOUD_PREFS_KEY, value: ON })).code, 200);
    await until('her copy to follow', async () => (await l.call('/tai/home/state')).body.zeroEgress === true, 5000);
    const second = await l.call('/tai/home/turn', { text: 'made-up question two' });
    assert.doesNotMatch(String(second.body.reply ?? second.body.reason), CLOUD_WORDS);
    assert.equal((await l.call('/tai/home/status')).body.home.pid, pid, 'the same process');
  } finally { await l.stop(); }
});

test('(e) SIGTERM to the launcher ends TIA Home and frees the lock; a launcher killed hard does too', async () => {
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    const f = folders(), l = await launcher(f, { LOCAI_HOME_STANDIN: '1' });
    assert.equal((await l.call('/tai/home/turn', { text: 'made-up words' })).code, 200);
    const pid = (await l.call('/tai/home/status')).body.home.pid;
    assert.equal(gone(pid), false);
    await l.stop(signal);
    await until(`TIA Home to leave after ${signal}`, () => gone(pid) && !existsSync(f.lock), 10_000);
  }
});

test('(f) the Mac is kept awake with caffeinate -s -w <pid>, never -d; nothing is started off macOS', () => {
  const calls = [], kid = () => { const c = new EventEmitter(); c.signals = []; c.kill = (s) => { c.signals.push(s); }; c.unref = () => {}; return c; };
  let child; const spawnImpl = (cmd, args) => { calls.push([cmd, args]); child = kid(); return child; };
  const held = holdAwake({ pid: 4321, platform: 'darwin', spawnImpl });
  assert.deepEqual(calls, [['/usr/bin/caffeinate', ['-s', '-w', '4321']]]); assert.equal(CAFFEINATE, '/usr/bin/caffeinate'); assert.ok(!stayAwakeArgs(1).includes('-d') && !stayAwakeArgs(1).includes('-i'));
  assert.equal(held.held(), true); held.stop(); assert.deepEqual(child.signals, ['SIGTERM']); assert.equal(held.held(), false);
  const died = holdAwake({ pid: 1, platform: 'darwin', spawnImpl }); child.emit('exit'); assert.equal(died.held(), false);
  const none = holdAwake({ pid: 1, platform: 'linux', spawnImpl }); assert.equal(calls.length, 2); assert.equal(none.held(), false); none.stop();
});

test('(g) with no window her first heartbeat runs, and a due automation is run by her', async (t) => {
  const f = folders(), l = await launcher(f);
  const h = await ownHome(l, f, { LOCAI_HOME_BEAT_MS: '0' });
  try {
    assert.equal((await h.first()).t, 'ready', h.err());
    await until('the first beat', async () => (await h.ask({ t: 'state' })).result.lastBeatAt > 0, 20_000);
    const saved = await l.call('/tai/triggers/save', { name: 'made-up note', kind: 'schedule', enabled: true, schedule: { time: '03:00', days: [0, 1, 2, 3, 4, 5, 6] }, action: { kind: 'instruction', text: 'Write one made-up line.' } });
    assert.equal(saved.code, 200, JSON.stringify(saved.body));
    const id = saved.body.triggers.find((x) => x.name === 'made-up note').id;
    const ran = await l.call('/tai/triggers/run-now', { id }); assert.equal(ran.code, 200, JSON.stringify(ran.body));
    const done = await until('the run to be finished by her', async () => { const r = (await l.call('/tai/triggers')).body.runs.find((x) => x.id === ran.body.runId); return r?.finishedAt ? r : null; }, 30_000);
    t.diagnostic(`run: ${done.status} by ${done.by ?? '?'} ${done.summary}`);
    assert.equal(done.status, 'done', done.summary);
  } finally { await h.stop(); await l.stop(); }
});

test('(h) what is still in the browser needs a window first: 503 NEEDS_WINDOW in one plain sentence, and no retry', async () => {
  const f = folders({ imported: { verified: true } }), l = await launcher(f);
  try {
    const a = await l.call('/tai/home/turn', { text: 'made-up words' });
    assert.equal(a.code, 503, JSON.stringify(a.body)); assert.equal(a.body.code, 'NEEDS_WINDOW');
    assert.equal(a.body.error, 'Open LocAI once in Chrome, so TIA can bring her settings and notes over from it. After that she runs here.');
    await until('her to be gone', () => !existsSync(f.lock), 10_000);
    const s = (await l.call('/tai/home/status')).body; assert.equal(s.home.state, 'off'); assert.equal(s.last.code, 'needs-window'); assert.equal(s.home.startsInMs, null);
  } finally { await l.stop(); }
});

test('(h) before any window has made the first copy she needs one too, and leaves the empty store empty', async () => {
  const f = folders({ imported: null }), l = await launcher(f);
  try {
    const a = await l.call('/tai/home/turn', { text: 'made-up words' });
    assert.equal(a.code, 503, JSON.stringify(a.body)); assert.equal(a.body.code, 'NEEDS_WINDOW');
    await until('her to be gone', () => !existsSync(f.lock), 10_000);
    assert.equal((await l.call('/tai/home/status')).body.last.code, 'needs-window');
    for (const file of ['import.json', 'prefs.json', 'kv-index.json']) assert.equal(existsSync(join(f.store, file)), false, file);
    const { body } = await l.call('/tai/store/status'); assert.deepEqual([body.import, body.prefs, body.records], [null, 0, 0]);
  } finally { await l.stop(); }
});
