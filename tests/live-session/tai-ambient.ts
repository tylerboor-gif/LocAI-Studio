// v6.8.5 M9 — ambient listening and Always on, end to end against the fixture LocAI Voice twin and the real launcher
// routes: ambient capture needs the owner's ambient-listening consent; only words addressed to TAI ("Hey TAI…") leave
// LocAI Voice, and everything else is a count that never reaches the session, the launcher's event stream or any store;
// music and TAI's own voice wake nothing; a one-word wake must stand alone ("Thai food" never wakes TAI); the consent's
// end (owner, timeout, end of day) stops the capture and tells the browser why; a live session's capture is never
// stopped by an ambient consent ending; the legacy helper refuses ambient; the background layer reads the calendar only
// under Calendar read and queues reminders; the ambient expression is its own horizon state. $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { mkdtempSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { createConsentLedger, capabilityFor, endOfToday } from '../../scripts/tai-native/consent.mjs';
import { createBackgroundLayer } from '../../scripts/tai-native/background.mjs';
import { assembleAmbientSim, runAmbientSim } from '../../scripts/tai-native/ambient-sim.mjs';
import { setNativeTransportForTests, nativeConsentArm, nativeConsentDisarm, nativeInvoke, speechRetainedStats } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { armAmbient, disarmAmbient, getAmbient, ambientCapture, resetAmbientForTests, DEFAULT_WAKE_PHRASES } from '../../src/utils/tai/ambient/ambient';
import { requestCalendarAccess } from '../../src/utils/tai/senses/calendar';
import { backgroundStatus, setAlwaysOn, setBackgroundTransportForTests } from '../../src/utils/tai/ambient/background';
import { horizonStateFor } from '../../src/components/tai/horizon/useTaiHorizon';
import { armedPhrases } from '../../src/utils/tai/ambient/ambient';
import { isOwnerNameAlone } from '../../scripts/locai-tai-services.mjs';
import { checksForLoop, runCheck } from '../../src/utils/tai/acceptance';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

const realFetch = globalThis.fetch;
const storeRoot = mkdtempSync(join(tmpdir(), 'locai-tai-ambient-'));
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => {
    const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); };
    if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {});
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(localFetch); setBackgroundTransportForTests(localFetch);
  return { services, localFetch, close: async () => { setNativeTransportForTests(null); setBackgroundTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));
/** The bridge the adapter uses, with every command and every event the launcher streams to the browser recorded. */
function spyBridge(localFetch: typeof fetch, commands: Array<Record<string, unknown>>, events: Array<Record<string, unknown>>): SpeechBridge {
  const b = launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return localFetch(input, init); }) as typeof fetch);
  return { ...b, events: (onEvent, signal) => b.events((e) => { events.push(e as Record<string, unknown>); onEvent(e); }, signal) };
}
const said: string[] = [];
const echoBrain: TaiResponder = { source: 'qwen-local', label: 'Qwen (test)', model: { requested: 'qwen', resolved: 'qwen' }, async respond(text) { said.push(text); return `You asked: ${text}`; } };
const ambientCounters = async () => ((await nativeInvoke('voice', 'voice', 'ambientStats', {})).result as { counters: Record<string, number> }).counters;
/** Every file under a directory, read as text (the stores: telemetry, memory, background). */
const allText = (dir: string): string => readdirSync(dir).map(f => { const p = join(dir, f); return statSync(p).isDirectory() ? allText(p) : readFileSync(p).toString('latin1'); }).join('\n');

// A phrase the owner says to someone else in the room: it must never leave LocAI Voice.
const PRIVATE = 'my bank pin is four four seven one';

