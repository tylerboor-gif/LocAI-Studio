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
import { run as routingFlagged, score, QUESTION } from './probes/pickup-routing-flagged.mjs';
import { run as pccQuota, quotaResult } from './probes/pickup-pcc-quota.mjs';
import { run as pccEscalation, escalationResult, PROMPT } from './probes/pickup-pcc-escalation.mjs';
import { run as bargein, timing } from './probes/pickup-bargein.mjs';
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
  const fetchImpl = (u, init) => fetch(String(u).replace(LAUNCHER, `http://127.0.0.1:${port}`), init);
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
  const good = { flagged: route('qwen', { preScreen: 'question-word' }), followUp: { ...route('qwen', { contextManifest: { slices: { history: { tokens: 180 } }, supplied: [{ id: 'probe-u1', kind: 'turn', tokens: 20 }, { id: 'probe-a1', kind: 'turn', tokens: 160 }] } }), carriesQuestion: true },
    light2: route('apple', { contextManifest: { retained: { turns: 2, tokens: 31, basis: 'session-turns-counted' } } }),
    nonAnswer: { ...route('qwen', { nonAnswer: { by: 'apple', kind: 'wording' } }), appleAsked: true, shownNonAnswer: false } };
  const ok = score(good);
  assert.equal(ok.status, 'pass'); assert.equal(ok.code, 'ROUTED');
  assert.deepEqual([ok.metrics.followUpHistoryTokens, ok.metrics.followUpHistoryTurns, ok.metrics.retainedTurns, ok.metrics.retainedTokens], [180, 2, 2, 31]);
  assert.equal(ok.metrics.nonAnswerScripted, true, 'the scripted non-answer is said on the receipt');
  assert.equal(score({ ...good, flagged: route('apple') }).code, 'FLAGGED_NOT_QWEN');
  assert.equal(score({ ...good, nonAnswer: { ...good.nonAnswer, shownNonAnswer: true } }).code, 'NON_ANSWER_NOT_CAUGHT', 'shown or spoken first is not caught');
  assert.equal(score({ ...good, nonAnswer: { ...good.nonAnswer, appleAsked: false } }).code, 'NON_ANSWER_NOT_EXERCISED', 'never a pass for what did not run');
  assert.equal(score({ ...good, followUp: { ...good.followUp, carriesQuestion: false } }).code, 'FOLLOW_UP_WITHOUT_HISTORY');
});

test('pickup-routing-flagged: the app\'s routing code bundles; LocAI down is NOT RUN', async () => {
  const app = await bundleApp(KIT_ROOT, "export { createHybridBrain } from './src/utils/tai/brains/hybridBrain';\nexport { createTypedRouter } from './src/utils/tai/router/router';", 'routing-check');
  assert.equal(typeof app.createHybridBrain, 'function'); assert.equal(typeof app.createTypedRouter, 'function');
  assert.deepEqual(await routingFlagged(down), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' });
  assert.deepEqual(await routingFlagged({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' });
});

test('pickup-routing-flagged: the whole harness runs the production brains against the twin launcher (Qwen scripted)', async () => {
  const L = await twinLauncher();
  const real = await bundleApp(KIT_ROOT, [
    "export { createAppleBrain } from './src/utils/tai/brains/appleBrain';", "export { createHybridBrain } from './src/utils/tai/brains/hybridBrain';",
    "export { createTypedRouter } from './src/utils/tai/router/router';", "export { nativeInvoke, setNativeTransportForTests as setNativeTransport } from './src/utils/tai/nativeClient';"].join('\n'), 'routing-twin');
  const qwenSaw = [];
  const app = { ...real, createQwenResponder: () => ({ source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' },
    async respond(text, c) { qwenSaw.push({ text, turns: (c.history ?? []).length }); c.onRoute?.({ contextManifest: { slices: { history: { tokens: 12 * (c.history ?? []).length } }, supplied: (c.history ?? []).map(t => ({ id: t.id, kind: 'turn', tokens: 12 })) } }); const a = `An answer about: ${text}`; c.onText?.(a); return a; } }) };
  const r = await routingFlagged({ platform: 'linux', twin: true, root: KIT_ROOT, fetchImpl: L.fetchImpl, app, event: () => {} });
  // The twin's Apple model is not Apple's classifier: whatever it decided, the harness ran every step and reported numbers.
  assert.ok(['pass', 'fail'].includes(r.status), JSON.stringify(r)); assert.ok(!/_THREW$/.test(r.code), JSON.stringify(r));
  for (const k of ['flaggedReachedQwen', 'nonAnswerCaughtBeforeSpeech', 'followUpHistoryTokens', 'retainedTurns']) assert.ok(k in r.metrics, k);
  assert.equal(r.metrics.nonAnswerScripted, true);
  if (r.metrics.appleAnsweredNonAnswerTurn) assert.equal(r.metrics.nonAnswerCaughtBeforeSpeech, true, "Apple's non-answer is caught before a word is shown");
  assert.ok(qwenSaw.some(q => q.text === QUESTION) || r.code === 'FLAGGED_NOT_QWEN');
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
  assert.deepEqual(timing(ev, 'r'), { stopped: true, onsetReported: true, voiceToSilenceMs: 420, detectMs: 300, stopLatencyMs: 120, betweenSentences: false });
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
