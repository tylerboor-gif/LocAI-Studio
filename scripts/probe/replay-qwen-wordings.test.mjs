// v6.8.8.9 session 2, Gate B (B3): the replay-qwen-wordings step (probes/replay-qwen-wordings.mjs, replay-readers-lib.mjs runQwenWordings):
// the 30 replay sentences asked of Qwen through the local worker. v6.9.1 s1 (rule 19): it compared three wordings of her tools (W0 to W2) and
// picked the best; there is one list and one wording now, so it measures that one, under the prefix w1, and bestWording is gone with its test.
// A stand-in launcher at http://127.0.0.1:8890, the real app bundle, a fixed clock; $0, no Mac, no model, no network. Made-up rows.
// Proves: wordingMetrics on made-up rows; seatRequest is the live turn's own request (the one list, its rule, the Capability Card, the history,
// his ask last); runQwenWordings against the stand-in: MEASURED, w1 metrics, 30 asks, no /tai/pcc/ URL; --only-list turns-30 makes runQwen and
// runQwenCache NOT_SELECTED; another list makes runQwenWordings NOT_SELECTED.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runQwenWordings, runQwen, runQwenCache, wordingMetrics, seatRequest, seatCode, WORDINGS_LIST } from './probes/replay-readers-lib.mjs';
import * as step from './probes/replay-qwen-wordings.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let seat;
before(async () => { seat = await seatCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
/* v6.9.1 s1 (rule 19): her calls are the one list's tools, each with its action. */
const CALL = { look_up: (t) => ['web', { action: 'search', query: t.text }], remember: (t) => ['memory', { action: 'remember', fact: t.text }], wait: () => ['wait', {}], calendar: () => ['calendar', { action: 'read' }], errand: (t) => ['errand', { request: t.text }] };
const callOf = (t) => { const c = CALL[t.act]?.(t); return c ? { name: c[0], arguments: JSON.stringify(c[1]) } : null; };
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
const sentenceOf = (b) => { const said = b.messages.at(-1).content; return script.find((t) => said.endsWith(t.text)); };
/** Her frames: the right act, but where `wrong(t)` names a tool, that tool. */
function frames(b, wrong) {
  const t = sentenceOf(b); if (!t) return [{ type: 'error', code: 'unknown-sentence' }];
  const call = wrong(t) ?? callOf(t);
  return [{ type: 'started' }, ...(call ? [{ type: 'tool', id: 'c1', ...call }] : [{ type: 'text', text: 'Fine.' }]), { type: 'completed', metrics: { completionMs: 101 } }];
}
function stub({ ready = false, wrong = () => null, configured = { profileKnown: true, pythonExists: true, modelExists: true } } = {}) {
  const log = { urls: [], generate: [], launch: 0, stop: 0 }; let state = ready ? 'ready' : 'stopped';
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/local/status') return json({ state, configured, health: state === 'ready' ? { features: { tools: { enabled: true } } } : {} });
    if (path === '/tai/local/launch') { log.launch++; state = 'ready'; return json({ ok: true }); }
    if (path === '/tai/local/stop') { log.stop++; state = 'stopped'; return json({ ok: true }); }
    if (path === '/tai/local/generate') { log.generate.push(body); return ndjson(frames(body, wrong)); }
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], seat, root, now: () => NOW, pollMs: 1, ...over });

/* ───────────────────────── wordingMetrics ───────────────────────── */
test('wordingMetrics: right by act, the miss mask, unwanted wait, remember and look-ups, look-ups offered not made, failures, median ms', () => {
  const S = [{ id: 'x1', act: 'answer' }, { id: 'x2', act: 'answer' }, { id: 'x3', act: 'look_up' }, { id: 'x4', act: 'wait' }, { id: 'x5', act: 'remember' }];
  const rows = [
    { id: 'x1', ok: true, act: 'wait', called: ['wait'], text: '', ms: 100 },                         // wait where none was wanted
    { id: 'x2', ok: true, act: 'remember', called: ['remember'], text: '', ms: 200 },                 // remember where none was wanted
    { id: 'x3', ok: true, act: 'answer', called: [], text: 'Want me to look it up?', ms: 300 },       // a look-up offered, not made
    { id: 'x4', ok: true, act: 'wait', called: ['wait'], text: '', ms: 400 },                          // right
    { id: 'x5', ok: false, code: 'timeout' }];
  const m = wordingMetrics(1, rows, S);
  assert.deepEqual(m, { w1Right: 1, w1MissMask: 0b10111, w1UnwantedWait: 1, w1UnwantedRemember: 1, w1UnwantedLookUps: 0, w1LookUpsOffered: 1, w1Failed: 1, w1MedianMs: 250 });
  for (const v of Object.values(m)) assert.equal(typeof v, 'number', 'numbers only');
  assert.equal(wordingMetrics(2, [{ id: 'x1', ok: true, act: 'look_up', called: ['look_up'], text: '', ms: 5 }], S).w2UnwantedLookUps, 1, 'a look-up where an answer was wanted');
  assert.equal(wordingMetrics(0, [{ id: 'x1', ok: false, code: 'a' }], S).w0MedianMs, -1, '-1 when nothing was measured');
});

