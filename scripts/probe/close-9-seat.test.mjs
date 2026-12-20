// v6.8.8.9 session 10 (Z3, Z4) — the probe's seat hold, on the REAL launcher service (scripts/locai-qwen-service.mjs createQwenService) with a stand-in
// worker process (house rule 22: the stand-in launcher is the real one, so it obeys the real hold). $0: no model, no provider, no network beyond loopback;
// made-up sentences only. The stand-in worker answers as the worker's contract has it: /health and every generate's `context` frame carry its own profile
// (LOCAI_LOCAL_MODEL, as the service starts it), and the sampling it resolved from the request the way the worker does (the request's, else the profile's
// own from scripts/local-models.json, the file the worker reads). Proves:
//   1 Ty's 12-19 failure, reproduced: with no hold, the open page asking for its own brain (Qwen) while the probe measures Gemma is served, and the rows
//     Qwen then answers are not scored: the setting is NOT RUN · SEAT_LOST.
//   2 The same page ask during a stage: the kit holds the seat (opened beside its scripted window, its id on every launcher call of the stage), the page's
//     launch is refused 423 `seat-held`, every row is Gemma's and the setting passes; at the stage's end the kit puts back the model that was in the seat
//     (Qwen), waits until it is ready, closes the hold, and the receipt's run says so; then the page is served again.
//   3 A seat another owner holds: the hold is refused, the local-model step is NOT RUN · SEAT_HELD and nothing is launched; a launcher without the route
//     (an older one) carries on without a hold.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createQwenService, QWEN_PROTOCOL } from '../locai-qwen-service.mjs';
import { SEAT_HELD, SEAT_HOLD_HEADER, SEAT_LOST } from '../local-seat-hold.mjs';
import { runStage, loadProbeList, KIT_ROOT } from './kit.mjs';
import { buildReceipt, receiptShapeProblems, renderComment, sanitizeRun } from './receipt.mjs';
import { seatHold, setSeatHold } from './probes/launcher-client.mjs';
import * as lib from './probes/close9-lib.mjs';
import LOCAL from '../local-models.json' with { type: 'json' };

const GEMMA = lib.GEMMA, QWEN = lib.QWEN, LAUNCHER = 'http://127.0.0.1:8890';
const { list: REAL } = loadProbeList(KIT_ROOT);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const children = [], servers = [];
const home = mkdtempSync(join(tmpdir(), 'locai-close9-seat-home-')), realHome = process.env.HOME;
mkdirSync(join(home, 'locai-qwen/.venv/bin'), { recursive: true }); writeFileSync(join(home, 'locai-qwen/.venv/bin/python'), '');
for (const folder of ['locai-qwen/model', 'locai-models/gemma-4-e4b-it-4bit']) { mkdirSync(join(home, folder), { recursive: true }); writeFileSync(join(home, folder, 'config.json'), '{}'); }
after(() => { process.env.HOME = realHome; for (const c of children) c.kill('SIGKILL'); for (const s of servers) s.close(); rmSync(home, { recursive: true, force: true }); setSeatHold(null); });

/** The real launcher service with a stand-in worker; `probeFetch` is the probe's fetch to it (the launcher's address rewritten), and before the generate
 *  numbered `pageAt` the page asks for its own brain as taiReadiness does (no hold header), then waits for whatever it got. */
