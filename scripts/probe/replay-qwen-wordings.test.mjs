// v6.8.8.9 session 2, Gate B (B3, B4): the replay-qwen-wordings step (probes/replay-qwen-wordings.mjs, replay-readers-lib.mjs runQwenWordings):
// the 30 replay sentences asked of Qwen through the local worker under W0, W1 and W2 of her tools, and the best wording by the rule fixed
// before the run. A stand-in launcher at http://127.0.0.1:8890, the real app bundle, a fixed clock; $0, no Mac, no model, no network. Made-up rows.
// Proves: wordingMetrics and bestWording on made-up rows (most right; then fewest unwanted calls; ties keep W0; W1 over W2 on a tie; a wording
// with a failed ask never beats W0); seatRequest under W1 carries W1's rule and descriptions and the app's own system message; runQwenWordings
// against the stand-in: MEASURED, w0..w2 metrics and bestWording, 90 asks, no /tai/pcc/ URL; --only-list turns-30 makes runQwen and
// runQwenCache NOT_SELECTED; another list makes runQwenWordings NOT_SELECTED; the probe-list entry.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runQwenWordings, runQwen, runQwenCache, wordingMetrics, bestWording, seatRequest, seatCode, WORDINGS_LIST } from './probes/replay-readers-lib.mjs';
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
const NAME = { look_up: 'look_up', remember: 'remember', wait: 'wait', calendar: 'read_calendar', errand: 'start_errand' };
const argsOf = (t) => JSON.stringify(t.act === 'look_up' ? { query: t.text } : t.act === 'remember' ? { note: t.text } : t.act === 'errand' ? { goal: t.text } : {});
const sentenceOf = (b) => { const said = b.messages.at(-1).content; return script.find((t) => said.endsWith(t.text)); };
/** Her frames: the right act, but where `wrong(wordingIndex, t)` names a tool, that tool. The wording is read from the request's rule. */
// v6.8.8.9 s9 (0.10), rule 19: the wording's rule is part of the live turn's own system message now (turn/liveRequest.ts), not of the last message.
const wordingOf = (b) => { const m = b.messages[0].content; return m.includes('You act by calling your tools') ? 2 : m.includes('A question is answered in words') ? 1 : 0; };
function frames(b, wrong) {
  const t = sentenceOf(b); if (!t) return [{ type: 'error', code: 'unknown-sentence' }];
  const w = wordingOf(b), over = wrong(w, t);
  const call = over ?? (NAME[t.act] ? { name: NAME[t.act], arguments: argsOf(t) } : null);
  return [{ type: 'started' }, ...(call ? [{ type: 'tool', id: 'c1', ...call }] : [{ type: 'text', text: 'Fine.' }]), { type: 'completed', metrics: { completionMs: 100 + w } }];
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

/* ───────────────────────── bestWording ───────────────────────── */
const W = (n, right, unwanted = 0, failed = 0) => ({ [`w${n}Right`]: right, [`w${n}UnwantedWait`]: unwanted, [`w${n}UnwantedRemember`]: 0, [`w${n}UnwantedLookUps`]: 0, [`w${n}Failed`]: failed });
const M = (a, b, c) => ({ ...W(0, ...a), ...W(1, ...b), ...W(2, ...c) });
test('bestWording: most right; then fewest unwanted calls; a tie keeps W0; W1 over W2 on a tie; a failed ask never beats W0', () => {
  assert.equal(bestWording(M([20], [20], [20])), 0, 'all equal: W0');
  assert.equal(bestWording(M([20], [22], [21])), 1, 'most right');
  assert.equal(bestWording(M([20], [21], [23])), 2);
  assert.equal(bestWording(M([20], [19], [18])), 0, 'neither beats W0');
  assert.equal(bestWording(M([20, 3], [20, 1], [20, 2])), 1, 'same right: fewest unwanted');
  assert.equal(bestWording(M([20, 2], [20, 2], [20, 1])), 2);
  assert.equal(bestWording(M([20, 1], [20, 1], [20, 1])), 0, 'a tie in both keeps W0');
  assert.equal(bestWording(M([20], [22], [22])), 1, 'W1 and W2 tie: the smaller change');
  assert.equal(bestWording(M([20], [22, 1], [22, 0])), 2, 'W2 has fewer unwanted calls');
  assert.equal(bestWording(M([20], [25, 0, 1], [21])), 2, 'a wording with a failed ask never beats W0 (W1 skipped); W2 is the best left');
  assert.equal(bestWording(M([20], [25, 0, 1], [25, 0, 2])), 0, 'both with failed asks: W0');
  assert.equal(bestWording({ w0Right: 20 }), 0, 'a wording never measured does not win');
});

/* ───────────────────────── seatRequest ───────────────────────── */
test('seatRequest: the live turn\'s own request (v6.8.8.9 s9 0.10): her system message holds the wording\'s rule, the history and his ask follow, the short list is reworded in the wording', async () => {
  const before0 = [{ said: 'Hello there.', reply: 'Hi.' }, { said: 'And again.', reply: '  ' }];
  const sampling = { temperature: 0, topP: 0.95, topK: null, maxTokens: 512 };
  const [r0, r1, r2] = await Promise.all([0, 1, 2].map((w) => seatRequest(seat, seat.TOOL_WORDINGS[w], 'Do you remember me?', before0, sampling)));
  for (const r of [r0, r1, r2]) { assert.equal(r.messages[0].role, 'system', 'the seat\'s system message first'); assert.deepEqual(r.sampling, sampling, 'the ask\'s sampling is the one given'); }
  const sys = (r) => r.messages[0].content;
  assert.ok(!sys(r0).includes('A question is answered in words') && !sys(r0).includes('You act by calling your tools'));
  assert.ok(sys(r1).includes('A question is answered in words') && !sys(r1).includes('You act by calling your tools'));
  assert.ok(sys(r2).includes('A question is answered in words') && sys(r2).includes('You act by calling your tools'));
  assert.ok(sys(r1).startsWith(sys(r0).slice(0, 2000)), 'the same stable start under every wording; only the tool rule differs');
  assert.deepEqual(r1.messages.slice(1, 4).map((m) => [m.role, m.content]), [['user', 'Hello there.'], ['assistant', 'Hi.'], ['user', 'And again.']], 'a blank reply adds no assistant message');
  const last = r1.messages.at(-1).content;
  assert.equal(r1.messages.at(-1).role, 'user'); assert.ok(last.endsWith('Do you remember me?'), 'his ask is last'); assert.ok(/LocAI note for this turn/.test(last), 'with the turn\'s own note (its clock line is the live one, not a made-up date)');
  const desc = (r, n) => r.tools.find((t) => t.function.name === n).function.description;
  for (const n of ['wait', 'remember', 'look_up']) { assert.notEqual(desc(r1, n), desc(r0, n), `${n} is reworded in W1`); assert.equal(desc(r2, n), desc(r1, n), `and W2 keeps W1's`); }
  assert.deepEqual(r1.tools.map((t) => t.function.name), r0.tools.map((t) => t.function.name), 'the same tools in the same order');
  // the request the probe sends is the live generate body: messages, tools and the ask's own sampling (512 tokens, the live default)
  const body = seat.liveGenerateBody(r1, 'rid');
  assert.deepEqual([body.requestId, body.maxTokens, body.temperature, body.topP], ['rid', 512, 0, 0.95]); assert.deepEqual(body.messages, r1.messages); assert.deepEqual(body.tools, r1.tools); assert.equal(body.topK, null, 'the live body names "no top-k" with an explicit null (v6.8.8.10 s1 0.3, rule 19)');
  assert.ok(!('qwenSystemLayers' in seat) && !('qwenTurnNote' in seat) && !('toolRuleFor' in seat), 'the probe\'s bundle no longer carries a copy of her wording');
});

/* ───────────────────────── runQwenWordings ───────────────────────── */
test('MEASURED: 90 asks (30 under each wording), the metrics for w0 to w2 and the best wording, loaded for the step and stopped; no /tai/pcc/ route', async () => {
  // W0 says wait for the question 'a1' (an unwanted wait); W1 and W2 are right everywhere: W1 is the best (the smaller change).
  const s = stub({ wrong: (w, t) => (w === 0 && t.id === 'a1' ? { name: 'wait', arguments: '{}' } : null) });
  const r = await runQwenWordings(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED');
  assert.equal(s.log.generate.length, 90); assert.equal(r.metrics.asked, 90);
  const m = r.metrics;
  assert.equal(m.w0Right, 29); assert.equal(m.w1Right, 30); assert.equal(m.w2Right, 30); assert.equal(m.w0UnwantedWait, 1); assert.equal(m.w1UnwantedWait, 0);
  assert.equal(m.w0MissMask, 1); assert.equal(m.w1MissMask, 0); for (const n of [0, 1, 2]) { assert.equal(m[`w${n}Failed`], 0); assert.ok(m[`w${n}MedianMs`] >= 100); }
  assert.equal(m.bestWording, 1);
  for (const [k, v] of Object.entries(m)) assert.equal(typeof v, k === 'withHerReplies' ? 'boolean' : 'number', `${k}: numbers only`); assert.equal(m.withHerReplies, false);
  assert.deepEqual(s.log.generate.slice(0, 30).map(wordingOf), Array(30).fill(0)); assert.deepEqual(s.log.generate.slice(30, 60).map(wordingOf), Array(30).fill(1)); assert.deepEqual(s.log.generate.slice(60).map(wordingOf), Array(30).fill(2));
  assert.ok(s.log.generate.every((g) => g.temperature === 0 && g.maxTokens === 512 && Array.isArray(g.tools) && g.messages[0].role === 'system'), 'the live body: temperature 0 and 512 tokens (v6.8.8.9 s9 0.10: the ask is the live turn\'s, no longer 300)');
  assert.equal(s.log.launch, 1); assert.equal(s.log.stop, 1, 'she was not loaded: stopped at the end'); assert.equal(s.log.urls.at(-1), '/tai/local/stop');
  assert.deepEqual(s.log.urls.filter((u) => u.includes('/tai/pcc/')), [], 'no private-cloud route, ever');
  assert.deepEqual([...new Set(s.log.urls)].sort(), ['/tai/local/generate', '/tai/local/launch', '/tai/local/status', '/tai/local/stop'], 'only her own worker');
});

test('everything alike: the best wording is W0; loaded already: she is left alone', async () => {
  const s = stub({ ready: true }); const r = await runQwenWordings(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.code, 'MEASURED'); assert.equal(r.metrics.bestWording, 0); assert.equal(s.log.launch, 0); assert.equal(s.log.stop, 0);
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
