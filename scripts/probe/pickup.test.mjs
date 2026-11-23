// v6.8.7.3 pickup-a probes (routing cost and routing through the app's own code, the private cloud quota and one
// escalation, barge-in timing), against the LocAI launcher on loopback with its fixture twins (LocAI Voice and LocAI
// Senses: fixture-broker.mjs, fixture-senses.mjs) and their pure parts. No Mac, no model, no network.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { KIT_ROOT } from './kit.mjs';
import { LAUNCHER } from './probes/launcher-client.mjs';
import { median, quotaStateCode, resetInHours, availabilityCode, bundleApp, routerSpec } from './probes/pickup-lib.mjs';
import { run as routingCost, summarize } from './probes/pickup-routing-cost.mjs';
import { run as routingFlagged, score, QUESTION, FOLLOW_UP, NON_ANSWER_QUESTION, SCRIPTED_NON_ANSWER } from './probes/pickup-routing-flagged.mjs';
import { run as pccQuota, quotaResult } from './probes/pickup-pcc-quota.mjs';
import { run as pccEscalation, escalationResult, PROMPT } from './probes/pickup-pcc-escalation.mjs';
import { run as bargein, timing, decisionFacts, notStoppedCode, PARAGRAPH } from './probes/pickup-bargein.mjs';
import { looksLikeEcho, recognitionLed, addressedToTai } from '../tai-native/interruption-words.mjs';
import { createLocalServices } from '../locai-local-services.mjs';

/* One loopback launcher with the fixture twins, reached through the probes' own fetch (LAUNCHER rewritten to its port). */
let fixture = null;
async function twinLauncher() {
  if (fixture) return fixture;
  const env = { LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker' };
  const services = createLocalServices({ selfRoot: KIT_ROOT, envValue: k => env[k] });
  const server = createServer(async (req, res) => {
    const json = (code, body) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  // The network fetch is captured here: pickup-routing-flagged points globalThis.fetch at the launcher while it runs,
  // and a twin that looked fetch up late called itself and never reached LocAI Senses (Apple was never exercised).
  const netFetch = globalThis.fetch;
  const fetchImpl = (u, init) => netFetch(String(u).replace(LAUNCHER, `http://127.0.0.1:${port}`), init);
  fixture = { fetchImpl, simulate: (text) => fetchImpl(`${LAUNCHER}/tai/speech/command`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, body: JSON.stringify({ cmd: 'simulate', text }) }),
    close: async () => { await services.tai?.native.shutdown(); services.shutdown(); await new Promise(r => server.close(() => r())); } };
  return fixture;
}
after(async () => { await fixture?.close(); });
const down = { platform: 'darwin', fetchImpl: async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); } };

test('pickup pure parts: medians, quota codes, reset hours', () => {
  assert.equal(median([5, 1, 3]), 3); assert.equal(median([4, 1, 3, 2]), 3); assert.ok(Number.isNaN(median([])));
  assert.deepEqual(['below-limit', 'approaching-limit', 'limit-reached', 'something-new'].map(quotaStateCode), [0, 1, 2, -1]);
  assert.equal(resetInHours(10 * 3600_000 + 1000, 1000), 10); assert.equal(resetInHours(NaN), -1); assert.equal(resetInHours(0, 5000), 0, 'a past reset reads 0, never negative');
  assert.deepEqual(['available', 'unavailable', undefined].map(availabilityCode), [1, 0, -1]);
});

test('pickup-routing-cost: medians, the cost of the parallel decision and the 150 ms rule', () => {
  assert.deepEqual(summarize({ alone: [300, 320, 310, 305, 900], parallel: [420, 480, 470, 460, 1000], decide: [200, 210, 220, 190, 205] }),
    { aloneTtftMs: 310, parallelTtftMs: 470, parallelCostMs: 160, decideMs: 205, over150ms: true, samples: 5 });
  assert.equal(summarize({ alone: [300, 300, 300], parallel: [400, 400, 450], decide: [1, 1, 1] }).over150ms, false, '100 ms is within the rule');
});