async function launcherWith({ pageAt = null, pageWants = QWEN } = {}) {
  process.env.HOME = home;
  let current = null, profileNow = null;
  const spawnImpl = (_cmd, _args, opts) => {
    const c = spawn(process.execPath, ['-e', `console.log(JSON.stringify({ protocol: ${JSON.stringify(QWEN_PROTOCOL)}, port: 41997 })); setTimeout(() => {}, 30000);`], { stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(c); current = c; profileNow = opts?.env?.LOCAI_LOCAL_MODEL ?? null; return c;
  };
  const sampling = (req) => { const p = (LOCAL.profiles.find((x) => x.key === profileNow) ?? {}).sampling ?? {}; return { temperature: req.temperature ?? p.temperature, topP: req.topP ?? p.topP, topK: 'topK' in req ? req.topK : p.topK ?? null }; };
  const worker = async (u, init = {}) => {
    const p = new URL(u).pathname, req = init.body ? JSON.parse(init.body) : {};
    if (p === '/health') return new Response(JSON.stringify({ protocol: QWEN_PROTOCOL, state: 'ready', profile: profileNow, features: { prefixCache: { enabled: true }, tools: { enabled: true }, audio: { enabled: profileNow === GEMMA } } }), { status: 200 });
    if (p === '/shutdown') { current?.kill('SIGTERM'); return new Response('{}', { status: 200 }); }
    if (p === '/prime') return new Response(JSON.stringify({ remembered: false, promptTokens: 100, cachedPromptTokens: 0, boundaryTokens: 100, ms: 3 }), { status: 200 });
    if (p === '/generate') {
      const frames = [{ type: 'started' }, { type: 'context', profile: profileNow, sampling: sampling(req), pinnedStart: { shared: 90, firstDiffAt: 91 } }, { type: 'text', text: 'Fine.' },
        { type: 'metrics', cachedPromptTokens: 80, outputTokens: 3, promptProcessingMs: 20, ...(profileNow === GEMMA ? { thought: { spans: 0, hiddenChars: 0, unclosed: false, ...(req.rawMarks ? { spokenChars: 0 } : {}) } } : {}) }, { type: 'completed', metrics: { firstVisibleTextMs: 120 } }];
      return new Response(frames.map((f) => JSON.stringify(f)).join('\n') + '\n', { status: 200 });
    }
    return new Response('{}', { status: 404 });
  };
  const svc = createQwenService({ selfRoot: KIT_ROOT, envValue: () => '', spawnImpl, fetchImpl: worker, loadTimeoutMs: 6000, autoRestart: true, autoRestartDelayMs: 30, loadsPath: null });
  const server = createServer(async (req, res) => {
    const json = (c, b) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (!(await svc.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res))) json(404, {});
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', () => r())); servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}`;
  const calls = [], page = [];
  let generates = 0;
  const pageLaunch = async () => {
    const r = await fetch(`${base}/tai/local/launch`, { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ profile: pageWants }) });
    const b = await r.json(); page.push({ code: r.status, body: b });
    if (r.ok) for (const end = Date.now() + 8000; Date.now() < end; await delay(20)) { const s = await svc.status(); if (s.state === 'ready' && s.configured.profile === pageWants) break; }
    return r.status;
  };
  const probeFetch = async (url, init = {}) => {
    const path = String(url).replace(LAUNCHER, '');
    if (path === '/tai/local/generate' && ++generates === pageAt) await pageLaunch();
    calls.push({ path: path.split('?')[0], method: init.method ?? 'GET', hold: init.headers?.[SEAT_HOLD_HEADER] ?? null });
    if (path.startsWith('/tai/memory/') || path.startsWith('/tai/insights/')) return new Response('{}', { status: 404 });   // not this service's routes
    return fetch(base + path, init);
  };
  const ready = async (key) => { for (const end = Date.now() + 8000; Date.now() < end; await delay(20)) { const s = await svc.status(); if (s.state === 'ready' && s.configured.profile === key) return s; } throw new Error(`${key} not ready`); };
  return { svc, base, probeFetch, calls, page, pageLaunch, ready };
}
const quiet = { write() {} };
let live = null;

test('with no hold (12-19, reproduced on the real launcher): the page\'s own brain takes the seat mid-setting, and Qwen\'s rows are not scored: NOT RUN · SEAT_LOST', async () => {
  live = await lib.liveCode(KIT_ROOT);
  setSeatHold(null);
  const L = await launcherWith({ pageAt: 3 });
  const r = await lib.runSays({ platform: 'linux', twin: true, root: KIT_ROOT, out: quiet, sleep: (ms) => delay(Math.min(ms, 50)), event: () => {}, fetchImpl: L.probeFetch, live }, 'g06');
  assert.equal(L.page[0]?.code, 202, 'the page\'s launch was served (no hold): ' + JSON.stringify(L.page));
  assert.deepEqual([r.status, r.code], ['not-run', SEAT_LOST], JSON.stringify(r));
  assert.deepEqual([r.metrics.g06Own, r.metrics.g06Other], [2, 1], 'two of Gemma\'s rows, then one of Qwen\'s, and no more');
  assert.ok(r.detail.seatLost.includes(QWEN));
  await L.svc.stop();
});

test('during a stage the kit holds the seat: the page\'s ask for its own brain is refused, every row is Gemma\'s, and the kit puts Qwen back and closes the hold', async () => {
  live ??= await lib.liveCode(KIT_ROOT);
  const L = await launcherWith({ pageAt: 3 });
  // the page's own brain is in the seat when the stage starts
  assert.equal(await L.pageLaunch(), 202); await L.ready(QWEN); L.page.length = 0;
  const list = { trackingIssue: null, probes: { 'close9-says-g06': REAL.probes['close9-says-g06'] }, stages: { mini: ['close9-says-g06'] } };
  const logDir = mkdtempSync(join(tmpdir(), 'locai-close9-seat-logs-'));
  let seat = null, during = null;
  try {
    const rows = await runStage({ root: KIT_ROOT, stage: 'mini', list, identity: {}, platform: 'darwin', logDir, fetchImpl: L.probeFetch, out: quiet, onSeat: (x) => { seat = x; }, seatSleep: (ms) => delay(Math.min(ms, 50)),
      overrides: { 'close9-says-g06': async (ctx) => { during = seatHold(); return lib.runSays({ ...ctx, out: quiet, live, twin: true, sleep: (ms) => delay(Math.min(ms, 50)), event: () => {} }, 'g06'); } } });
    const r = rows[0];
    assert.deepEqual([during.state, /^hold-[0-9a-f]{16}$/.test(during.id)], ['held', true], 'the kit held the seat while the step ran');
    assert.equal(L.page[0]?.code, 423, 'the page\'s launch was refused: ' + JSON.stringify(L.page)); assert.equal(L.page[0].body.code, SEAT_HELD); assert.equal(L.page[0].body.hold.by, 'probe-kit');
    assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
    assert.deepEqual([r.metrics.g06Asked, r.metrics.g06Own, r.metrics.g06Other, r.metrics.g06SamplingOwn, r.metrics.g06TopK, r.metrics.g06ThoughtSpokenMeasured], [34, 34, 0, 34, 64, 34], 'all seventeen cases twice, every row Gemma\'s at 0.6 / 0.95 / 64');
    const seatCalls = L.calls.filter((c) => c.method === 'POST' && /\/tai\/local\/(launch|stop)$/.test(c.path));
    assert.ok(seatCalls.length >= 2 && seatCalls.every((c) => c.hold === during.id), 'every launch and stop of the probe named its hold: ' + JSON.stringify(seatCalls));
    assert.ok(L.calls.filter((c) => c.path === '/tai/local/generate').every((c) => c.hold === during.id), 'and every generate');
    // the stage's end: Qwen put back and ready, the hold closed, the receipt told
    assert.deepEqual(seat, { hold: 'held', putBack: 'relaunched', putBackDone: true });
    const st = await L.svc.status(); assert.equal(st.configured.profile, QWEN); assert.equal(st.state, 'ready'); assert.equal(st.seatHold, null, 'the hold is closed'); assert.equal(st.seatHoldEnded.how, 'closed');
    assert.equal(seatHold().state, 'none', 'the launcher client no longer names a hold');
    const closeAt = L.calls.findIndex((c) => c.path === '/tai/local/hold' && c.hold);
    assert.ok(closeAt > 0 && L.calls.slice(closeAt + 1).every((c) => !c.hold), 'the hold\'s close is the last call that names it');
    L.page.length = 0; assert.equal(await L.pageLaunch(), 202, 'the page is served again once the stage has ended');
    const receipt = buildReceipt({ identity: { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false }, stage: 'close-9', probeListSha256: 'c'.repeat(64), mac: { platform: 'darwin', macos: '26.1', build: '25B78', chip: 'Apple M4 Pro', locaiVersion: '6.8.8.9' }, results: [{ ...r, id: 'close9-says-g06', durationMs: 5 }], startedAt: '2026-12-19T12:00:00.000Z', finishedAt: '2026-12-19T12:05:00.000Z', run: { asked: ['close9-says-g06'], only: true, withCalls: false, seat } });
    assert.deepEqual(receiptShapeProblems(receipt), []); assert.deepEqual(receipt.run.seat, seat);
    assert.ok(renderComment(receipt).includes('seat hold: held · put back: relaunched'), 'the comment says it');
  } finally { rmSync(logDir, { recursive: true, force: true }); await L.svc.stop(); }
});

test('a seat another owner holds: the kit\'s hold is refused and the step is NOT RUN · SEAT_HELD with nothing launched; an older launcher without the route carries on', async () => {
  live ??= await lib.liveCode(KIT_ROOT);
  const L = await launcherWith();
  const other = L.svc.seatHold.open('checkup'); assert.ok(other.ok);
  const list = { trackingIssue: null, probes: { 'close9-says': REAL.probes['close9-says'] }, stages: { mini: ['close9-says'] } };
  const logDir = mkdtempSync(join(tmpdir(), 'locai-close9-seat-logs-'));
  let seat = null;
  try {
    const rows = await runStage({ root: KIT_ROOT, stage: 'mini', list, identity: {}, platform: 'darwin', logDir, fetchImpl: L.probeFetch, out: quiet, onSeat: (x) => { seat = x; },
      overrides: { 'close9-says': (ctx) => lib.runSays({ ...ctx, out: quiet, live, twin: true, event: () => {} }, 'g03') } });
    assert.deepEqual([rows[0].status, rows[0].code, rows[0].detail?.heldBy], ['not-run', 'SEAT_HELD', 'checkup']);
    assert.equal(L.calls.filter((c) => /launch|stop|generate/.test(c.path)).length, 0, 'nothing launched, stopped or asked');
    assert.deepEqual(seat, { hold: 'refused', putBack: 'not-needed', putBackDone: true });
    assert.equal(L.svc.seatHold.view().by, 'checkup', 'the other owner still holds it');
  } finally { L.svc.seatHold.close(other.hold.id); rmSync(logDir, { recursive: true, force: true }); }
  // an older launcher: no hold route (404); the stage carries on and the steps are not refused
  const logDir2 = mkdtempSync(join(tmpdir(), 'locai-close9-seat-logs-'));
  try {
    let saw = null, seat2 = null;
    const older = async (url, init) => (String(url).endsWith('/tai/local/hold') ? new Response('{}', { status: 404 }) : L.probeFetch(url, init));
    const rows = await runStage({ root: KIT_ROOT, stage: 'mini', list: { trackingIssue: null, probes: { a: { kind: 'module', module: 'scripts/probe/probes/a.mjs', platform: 'any', timeoutSec: 5, seatsModel: true } }, stages: { mini: ['a'] } }, identity: {}, platform: 'linux', logDir: logDir2, fetchImpl: older, out: quiet, onSeat: (x) => { seat2 = x; },
      overrides: { a: async () => { saw = seatHold(); return { status: 'pass', code: 'OK' }; } } });
    assert.equal(rows[0].status, 'pass'); assert.equal(saw.state, 'no-route'); assert.equal(lib.heldNotRun(), null);
    assert.deepEqual(seat2, { hold: 'no-route', putBack: 'as-found', putBackDone: true });
  } finally { rmSync(logDir2, { recursive: true, force: true }); await L.svc.stop(); }
  // the receipt's run keeps only known codes
  assert.deepEqual(sanitizeRun({ asked: [], seat: { hold: 'made-up', putBack: 'made-up', putBackDone: 'yes' } }).seat, { hold: 'none', putBack: 'not-needed', putBackDone: false });
  assert.equal('seat' in sanitizeRun({ asked: [] }), false, 'a receipt from before the hold has none, and still validates');
});

test('the kit holds the seat only for a run whose steps seat a local model themselves (seatsModel): close-9 yes; turn-1, where Ty talks to the page\'s own brain, no; turn-1 with only hear-me, yes', async () => {
  const { stageSeatsModel } = await import('./kit.mjs');
  const { readFileSync } = await import('node:fs');
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.equal(stageSeatsModel(list, 'close-9'), true);
  assert.equal(stageSeatsModel(list, 'close-9', ['close9-records']), false, 'the records alone seat nothing');
  assert.equal(stageSeatsModel(list, 'close-9', ['close9-says']), true, 'a part counts through the step it belongs to');
  assert.equal(stageSeatsModel(list, 'turn-1'), false, 'his spoken turns go through the page: it must load its own brain');
  assert.equal(stageSeatsModel(list, 'turn-1', ['hear-me']), true);
  assert.equal(stageSeatsModel(list, 'replay-1'), true);
});