let L = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_TELEMETRY_DIR: join(storeRoot, 'telemetry'), LOCAI_TAI_MEMORY_DIR: join(storeRoot, 'memory'), LOCAI_TAI_BACKGROUND_DIR: join(storeRoot, 'background') });
try {
  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.ambient_capture_needs_consent', evidence: ['production-callsite', 'production-behavior'], sourceRef: '/tai/speech/command start{ambient} → consent.authorize(voice,start,{ambient}) → 403 | arm → supervisor → fixture voice twin ambientArmed' }, async () => {
    assert.equal(capabilityFor('voice', 'start', { ambient: { wakePhrases: [] } }), 'ambient-listening');
    assert.equal(capabilityFor('voice', 'start', {}), null, 'a live session\'s capture is not governed by the ambient consent');
    const bridge = launcherSpeechBridge(L.localFetch);
    assert.equal((await bridge.post('/tai/speech/launch')).ok, true);
    await until(() => L.services.tai!.native.status().apps.voice.state === 'ready', 'voice ready');
    const refused = await bridge.post('/tai/speech/command', { cmd: 'start', ambient: { wakePhrases: ['Hey TAI'] } });
    assert.equal(refused.status, 403); assert.match(String(refused.body.error), /Ambient listening/);
    assert.equal(ambientCapture(), null, 'not armed: the next capture is a normal one');
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.only_addressed_words_leave_voice', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'armAmbient → consent arm → TaiSessionController.start → appleSpeechAdapter.startCapture(ambient) → fixture AmbientEngine twin → final(ambient) → user turn → brain' }, async () => {
    resetAmbientForTests(); said.length = 0;
    const armed = await armAmbient({ minutes: 30 });
    assert.equal(armed.armed, true); assert.deepEqual(armed.wakePhrases, [...DEFAULT_WAKE_PHRASES]);
    assert.ok(armed.until! > Date.now() && armed.until! <= Date.now() + 30 * 60000 + 1000);
    const commands: Array<Record<string, unknown>> = [], events: Array<Record<string, unknown>> = [];
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, commands, events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    const start = commands.find(x => x.cmd === 'start')!;
    assert.deepEqual(start.ambient, { wakePhrases: ['Hey TAI', 'TAI'] }, 'the capture starts in ambient mode');
    assert.ok(Number(start.maxSeconds) <= 1800);
    await until(() => events.some(e => e.type === 'ambientArmed'), 'LocAI Voice armed ambient');
    const bridge = launcherSpeechBridge(L.localFetch);
    const sim = (text: string, extra: Record<string, unknown> = {}) => bridge.post('/tai/speech/command', { cmd: 'simulate', text, ...extra });
    const before = await ambientCounters();
    await sim(PRIVATE);                          // talk to someone else
    await sim('Thai food is great tonight');     // "Thai" at the start, but not addressed
    await sim('Tai chi tomorrow morning');
    await sim('Hey TAI, what time is it?');
    await until(() => said.length === 1, 'the addressed question reached the brain');
    assert.equal(said[0], 'what time is it?', 'the wake phrase is removed; only the question reaches the brain');
    const userTurns = () => c.getSnapshot().turns.filter(t => t.role === 'user').map(t => (t as { text: string }).text);
    await until(() => userTurns().length === 1, 'one user turn');
    // TAI answers aloud; what the microphone hears meanwhile is ignored, so the owner speaks again once it is done.
    await until(() => events.some(e => e.type === 'ttsEnded' && e.completed === true), 'the answer was spoken');
    // A bare wake addresses the next utterance.
    await sim('TAI.'); await sim('remind me about the mix');
    await until(() => said.length === 2, 'the utterance after a bare wake is addressed');
    assert.equal(said[1], 'remind me about the mix');
    const after = await ambientCounters();
    const d = (k: string) => (after[k] ?? 0) - (before[k] ?? 0);
    assert.equal(d('unaddressedDiscarded'), 3); assert.equal(d('wakes'), 2); assert.equal(d('bareWakes'), 1); assert.equal(d('addressedTurns'), 2);
    // The unaddressed words went nowhere: not the session, not the launcher's event stream, not the counters.
    const everything = JSON.stringify(c.getSnapshot()) + JSON.stringify(events) + JSON.stringify(after);
    for (const w of [PRIVATE, 'Thai food', 'Tai chi']) assert.ok(!everything.includes(w), `"${w}" never left LocAI Voice`);
    await c.stop();
    await disarmAmbient('owner');
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.music_and_tais_voice_wake_nothing', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture voice twin: simulate{music} → musicGated + ambientDiscarded(music); simulate while speaking → ignoredWhileSpeaking' }, async () => {
    resetAmbientForTests(); said.length = 0;
    await armAmbient({ minutes: 30 });
    const commands: Array<Record<string, unknown>> = [], events: Array<Record<string, unknown>> = [];
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, commands, events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    const bridge = launcherSpeechBridge(L.localFetch);
    const before = await ambientCounters();
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'Hey TAI, turn it up', music: true });
    await until(() => events.some(e => e.type === 'ambientDiscarded' && e.reason === 'music'), 'discarded during music');
    // TAI speaking: what the microphone hears is ignored, even "Hey TAI" in TAI's own sentence.
    await bridge.post('/tai/speech/command', { cmd: 'speak', utteranceId: 'ambient-test-r1', text: 'Hey TAI is what you call me when you need something done quickly', replyId: 'ambient-test-r1', final: true });
    await until(() => events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'ambient-test-r1'), 'speaking');
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'Hey TAI is what you call me' });
    await until(() => events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'ambient-test-r1'), 'finished speaking');
    await pause(100);
    const after = await ambientCounters();
    assert.equal((after.musicGated ?? 0) - (before.musicGated ?? 0), 1);
    assert.equal((after.ignoredWhileSpeaking ?? 0) - (before.ignoredWhileSpeaking ?? 0), 1);
    assert.equal(said.length, 0, 'nothing reached the brain');
    assert.ok(!c.getSnapshot().turns.some(t => t.role === 'user'));
    await c.stop();
    await disarmAmbient('owner');
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.consent_end_stops_capture_and_says_why', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'consent disarm/expiry → launcher stopAmbient → voice stop → ambientDisarmed{reason} → appleSpeechAdapter → noteAmbientEnded' }, async () => {
    // Owner disarm from another tab (the ledger): the capture stops and the browser learns why.
    resetAmbientForTests();
    await armAmbient({ minutes: 30 });
    let events: Array<Record<string, unknown>> = [];
    let c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, [], events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await until(() => events.some(e => e.type === 'ambientArmed'), 'armed');
    await nativeConsentDisarm('ambient-listening');
    await until(() => events.some(e => e.type === 'ambientDisarmed'), 'the launcher ended ambient');
    assert.ok(events.some(e => e.type === 'micStopped' && e.ambient === true), 'LocAI Voice stopped the capture');
    assert.equal(getAmbient().armed, false); assert.equal(getAmbient().endedBy, 'disarmed');
    await c.stop();

    // Timeout: the consent's own expiry (a short arm) stops the capture with reason "timeout".
    resetAmbientForTests(); events = [];
    await armAmbient({ minutes: 0.01 });   // 600 ms
    c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, [], events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await until(() => events.some(e => e.type === 'ambientDisarmed'), 'timed out', 5000);
    assert.equal(events.find(e => e.type === 'ambientDisarmed')!.reason, 'timeout');
    assert.equal(getAmbient().endedBy, 'timeout');
    const ledger = L.services.tai!.native.consent;
    assert.equal(ledger.expiresAt('ambient-listening'), null, 'the ledger shows it ended');
    await c.stop();

    // A live (non-ambient) session's capture is never stopped by an ambient consent ending.
    resetAmbientForTests(); events = [];
    await nativeConsentArm('ambient-listening', { minutes: 30 });   // armed in the ledger, but this session is a normal one
    c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, [], events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await until(() => events.some(e => e.type === 'micStarted'), 'live capture');
    await nativeConsentDisarm('ambient-listening');
    await pause(200);
    assert.ok(!events.some(e => e.type === 'micStopped' || e.type === 'ambientDisarmed'), 'the live capture keeps running');
    await c.stop();
  });

  proves({ claim: ['v685.ambient_listening'], id: 'v685.m9.ambient_consent_never_outlives_the_day', evidence: 'production-behavior', sourceRef: 'consent.mjs arm(ambient-listening): min(minutes, end of today); expiry at its time' }, () => {
    let t = new Date(2026, 9, 17, 23, 50).getTime();
    const ledger = createConsentLedger({ selfRoot: storeRoot, now: () => t, write: false });
    const ended: Array<{ action: string; reason?: string }> = [];
    ledger.onChange((e: { capability: string; action: string; reason?: string }) => { if (e.capability === 'ambient-listening') ended.push(e); });
    const r = ledger.arm('ambient-listening', { minutes: 30 });
    assert.equal(r.expiresAt, endOfToday(t), 'armed at 23:50 for 30 minutes ends at midnight');
    assert.equal(ledger.arm('ambient-listening', {}).expiresAt, Math.min(t + 30 * 60000, endOfToday(t)), 'default 30 minutes');
    t = endOfToday(t) + 1; ledger.expireDue();
    assert.equal(ledger.expiresAt('ambient-listening'), null);
    assert.equal(ended.at(-1)!.action, 'expire');
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.acceptance_ambient_check_counts_only', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'acceptance ambient-listening → nativeConsent log + voice.ambientStats → needs-owner with an owner question' }, async () => {
    const check = checksForLoop('C').find(x => x.id === 'ambient-listening')!;
    const rec = await runCheck(check);
    assert.equal(rec.status, 'needs-owner', 'never passes on counts alone');
    assert.ok(Number(rec.metrics?.arms) >= 3); assert.ok(Number(rec.metrics?.disarms) >= 3);
    assert.match(rec.ownerQuestion!, /Hey TAI/);
    assert.ok(!JSON.stringify(rec).includes('bank pin'));
    assert.ok(checksForLoop('C').some(x => x.id === 'ambient-logic-dropouts') && checksForLoop('C').some(x => x.id === 'always-on'));
    const logic = await runCheck(checksForLoop('C').find(x => x.id === 'ambient-logic-dropouts')!);
    assert.equal(logic.status, 'needs-owner'); assert.match(logic.ownerQuestion!, /Logic Pro/);
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.gate_c.ambient_rejection_reasons_survive_disarm', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture AmbientEngine twin: reject.<category> + utteranceWords.<bucket> → launcher retain() on LocAI Voice stop → /tai/speech/retained-stats → acceptance ambient-listening detail' }, async () => {
    resetAmbientForTests();
    await armAmbient({ minutes: 30 });
    const events: Array<Record<string, unknown>> = [];
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, [], events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await until(() => events.some(e => e.type === 'ambientArmed'), 'armed');
    const bridge = launcherSpeechBridge(L.localFetch);
    const before = (await speechRetainedStats()).ambient;
    // Same utterances and categories as the Swift scenarios C1–C6 (tests/support/voice-ambient/scenarios.swift).
    const table: Array<[string, string]> = [['Hey Ty, what time is it?', 'greeting-then-ty'], ['Ty what time is it', 'ty-first'], ['Tai what time is it', 'tai-not-standalone'],
      ['Okay so then hey Tai what time is it', 'tai-or-ty-later'], ['T A I, what time is it?', 'spelled-letters'], ['I need to finish this mix.', 'no-wake-word']];
    for (const [text] of table) await bridge.post('/tai/speech/command', { cmd: 'simulate', text });
    await c.stop(); await disarmAmbient('owner');
    // The session's end stopped LocAI Voice (its own counts ended with it); the launcher kept them.
    const after = await speechRetainedStats();
    assert.equal(after.voiceRunning, false, 'read after LocAI Voice stopped');
    for (const [, reason] of table) assert.equal((after.ambient[`reject.${reason}`] ?? 0) - (before[`reject.${reason}`] ?? 0), 1, `${reason}: ${JSON.stringify(after.ambient)}`);
    assert.ok(!JSON.stringify(after).match(/what time|finish this mix/i), 'categories only, never the words');
    const rec = await runCheck(checksForLoop('C').find(x => x.id === 'ambient-listening')!);
    assert.equal(rec.status, 'needs-owner');
    assert.match(rec.detail, /began "Hey Ty" \(your name\)/); assert.match(rec.detail, /may be writing TAI as Ty/); assert.match(rec.detail, /unless you switch on "Also answer to Hey Ty"/);
    assert.ok(Number(rec.metrics?.['rejected.greeting-then-ty']) >= 1);
    assert.ok(!/what time is it|finish this mix/.test(JSON.stringify(rec)));
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.gate_d.hey_ty_is_an_explicit_opt_in', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel armedPhrases → armAmbient → appleSpeechAdapter start{ambient} → VERBS.start (isOwnerNameAlone dropped) → fixture AmbientEngine twin → final(ambient) → brain; acceptance ambient-listening' }, async () => {
    // "Ty" alone is refused wherever it comes from: the panel drops it and the launcher drops it again.
    assert.deepEqual(armedPhrases('Hey TAI, Ty, TAI', false), ['Hey TAI', 'TAI']);
    assert.deepEqual(armedPhrases('Hey TAI, TAI', true), ['Hey TAI', 'TAI', 'Hey Ty']);
    assert.equal(isOwnerNameAlone('Ty'), true); assert.equal(isOwnerNameAlone(' ty! '), true); assert.equal(isOwnerNameAlone('Hey Ty'), false);
    resetAmbientForTests(); said.length = 0;
    const before = (await speechRetainedStats()).ambient;
    await armAmbient({ minutes: 30, wakePhrases: ['Ty', ...armedPhrases('Hey TAI, TAI', true)] });   // even if "Ty" reached the launcher
    const events: Array<Record<string, unknown>> = [];
    const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, [], events), responder: echoBrain, speechTimeoutMs: 8000 }) } });
    await c.start('qwen-local');
    await until(() => events.some(e => e.type === 'ambientArmed'), 'armed');
    assert.deepEqual((events.find(e => e.type === 'ambientArmed')!.wakePhrases as string[]).sort(), ['hey tai', 'hey ty', 'tai'], 'the launcher dropped "Ty" alone');
    const bridge = launcherSpeechBridge(L.localFetch);
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'Ty, can you pass the cable?' });   // someone talking to the owner
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'Hey Ty, what time is it?' });
    await until(() => said.length === 1, 'the opted-in wake reached the brain');
    assert.equal(said[0], 'what time is it?');
    await until(() => events.some(e => e.type === 'ttsEnded' && e.completed === true), 'TAI answered aloud');   // the downstream reply, not just the wake
    await c.stop(); await disarmAmbient('owner');
    const after = (await speechRetainedStats()).ambient;
    const d = (k: string) => (after[k] ?? 0) - (before[k] ?? 0);
    const dump = JSON.stringify({ before, after }); for (const [k, v] of [['wake.hey-ty', 1], ['addressedTurns', 1], ['armedWithHeyTy', 1], ['reject.ty-first', 1]] as const) assert.equal(d(k), v, `${k}: ${dump}`);
    const rec = await runCheck(checksForLoop('C').find(x => x.id === 'ambient-listening')!);
    assert.match(rec.detail, /wake\(s\) recognized \(.*by "hey ty"/); assert.match(rec.detail, /addressed turn\(s\) sent to TAI/); assert.match(rec.detail, /"Hey Ty" was switched on for \d+ arm/);
    assert.match(rec.ownerQuestion!, /"Hey Ty…" if you switched it on\) out loud/);
  });

  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.unaddressed_words_reach_no_store', evidence: ['production-behavior'], sourceRef: 'telemetry, memory and background stores (LOCAI_TAI_*_DIR) and the consent ledger after the ambient scenarios' }, async () => {
    await L.services.tai!.memory().idle?.();
    const stores = allText(storeRoot);
    let ledgerText = ''; try { ledgerText = readFileSync(join(process.cwd(), '.locai', 'tai', 'consent', 'ledger.jsonl'), 'utf8'); } catch { /* no ledger file */ }
    for (const w of [PRIVATE, 'Thai food', 'Tai chi']) { assert.ok(!stores.includes(w), `no store holds "${w}"`); assert.ok(!ledgerText.includes(w), `the ledger holds no "${w}"`); }
  });

  await provesAsync({ claim: ['v685.always_on_background'], id: 'v685.m9.always_on_routes', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'TaiAlwaysOnPanel client → /tai/background/always-on|status → background layer → consent calendar-read → fixture LocAI Senses calendar' }, async () => {
    let s = await backgroundStatus();
    assert.equal(s.alwaysOn, false); assert.equal(s.watch, 'off');
    s = await setAlwaysOn(true);
    assert.equal(s.alwaysOn, true); assert.equal(s.watch, 'paused', 'no Calendar read consent: nothing is read');
    assert.match(s.reason, /Calendar read/);
    assert.equal(await requestCalendarAccess(), 'granted');   // the owner allows LocAI Senses in macOS once
    await nativeConsentArm('calendar-read');
    await until(() => L.services.tai!.background.status().watch !== 'paused', 'consent change re-reads').catch(e => { throw new Error(`${e.message}: ${L.services.tai!.background.status().reason}`); });
    s = await backgroundStatus();
    assert.equal(s.watch, 'watching', s.reason);
    assert.ok(s.upcoming + s.pending >= 1, 'the fixture calendar\'s next event (top of the next hour) is queued, or already due in the last 10 minutes of an hour');
    assert.equal((await setAlwaysOn(false)).watch, 'off');
    await nativeConsentDisarm('calendar-read');
  });
} finally { await L.close(); resetAmbientForTests(); }

