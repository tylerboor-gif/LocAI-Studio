// v6.8.3 P0 — TAI session contract. $0: no provider, no network, no audio device.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { newTaiSession, reduceTaiSession, transcriptLines, postureFor, type TaiSessionEvent, type TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { TaiSessionController, type TaiTimers } from '../../src/utils/tai/sessionController';
import { createFixtureAdapter, type FixtureTimers } from '../../src/utils/tai/fixtureAdapter';
import { AudioCoordinator } from '../../src/utils/tai/audioCoordinator';
import { testLabObserver } from '../../src/utils/tai/testLabBridge';
import { subscribeTestLabEvents, __resetTestLabEventsForTests, type TestLabEvent } from '../../src/utils/testLab/events';
import { reactionForEvent } from '../../src/components/tai/TaiCompanion';
import { recordVoiceReceipt } from '../../src/utils/tai/voiceReceipt';
import { ensureLedgerLoaded, getLedger, sumLedger } from '../../src/utils/ledger';
import { idbGet } from '../../src/utils/idb';
import type { TaiVoiceAdapter } from '../../src/utils/tai/voiceAdapter';

let paid = 0;
globalThis.fetch = (async () => { paid++; throw new Error('No network permitted in the session contract'); }) as typeof fetch;

/** Deterministic clock + timers shared by controller meter and fixture playback. */
function clock() {
  let t = 1_000_000, seq = 0;
  const jobs = new Map<number, { at: number; fn: () => void; every?: number }>();
  const timers: TaiTimers & FixtureTimers = {
    setTimeout: (fn, ms) => { const id = ++seq; jobs.set(id, { at: t + ms, fn }); return id; },
    clearTimeout: id => { jobs.delete(id as number); },
    setInterval: (fn, ms) => { const id = ++seq; jobs.set(id, { at: t + ms, fn, every: ms }); return id; },
    clearInterval: id => { jobs.delete(id as number); },
  };
  const advance = (ms: number) => {
    const end = t + ms;
    for (;;) {
      const next = [...jobs.entries()].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      const [id, j] = next; t = j.at;
      if (j.every) j.at += j.every; else jobs.delete(id);
      j.fn();
    }
    t = end;
  };
  return { now: () => t, timers, advance };
}

const ev = (s: TaiSessionV1, e: Record<string, unknown>) => ({ epoch: s.epoch, at: 1, ...e }) as TaiSessionEvent;

proves({ claim: 'v683.session.cumulative_partials_replace', id: 'v683.p0.partials_replace_not_append', evidence: 'production-behavior', sourceRef: 'sessionProtocol.reduceTaiSession user.partial/user.final' }, () => {
  let s = newTaiSession({ sessionId: 's', mode: 'apple-local', at: 0 });
  for (const text of ['open', 'open the', 'open the hub']) s = reduceTaiSession(s, ev(s, { type: 'user.partial', turnId: 'u1', text, source: 'apple-transcribed', cumulative: true }));
  assert.equal(s.turns.length, 1, 'one turn, revised in place');
  assert.equal((s.turns[0] as { text: string }).text, 'open the hub', 'cumulative partial replaces — no duplicated words');
  s = reduceTaiSession(s, ev(s, { type: 'user.final', turnId: 'u1', text: 'Open the Hub.', source: 'apple-transcribed' }));
  const late = reduceTaiSession(s, ev(s, { type: 'user.partial', turnId: 'u1', text: 'open the', source: 'apple-transcribed', cumulative: true }));
  assert.equal(late, s, 'a late partial cannot reopen a final transcript');
  assert.equal(s.state, 'deciding');
  assert.equal((s.turns[0] as { recognizedOn: string }).recognizedOn, 'on-device', 'Apple transcripts carry on-device provenance');
});

