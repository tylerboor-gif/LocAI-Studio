// v6.8.8.9 session 1, Gate D (D1, D2): the replay-qwen step (probes/replay-qwen.mjs, replay-readers-lib.mjs runQwen): the local seat's
// model with her tools, through the local worker, on the short-list set (twelve of the replay's sentences and the made-up Mac commands) and
// the Mac-history set (ten made-up Mac commands since v6.8.8.9 session 2: eight, and two asked again after a failure), judged by the private
// cloud's judge. A stand-in launcher at http://127.0.0.1:8890 (as locai-qwen-service.mjs answers), the real app bundle, a fixed clock for the
// replay's contexts; $0, no Mac, no model, no network.
// v6.8.8.9 session 10 (Z8, rule 19): each sentence is now asked with the live turn's own request (turn/liveRequest.ts liveLocalRequest and
// liveGenerateBody; qwenLiveRead), not under a named list as the private cloud is. Rewritten: the sentence is read from the request's id
// (the live message carries the turn's note before his words); her tools and the body are the live builder's (v6.9.1 s1, rule 19: the one list); the
// list's date line is gone (the live note carries its own clock, normalised here as the live-request test does).
// Proves: VALID with the score the judge gives (qwenRight, qwenMissMask, qwenMacHistoryRight, ...), the D2 numbers (median first text,
// tokens a second, cached prompt tokens and asks with none, unparsed, dropped, MLX peak and active, memory before and after), every body sent
// is the live builder's body for that sentence (its earlier sentences, or its made-up history as turns with LocAI's commands), she is loaded
// when not ready and stopped at the end because the step started her (and left alone when she was ready), no request ever goes to
// /tai/pcc/, --only-list runs one set, QWEN_NOT_INSTALLED, QWEN_TOOLS_UNSUPPORTED with its reason, and the list entry.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { runQwen, qwenAskMetrics, readerMetrics, macRight, MAC_SENTENCES, MAC_HISTORY_SENTENCES, PCC_TOOLS_SET, QWEN_LISTS, seatCode, qwenLiveRequest, liveExchangesOf, liveSampling, historyOf, contextsFor, MAC_HISTORY_TURNS } from './probes/replay-readers-lib.mjs';
import * as step from './probes/replay-qwen.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const script = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'replay-script.json'), 'utf8')).turns;
const list = JSON.parse(readFileSync(join(root, 'scripts', 'probe', 'probe-list.json'), 'utf8'));
const NOW = Date.UTC(2026, 2, 4, 12, 0, 0);
let seat;
before(async () => { seat = await seatCode(root); });