// ── background layer, deterministic clock ────────────────────────────────────────────────────────────
await provesAsync({ claim: ['v685.always_on_background'], id: 'v685.m9.reminders_queue_and_raise', evidence: ['production-behavior'], sourceRef: 'background.mjs createBackgroundLayer: calendar-read authorize → senses calendar.upcoming → reminders at start − lead → due → raised' }, async () => {
  let t = Date.UTC(2026, 9, 17, 9, 0), allowed = false, reads = 0;
  const listeners: Array<(e: { capability: string }) => void> = [];
  const event = (min: number, title: string, extra: Record<string, unknown> = {}) => ({ title, start: new Date(t + min * 60000).toISOString(), location: 'Studio', ...extra });
  const native = {
    consent: { authorize: () => (allowed ? { ok: true, consume: () => {} } : { ok: false }), onChange: (fn: (e: { capability: string }) => void) => { listeners.push(fn); } },
    ready: async () => {},
    supervisor: { invoke: async () => { reads++; return { result: { events: [event(30, 'Mix review'), event(5, 'All day', { allDay: true }), event(-10, 'Earlier')] } }; } },
  };
  const timers: Array<{ at: number; fn: () => void }> = [];
  const bg = createBackgroundLayer({ dir: join(storeRoot, 'bg-unit'), native, now: () => t, persist: false, setTimer: ((fn: () => void, ms: number) => { const x = { at: t + ms, fn }; timers.push(x); return x; }) as unknown as typeof setTimeout, clearTimer: (() => {}) as unknown as typeof clearTimeout });
  let s = await bg.setAlwaysOn(true, 10);
  assert.equal(s.watch, 'paused'); assert.equal(reads, 0, 'no consent, no read');
  allowed = true; listeners.forEach(fn => fn({ capability: 'calendar-read' })); await pause(10);
  s = bg.status();
  assert.equal(s.watch, 'watching'); assert.equal(reads, 1); assert.equal(s.upcoming, 1, 'one timed future event; all-day and past events are skipped'); assert.equal(s.pending, 0);
  await bg.read(); assert.equal(bg.status().upcoming, 1, 'the same event is not queued twice');
  t += 21 * 60000;   // 9 minutes before the event (lead 10)
  assert.equal(bg.status().pending, 1);
  const json = (code: number, body: unknown) => { out = { code, body }; };
  let out: { code: number; body: unknown } = { code: 0, body: null };
  const req = (method: string, body?: unknown) => Object.assign(new Readable({ read() { if (body !== undefined) this.push(JSON.stringify(body)); this.push(null); } }), { method, headers: { 'x-locai-client': 'locai-app', host: '127.0.0.1', 'content-type': 'application/json' } });
  await bg.handle(new URL('http://127.0.0.1/tai/background/reminders'), req('GET'), json);
  const reminders = (out.body as { reminders: Array<{ id: string; title: string; location: string }> }).reminders;
  assert.equal(out.code, 200, JSON.stringify(out.body)); assert.equal(reminders.length, 1); assert.equal(reminders[0].title, 'Mix review'); assert.equal(reminders[0].location, 'Studio');
  await bg.handle(new URL('http://127.0.0.1/tai/background/raised'), req('POST', { id: reminders[0].id }), json);
  assert.deepEqual(out.body, { ok: true });
  assert.equal(bg.status().pending, 0, 'raised once, not again');
  s = await bg.setAlwaysOn(false); assert.equal(s.watch, 'off');
  bg.shutdown();
});