test('pickup-routing-cost: through the launcher and the LocAI Senses twin, with the router schema from intents.ts', async () => {
  const L = await twinLauncher();
  const spec = await routerSpec(KIT_ROOT);
  assert.equal(spec.schema.name, 'TaiTurnRoute'); assert.match(spec.instructions, /classify/);
  const r = await routingCost({ platform: 'linux', twin: true, root: KIT_ROOT, fetchImpl: L.fetchImpl, routerSpec: spec, samples: 2, event: () => {} });
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.match(r.code, /^PARALLEL_(OVER|WITHIN)_150MS$/);
  for (const k of ['aloneTtftMs', 'parallelTtftMs', 'parallelCostMs', 'decideMs']) assert.ok(Number.isFinite(r.metrics[k]), k);
  assert.equal(r.metrics.samples, 2); assert.equal(typeof r.metrics.over150ms, 'boolean');
  assert.deepEqual(await routingCost(down), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await routingCost({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

test('pickup-routing-flagged: the verdict names the first behaviour that failed', () => {
  const route = (answeredBy, extra = {}) => ({ receipt: { answeredBy, ...extra } });
  // A Qwen turn reports its request on the generation receipt (onReceipt); Apple reports its manifest on the route.
  const generation = { history: { messages: 2 }, workerHistory: { turnIds: ['probe-u1', 'probe-a1'] }, contextManifest: { slices: { history: { tokens: 180 } }, supplied: [{ id: 'probe-u1', kind: 'turn', tokens: 20 }, { id: 'probe-a1', kind: 'turn', tokens: 160 }] } };
  const good = { flagged: route('qwen', { preScreen: 'question-word' }), followUp: { ...route('qwen'), generation, carriesQuestion: true },
    light2: route('apple', { contextManifest: { retained: { turns: 2, tokens: 31, basis: 'session-turns-counted' } } }),
    nonAnswer: { ...route('apple-then-qwen', { nonAnswer: { by: 'apple', kind: 'wording' } }), appleAsked: true, shownNonAnswer: false } };
  const ok = score(good);
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'ROUTED');
  assert.deepEqual([ok.metrics.followUpHistoryTokens, ok.metrics.followUpHistoryTurns, ok.metrics.followUpSentMessages, ok.metrics.followUpWorkerKeptTurns, ok.metrics.retainedTurns, ok.metrics.retainedTokens], [180, 2, 2, 2, 2, 31]);
  assert.equal(ok.metrics.nonAnswerScripted, true, 'the scripted non-answer is said on the receipt');
  assert.equal(score({ ...good, flagged: route('apple') }).code, 'FLAGGED_NOT_QWEN');
  const shown = score({ ...good, nonAnswer: { ...good.nonAnswer, shownNonAnswer: true } });
  assert.equal(shown.code, 'NON_ANSWER_NOT_CAUGHT', 'shown or spoken first is not caught');
  assert.deepEqual([shown.metrics.nonAnswerMarkedApple, shown.metrics.nonAnswerShown, shown.metrics.nonAnswerQwenAnswered], [true, true, true], 'the receipt says which part of the catch failed');
  assert.equal(score({ ...good, nonAnswer: { ...good.nonAnswer, receipt: { answeredBy: 'apple' } } }).code, 'NON_ANSWER_NOT_CAUGHT', 'Apple kept the turn');
  assert.equal(score({ ...good, nonAnswer: { ...good.nonAnswer, appleAsked: false } }).code, 'NON_ANSWER_NOT_EXERCISED', 'never a pass for what did not run');
  assert.equal(score({ ...good, followUp: { ...good.followUp, carriesQuestion: false } }).code, 'FOLLOW_UP_WITHOUT_HISTORY');
  // The Checkpoint B receipt: Qwen answered and nothing said what its request carried. Not the same as "no history".
  const blind = score({ ...good, followUp: { ...route('qwen', { contextManifest: generation.contextManifest }), carriesQuestion: false } });
  assert.equal(blind.code, 'FOLLOW_UP_HISTORY_NOT_REPORTED', 'a manifest on the route is not where Qwen reports');
  assert.deepEqual([blind.metrics.followUpHistoryReported, blind.metrics.followUpHistoryTokens, blind.metrics.followUpSentMessages], [false, -1, -1]);
});

test('pickup-routing-flagged: the app\'s routing code bundles; LocAI down is NOT RUN', async () => {
  const app = await bundleApp(KIT_ROOT, "export { createHybridBrain } from './src/utils/tai/brains/hybridBrain';\nexport { createTypedRouter } from './src/utils/tai/router/router';", 'routing-check');
  assert.equal(typeof app.createHybridBrain, 'function'); assert.equal(typeof app.createTypedRouter, 'function');
  assert.deepEqual(await routingFlagged(down), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await routingFlagged({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

/* A scripted Qwen worker behind the launcher's /tai/local routes, so the app's real Qwen responder builds the request
   and its generation receipt (what the follow-up carried). Everything else goes to the twin launcher. */
function scriptedQwenWorker(inner) {
  const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'a'.repeat(64), fixture: false, contextTokens: 16384 };
  const requests = [];
  const fetchImpl = async (url, init) => {
    const at = String(url).indexOf('/tai/local/');
    if (at < 0) return inner(url, init);
    const path = String(url).slice(at + '/tai/local/'.length);
    if (path === 'status') return Response.json({ state: 'ready', health: { identity }, configured: { pythonExists: true, modelExists: true } });
    if (path !== 'generate') return Response.json({ ok: true }, { status: 202 });
    const body = JSON.parse(String(init.body)); requests.push(body);
    const id = body.requestId, kept = body.messages.slice(1, -1).map((_, i) => i + 1);
    return new Response([{ type: 'started', requestId: id, identity }, { type: 'context', requestId: id, promptTokens: 40, droppedMessages: 0, retainedIndexes: kept },
      { type: 'text', requestId: id, text: 'A scripted answer.' }, { type: 'completed', requestId: id, metrics: {} }].map(l => JSON.stringify(l)).join('\n') + '\n', { status: 200 });
  };
  return { fetchImpl, requests, identity };
}

test('pickup-routing-flagged: the whole harness runs the production brains against the twin launcher (Qwen worker scripted)', async () => {
  const L = await twinLauncher();
  const real = await bundleApp(KIT_ROOT, [
    "export { createAppleBrain } from './src/utils/tai/brains/appleBrain';", "export { createHybridBrain } from './src/utils/tai/brains/hybridBrain';",
    "export { createTypedRouter, appleDecide } from './src/utils/tai/router/router';", "export { createQwenResponder } from './src/utils/tai/qwenResponder';",
    "export { QWEN_LOCAL_MODEL } from './src/utils/tai/qwenResponder';",
    "export { nativeInvoke, setNativeTransportForTests as setNativeTransport } from './src/utils/tai/nativeClient';"].join('\n'), 'routing-twin');
  const W = scriptedQwenWorker(L.fetchImpl); W.identity.id = real.QWEN_LOCAL_MODEL;
  const r = await routingFlagged({ platform: 'linux', twin: true, root: KIT_ROOT, fetchImpl: W.fetchImpl, app: real, event: () => {} });
  // The twin's Apple model is not Apple's classifier and its session reports no retained turns, so the last step may
  // fail here; every step before it runs the production code and is checked.
  assert.ok(['ROUTED', 'RETAINED_NOT_REPORTED'].includes(r.code), JSON.stringify(r));
  assert.equal(r.metrics.nonAnswerScripted, true);
  assert.deepEqual([r.metrics.flaggedReachedQwen, r.metrics.flaggedDecided, r.metrics.followUpToQwen, r.metrics.lightToApple], [true, true, true, true], JSON.stringify(r));
  assert.ok(W.requests.some(q => String(q.messages.at(-1).content).includes(QUESTION)));   // v6.8.7.4 Gate 2: per-turn text now travels in the final user message with the question
  // Checkpoint B (FOLLOW_UP_WITHOUT_HISTORY): the real Qwen responder sent the first question with the follow-up, and
  // the probe reads that from Qwen's generation receipt.
  const followUp = W.requests.find(q => String(q.messages.at(-1).content).includes(FOLLOW_UP));
  assert.ok(followUp.messages.some(m => m.role === 'user' && m.content === QUESTION), 'the follow-up request carries the question');
  assert.deepEqual([r.metrics.followUpHistoryReported, r.metrics.followUpCarriesQuestion, r.metrics.followUpHistoryTurns, r.metrics.followUpSentMessages, r.metrics.followUpWorkerKeptTurns], [true, true, 2, 2, 2], JSON.stringify(r));
  assert.ok(r.metrics.followUpHistoryTokens > 0);
  // Checkpoint B (nonAnswerCaughtBeforeSpeech false): Apple's scripted non-answer is caught before a word is shown and
  // Qwen answers; that turn is routed 'apple-then-qwen', and Qwen was sent the question, never the non-answer.
  assert.deepEqual([r.metrics.appleAnsweredNonAnswerTurn, r.metrics.nonAnswerMarkedApple, r.metrics.nonAnswerShown, r.metrics.nonAnswerQwenAnswered, r.metrics.nonAnswerCaughtBeforeSpeech], [true, true, false, true, true], JSON.stringify(r));
  const handedUp = W.requests.find(q => String(q.messages.at(-1).content).includes(NON_ANSWER_QUESTION));
  assert.ok(handedUp, 'Qwen was asked the question Apple did not answer');
  assert.ok(!JSON.stringify(handedUp.messages).includes(SCRIPTED_NON_ANSWER), "Apple's non-answer is not in Qwen's request");
});

test('pickup-pcc-quota: Apple\'s three states and the reset date as numbers; each failure names its code', async () => {
  const now = 1_000_000;
  const ok = quotaResult({ ok: true, result: { basis: 'apple-reported', availability: 'available', state: 'approaching-limit', limitReached: false, resetAtMs: now + 5 * 3600_000 }, totalMs: 12 }, { now });
  assert.deepEqual(ok, { status: 'pass', code: 'QUOTA_READS_LOW', metrics: { quotaReads: true, state: 1, resetInHours: 5, availability: 1, limitReached: false, readMs: 12 } });
  assert.equal(quotaResult({ ok: true, result: { basis: 'apple-reported', state: 'limit-reached', limitReached: true, resetAtMs: null } }).metrics.resetInHours, -1);
  const os = quotaResult({ ok: false, code: 'unsupported-os', message: "Apple's private cloud quota can be read on macOS 27 and later." });
  assert.equal(os.code, 'QUOTA_UNSUPPORTED_OS'); assert.equal(os.metrics.quotaReads, false); assert.match(os.detail.error, /macOS 27/);
  assert.equal(quotaResult({ ok: false, code: 'unknown-module' }).code, 'QUOTA_MODULE_MISSING');
  assert.equal(quotaResult({ ok: false, code: 'apple-model-error', message: 'boom' }).code, 'QUOTA_READ_FAILED');
  assert.deepEqual(quotaResult({ ok: true, result: { basis: 'apple-reported', state: 'below-limit', fixture: true } }), { status: 'not-run', code: 'FIXTURE_SENSES' }, 'a twin is never evidence');
  const L = await twinLauncher();
  const twin = await pccQuota({ platform: 'linux', twin: true, fetchImpl: L.fetchImpl });
  assert.equal(twin.status, 'pass', JSON.stringify(twin)); assert.equal(twin.metrics.state, 0); assert.ok(twin.metrics.resetInHours > 5 && twin.metrics.resetInHours <= 6);
  assert.deepEqual(await pccQuota(down), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

test('pickup-pcc-escalation: asks first; one fixed prompt through the TAI Cloud shortcut; time, size and outcome only', async () => {
  const L = await twinLauncher();
  assert.deepEqual(await pccEscalation({ platform: 'darwin', fetchImpl: L.fetchImpl, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  const asked = [];
  assert.deepEqual(await pccEscalation({ platform: 'darwin', fetchImpl: L.fetchImpl, ask: async q => { asked.push(q); return 's'; } }), { status: 'not-run', code: 'OWNER_SKIPPED' });
  assert.match(asked[0], /quota/); assert.ok(asked[0].includes(PROMPT));
  const r = await pccEscalation({ platform: 'linux', twin: true, fetchImpl: L.fetchImpl, ask: async () => 'y', event: () => {} });
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.ok(r.metrics.ms >= 0 && r.metrics.outputBytes > 0); assert.equal(r.metrics.answered, true);
  assert.ok(!JSON.stringify(r).includes('ready.') || r.metrics.saidReady !== undefined, 'the answer itself is never on the receipt');
  const quota = escalationResult({ ok: true, result: { outcome: 'nonzero-exit', exitCode: 1, ms: 900, outputBytes: 0, stderr: 'Error: You have reached your usage limit.\nmore' } });
  assert.equal(quota.code, 'QUOTA_ERROR'); assert.equal(quota.detail.stderr, 'Error: You have reached your usage limit.');
  assert.equal(escalationResult({ ok: true, result: { outcome: 'timed-out', ms: 90000 } }).code, 'SHORTCUT_TIMED_OUT');
  assert.equal(escalationResult({ ok: false, code: 'busy' }).code, 'SHORTCUT_BUSY');
  assert.equal(escalationResult({ ok: true, result: { outcome: 'ok', text: 'ready', fixture: true } }).code, 'FIXTURE_SENSES');
});

test('pickup-bargein: voice → silence from LocAI Voice\'s own events; one owner round per setting (LocAI Voice twin)', async () => {
  const ev = [{ type: 'bargeIn', replyId: 'r', at: 1300, detectedAt: 1300, voiceOnsetAt: 1000, cause: 'speech', betweenSentences: false }, { type: 'ttsEnded', utteranceId: 'r-s2', completed: false, at: 1420, stopLatencyMs: 120 }];
  assert.deepEqual(timing(ev, 'r'), { stopped: true, confirmed: true, onsetReported: true, voiceToSilenceMs: 420, detectMs: 300, stopLatencyMs: 120, betweenSentences: false });
  assert.equal(timing([{ type: 'ttsEnded', utteranceId: 'r-s6', completed: true, at: 9 }], 'r').stopped, false);
  assert.equal(timing([{ ...ev[0], voiceOnsetAt: undefined }, ev[1]], 'r').onsetReported, false);
  const L = await twinLauncher();
  assert.deepEqual(await bargein({ platform: 'darwin', fetchImpl: L.fetchImpl, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  // Ty, scripted: yes, then for each setting Enter, and "TAI wait" a moment after TAI starts reading.
  const ask = async (q) => { if (/Press Enter/.test(q)) setTimeout(() => { void L.simulate('TAI wait'); }, 250); return /Start\?/.test(q) ? 'y' : ''; };
  const r = await bargein({ platform: 'linux', twin: true, fetchImpl: L.fetchImpl, ask, settleMs: 100, event: () => {} });
  assert.equal(r.status, 'pass', JSON.stringify(r)); assert.equal(r.code, 'MEASURED');
  for (const p of ['conversational', 'immediate']) {
    assert.equal(r.metrics[`${p}_stopped`], true, p); assert.equal(r.metrics[`${p}_onsetReported`], true, p);
    assert.ok(r.metrics[`${p}_voiceToSilenceMs`] >= 200 && r.metrics[`${p}_voiceToSilenceMs`] < 2000, `${p}: ${r.metrics[`${p}_voiceToSilenceMs`]}`);
  }
  const skipped = await bargein({ platform: 'linux', twin: true, fetchImpl: L.fetchImpl, ask: async q => (/Start\?/.test(q) ? 'y' : 's'), settleMs: 100 });
  assert.equal(skipped.status, 'not-run'); assert.equal(skipped.code, 'OWNER_SKIPPED_A_ROUND');
  assert.deepEqual(await bargein(down), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
});

test('pickup-bargein: a round that did not stop is named by what LocAI Voice decided (Checkpoint B)', async () => {
  // Events as BargeIn.swift emits them (interruptionDecision, yield, yieldEnded, echoSuppressed): scalars and codes only.
  const dec = (decision, x = {}) => ({ type: 'interruptionDecision', replyId: 'r', decision, accepted: false, policy: 'conversational', wordCount: 2, echo: false, energyAgeMs: 40, basis: 'energy', ...x });
  const none = { stopped: false, confirmed: false };
  // Two words that do not name TAI, loud enough: conversational pauses at the sentence end, then resumes.
  const paused = [dec('too-few-words', { wordCount: 1 }), dec('yield-unattributed'), { type: 'yield', replyId: 'r' }, { type: 'echoSuppressed', reason: 'playback-turn-without-confirmed-interruption' }, { type: 'yieldEnded', replyId: 'r', outcome: 'resumed' }, dec('echo', { replyId: 'another-reply' })];
  const f = decisionFacts(paused, 'r', 'conversational');
  assert.deepEqual(f, { decisions: 2, decidedEcho: 0, decidedTooFewWords: 1, decidedEnergyNotQualified: 0, decidedEnergyExpired: 0, decidedYield: 1, decidedInterrupt: 0, decidedOther: 0,
    recognitionLed: 0, energyQualified: true, maxWords: 2, policyApplied: true, yields: 1, yieldResumed: 1, yieldExpired: 0, turnsDropped: 1, echoTurns: 0 });
  assert.equal(notStoppedCode(none, f), 'YIELDED');
  assert.equal(notStoppedCode(none, decisionFacts([...paused.slice(0, 3), { type: 'yieldEnded', replyId: 'r', outcome: 'expired' }], 'r', 'conversational')), 'YIELD_EXPIRED');
  // His exact words were TAI's own a moment before: refused as echo under either setting.
  const echo = decisionFacts([dec('echo', { echo: true }), { type: 'echoSuppressed' }], 'r', 'conversational');
  assert.equal(notStoppedCode(none, echo), 'ECHO'); assert.deepEqual([echo.decidedEcho, echo.echoTurns], [1, 1]);
  // Too quiet for the energy gate and the words did not carry it.
  const quiet = decisionFacts([dec('energy-not-qualified', { energyAgeMs: -1 }), dec('too-few-words', { energyAgeMs: -1, wordCount: 1 })], 'r', 'conversational');
  assert.equal(notStoppedCode(none, quiet), 'ENERGY_NOT_QUALIFIED'); assert.equal(quiet.energyQualified, false);
  assert.equal(notStoppedCode(none, decisionFacts([dec('too-few-words', { wordCount: 1 })], 'r', 'conversational')), 'TOO_FEW_WORDS');
  // Nothing was decided at all (no words reached LocAI Voice while TAI spoke), the setting was another one, or the
  // interruption was confirmed and no sentence was cut.
  assert.equal(notStoppedCode(none, decisionFacts([], 'r', 'conversational')), 'NO_DECISION');
  assert.equal(notStoppedCode(none, decisionFacts([dec('interrupt-speech', { policy: 'immediate', accepted: true })], 'r', 'conversational')), 'OTHER_POLICY');
  assert.equal(notStoppedCode({ stopped: false, confirmed: true }, f), 'CONFIRMED_NO_SILENCE');
  assert.equal(timing([{ type: 'bargeIn', replyId: 'r', at: 5, detectedAt: 5, cause: 'speech' }], 'r').confirmed, true);
  // A stop the words carried when the energy gate had refused says so.
  assert.equal(decisionFacts([dec('interrupt-speech', { accepted: true, basis: 'recognition-command', energyAgeMs: -1 })], 'r', 'conversational').recognitionLed, 1);

  // The paragraph TAI reads never says the words Ty is asked to say: LocAI Voice's echo rule would take his exact
  // words for TAI's own from that sentence on, under either setting (the earlier paragraph did, from its second sentence).
  for (let i = 1; i <= PARAGRAPH.length; i++) {
    const said = PARAGRAPH.slice(0, i).join(' ');
    // Ty's 11-22 ruling (v6.8.8 decision 6): the probe asks him to say "TIA, wait"; her older name stays a command too.
    for (const words of ['TIA, wait', 'TAI, wait']) {
      assert.equal(looksLikeEcho(words, said), false, `${words}: sentence ${i}`);
      assert.equal(recognitionLed(words, said), 'command', `${words}: sentence ${i}`);
    }
  }
  assert.equal(looksLikeEcho('TAI, wait', 'Whenever you are ready, say TAI, wait, in your normal speaking voice.'), true);
  assert.equal(looksLikeEcho('TIA, wait', 'Whenever you are ready, say TIA, wait, in your normal speaking voice.'), true);

  // The whole probe against the LocAI Voice twin: Ty's words written as something that does not name TAI.
  assert.equal(addressedToTai('Ty wait'), false);
  const L = await twinLauncher();
  const ask = async (q) => { if (/Press Enter/.test(q)) setTimeout(() => { void L.simulate('Ty wait'); }, 250); return /Start\?/.test(q) ? 'y' : ''; };
  const r = await bargein({ platform: 'linux', twin: true, fetchImpl: L.fetchImpl, ask, settleMs: 100, event: () => {} });
  assert.equal(r.status, 'fail', JSON.stringify(r)); assert.equal(r.code, 'CONVERSATIONAL_NOT_STOPPED_YIELDED');
  assert.deepEqual([r.metrics.conversational_stopped, r.metrics.conversational_yields, r.metrics.conversational_yieldResumed, r.metrics.conversational_turnsDropped], [false, 1, 1, 1], JSON.stringify(r));
  assert.equal(r.metrics.immediate_stopped, true, 'the same words stop him under immediate');
  for (const v of Object.values(r.metrics)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers and flags only');
});