proves({ claim: 'v683.session.stale_epoch_discarded', id: 'v683.p0.stale_epoch', evidence: 'production-behavior', sourceRef: 'sessionProtocol.isCurrentEpoch' }, () => {
  const s = newTaiSession({ sessionId: 's', mode: 'xai-realtime', at: 0, epoch: 4 });
  const stale = reduceTaiSession(s, { type: 'response.started', epoch: 3, at: 1, responseId: 'old', source: 'xai-realtime' });
  assert.equal(stale, s, 'events from a superseded connection never mutate the session');
});

proves({ claim: ['v683.session.heard_vs_generated', 'v683.session.interrupt_idempotent'], id: 'v683.p0.heard_boundary', evidence: 'production-behavior', sourceRef: 'sessionProtocol playback/interruption/cancel reducers + transcriptLines' }, () => {
  let s = newTaiSession({ sessionId: 's', mode: 'xai-realtime', at: 0 });
  const step = (e: Record<string, unknown>) => { s = reduceTaiSession(s, ev(s, e)); };
  step({ type: 'response.started', responseId: 'r1', source: 'xai-realtime' });
  step({ type: 'response.generated', responseId: 'r1', text: 'The Hub has three jobs running and one waiting for you.', cumulative: true });
  const generated = s.turns[0] as { delivery: string; heardText: string };
  assert.equal(generated.delivery, 'generated'); assert.equal(generated.heardText, '', 'generated is not heard');
  step({ type: 'playback.started', responseId: 'r1' });
  step({ type: 'playback.progress', responseId: 'r1', heardText: 'The Hub has three', heardMs: 900 });
  step({ type: 'interruption.detected', cause: 'user-speech' });
  const once = s;
  step({ type: 'interruption.detected', cause: 'user-speech' });
  assert.equal(s, once, 'a second interruption is a no-op');
  step({ type: 'response.generated', responseId: 'r1', text: 'The Hub has three jobs running and one waiting for you. Also…', cumulative: true });
  assert.equal(s, once, 'text arriving after interruption is discarded');
  step({ type: 'response.cancelled', responseId: 'r1', remote: true });
  const t = s.turns[0] as { delivery: string; heardText: string; cancelledRemotely: boolean };
  assert.equal(t.delivery, 'interrupted'); assert.equal(t.heardText, 'The Hub has three'); assert.equal(t.cancelledRemotely, true);
  assert.equal(transcriptLines(s)[0].text, 'The Hub has three', 'history shows only the heard words');
  assert.match(transcriptLines(s)[0].note, /interrupted/);
  assert.equal(postureFor('speaking'), 'speaking'); assert.equal(postureFor('deciding'), 'thinking');
});

proves({ claim: 'v683.session.one_mic_owner', id: 'v683.p0.audio_ownership', evidence: 'production-behavior', sourceRef: 'audioCoordinator.AudioCoordinator' }, () => {
  const a = new AudioCoordinator();
  const apple = a.acquire('microphone', 'apple-local', 1);
  assert.throws(() => a.acquire('microphone', 'xai-realtime', 2), /already owned/);
  assert.equal(a.release({ ...apple, token: apple.token + 99 }), false, 'a stale token cannot release a newer owner');
  assert.deepEqual(a.releaseOwner('apple-local', 1), ['microphone']);
  assert.ok(a.acquire('microphone', 'xai-realtime', 2));
});