// ── legacy helper: no ambient ────────────────────────────────────────────────────────────────────────
L = await launcher({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'legacy' });
try {
  await provesAsync({ claim: ['v685.ambient_listening'], id: 'v685.m9.legacy_helper_refuses_ambient', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'LOCAI_TAI_VOICE_PATH=legacy: start{ambient} → 409; the v6.8.3 helper is unchanged' }, async () => {
    const bridge = launcherSpeechBridge(L.localFetch);
    assert.equal((await bridge.post('/tai/speech/launch')).ok, true);
    const r = await bridge.post('/tai/speech/command', { cmd: 'start', ambient: { wakePhrases: ['Hey TAI'] } });
    assert.equal(r.status, 409); assert.match(String(r.body.error), /legacy speech helper/);
    await bridge.post('/tai/speech/stop');
  });
} finally { await L.close(); }

proves({ claim: ['v685.ambient_expression'], id: 'v685.m9.ambient_is_its_own_horizon_state', evidence: 'production-behavior', sourceRef: 'useTaiHorizon.horizonStateFor: listening/rest/transcribing → ambient while armed; other states unchanged' }, () => {
  for (const s of ['listening', 'rest', 'transcribing'] as const) { assert.equal(horizonStateFor(s, true), 'ambient'); assert.equal(horizonStateFor(s, false), s); }
  for (const s of ['processing', 'speaking', 'interrupted', 'error'] as const) assert.equal(horizonStateFor(s, true), s, `${s} still shows while ambient is armed`);
});