const quiet = () => ({ write() {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (lines) => new Response(`${lines.map((l) => JSON.stringify(l)).join('\n')}\n`);
const names = (b) => b.tools.map((t) => t.function.name);
const ALL = [...script, ...MAC_SENTENCES, ...MAC_HISTORY_SENTENCES];
/** The sentence a body asks, by its request id (`replay-qwen-<id>-<stamp>`); the live message ends with his words. */
const sentenceOf = (b) => { const id = /^replay-qwen-([a-z0-9]+)-/.exec(String(b.requestId ?? ''))?.[1]; const t = ALL.find((x) => x.id === id); return t && String(b.messages.at(-1).content).endsWith(t.text) ? t : undefined; };
/** The context a sentence is asked with, as runQwen builds it (no replay records here, so no earlier replies). */
const CONTEXTS = contextsFor(script, []);
function contextOf(t) {
  if (MAC_HISTORY_SENTENCES.includes(t)) return { turn: t, before: [], history: historyOf(t) };
  const i = MAC_SENTENCES.indexOf(t);
  return i >= 0 ? { turn: t, before: MAC_SENTENCES.slice(0, i).map((x) => ({ said: x.text, reply: '' })) } : CONTEXTS.find((c) => c.turn.id === t.id);
}
const CLOCK = /Right now it is [^\n]*?by Ty's Mac clock\./;
const same = (x) => JSON.stringify(x, (_k, v) => (typeof v === 'string' ? v.replace(CLOCK, 'CLOCK') : v));
/* v6.9.1 s1 (rule 19): her calls are the one list's tools, each with its action. */
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];
const frame = (name, args = {}) => ({ type: 'tool', id: 'c1', name, arguments: JSON.stringify(args) });
const hands = (action, args = {}) => frame('mac_hands', { action, ...args });
const search = (query) => frame('web', { action: 'search', query });
function commandFrame(m) {
  if (m.kind === 'set_timer') return frame('reminders_timers', { action: 'set_timer', amount: m.seconds, unit: 'seconds' });
  if (m.kind === 'cancel_timer' || m.kind === 'time_left') return frame('reminders_timers', { action: m.kind });
  if (m.kind === 'media') return hands('media', { media_action: m.action, ...(m.what ? { what: m.what } : {}) });
  if (m.kind === 'browser') return hands('browser', { browser_action: m.action, browser: m.browser, target: m.words.join(' ') });
  return hands('open_app', { app: m.name });
}
/** The tool frame(s) she makes for a sentence: the right act for each, but for the sentences named in `wrong`. */
function rightFrames(t) {
  if (t.act === 'look_up') return [search(t.text)];
  if (t.act === 'calendar') return [frame('calendar', { action: 'read' })];
  if (t.act === 'remember') return [frame('memory', { action: 'remember', fact: t.text })];
  if (t.act === 'errand') return [frame('errand', { request: t.text })];
  if (t.act === 'wait') return [frame('wait')];
  if (t.act === 'command') return [commandFrame(t.mac ?? { kind: 'open_app', name: 'notes' })];
  return [];   // an answer: words, no tool
}
const WRONG_SHORT = 'mac2', WRONG_ANSWER = 'b2', WRONG_HISTORY = 'mh2';
function frames(b, calls) {
  const t = sentenceOf(b); if (!t) return [{ type: 'error', code: 'unknown-sentence' }];
  let tools = rightFrames(t);
  if (t.id === WRONG_SHORT) tools = [hands('media', { media_action: 'pause' })];   // a wrong act: said pause for play
  if (t.id === WRONG_ANSWER) tools = [search(t.text)];   // a look-up where none was wanted
  if (t.id === WRONG_HISTORY) tools = [hands('media', { media_action: 'play' })];
  const n = (calls.n = (calls.n ?? 0) + 1);
  return [{ type: 'started' }, ...(tools.length ? tools : [{ type: 'text', text: 'Fine.' }]),
    { type: 'metrics', outputTokensPerSecond: 20 + n % 3, cachedPromptTokens: n % 4 === 0 ? 0 : 100 + n, toolUnparsed: n === 5 ? 1 : 0, toolDropped: n === 7 || n === 9 ? 1 : 0, mlxPeakMemoryGb: 5 + n / 100, mlxActiveMemoryGb: 4.5 },
    { type: 'completed', metrics: { firstVisibleTextMs: 300 + n } }];
}
/** A launcher stand-in that records every request. `ready` starts her loaded; otherwise /launch makes her ready on the next status. */
function stub({ ready = false, configured = { profileKnown: true, pythonExists: true, modelExists: true }, tools = { enabled: true, parser: 'qwen3_coder' }, health = {} } = {}) {
  const log = { urls: [], generate: [], launch: 0, stop: 0 }; let state = ready ? 'ready' : 'stopped', polls = 0;
  const fetchImpl = async (url, init = {}) => {
    const path = String(url).replace('http://127.0.0.1:8890', ''); log.urls.push(path);
    const body = init.body ? JSON.parse(init.body) : null;
    if (path === '/tai/local/status') { if (state === 'loading' && ++polls >= 2) state = 'ready'; return json({ state, pid: state === 'ready' ? 4321 : null, configured, health: state === 'ready' ? { features: { tools } } : {} }); }
    if (path === '/tai/local/launch') { log.launch++; state = 'loading'; return json({ ok: true }); }
    if (path === '/tai/local/stop') { log.stop++; state = 'stopped'; return json({ ok: true }); }
    if (path === '/tai/local/generate') { log.generate.push(body); return ndjson(frames(body, log)); }
    if (path === '/tai/native/invoke') return ndjson([{ t: 'result', result: {} }]);
    if (path === '/tai/insights/health') return json({ availableMemBytes: 9 * 2 ** 30, freeMemBytes: 2 * 2 ** 30, memoryPressure: 'normal', ...health });
    return json({}, 404);
  };
  return { fetchImpl, log };
}
const base = (over = {}) => ({ platform: 'darwin', out: quiet(), replayScript: script, replayRecords: [], seat, root, lessons: null, now: () => NOW, pollMs: 1, ...over });

test('the list: replay-qwen needs no --with-calls (no private-cloud call), is a darwin module and runs runQwen; her two lists', () => {
  const e = list.probes['replay-qwen'];
  assert.equal(e.withCalls, false, 'no private-cloud call: not behind --with-calls'); assert.equal(e.platform, 'darwin'); assert.equal(e.module, 'scripts/probe/probes/replay-qwen.mjs'); assert.equal(e.timeoutSec, 1800);
  assert.match(e.title, /Gate D/); assert.match(e.title, /0 private-cloud calls/);
  assert.equal(step.run, runQwen); assert.ok(Object.values(list.stages).some((s) => s.includes('replay-qwen')), 'still in a stage');
  assert.deepEqual([...QWEN_LISTS], ['short-mac', 'mac-history']);
});

test('VALID: the score, her numbers, the miss mask, her tools; loaded for the step and stopped at the end; no /tai/pcc/ route', async () => {
  const s = stub(); const r = await runQwen(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'VALID');
  assert.equal(s.log.generate.length, 12 + MAC_SENTENCES.length + 10, 'twelve sentences, the Mac sentences (s7 Q1b: ten), ten after a history');
  assert.equal(s.log.launch, 1, 'loaded, since she was not ready'); assert.equal(s.log.stop, 1, 'stopped at the end because the step started her'); assert.equal(s.log.urls.at(-1), '/tai/local/stop');
  assert.ok(s.log.urls.indexOf('/tai/local/launch') < s.log.urls.indexOf('/tai/local/generate'), 'launched before the first ask');
  assert.deepEqual(s.log.urls.filter((u) => u.startsWith('/tai/pcc/')), [], 'no private-cloud route, ever');
  assert.deepEqual([...new Set(s.log.urls)].sort(), ['/tai/insights/health', '/tai/local/generate', '/tai/local/launch', '/tai/local/status', '/tai/local/stop', '/tai/native/invoke'], "only her own worker, the memory reading and Senses' wake-up ping");
  // Z8: every body is the live turn's own for its sentence (the live builder's messages, her live tools and their rule, the sampling at
  // temperature 0), only its id differing; her tools are hers on every ask, with mac_hands among them.
  const sampling = liveSampling(root, null, { temperature: 0, topK: null });
  const asked = s.log.generate.map(sentenceOf); assert.ok(asked.every(Boolean), 'every ask names its sentence and ends with his words');
  assert.deepEqual(asked.map((t) => t.id), [...PCC_TOOLS_SET, ...MAC_SENTENCES.map((t) => t.id), ...MAC_HISTORY_SENTENCES.map((t) => t.id)], 'the short-list set, then the Mac-history set, in order');
  for (const b of s.log.generate) {
    const live = seat.liveGenerateBody(await qwenLiveRequest(seat, contextOf(sentenceOf(b)), sampling), b.requestId);
    assert.equal(same(b), same(live), `${sentenceOf(b).id}: the body is the live builder's`);
    assert.equal(b.temperature, 0); assert.equal(b.maxTokens, 512, 'the live default'); assert.equal(b.messages[0].role, 'system');
    assert.deepEqual(names(b), LIST, 'the same tools on every ask: hers'); assert.ok(names(b).includes('mac_hands'));
  }
  // a Mac-history ask carries the made-up conversation as turns (his words and her line); a short-list ask carries none of it
  const mh1 = s.log.generate.find((b) => sentenceOf(b).id === 'mh1'), mac1 = s.log.generate.find((b) => sentenceOf(b).id === 'mac1');
  assert.ok(JSON.stringify(mh1.messages).includes('Timer set for 30 seconds.') && JSON.stringify(mh1.messages).includes('Set a timer for 30 seconds.'), 'the history is in the request');
  assert.ok(!JSON.stringify(mac1.messages).includes('Timer set for 30 seconds.'));
  const m = r.metrics;
  const NASK = 12 + MAC_SENTENCES.length; assert.equal(m.qwenCases, NASK); assert.equal(m.qwenMacHistoryCases, 10);
  // short-mac: wrong on b2 (a look-up where an answer was wanted) and mac2 (pause for play); the rest are right (some of the twelve may be a tool she cannot name: the judge says)
  assert.equal(typeof m.qwenRight, 'number'); assert.ok(m.qwenRight >= NASK - 4 && m.qwenRight <= NASK - 2, `qwenRight ${m.qwenRight} of ${NASK}`);
  assert.equal(m.qwenMissMask, (1 << PCC_TOOLS_SET.indexOf('b2')) | (1 << (PCC_TOOLS_SET.length + MAC_SENTENCES.findIndex((t) => t.id === 'mac2'))), 'the miss mask (bits by position in the twelve then the six Mac sentences) names b2 and mac2 only');
  assert.equal(m.qwenUnwantedLookUps, 1, 'b2 looked up where none was wanted'); assert.equal(m.qwenUnwantedMac, 0);
  assert.equal(m.qwenMacHistoryRight, 9, 'nine of ten: mh2 asked to play when pause was wanted'); assert.equal(m.qwenMacHistoryFailed, 0); assert.equal(m.qwenFailed, 0);
  assert.equal(m.qwenMacHistoryMissMask, 1 << MAC_HISTORY_SENTENCES.findIndex((t) => t.id === 'mh2'), 'the miss mask names mh2 only');
  // D2: the worker's own numbers over her asks
  assert.equal(m.asked, NASK + 10); assert.equal(m.qwenWasLoaded, false);
  assert.ok(m.qwenMedianFirstTextMs >= 301 && m.qwenMedianFirstTextMs <= 326, `median first text ${m.qwenMedianFirstTextMs}`);
  assert.ok([20, 21, 22].includes(m.qwenMedianTokensPerSecond));
  assert.ok(m.qwenMedianCachedPromptTokens > 100); assert.equal(m.qwenAsksUncached, Math.floor((NASK + 10) / 4), 'every fourth ask had no cached prompt tokens');
  assert.equal(m.qwenToolUnparsed, 1); assert.equal(m.qwenToolDropped, 2);
  assert.equal(m.qwenMlxPeakGb, Math.round((5 + (NASK + 10) / 100) * 100) / 100, 'the highest peak over her asks'); assert.equal(m.qwenMlxActiveGb, 4.5);
  assert.equal(m.beforeAvailableMb, 9216); assert.equal(m.afterAvailableMb, 9216); assert.equal(m.beforeFreeMb, 2048); assert.equal(m.afterPressureNormal, true); assert.equal(m.beforePressureKnown, true);
  for (const v of Object.values(m)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers only');
  assert.ok(Object.keys(m).length < 64, `${Object.keys(m).length} metrics for the receipt's 64`);
});

test('already ready: she is neither launched nor stopped, and the step says she was loaded', async () => {
  const s = stub({ ready: true }); const r = await runQwen(base({ fetchImpl: s.fetchImpl }));
  assert.equal(r.code, 'VALID'); assert.equal(s.log.launch, 0, 'not launched'); assert.equal(s.log.stop, 0, 'not stopped: she was not the step\'s to stop'); assert.equal(r.metrics.qwenWasLoaded, true);
  assert.deepEqual(s.log.urls.filter((u) => u.startsWith('/tai/pcc/')), []);
});

test('a perfect Qwen scores all of the short list and 10; qwenAskMetrics gives -1 for no answered ask', async () => {
  const s = stub({ ready: true }); const orig = s.fetchImpl;
  const right = async (url, init) => { if (String(url).endsWith('/tai/local/generate')) { const b = JSON.parse(init.body), t = sentenceOf(b); return ndjson([...rightFrames(t), { type: 'metrics', outputTokensPerSecond: 30, cachedPromptTokens: 50 }, { type: 'completed', metrics: { firstVisibleTextMs: 200 } }]); } return orig(url, init); };
  const r = await runQwen(base({ fetchImpl: right }));
  assert.equal(r.metrics.qwenRight, 12 + MAC_SENTENCES.length); assert.equal(r.metrics.qwenMissMask, 0); assert.equal(r.metrics.qwenUnwantedLookUps, 0);
  assert.equal(r.metrics.qwenMacHistoryRight, 10); assert.equal(r.metrics.qwenMacHistoryMissMask, 0); assert.equal(r.metrics.qwenAsksUncached, 0);
  const none = qwenAskMetrics([{ ok: false }]); assert.deepEqual([none.qwenMedianFirstTextMs, none.qwenMedianTokensPerSecond, none.qwenMlxPeakGb, none.qwenMlxActiveGb], [-1, -1, -1, -1]);
  assert.equal(none.qwenAsksUncached, 0);
  void readerMetrics; void macRight;
});

test('QWEN_NOT_INSTALLED when her model folder (or Python, or profile) is missing; nothing is launched or asked', async () => {
  for (const configured of [{ modelExists: false }, { pythonExists: false }, { profileKnown: false }]) {
    const s = stub({ configured: { profileKnown: true, pythonExists: true, modelExists: true, ...configured } }); const r = await runQwen(base({ fetchImpl: s.fetchImpl }));
    assert.deepEqual([r.status, r.code], ['not-run', 'QWEN_NOT_INSTALLED'], JSON.stringify(configured)); assert.equal(s.log.launch, 0); assert.equal(s.log.generate.length, 0); assert.equal(s.log.stop, 0);
  }
});

test('QWEN_TOOLS_UNSUPPORTED with the parser\'s reason; she was started for it, so she is stopped; nothing is asked', async () => {
  const s = stub({ tools: { enabled: false, reason: 'No tool parser for this model in mlx-vlm 0.7.8.' } }); const r = await runQwen(base({ fetchImpl: s.fetchImpl }));
  assert.deepEqual([r.status, r.code], ['not-run', 'QWEN_TOOLS_UNSUPPORTED']); assert.equal(r.detail.reason, 'No tool parser for this model in mlx-vlm 0.7.8.');
  assert.equal(s.log.generate.length, 0); assert.equal(s.log.stop, 1, 'started by the step, so stopped');
  const ready = stub({ ready: true, tools: { enabled: false } }); const q = await runQwen(base({ fetchImpl: ready.fetchImpl }));
  assert.equal(q.code, 'QWEN_TOOLS_UNSUPPORTED'); assert.equal(typeof q.detail.reason, 'string'); assert.ok(q.detail.reason.length > 0, 'a reason even when the worker gave none'); assert.equal(ready.log.stop, 0, 'she was ready: not stopped');
});

test('not running and not a Mac are not run with no ask; three failures before any answer stop it, and she is still stopped', async () => {
  const dead = await runQwen(base({ fetchImpl: async () => { throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }); } })); assert.equal(dead.code, 'LOCAI_NOT_RUNNING');
  const l = await runQwen(base({ platform: 'linux', fetchImpl: stub().fetchImpl })); assert.deepEqual([l.status, l.code], ['not-run', 'PLATFORM']);
  const s = stub(); const orig = s.fetchImpl;
  const bad = async (url, init) => (String(url).endsWith('/tai/local/generate') ? (s.log.generate.push(1), ndjson([{ type: 'error', code: 'worker-failed' }])) : orig(url, init));
  const r = await runQwen(base({ fetchImpl: bad }));
  assert.equal(r.status, 'not-run'); assert.match(r.code, /^QWEN_/); assert.equal(s.log.generate.length, 3, 'three asks, not 26'); assert.equal(s.log.stop, 1, 'stopped even when it stopped early');
});

test('Z8: a made-up history of stored turns becomes the live turn\'s exchanges (his words, her line, what LocAI did); --only-list runs one set', async () => {
  const x = liveExchangesOf(MAC_HISTORY_TURNS);
  assert.deepEqual(x.map((e) => [e.said, e.reply, e.route?.macCommand?.kind]), [['Set a timer for 30 seconds.', 'Timer set for 30 seconds.', 'set_timer'], ['How long is left on my timer?', '20 seconds left on the timer.', 'time_left']]);
  assert.deepEqual(liveExchangesOf([{ id: 'u', role: 'user', text: 'Hello.' }]), [{ said: 'Hello.' }], 'a turn with no reply yet carries his words only');
  assert.deepEqual(liveExchangesOf(historyOf(MAC_HISTORY_SENTENCES.find((t) => t.id === 'mh9'))).map((e) => e.route.macCommand.outcome), ['not-done'], 'the failed command stays not done');
  const s = stub({ ready: true }); const r = await runQwen(base({ fetchImpl: s.fetchImpl, onlyList: 'mac-history' }));
  assert.equal(r.code, 'VALID'); assert.equal(s.log.generate.length, MAC_HISTORY_SENTENCES.length, 'only the Mac-history set');
  assert.equal(r.metrics.qwenMacHistoryRight, 9); assert.equal(r.metrics.qwenRight, undefined, 'the short-list set was not asked');
});