/* ───────────────────────── seatRequest ───────────────────────── */
test('seatRequest: the live turn\'s own request (v6.8.8.9 s9 0.10): her system message holds the tools\' rule and the Capability Card, the history and his ask follow, the one list is offered', async () => {
  const before0 = [{ said: 'Hello there.', reply: 'Hi.' }, { said: 'And again.', reply: '  ' }];
  const sampling = { temperature: 0, topP: 0.95, topK: null, maxTokens: 512 };
  const [r, again] = await Promise.all([0, 1].map(() => seatRequest(seat, 'Do you remember me?', before0, sampling)));
  assert.equal(r.messages[0].role, 'system', 'the seat\'s system message first'); assert.deepEqual(r.sampling, sampling, 'the ask\'s sampling is the one given');
  const sys = r.messages[0].content;
  assert.ok(sys.includes('Use a tool only when it is needed') && sys.includes('## Capabilities (live)'), 'the rule and the card');
  assert.equal(again.messages[0].content, sys, 'the same ask builds the same start');
  assert.deepEqual(r.messages.slice(1, 4).map((m) => [m.role, m.content]), [['user', 'Hello there.'], ['assistant', 'Hi.'], ['user', 'And again.']], 'a blank reply adds no assistant message');
  const last = r.messages.at(-1).content;
  assert.equal(r.messages.at(-1).role, 'user'); assert.ok(last.endsWith('Do you remember me?'), 'his ask is last'); assert.ok(/LocAI note for this turn/.test(last), 'with the turn\'s own note (its clock line is the live one, not a made-up date)');
  assert.deepEqual(r.tools.map((t) => t.function.name), LIST, 'the one list');
  // the request the probe sends is the live generate body: messages, tools and the ask's own sampling (512 tokens, the live default)
  const body = seat.liveGenerateBody(r, 'rid');
  assert.deepEqual([body.requestId, body.maxTokens, body.temperature, body.topP], ['rid', 512, 0, 0.95]); assert.deepEqual(body.messages, r.messages); assert.deepEqual(body.tools, r.tools); assert.equal(body.topK, null, 'the live body names "no top-k" with an explicit null (v6.8.8.10 s1 0.3, rule 19)');
  assert.ok(!('qwenSystemLayers' in seat) && !('qwenTurnNote' in seat) && !('toolRuleFor' in seat) && !('TOOL_WORDINGS' in seat), 'the probe\'s bundle carries no copy of her wording');
});

/* ───────────────────────── runQwenWordings ───────────────────────── */
test('MEASURED: 30 asks, the w1 metrics, loaded for the step and stopped; no /tai/pcc/ route', async () => {
  // she says wait for the question 'a1' (an unwanted wait) and is right everywhere else
  const s = stub({ wrong: (t) => (t.id === 'a1' ? { name: 'wait', arguments: '{}' } : null) });
  const r = await runQwenWordings(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(s.log.generate.length, 30); assert.equal(r.metrics.asked, 30);
  const m = r.metrics;
  assert.equal(m.w1Right, 29); assert.equal(m.w1UnwantedWait, 1); assert.equal(m.w1MissMask, 1); assert.equal(m.w1Failed, 0); assert.ok(m.w1MedianMs >= 100);
  assert.ok(!('bestWording' in m) && !('w0Right' in m) && !('w2Right' in m), 'one wording, nothing compared');
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, k === 'withHerReplies' ? 'boolean' : 'number', `${k}: numbers only`); assert.equal(m.withHerReplies, false);
  assert.ok(s.log.generate.every((g) => g.temperature === 0 && g.maxTokens === 512 && g.messages[0].role === 'system'), 'the live body: temperature 0 and 512 tokens (v6.8.8.9 s9 0.10: the ask is the live turn\'s, no longer 300)');
  assert.ok(s.log.generate.every((g) => JSON.stringify(g.tools.map((t) => t.function.name)) === JSON.stringify(LIST)), 'every ask carries the one list');
  assert.equal(s.log.launch, 1); assert.equal(s.log.stop, 1, 'she was not loaded: stopped at the end'); assert.equal(s.log.urls.at(-1), '/tai/local/stop');
  assert.deepEqual(s.log.urls.filter((u) => u.includes('/tai/pcc/')), [], 'no private-cloud route, ever');
  assert.deepEqual([...new Set(s.log.urls)].sort(), ['/tai/local/generate', '/tai/local/launch', '/tai/local/status', '/tai/local/stop'], 'only her own worker');
});