await provesAsync({ claim: ['v683.session.fixture_conversation', 'v683.session.natural_barge_in', 'v683.session.switch_cleanup'], id: 'v683.p0.controller_fixture_roundtrip', evidence: 'production-behavior', sourceRef: 'TaiSessionController + createFixtureAdapter + testLabObserver' }, async () => {
  __resetTestLabEventsForTests();
  const c = clock(), facts: TestLabEvent[] = [];
  const off = subscribeTestLabEvents(e => facts.push(e.event));
  let fixture!: ReturnType<typeof createFixtureAdapter>;
  const controller = new TaiSessionController({
    adapters: { fixture: () => (fixture = createFixtureAdapter({ timers: c.timers, now: c.now, wordMs: 100 })) },
    observe: testLabObserver(), now: c.now, timers: c.timers,
  });
  await controller.start('fixture');
  assert.equal(controller.getSnapshot().state, 'listening');
  assert.equal(controller.audio.holder('microphone')?.owner, 'fixture');
  fixture.simulateUtterance('what is running in the hub');
  let s = controller.getSnapshot();
  assert.equal(s.turns.filter(t => t.role === 'user').length, 1, 'six cumulative partials became ONE user turn');
  assert.equal(s.state, 'speaking');
  c.advance(250);
  const heardSoFar = (controller.getSnapshot().turns[1] as { heardText: string }).heardText;
  assert.ok(heardSoFar.length > 0 && heardSoFar.split(' ').length <= 3, 'heard text follows playback progress only');
  // Owner talks over TAI: natural barge-in stops playback, cancels, and the new direction is answered in the SAME session.
  fixture.simulateUtterance('actually open projects');
  s = controller.getSnapshot();
  const first = s.turns[1] as { delivery: string; heardText: string; generatedText: string };
  assert.equal(first.delivery, 'interrupted');
  assert.equal(first.heardText, heardSoFar, 'only audibly delivered words are retained as heard');
  assert.ok(first.generatedText.length > first.heardText.length);
  assert.equal(s.turns.filter(t => t.role === 'user').length, 2);
  assert.match((s.turns[3] as { generatedText: string }).generatedText, /actually open projects/);
  assert.equal(s.sessionId, controller.getSnapshot().sessionId);
  c.advance(10_000);
  assert.equal((controller.getSnapshot().turns[3] as { delivery: string }).delivery, 'heard');
  for (const type of ['voice.mic-started', 'voice.final', 'voice.playback-started', 'voice.interruption-detected', 'voice.playback-stopped'])
    assert.ok(facts.some(f => f.type === type), `${type} reached Test Lab as a fact`);
  assert.ok(facts.filter(f => f.type.startsWith('voice.')).every(f => (f as { rehearsal: boolean }).rehearsal), 'fixture facts are labelled rehearsal');
  assert.match(reactionForEvent(facts.find(f => f.type === 'voice.final')!)!.cause, /^Rehearsal \(fixture\)/);
  // Switching to text releases the microphone and stops the old adapter before anything new starts.
  const oldSession = controller.getSnapshot().sessionId;
  await controller.start('text');
  assert.equal(controller.audio.holder('microphone'), undefined, 'no orphaned capture after switch');
  assert.notEqual(controller.getSnapshot().sessionId, oldSession);
  assert.equal(fixture.connected, false);
  off(); assert.equal(paid, 0);
});

