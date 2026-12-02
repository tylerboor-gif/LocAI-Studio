// v6.8.5 M4/M5 — telemetry (store, batching, one record per turn in every mode, export/clear, fingerprint),
// typed routing (fast lane, fresh information, keyword fallback, invalid schema, guardrail, pins), decision records,
// logged adaptation that reaches Decision Lab, launcher-only traffic, and the benchmark runner. Fixture broker; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import TestRenderer, { act } from 'react-test-renderer';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createTelemetryStore } from '../../scripts/tai-store/telemetry.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setTelemetryTransportForTests, queueTurnRecord, flushTelemetry, pendingTelemetry, routingRules, flushDecisions } from '../../src/utils/tai/telemetry/client';
import { createTurnRecorder, isReask, unheardReasonFor } from '../../src/utils/tai/telemetry/turnRecorder';
import { beginTurnTimings, markTurn, noteTurnWait, noteUnheardCause, peekTurnTimings, resetTurnTimingsForTests, setTurnTimingClockForTests, timedWait } from '../../src/utils/tai/telemetry/turnTimings';
import { createTaiTelemetry } from '../../src/utils/tai/telemetry/session';
import { getAppleActivity, appleActivity } from '../../src/utils/tai/telemetry/appleActivity';
import { resetFingerprintCacheForTests } from '../../src/utils/tai/telemetry/fingerprint';
import { createTypedRouter, effectiveFastSet, keywordIntent } from '../../src/utils/tai/router/router';
import { validateTypedRoute, DEFAULT_FAST_SET } from '../../src/utils/tai/router/intents';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { asQwenBrain } from '../../src/utils/tai/brains/qwenBrain';
import { createAppleSpeechAdapter, launcherSpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { newTaiSession, reduceTaiSession, transcriptLines, type TaiSessionEvent, type TaiSessionV1, type TaiAssistantTurnV1, type TaiSessionMode, routeChip } from '../../src/utils/tai/sessionProtocol';
import { SUITES, runSuite, percentile, benchExportName, buildBenchExport, compareBenchExports, osChangedSince, type BenchRun } from '../../src/utils/tai/bench/runner';
import { RoutingLab } from '../../src/components/RoutingLab';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const telemetryDir = mkdtempSync(join(tmpdir(), 'locai-tel-test-'));
const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_TELEMETRY_DIR: telemetryDir } as Record<string, string>)[k] });
const server = createServer(async (req, res) => {
  const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
  if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
});
await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
const port = (server.address() as { port: number }).port;
const urls: string[] = [];
const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => { urls.push(String(input)); return realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init); }) as typeof fetch;
setNativeTransportForTests(localFetch); setTelemetryTransportForTests(localFetch);
const fakeQwen = (): TaiResponder => ({ source: 'qwen-local', label: 'Qwen (test)', streaming: true, model: { requested: 'qwen', resolved: 'qwen' }, async prepare() {}, async respond(t, c) { const out = `Qwen answer to ${t}`; c.onRoute?.({ answeredBy: 'qwen', deepBrain: 'qwen' });   // the deep seat records who sat in it (deepSeat.askQwen)
    c.onText?.(out); return out; } });

