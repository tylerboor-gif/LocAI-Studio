// v6.8.8.9 session 10, Z3 — the seat hold: one local model at a time is a fact nobody can break. $0: no model, no provider, no
// network beyond loopback; a stand-in worker process and made-up health bodies. Two halves:
//   1 scripts/local-seat-hold.mjs createSeatHold: open, close, the owner's calls allowed and kept alive, another owner refused
//     with `seat-held`, the same kind of owner replaces its own dead hold, the hold ends by itself after its idle bound and
//     after its longest bound; the view never carries the id.
//   2 the real createQwenService (stand-in worker, its auto-restart on): the probe kit opens a hold and seats Gemma; the page
//     then asks for its own brain (Qwen) with no hold: refused 423 `seat-held`, nothing switched, Gemma still seated; the
//     page's stop is refused too; the owner's calls (its header) switch and stop; a crash while held is not restarted by
//     itself (the restart row says `seat-held`); once the owner closes the hold, or the hold goes idle past its bound, the
//     page's launch is served. The check-up's in-process useProfile is refused while another owner holds the seat.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createSeatHold, SEAT_HELD, SEAT_HOLD_HEADER, SEAT_HOLD_IDLE_MS, SEAT_HOLD_MAX_MS } from '../../scripts/local-seat-hold.mjs';
import { createQwenService, QWEN_PROTOCOL } from '../../scripts/locai-qwen-service.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const root = process.cwd();
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => Promise<T> | T, test: (v: T) => boolean, label: string, ms = 8000): Promise<T> {
  for (const end = Date.now() + ms; ; await delay(20)) { const v = await fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); }
}

proves({ ...C, id: 'v6889.s10.z3.a_seat_hold_refuses_another_owner_keeps_its_owner_alive_and_ends_by_itself', sourceRef: 'scripts/local-seat-hold.mjs createSeatHold' }, () => {
  let t = 1_000_000; const now = () => t;
  const h = createSeatHold({ now });
  assert.equal(h.allows(null), true, 'no hold: anyone may change the seat');
  const a = h.open('probe-kit'); assert.ok(a.ok);
  const id = (a as { hold: { id: string } }).hold.id;
  assert.match(id, /^hold-[0-9a-f]{16}$/);
  assert.deepEqual(Object.keys(h.view()!).sort(), ['by', 'endsAt', 'openedAt'], 'the view never carries the id');
  assert.equal(h.allows(null), false, 'a call with no hold is refused');
  assert.equal(h.allows('hold-0000000000000000'), false, 'a made-up id is refused');
  const other = h.open('checkup'); assert.equal(other.ok, false); assert.equal((other as { code: string }).code, SEAT_HELD, 'another owner is refused with the one code');
  assert.equal(h.open('nobody').ok, false, 'only the named owners hold the seat');
  // the owner's calls keep it alive past the idle bound
  for (let i = 0; i < 4; i++) { t += SEAT_HOLD_IDLE_MS - 1000; assert.equal(h.allows(id), true, `the owner's call ${i}`); }
  assert.equal(h.held(), true, 'used within its idle bound, the hold stays');
  // left alone, it ends by itself
  t += SEAT_HOLD_IDLE_MS; assert.equal(h.held(), false, 'a hold its owner stopped using ends by itself');
  assert.equal(h.lastEnded()!.how, 'idle'); assert.equal(h.allows(null), true);
  // the longest bound, however busy the owner
  const b = h.open('replay') as { ok: true; hold: { id: string } };
  const t0 = t; while (t - t0 < SEAT_HOLD_MAX_MS - 60_000) { t += 60_000; h.touch(b.hold.id); }
  t += 120_000; h.touch(b.hold.id);
  assert.equal(h.held(), false, 'no hold outlives its longest bound'); assert.equal(h.lastEnded()!.how, 'max');
  // the same kind of owner replaces its own (dead) hold; close ends it; closing another's closes nothing
  const c1 = h.open('probe-kit') as { ok: true; hold: { id: string } }, c2 = h.open('probe-kit') as { ok: true; hold: { id: string } };
  assert.ok(c2.ok && c2.hold.id !== c1.hold.id); assert.equal(h.allows(c1.hold.id), false, 'the replaced hold no longer counts');
  assert.deepEqual(h.close(c1.hold.id), { ok: true, closed: false });
  assert.deepEqual(h.close(c2.hold.id), { ok: true, closed: true }); assert.equal(h.held(), false);
});

/* ───────────── 2: the launcher's local service ───────────── */
const children: ChildProcess[] = [], servers: Server[] = [];
const home = mkdtempSync(join(tmpdir(), 'locai-s10-hold-home-'));
const realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
for (const folder of ['locai-qwen/model', 'locai-models/gemma-4-e4b-it-4bit']) { mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}'); }
const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };

async function service(clock: () => number) {
  process.env.HOME = home;
  let current: ChildProcess | null = null;
  const spawnImpl = () => { const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41996 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] }); children.push(c); current = c; return c; };
  const fetchImpl = async (u: string) => {
    const p = new URL(u).pathname;
    if (p === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready', features: {} }), { status: 200 });
    if (p === '/shutdown') { current?.kill('SIGTERM'); return new Response('{}', { status: 200 }); }
    return new Response('{}', { status: 404 });
  };
  const svc = createQwenService({ selfRoot: root, envValue: () => '', spawnImpl, fetchImpl, loadTimeoutMs: 6000, autoRestart: true, autoRestartDelayMs: 30, loadsPath: null, now: clock } as never);
  const server = createServer(async (req, res) => {
    const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const post = async (path: string, body: unknown = {}, hold: string | null = null) => {
    const r = await fetch(`${base}${path}`, { method: 'POST', headers: { ...H, ...(hold ? { [SEAT_HOLD_HEADER]: hold } : {}) }, body: JSON.stringify(body) });
    return { code: r.status, body: await r.json() as Record<string, any> };
  };
  return { svc, post, crash: () => current?.kill('SIGKILL') };
}

try {
  await provesAsync({ ...C, id: 'v6889.s10.z3.while_the_probe_holds_the_seat_the_page_asking_for_its_own_brain_is_refused_and_nothing_switches', sourceRef: 'scripts/locai-qwen-service.mjs handle (/tai/local/hold, launch, stop), scheduleRestart, useProfile' }, async () => {
    let t = 2_000_000_000_000; const clock = () => t;
    const { svc, post, crash } = await service(clock);
    // the page has its own brain (Qwen) running
    assert.equal((await post('/tai/local/launch', { profile: 'qwen3.5-4b' })).code, 202);
    await until(async () => (await svc.status()).state, s => s === 'ready', 'Qwen ready');
    // the probe kit opens a hold and seats Gemma with it
    const opened = await post('/tai/local/hold', { action: 'open', by: 'probe-kit' });
    assert.equal(opened.code, 200); const id = opened.body.hold.id as string;
    assert.equal((await post('/tai/local/hold', { action: 'open', by: 'checkup' })).code, 423, 'a second owner is refused');
    const seated = await post('/tai/local/launch', { profile: 'gemma4-e4b' }, id);
    assert.equal(seated.code, 202, JSON.stringify(seated.body)); assert.equal(seated.body.profile, 'gemma4-e4b');
    await until(async () => (await svc.status()) as Record<string, any>, s => s.state === 'ready' && s.configured.profile === 'gemma4-e4b', 'Gemma ready');
    // the page asks for its own brain, as taiReadiness does: refused with the one code; Gemma stays
    const pageAsk = await post('/tai/local/launch', { profile: 'qwen3.5-4b' });
    assert.equal(pageAsk.code, 423); assert.equal(pageAsk.body.code, SEAT_HELD); assert.equal(pageAsk.body.hold.by, 'probe-kit');
    assert.ok(!('id' in pageAsk.body.hold), 'the refusal never hands out the hold');
    assert.equal((await post('/tai/local/stop')).code, 423, 'the page cannot stop the held seat');
    const st = await svc.status() as Record<string, any>;
    assert.equal(st.configured.profile, 'gemma4-e4b', 'nothing switched'); assert.equal(st.state, 'ready');
    assert.equal(st.seatHold.by, 'probe-kit'); assert.ok(!('id' in st.seatHold), 'the status says who holds it, never the id');
    // the check-up's in-process subject is refused too
    assert.equal((await svc.useProfile('qwen3.5-4b')).code, 423);
    // a crash while held: no automatic restart, and the row says why
    crash();
    await until(async () => (await svc.status()).state, s => s !== 'ready', 'worker gone');
    await delay(120);
    const after = await svc.status() as Record<string, any>;
    assert.equal(after.state === 'ready' || after.state === 'starting', false, 'not restarted by itself while held: ' + after.state);
    assert.equal(after.restarts.at(-1)?.outcome, 'seat-held');
    // the owner relaunches and closes; the page is served again
    assert.equal((await post('/tai/local/launch', { profile: 'gemma4-e4b' }, id)).code, 202);
    await until(async () => (await svc.status()).state, s => s === 'ready', 'Gemma ready again');
    assert.deepEqual((await post('/tai/local/hold', { action: 'close', id })).body, { ok: true, closed: true });
    const served = await post('/tai/local/launch', { profile: 'qwen3.5-4b' });
    assert.equal(served.code, 202); assert.equal(served.body.profile, 'qwen3.5-4b');
    await until(async () => (await svc.status()) as Record<string, any>, s => s.state === 'ready' && s.configured.profile === 'qwen3.5-4b', 'the page\'s Qwen');
    // a hold whose owner died ends by itself after its idle bound
    const dead = await post('/tai/local/hold', { action: 'open', by: 'probe-kit' });
    assert.equal((await post('/tai/local/stop')).code, 423);
    t += SEAT_HOLD_IDLE_MS + 1;
    assert.equal((await post('/tai/local/stop')).code, 200, 'the seat is free once the dead hold has gone idle');
    assert.equal((await svc.status() as Record<string, any>).seatHoldEnded.how, 'idle');
    assert.ok(dead.body.hold.id);
  });
} finally {
  process.env.HOME = realHome;
  for (const c of children) c.kill('SIGKILL'); for (const s of servers) s.close();
  rmSync(home, { recursive: true, force: true });
}
finishEvidenceSuite('v6889-s10-seat-hold');