await provesAsync({ claim: ['v683.session.paid_consent_required', 'v683.session.no_fake_fallback', 'v683.session.spend_derived_and_capped'], id: 'v683.p0.paid_gate_and_meter', evidence: 'production-behavior', sourceRef: 'TaiSessionController.start consent / spend meter / duration cap' }, async () => {
  const c = clock();
  let connects = 0;
  const paidAdapter = (): TaiVoiceAdapter => ({
    mode: 'xai-realtime', label: 'Paid fixture',
    capabilities: { capture: true, playback: true, responder: 'xai-realtime', remoteCancel: true, serverTruncate: 'unverified', voiceSelection: true, onDevice: false, bargeIn: 'natural' },
    disclosure: { egress: 'xai-realtime', billing: '$0.08/min', privacy: 'audio leaves the machine', ratePerMinuteUsd: 0.08, rateSource: 'owner-supplied xAI rate', rateAsOf: '2026-10-10' },
    async availability() { return { available: true }; }, async voices() { return []; },
    async connect(ctx) { connects++; ctx.sink.emit({ type: 'permission.result', at: c.now(), microphone: 'granted' }); ctx.sink.emit({ type: 'session.connected', at: c.now() }); },
    async startCapture() {}, async stopCapture() {}, async sendText() {}, async interrupt() {}, async stop() {}, dispose() {},
  });
  const controller = new TaiSessionController({ adapters: { 'xai-realtime': paidAdapter }, now: c.now, timers: c.timers });
  await assert.rejects(() => controller.start('xai-realtime'), /consent/, 'no consent → no connection');
  await assert.rejects(() => controller.start('xai-realtime', { consent: { acknowledgedRatePerMinuteUsd: 0.05, capMs: 120_000, tools: [] } }), /does not match/);
  await assert.rejects(() => controller.start('xai-realtime', { consent: { acknowledgedRatePerMinuteUsd: 0.08, capMs: 120_000, tools: ['web_search'] } }), /never offers/);   // v6.8.8.10 s3 Gate B (Rule 19): the controller names realtime tools, so a provider tool outside them says "A provider tool LocAI never offers was named"
  await assert.rejects(() => controller.start('apple-local'), /No apple-local adapter/, 'a missing local adapter never falls back to a paid one');
  assert.equal(connects, 0);
  await controller.start('xai-realtime', { consent: { acknowledgedRatePerMinuteUsd: 0.08, capMs: 120_000, tools: [] } });
  c.advance(60_000);
  let spend = controller.getSnapshot().spend;
  assert.equal(spend.confidence, 'derived'); assert.equal(spend.estimateUsd, 0.08); assert.equal(spend.toolChargesUsd, 0); assert.match(spend.source, /not an invoice/);
  c.advance(61_000);
  spend = controller.getSnapshot().spend;
  await new Promise(r => setTimeout(r, 0));
  assert.equal(controller.getSnapshot().state, 'stopped', 'owner duration cap ends the session');
  assert.ok(controller.getSnapshot().spend.estimateUsd! >= 0.16 && controller.getSnapshot().spend.kind === 'xai-realtime-minute', 'final tick keeps the metered basis');
  assert.equal(controller.audio.holder('microphone'), undefined);
});

await provesAsync({ claim: 'v683.voice.durable_derived_receipt', id: 'v683.p3.voice_receipt', evidence: 'production-behavior', sourceRef: 'sessionController teardown → host voiceReceipt → canonical ledger' }, async () => {
  await ensureLedgerLoaded();
  const c = clock(); let closes = 0;
  const consent = { acknowledgedRatePerMinuteUsd: 0.08, capMs: 120_000, tools: [] };
  const adapter: TaiVoiceAdapter = {
    mode: 'xai-realtime', label: 'fixture paid transport', capabilities: { capture: false, playback: false, bargeIn: 'stop-control-only', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: false, onDevice: false, responder: 'xai-realtime' },
    disclosure: { billing: 'derived base rate', privacy: 'scripted transport', egress: 'xai-realtime', ratePerMinuteUsd: 0.08, rateSource: 'fixture published base rate', rateAsOf: '2026-10-10' },
    async availability() { return { available: true }; }, async voices() { return []; },
    async connect({ sink }) { sink.emit({ type: 'session.connected', at: c.now() }); },
    async startCapture() {}, async stopCapture() {}, async sendText() {}, async interrupt() {}, async stop() {}, dispose() {},
  };
  const controller = new TaiSessionController({ adapters: { 'xai-realtime': () => adapter }, now: c.now, timers: c.timers, onClosed: (s, at, accepted) => { closes++; return recordVoiceReceipt(s, at, accepted); } });
  await controller.start('xai-realtime', { consent });
  const sessionId = controller.getSnapshot().sessionId;
  c.advance(60_000);
  assert.equal(getLedger().filter(r => r.runId === sessionId).length, 0, 'meter ticks never append money rows');
  await controller.stop(); await controller.stop();
  assert.equal(closes, 1, 'repeated stop is idempotent');
  const row = getLedger().find(r => r.runId === sessionId)!;
  assert.ok(row); assert.equal(row.usd, 0.08); assert.equal(row.spendClassification, 'derived');
  assert.equal(row.providerUsage?.durationCapMs, 120_000); assert.equal(row.providerUsage?.toolsEnabled, 'none');
  assert.equal(sumLedger(r => r.runId === sessionId), 0.08, 'canonical spend surface includes base estimate');
  await recordVoiceReceipt(controller.getSnapshot(), c.now() - 60_000, consent);
  assert.equal(getLedger().filter(r => r.runId === sessionId).length, 1, 'stable economic identity avoids double counting');
  await new Promise(r => setTimeout(r, 20));
  const stored = await idbGet('ledger:' + row.id);
  assert.ok(typeof stored === 'string' && JSON.parse(stored).runId === sessionId, 'receipt persists in IndexedDB');
  assert.doesNotMatch(String(stored), /generatedText|heardText|apiKey|rawAudio/);
});