try {
  await provesAsync({ claim: ['v685.telemetry_store'], id: 'v685.m4.store_validation_summary_export_clear', evidence: 'production-behavior', sourceRef: 'scripts/tai-store/telemetry.mjs on node:sqlite' }, async () => {
    let clock = Date.parse('2026-10-20T12:00:00Z');
    const st = createTelemetryStore({ dir: mkdtempSync(join(tmpdir(), 'locai-tel-unit-')), now: () => clock });
    const rec = (i: number, extra: Partial<TaiTurnRecord> = {}): TaiTurnRecord => ({ schema: 'locai-tai-turn/1', turnId: `t${i}`, sessionId: 's', mode: 'qwen-apple', at: clock + i, fingerprintId: null, stages: { transcriptFinal: clock, firstAudioOut: clock + 600 }, route: { routeMs: 120, tier: 'apple-model', intent: 'math' }, answeredBy: 'apple', assists: [], apple: null, qwen: null, outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'heard', endedBy: null }, resources: null, text: { prompt: 'p', response: 'r' }, ...extra });
    assert.throws(() => st.putTurns([{ ...rec(1), audio: 'x' } as never]), /raw audio is never stored/);
    assert.throws(() => st.putTurns([{ ...rec(1), ambient: { addressed: false } } as never]), /unaddressed ambient speech/);
    assert.throws(() => st.putTurns([rec(1, { text: { prompt: 'x'.repeat(300 * 1024), response: '' } })]), /256 KiB/);
    st.putTurns([rec(1), rec(2, { assists: [{ kind: 'compaction', ms: 40, charsSaved: 4000, estQwenTokensSaved: 1000, estimate: true }] })]);
    for (let i = 0; i < 4; i++) st.putTurns([rec(10 + i, { mode: 'qwen-local', answeredBy: 'qwen', route: null, stages: { transcriptFinal: clock, firstAudioOut: clock + 1800 } })]);
    st.putTurns([{ ...rec(1), outcome: { ...rec(1).outcome, reaskedWithin30s: true } }]);
    const s = st.summary();
    assert.equal(s.window, 6); assert.equal(s.shareAnsweredByApple, 2 / 6); assert.equal(s.shareAssisted, 1 / 6); assert.equal(s.medianRouteMs, 120);
    assert.equal(s.medianFirstWordMsByMode['qwen-local'].medianMs, 1800); assert.equal(s.reaskRateByAnswerer.apple.rate, 0.5);
    assert.equal(s.estimatedQwenTimeSaved.label, 'estimate'); assert.equal(s.estimatedQwenTimeSaved.perTurnMs, 1200); assert.equal(s.estimatedQwenTimeSaved.controlN, 4); assert.equal(s.estimatedQwenTimeSaved.appleN, 2);
    const csv = st.exportData('turns', 'csv') as string; assert.match(csv.split('\n')[0], /^turnId,sessionId,mode,at,answeredBy/); assert.equal(csv.trim().split('\n').length, 7);
    const fp1 = st.putFingerprint({ macOS: { build: '25F84' } }), fp2 = st.putFingerprint({ macOS: { build: '25F84' } }); assert.equal(fp1.id, fp2.id, 'fingerprints are content-addressed');
    st.putBench({ id: 'b1', kind: 'benchmark', suiteId: 'latency', at: clock }); assert.equal(st.bench().length, 1);
    st.clear('bench'); assert.equal(st.bench().length, 0, 'benchmark data clears in one call'); assert.equal(st.turns({ limit: 50 }).length, 6, 'turn records untouched by a bench clear');
    clock += 100 * 86400000; st.putTurns([rec(99)]); const fresh = createTelemetryStore({ dir: join(st.path, '..'), now: () => clock }); assert.equal(fresh.turns({ limit: 50 }).length, 1, 'retention prunes old records'); fresh.close(); st.close();
  });

  await provesAsync({ claim: ['v685.telemetry_store'], id: 'v685.m4.writes_batched_off_render_path', evidence: 'production-behavior', sourceRef: 'telemetry/client.ts queueTurnRecord/flushTelemetry' }, async () => {
    const before = urls.length;
    const base = { schema: 'locai-tai-turn/1', sessionId: 'b', mode: 'text', at: Date.now(), fingerprintId: null, stages: {}, route: null, answeredBy: 'none', assists: [], apple: null, qwen: null, outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'text-only', endedBy: null }, resources: null, text: { prompt: 'n', response: '' } } as const;
    for (let i = 0; i < 150; i++) queueTurnRecord({ ...base, turnId: `q${i}` } as TaiTurnRecord);
    assert.equal(urls.length, before, 'queueing never touches the network synchronously'); assert.equal(pendingTelemetry(), 150);
    await flushTelemetry(); await until(() => pendingTelemetry() === 0, 'all flushed');
    const posts = urls.slice(before).filter(u => u.endsWith('/tai/telemetry/turns')); assert.equal(posts.length, 2, '150 records go in two batches (≤100)');
  });

  proves({ claim: ['v685.telemetry_record'], id: 'v685.m4.one_record_per_turn_every_mode', evidence: 'production-behavior', sourceRef: 'turnRecorder.observe over reduceTaiSession events for every mode; re-ask, correction, barge-in, rating' }, () => {
    const records: TaiTurnRecord[] = []; let t = 1000;
    const rec = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, fingerprintId: () => 'fp-test', now: () => t });
    const drive = (mode: TaiSessionMode, events: Array<Record<string, unknown>>) => { let s = newTaiSession({ sessionId: `s-${mode}`, mode, at: 0 }); for (const e of events) { t += 10; s = reduceTaiSession(s, { epoch: s.epoch, at: t, ...e } as TaiSessionEvent); rec.observe({ epoch: s.epoch, at: t, ...e } as TaiSessionEvent, s); } return s; };
    const voiceTurn = (id: string, source: string, route?: Record<string, unknown>) => [
      { type: 'session.connected' }, { type: 'user.partial', turnId: `u-${id}`, text: 'what is two plus', source: 'apple-transcribed', cumulative: true }, { type: 'user.final', turnId: `u-${id}`, text: 'what is two plus two', source: 'apple-transcribed' },
      { type: 'response.started', responseId: id, source }, ...(route ? [{ type: 'response.route', responseId: id, route }] : []), { type: 'response.generated', responseId: id, text: 'Four.', cumulative: false },
      { type: 'response.completed', responseId: id, audible: true }, { type: 'playback.started', responseId: id }, { type: 'playback.ended', responseId: id, heardText: 'Four.', heardMs: 300, completed: true }];
    drive('qwen-apple', voiceTurn('r-h', 'qwen-apple', { answeredBy: 'apple', tier: 'apple-model', intent: 'math', routeMs: 90, apple: { ttftMs: 200, totalMs: 400, chars: 5, estTokens: 2, prewarmed: true, compacted: false, overflowEvents: 0, resultClass: 'ok', osBuild: '25F84' } }));
    drive('apple-intelligence', voiceTurn('r-a', 'apple-intelligence'));
    drive('qwen-local', voiceTurn('r-q', 'qwen-local'));
    drive('xai-realtime', voiceTurn('r-x', 'xai-realtime'));
    const by = Object.fromEntries(records.map(r => [r.mode, r]));
    assert.deepEqual(Object.keys(by).sort(), ['apple-intelligence', 'qwen-apple', 'qwen-local', 'xai-realtime'], 'every model mode writes a record');
    assert.equal(by['qwen-apple'].answeredBy, 'apple'); assert.equal(by['qwen-apple'].route!.intent, 'math'); assert.equal(by['qwen-apple'].apple!.ttftMs, 200); assert.match(by['qwen-apple'].apple!.estimateBasis, /estimate|÷ 4/);
    assert.equal(by['apple-intelligence'].answeredBy, 'apple'); assert.equal(by['qwen-local'].answeredBy, 'qwen'); assert.equal(by['xai-realtime'].answeredBy, 'cloud');
    for (const r of Object.values(by)) { assert.equal(r.fingerprintId, 'fp-test'); assert.ok(r.stages.turnEnd); }
    const v = by['qwen-apple'].stages; for (const k of ['speechEnd', 'transcriptFinal', 'routeStart', 'routeEnd', 'brainFirstToken', 'firstAudioOut', 'turnEnd'] as const) assert.ok(Number.isFinite(v[k]), `stage ${k}`);
    assert.equal(by['qwen-apple'].text.prompt, 'what is two plus two');
    // Outcomes that arrive later update the same record.
    let s = newTaiSession({ sessionId: 'later', mode: 'qwen-local', at: 0 });
    const step = (e: Record<string, unknown>) => { t += 10; s = reduceTaiSession(s, { epoch: s.epoch, at: t, ...e } as TaiSessionEvent); rec.observe({ epoch: s.epoch, at: t, ...e } as TaiSessionEvent, s); };
    for (const e of voiceTurn('r-l', 'qwen-local')) step(e);
    step({ type: 'user.final', turnId: 'u-again', text: 'what is two plus two again', source: 'apple-transcribed' });
    assert.equal(records.find(r => r.turnId === 'r-l')!.outcome.reaskedWithin30s, true, 're-asked within 30 s');
    assert.equal(rec.rate('r-l', 4), true); assert.equal(records.find(r => r.turnId === 'r-l')!.outcome.ownerRating, 4);
    assert.ok(isReask('What is the capital of France', 'what is the capital of france?')); assert.ok(!isReask('play some jazz', 'what time is it'));
    let s2 = newTaiSession({ sessionId: 'barge', mode: 'qwen-local', at: 0 });
    for (const e of [{ type: 'session.connected' }, { type: 'response.started', responseId: 'r-b', source: 'qwen-local' }, { type: 'response.generated', responseId: 'r-b', text: 'long', cumulative: false }, { type: 'playback.started', responseId: 'r-b' }, { type: 'interruption.detected', cause: 'user-speech' }, { type: 'playback.ended', responseId: 'r-b', heardText: 'lo', heardMs: 50, completed: false }]) { t += 10; s2 = reduceTaiSession(s2, { epoch: s2.epoch, at: t, ...e } as TaiSessionEvent); rec.observe({ epoch: s2.epoch, at: t, ...e } as TaiSessionEvent, s2); }
    assert.equal(records.find(r => r.turnId === 'r-b')!.outcome.cancelledByBargeIn, true);
    // The host-level telemetry records nothing for notes and rehearsals (no model; fixture dialogue).
    const quiet: TaiTurnRecord[] = []; const tel = createTaiTelemetry({ queue: r => quiet.push(r), fingerprint: async () => { throw new Error('no fingerprint read for unrecorded modes'); } });
    for (const mode of ['text', 'fixture', 'apple-local'] as const) { let q = newTaiSession({ sessionId: `q-${mode}`, mode, at: 0 }); for (const e of mode === 'text' ? [{ type: 'user.typed', turnId: 'n1', text: 'buy strings' }] : voiceTurn(`r-${mode}`, mode)) { t += 10; q = reduceTaiSession(q, { epoch: q.epoch, at: t, ...e } as TaiSessionEvent); tel.observe({ epoch: q.epoch, at: t, ...e } as TaiSessionEvent, q); } }
    assert.equal(quiet.length, 0, 'notes and rehearsals are not recorded');
  });

  // v6.8.7.4 D0: the record says what the turn waited for (by name), when the picture was captured, each brain's request
  // and the first request to the voice, how long Qwen read and how much came from the cache, and why a reply was not heard.
  await provesAsync({ claim: ['v685.telemetry_record'], id: 'v6874.d0.record_names_waits_moments_and_why_unheard', evidence: 'production-behavior', sourceRef: 'telemetry/turnTimings (timedWait, markTurn, noteUnheardCause) → turnRecorder.finalize; hybridBrain.respond timed waits; unheardReasonFor' }, async () => {
    resetTurnTimingsForTests();
    let clock = 5000; setTurnTimingClockForTests(() => clock);
    // A wait is timed around the same promise: same value, same error, and the phase is where it began.
    beginTurnTimings('u-w');
    const slow = <T,>(ms: number, v: T) => { const p = Promise.resolve(v); clock += ms; return p; };
    assert.equal(await timedWait('u-w', 'memory-recall', () => slow(300, 'recalled')), 'recalled');
    await assert.rejects(timedWait('u-w', 'calendar-read', () => { clock += 40; return Promise.reject(new Error('no calendar')); }), /no calendar/);
    markTurn('u-w', 'routeDecided'); markTurn('u-w', 'routeDecided', 1);   // the first time is kept
    await timedWait(null, 'vision-readiness', () => slow(900, true));        // no turn id at hand: the turn in progress
    markTurn(null, 'pictureCaptured');
    await new Promise(r => setTimeout(r, 0));
    const w = peekTurnTimings('u-w')!;
    assert.deepEqual(w.waits, [{ name: 'memory-recall', ms: 300, phase: 'before-routing' }, { name: 'calendar-read', ms: 40, phase: 'before-routing' }, { name: 'vision-readiness', ms: 900, phase: 'after-routing' }]);
    assert.equal(w.marks.routeDecided, 5340); assert.equal(w.marks.pictureCaptured, 6240);
    // A restarted reply starts clean, but keeps what was waited before the reply began.
    noteTurnWait('u-w', 'previous-reply-settle', 700, { beforeReply: true });
    beginTurnTimings('u-w');
    assert.deepEqual(peekTurnTimings('u-w'), { marks: {}, waits: [{ name: 'previous-reply-settle', ms: 700, phase: 'before-reply' }] });
    setTurnTimingClockForTests(null); resetTurnTimingsForTests();

    // The hybrid brain names its own waits and marks the decision; nothing is delayed or changed by the measuring.
    const said: string[] = [];
    const apple = { model: { requested: 'apple', resolved: 'apple' }, async prepare() {}, async prewarm() {}, async close() {}, async respond() { return 'apple'; }, async summarize() { return { summary: '', ms: 0 }; } } as unknown as Parameters<typeof createHybridBrain>[0]['apple'];
    const hybrid = createHybridBrain({ qwen: fakeQwen(), apple, assists: false, senses: { forTurn: async () => { await new Promise(r => setTimeout(r, 25)); return { facts: [] }; } } as unknown as NonNullable<Parameters<typeof createHybridBrain>[0]['senses']> });
    beginTurnTimings('u-h');
    const out = await hybrid.respond('why is the sky blue', { turnIndex: 1, currentTurnId: 'u-h', onText: d => said.push(d) });
    assert.equal(out, 'Qwen answer to why is the sky blue'); assert.deepEqual(said, [out]);
    const h = peekTurnTimings('u-h')!;
    assert.deepEqual(h.waits.map(x => [x.name, x.phase]), [['routing-decision', 'before-routing'], ['senses', 'after-routing']]);
    assert.ok(h.waits[1].ms >= 20, 'the senses read is timed'); assert.ok(Number.isFinite(h.marks.routeDecided));

    // The recorder puts all of it in the record, and says why a reply was not heard.
    const records: TaiTurnRecord[] = []; let t = Date.now();
    const rec = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, now: () => t });
    const run = (id: string, events: Array<Record<string, unknown>>, before?: (e: Record<string, unknown>) => void) => {
      let s = newTaiSession({ sessionId: `s-${id}`, mode: 'qwen-apple', at: 0 });
      for (const e of [{ type: 'session.connected' }, { type: 'user.final', turnId: `u-${id}`, text: 'look at this', source: 'apple-transcribed', voiceTiming: { closedOn: 'provisional', partialTurnDelayMs: 1600, settleWaitMs: 450 } }, { type: 'response.started', responseId: `r-${id}`, source: 'qwen-apple' }, ...events]) {
        before?.(e); t += 10; s = reduceTaiSession(s, { epoch: s.epoch, at: t, ...e } as TaiSessionEvent); rec.observe({ epoch: s.epoch, at: t, ...e } as TaiSessionEvent, s);
      }
      return records.find(r => r.turnId === `r-${id}`)!;
    };
    const heardEvents = (id: string) => [{ type: 'response.route', responseId: `r-${id}`, route: { answeredBy: 'apple-then-qwen', tier: 'rules', intent: 'look' } },
      { type: 'response.local-receipt', responseId: `r-${id}`, receipt: { requestId: 'q1', modelId: 'qwen', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', configSha256: 'x', contextTokens: 8192, promptTokens: 924, promptProcessingMs: 4738.6, cachedPromptTokens: 512, firstVisibleTextMs: 5100 } },
      { type: 'response.generated', responseId: `r-${id}`, text: 'A capo.', cumulative: false }, { type: 'response.completed', responseId: `r-${id}`, audible: true }, { type: 'playback.started', responseId: `r-${id}` }, { type: 'playback.ended', responseId: `r-${id}`, heardText: 'A capo.', heardMs: 300, completed: true }];
    const heard = run('ok', heardEvents('ok'), e => {
      if (e.type !== 'response.started') return;
      beginTurnTimings('u-ok'); noteTurnWait('u-ok', 'memory-recall', 120); markTurn('u-ok', 'appleRequestStart', t + 1); markTurn('u-ok', 'routeDecided', t + 2);
      markTurn('u-ok', 'pictureCaptured', t + 3); markTurn('u-ok', 'qwenRequestStart', t + 4); markTurn('u-ok', 'voiceRequest', t + 6);
    });
    assert.deepEqual(heard.waits, [{ name: 'end-of-speech-delay', ms: 1600, phase: 'before-reply' }, { name: 'provisional-settle', ms: 450, phase: 'before-reply' }, { name: 'memory-recall', ms: 120, phase: 'before-routing' }]);
    assert.equal(heard.stages.brainRequestStart, heard.stages.qwenRequestStart, 'Qwen answered, so the answering brain\'s request is Qwen\'s');
    for (const k of ['pictureCaptured', 'appleRequestStart', 'qwenRequestStart', 'voiceRequest', 'firstAudioOut'] as const) assert.ok(Number.isFinite(heard.stages[k]), `stage ${k}`);
    assert.deepEqual([heard.qwen!.promptReadMs, heard.qwen!.cachedPromptTokens, heard.qwen!.promptTokens], [4739, 512, 924]);
    assert.equal(heard.outcome.unheardReason, undefined, 'a reply that was heard has no reason');
    assert.equal(peekTurnTimings('u-ok'), null, 'the timings are taken once');

    const speaking = [{ type: 'response.generated', responseId: 'x', text: 'long answer', cumulative: false }, { type: 'playback.started', responseId: 'x' }];
    const ends = (id: string, last: Record<string, unknown>, cause?: Parameters<typeof noteUnheardCause>[0]) =>
      run(id, [...speaking.map(e => ({ ...e, responseId: `r-${id}` })), last], e => { if (e === last && cause) noteUnheardCause(cause); }).outcome;
    resetTurnTimingsForTests();
    assert.equal(ends('talk', { type: 'interruption.detected', cause: 'user-speech' }).unheardReason, 'talked-over');
    assert.equal(ends('stop', { type: 'interruption.detected', cause: 'stop-control' }).unheardReason, 'owner-stop', 'the Stop control with nothing else noted is Ty\'s Stop');
    resetTurnTimingsForTests();
    assert.equal(ends('typed', { type: 'interruption.detected', cause: 'stop-control' }, 'replaced').unheardReason, 'replaced', 'a newer typed turn is not Ty\'s Stop');
    resetTurnTimingsForTests();
    noteUnheardCause('desk-event'); noteUnheardCause('replaced');   // the Desk Lab hands something over, which starts a newer turn
    assert.equal(ends('desk', { type: 'interruption.detected', cause: 'stop-control' }).unheardReason, 'desk-event');
    resetTurnTimingsForTests();
    assert.equal(ends('cancel', { type: 'response.cancelled', responseId: 'r-cancel' }).unheardReason, 'unknown', 'nothing said why: unknown, never a guess');
    assert.equal(ends('err', { type: 'error', reason: 'the voice failed', retryable: true }).unheardReason, 'error');
    assert.equal(ends('end', { type: 'session.stopped', reason: 'LocAI closed' }).unheardReason, 'conversation-ended');
    assert.equal(ends('ownerend', { type: 'session.stopped', reason: 'stopped by owner' }, 'owner-stop').unheardReason, 'owner-stop');
    assert.equal(unheardReasonFor({ delivery: 'heard', endedBy: undefined }, 'owner-stop'), undefined);
    resetTurnTimingsForTests();
  });

  await provesAsync({ claim: ['v685.typed_routing'], id: 'v685.m5.router_typed_fallback_invalid_guardrail_pins', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'router.createTypedRouter → nativeClient → broker fixture appleModel.decide; decision records; routing rules' }, async () => {
    const recorded: Array<Record<string, unknown>> = [];
    const router = createTypedRouter({ record: d => recorded.push(d) });
    const ctx = { turnIndex: 1, currentTurnId: 'u1' };
    // v6.8.6.3 Gate A §3.5 (PROGRESS R-05): a bare arithmetic question now takes LocAI's deterministic fast path (no router
    // model); a question with more words around it still gets the typed Apple decision this case proves.
    const fast = await router('quick one: what is 17 times 23', ctx, { appleReady: true });
    assert.equal(fast.tier, 'apple-model'); assert.equal(fast.intent, 'math'); assert.equal(fast.answer, 'apple'); assert.equal(fast.schemaValid, true); assert.ok(fast.routeMs! >= 0);
    const ruled = await router('what is 17 times 23', ctx, { appleReady: true });
    assert.equal(ruled.tier, 'rules'); assert.equal(ruled.intent, 'math'); assert.equal(ruled.answer, 'apple'); assert.match(ruled.reason, /no router model/);
    const fresh = await router('what is the weather today', ctx, { appleReady: true });
    assert.equal(fresh.answer, 'qwen'); assert.equal(fresh.needsFreshInformation, true); assert.match(fresh.reason, /fresh information/i);
    const deep = await router('explain why my mix sounds muddy and plan how to fix it', ctx, { appleReady: true }); assert.equal(deep.answer, 'qwen');
    const fallback = await router('what is the weather like', ctx, { appleReady: false });
    assert.equal(fallback.tier, 'keyword-fallback'); assert.equal(fallback.intent, 'weather'); assert.match(fallback.reason, /fallback tier/);
    const invalid = await router('SCHEMA-INVALID math please', ctx, { appleReady: true }); assert.equal(invalid.schemaValid, false); assert.equal(invalid.answer, 'qwen');
    const refusal = await router('GUARDRAIL topic', ctx, { appleReady: true }); assert.equal(refusal.refusal, true); assert.equal(refusal.answer, 'qwen');
    assert.equal((await router('ask qwen what is 2 plus 2', ctx, { appleReady: true })).answer, 'qwen'); assert.equal((await router('ask qwen x', ctx, { appleReady: true })).tier, 'rules');
    assert.equal(recorded.length, 9, 'one decision record per decision');
    const r0 = recorded[0] as any; assert.equal(r0.kind, 'route'); assert.deepEqual(r0.alternatives, ['apple', 'qwen']); assert.equal(r0.choice, 'apple'); assert.equal(r0.typed.intent, 'math'); assert.ok(r0.timings.routeMs >= 0); assert.equal(r0.turnId, 'u1');
    assert.equal(keywordIntent('which model is best for code'), 'model-advice');
    assert.equal(validateTypedRoute({ intent: 'math', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'medium', needs_frontier: false }).ok, false, 'no invented ordinal level');
    // Owner pins override evidence.
    const { pinIntent } = await import('../../src/utils/tai/telemetry/client');
    await pinIntent('math', 'qwen'); assert.equal((await router('what is 2 plus 2', ctx, { appleReady: true })).answer, 'qwen');
    await pinIntent('math', 'auto'); assert.equal((await router('what is 2 plus 2', ctx, { appleReady: true })).answer, 'apple');
    assert.deepEqual([...effectiveFastSet(null)].sort(), [...DEFAULT_FAST_SET].sort());
  });

  await provesAsync({ claim: ['v685.adaptation'], id: 'v685.m5.adaptation_logged_and_in_decision_lab', evidence: ['production-callsite', 'production-behavior', 'production-mount'], sourceRef: 'turn records with re-asks → launcher adapt() → rule change + adaptation decision → router routes to Qwen → Decision Lab RoutingLab lists it' }, async () => {
    const base = (i: number, bad: boolean): TaiTurnRecord => ({ schema: 'locai-tai-turn/1', turnId: `adapt-${i}`, sessionId: 'a', mode: 'qwen-apple', at: Date.now() + i, fingerprintId: null, stages: {}, route: { tier: 'apple-model', intent: 'definition' }, answeredBy: 'apple', assists: [], apple: null, qwen: null, outcome: { reaskedWithin30s: bad, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'heard', endedBy: null }, resources: null, text: { prompt: 'define x', response: 'x is' } });
    for (let i = 0; i < 12; i++) queueTurnRecord(base(i, i % 2 === 0));
    await flushTelemetry(); await until(() => pendingTelemetry() === 0, 'flushed');
    const rules = await routingRules();
    const change = rules.changes.find(c => c.intent === 'definition' && c.by === 'adaptation');
    assert.ok(change, 'an adaptation rule change was logged'); assert.match(change!.reason, /definition now routes to Qwen/); assert.equal((change!.evidence as any).n >= 10, true);
    const router = createTypedRouter({ record: () => undefined });
    const d = await router('what does sidechain mean', { turnIndex: 1 }, { appleReady: true });
    assert.equal(d.intent, 'definition'); assert.equal(d.answer, 'qwen'); assert.match(d.reason, /demoted by recorded outcomes/);
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<RoutingLab />); }); await act(async () => { await new Promise(res => setTimeout(res, 200)); });
    const changes = r.root.findAll(n => n.props['data-rule-changes'])[0];
    assert.match(text(changes), /definition · fast lane → Qwen/); assert.match(text(changes), /Adaptation: Apple fast-lane answers about definition/);
    await act(async () => r.unmount());
  });

  await provesAsync({ claim: ['v685.typed_routing', 'v685.telemetry_record'], id: 'v685.m5.hybrid_session_routes_records_and_stays_on_launcher', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiSessionController → speech adapter → hybridBrain(typed router) → Apple fast lane; telemetry observer writes the record; every request goes to /launcher/' }, async () => {
    resetFingerprintCacheForTests(); appleActivity.resetForTests();
    const before = urls.length, written: TaiTurnRecord[] = [];
    const tel = createTaiTelemetry({ queue: r => { written.push(r); queueTurnRecord(r); }, fingerprint: async () => ({ id: 'fp-h' }) });
    const hybrid = createHybridBrain({ qwen: asQwenBrain(fakeQwen()), apple: createAppleBrain({ refusalAsReply: false }), route: createTypedRouter() });
    hybrid.onEvent = e => tel.onHybridEvent(e);
    const c = new TaiSessionController({ adapters: { 'qwen-apple': () => createAppleSpeechAdapter({ mode: 'qwen-apple', allowFixtureSpeech: true, bridge: launcherSpeechBridge(localFetch), responder: hybrid, speechTimeoutMs: 5000 }) }, observe: (e, s) => tel.observe(e, s) });
    await c.start('qwen-apple', { behavior: { version: 1, text: 'Be brief.', hash: 'b' } });
    assert.equal(getAppleActivity().state, 'ready');
    await c.say('quick one: what is 12 times 12');   // R-05: words around it, so the typed router decides
    await until(() => written.some(r => r.mode === 'qwen-apple' && r.answeredBy === 'apple'), 'Apple-answered record');
    await c.say('what is the weather today');
    await until(() => written.some(r => r.mode === 'qwen-apple' && r.answeredBy === 'qwen'), 'Qwen-answered record');
    const appleTurn = c.getSnapshot().turns.find(t => t.role === 'assistant' && (t as TaiAssistantTurnV1).route?.answeredBy === 'apple') as TaiAssistantTurnV1;
    assert.equal(appleTurn.route!.intent, 'math'); assert.equal(appleTurn.route!.tier, 'apple-model');
    assert.match(transcriptLines(c.getSnapshot()).find(l => l.id === appleTurn.id)!.note, /Apple routed in \d+ ms · answered/);
    assert.match(transcriptLines(c.getSnapshot()).find(l => l.who === 'TAI' && l.text.startsWith('Qwen'))!.note, /Apple routed in .* → Qwen/);
    // v6.8.8.4 B3: a deep turn whose seat was never recorded names no brain.
    assert.equal(routeChip({ answeredBy: 'qwen', tier: 'apple-model', routeMs: 40 } as TaiAssistantTurnV1['route']), 'Apple routed in 40 ms → the deep brain');
    await c.stop(); await flushTelemetry(); await flushDecisions();
    const hosts = urls.slice(before).filter(u => !u.startsWith('/launcher/'));
    assert.deepEqual(hosts, [], 'no request to any new network domain: everything goes to the local launcher');
  });

  await provesAsync({ claim: ['v685.benchmarks'], id: 'v685.m4.benchmark_runner_export_compare', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'bench/runner.ts suites 1, 2, 4, 6, 7 against the fixture appleModel; export naming; compare; macOS change prompt' }, async () => {
    resetFingerprintCacheForTests();
    const stored: Array<Record<string, unknown>> = [];
    const runs: BenchRun[] = [];
    for (const id of ['routing-accuracy', 'typed-output', 'latency', 'guardrail-false-refusals', 'resource-cost']) {
      const r = await runSuite(SUITES.find(s => s.id === id)!, {}, async (x) => { stored.push(x); return { stored: String(x.id) }; });
      assert.equal(r.status, 'complete', `${id}: ${r.error}`); assert.match(r.suiteHash, /^[0-9a-f]{64}$/); runs.push(r);
    }
    const routing = runs[0].result.metrics; assert.ok(routing.accuracy.n >= 55); assert.ok(routing.accuracy.value! > 0); assert.ok('accuracy.math' in routing); assert.ok(routing.decisionLatency.p90 != null);
    assert.equal(runs[1].result.metrics.schemaValidity.n, 50); assert.equal(runs[1].result.metrics.schemaValidity.value, 1);
    assert.equal(runs[2].result.metrics.coldTtft.n, 8);
    assert.equal(runs[3].result.metrics.falseRefusalRate.value, 0);
    assert.ok(runs[4].result.metrics.sensesPeakBytes.value! > 0);
    assert.equal(stored.length, 5, 'every run is stored');
    assert.equal(percentile([5, 1, 3, 2, 4], 50), 3); assert.equal(percentile([], 90), null);
    const fp = runs[0].fingerprint; assert.equal(fp?.macOS.build, 'FIXTURE');
    assert.match(benchExportName(fp, new Date('2026-10-20T00:00:00Z')), /^locai-afm-bench-FIXTURE-2026-10-20\.json$/);
    const a = await buildBenchExport(runs, fp);
    const later = structuredClone(a); later.fingerprint = { ...fp!, macOS: { version: '27.0', build: '26A1' } }; later.runs[0].result.metrics.accuracy.value = (later.runs[0].result.metrics.accuracy.value ?? 0) + 0.1;
    const cmp = compareBenchExports(a, later); const acc = cmp.deltas.find(d => d.suiteId === 'routing-accuracy' && d.metric === 'accuracy')!;
    assert.equal(cmp.osB, '26A1'); assert.ok(Math.abs(acc.delta! - 0.1) < 1e-9); assert.equal(acc.comparable, true); assert.ok(acc.nA > 0);
    assert.deepEqual(osChangedSince(runs, later.fingerprint), { changed: true, from: 'FIXTURE', to: '26A1' });
  });
} finally {
  setNativeTransportForTests(null); setTelemetryTransportForTests(null);
  await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r()));
}

finishEvidenceSuite('v6.8.5 M4/M5 telemetry, typed routing, adaptation and benchmarks (fixture broker)');