test('nothing wrong: all 30 right; loaded already: she is left alone', async () => {
  const s = stub({ ready: true }); const r = await runQwenWordings(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.code, 'MEASURED'); assert.equal(r.metrics.w1Right, 30); assert.equal(r.metrics.w1MissMask, 0); assert.equal(s.log.launch, 0); assert.equal(s.log.stop, 0);
});

test('--only-list turns-30 runs the wordings and leaves replay-qwen and replay-qwen-cache NOT_SELECTED; another list leaves the wordings NOT_SELECTED', async () => {
  assert.equal(WORDINGS_LIST, 'turns-30');
  for (const run of [runQwen, runQwenCache]) { const s = stub(); const r = await run(base({ fetchImpl: s.fetchImpl, onlyList: 'turns-30' })); assert.deepEqual([r.status, r.code], ['not-run', 'NOT_SELECTED']); assert.equal(s.log.launch, 0); assert.equal(s.log.generate.length, 0); }
  const s = stub({ ready: true }); assert.equal((await runQwenWordings(base({ fetchImpl: s.fetchImpl, onlyList: 'turns-30' }))).code, 'MEASURED');
  for (const only of ['short-mac', 'mac-history', 'cache']) { const t = stub(); const r = await runQwenWordings(base({ fetchImpl: t.fetchImpl, onlyList: only })); assert.deepEqual([r.status, r.code], ['not-run', 'NOT_SELECTED'], only); assert.equal(t.log.generate.length, 0); assert.equal(t.log.urls.length, 0, 'nothing asked at all'); }
});

test('not installed, not a Mac, not running: nothing is asked', async () => {
  const s = stub({ configured: { profileKnown: true, pythonExists: true, modelExists: false } }); const r = await runQwenWordings(base({ fetchImpl: s.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['not-run', 'QWEN_NOT_INSTALLED']); assert.equal(s.log.generate.length, 0);
  assert.equal((await runQwenWordings(base({ platform: 'linux', fetchImpl: stub().fetchImpl }))).code, 'PLATFORM');
  const dead = await runQwenWordings(base({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.equal(dead.code, 'LOCAI_NOT_RUNNING');
});

test('every ask failing is not run with the worker\'s code, and she is stopped', async () => {
  const fetchImpl = async (url, init = {}) => { const p = String(url).replace('http://127.0.0.1:8890', ''); if (p === '/tai/local/generate') return ndjson([{ type: 'error', code: 'worker-failed' }]); return stub({ ready: true }).fetchImpl(url, init); };
  const r = await runQwenWordings(base({ fetchImpl })); assert.equal(r.status, 'not-run'); assert.match(r.code, /^QWEN_/);
});

/* ───────────────────────── the list ───────────────────────── */
test('the list: replay-qwen-wordings is a part of replay-qwen, needs no --with-calls, and is in stage replay-1 after replay-qwen', () => {
  const e = list.probes['replay-qwen-wordings'];
  assert.ok(e, 'the entry exists'); assert.equal(e.partOf, 'replay-qwen'); assert.equal(e.withCalls, false); assert.equal(e.platform, 'darwin'); assert.equal(e.kind, 'module'); assert.equal(e.module, 'scripts/probe/probes/replay-qwen-wordings.mjs');
  assert.equal(step.run, runQwenWordings);
  const stage = list.stages['replay-1']; assert.ok(stage.includes('replay-qwen-wordings'), 'in stage replay-1'); assert.ok(stage.indexOf('replay-qwen-wordings') > stage.indexOf('replay-qwen'), 'after replay-qwen'); assert.ok(stage.indexOf('replay-qwen-wordings') < stage.indexOf('replay-qwen-cache'));
});