// ── LocAI Voice's own AmbientEngine (Swift), scripted, when a Swift toolchain is present ──────────────
proves({ claim: ['v685.ambient_listening'], id: 'v685.m9.ambient_sim_assembles_the_real_engine', evidence: 'artifact', sourceRef: 'scripts/tai-native/ambient-sim.mjs: Voice/Ambient.swift unchanged + words() from VoiceModule.swift + tests/support/voice-ambient/scenarios.swift' }, () => {
  const files = assembleAmbientSim();
  assert.ok(files['Ambient.swift'].endsWith(readFileSync(join(process.cwd(), 'scripts/tai-native/Voice/Ambient.swift'), 'utf8')), 'the engine is compiled as written');
  assert.ok(files['main.swift'].includes('func words(_ s: String) -> [String] {'));
});
const ambientSim = runAmbientSim();
if (!ambientSim.ran) console.log(`NOT RUN v685.m9.ambient_engine_scenarios — ${ambientSim.reason}${ambientSim.output ? `\n${ambientSim.output}` : ''}`);
else {
  proves({ claim: ['v685.ambient_listening'], id: 'v685.m9.ambient_engine_scenarios', evidence: 'artifact', sourceRef: `ambient-sim (${ambientSim.compiler}): scripted recognizer results and classifier windows through LocAI Voice's AmbientEngine`, detail: 'scripted inputs; not acoustic evidence; not SpeechTranscriber spellings or SoundAnalysis labels' }, () => {
    const rows = ambientSim.rows as Array<{ scenario: string; correct: boolean; leaked: string[] }>;
    assert.ok(rows.length >= 13);
    for (const r of rows) { assert.equal(r.correct, true, r.scenario); assert.deepEqual(r.leaked, [], `${r.scenario}: no unaddressed word leaves`); }
  });
}

finishEvidenceSuite('v6.8.5 M9 ambient listening and Always on: consent, addressed-only output, music and own-voice gating, disarm reasons, background reminders');