/* v6.8.4.1 R3 — `abortable` (pre-existing, previously unlisted) and `geminiLiveConsent` are pure helpers with no host authority. */
provesStatic({ claim: 'v683.session.controller_host_agnostic', id: 'v683.p0.controller_no_host_authority', sourceRef: 'src/utils/tai/sessionController.ts + sessionProtocol.ts imports' }, () => {
  const sources = ['sessionController', 'sessionProtocol', 'voiceAdapter', 'audioCoordinator', 'fixtureAdapter'].map(f => readFileSync(`src/utils/tai/${f}.ts`, 'utf8')).join('\n');
  const imports = [...sources.matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
  assert.deepEqual(imports.filter(i => !/^(\.\/(sessionProtocol|voiceAdapter|audioCoordinator|abortable|geminiLiveConsent|conversationBrains|localModels|brains\/deepBrainNames)|\.\.\/\.\.\/\.\.\/scripts\/tai-native\/(realtime-tools|has-words)\.mjs)$/.test(i)), [], 'the controller layer imports nothing from Test Lab, React, navigation or brokers');
  // v6.8.8.9 s5 (0.3): the brain names read the seated local model's name, so this module imports the profile list (localModels.ts, which imports only the profile JSON): data, no host authority
  const importsOf = (f: string) => [...readFileSync(f, 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]);
  assert.deepEqual(importsOf('src/utils/tai/brains/deepBrainNames.ts'), ['../localModels'], 'v6.8.8.2 Gate F (F4): the one module the protocol reads brain names from imports only the local model profile list');
  // v6.8.8.13 s3 (rule 19): his local-model choice is read where TIA Home reads it too (prefsStore.ts: stored choices, no host authority)
  assert.deepEqual(importsOf('src/utils/tai/localModels.ts'), ['../../../scripts/local-models.json', './prefsStore'], 'and that list imports only the profiles file and his stored choices');
  assert.deepEqual(importsOf('src/utils/tai/prefsStore.ts'), ['../../../scripts/zero-egress.mjs'], 'his stored choices import only the Zero-egress reading');
  assert.deepEqual(importsOf('scripts/zero-egress.mjs'), [], 'which imports nothing');
  assert.deepEqual([...readFileSync('src/utils/tai/conversationBrains.ts', 'utf8').matchAll(/from\s+['"]([^'"]+)['"]/g)].map(m => m[1]), ['./brains/deepBrainNames', './localModels'], 'v6.8.8.8 s8 (X3): the protocol\'s routeChip reads who read a turn from conversationBrains.ts, which imports only the brain names and (v6.8.8.9 s5 0.3) the local model profile list');
  // v6.9 s6 (B3): what a word is, asked by whoever hears him, the launcher too: one line, no imports
  assert.deepEqual(importsOf('scripts/tai-native/has-words.mjs'), []);
  // v6.8.8.10 s3 (Gate B): the one data file the controller reads her realtime tool names from imports nothing (a list and a checker, no host authority)
  assert.deepEqual([...readFileSync('scripts/tai-native/realtime-tools.mjs', 'utf8').matchAll(/^import\s.*from\s+['"]([^'"]+)['"]/gm)].map(m => m[1]), [], 'the realtime tool list imports nothing');
  assert.doesNotMatch(sources, /fetch\(|inferenceFetch|navigateLabPlan|recordLedger|emitTestLabEvent/);
});

finishEvidenceSuite('v6.8.3 P0 — TAI session contract');
