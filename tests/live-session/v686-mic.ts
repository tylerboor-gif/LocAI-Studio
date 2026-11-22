// v6.8.6 Gate E — TAI's microphone picker and echo-cancellation test. (1) InputChoice.swift really compiled and run
// (Linux simulation). (2) Through the real launcher and the fixture LocAI Voice twin: listing inputs (System default
// first, then real names, iPhone included), the chosen input and the echo test sent at the next mic start, a missing
// device falling back to the system default (recorded, not silent), a device lost mid-session switching to the default
// without ending the session, and a voice-processing/device combination LocAI Voice reports it cannot honour being
// disabled with its reason. (3) Voice phrases, persistence and the picker popover. Native behaviour (Core Audio,
// Continuity, voice processing) is owner-Mac smoke (Gate S). $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { runVoiceInputSim } from '../../scripts/tai-native/voice-input-sim.mjs';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createAppleSpeechAdapter, launcherSpeechBridge, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { listMicInputs, loadMicPrefs, chooseMic, setEchoCancellation, micStartFields, echoBlockedFor, resetMicPrefsForTests, type MicInput } from '../../src/utils/tai/micPrefs';
import { micChoiceRequest, withMicChoice } from '../../src/utils/tai/micIntent';
import { MicPill } from '../../src/components/TaiMicPill';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { proves, provesAsync, provesRan, finishEvidenceSuite } from '../support/evidence';

const sim = runVoiceInputSim();
provesRan({ claim: ['v686.mic_picker'], id: 'v686.e.input_choice_sim', evidence: 'artifact', sourceRef: `voice-input-sim (${sim.compiler}): Voice/InputChoice.swift unchanged + tests/support/voice-input/scenarios.swift`, detail: 'Linux simulation of the decisions; Core Audio is owner-Mac smoke' }, sim.ran, sim.reason, () => {
  // v6.8.8 Gate A2 (A2-1): the expected rows are the row() calls written in scenarios.swift, in order, so a row added there
  // (Gate A's E11b, A2-4's channel rows) needs no count edited here, and a run that stops early still fails. Was a fixed
  // 15, which stopped this test before its row loop on the sandbox Mac once E11b made 16 (CI runs 45042345118, 45047134278).
  const written = [...readFileSync('tests/support/voice-input/scenarios.swift', 'utf8').matchAll(/^row\("([^"]+)"/gm)].map(x => x[1]);
  assert.ok(written.length >= 15, `scenarios.swift rows found: ${written.length}`);
  assert.deepEqual((sim.rows as Array<{ scenario: string }>).map(r => r.scenario), written, 'every written row ran, in order');
  for (const r of sim.rows as Array<{ scenario: string; correct: boolean }>) assert.equal(r.correct, true, r.scenario);
});

const realFetch = globalThis.fetch;
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  setNativeTransportForTests(localFetch);
  return { services, localFetch, close: async () => { setNativeTransportForTests(null); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
function spyBridge(localFetch: typeof fetch, commands: Array<Record<string, unknown>>): SpeechBridge {
  return launcherSpeechBridge((async (input: RequestInfo | URL, init?: RequestInit) => { if (String(input).endsWith('/speech/command') && init?.body) commands.push(JSON.parse(String(init.body))); return localFetch(input, init); }) as typeof fetch);
}
const brain: TaiResponder = { source: 'qwen-local', label: 'q', async respond(t) { return `ok ${t}`; } };
const env = (behave = '') => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave } : {}) });
async function session(L: Awaited<ReturnType<typeof launcher>>, commands: Array<Record<string, unknown>>) {
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge: spyBridge(L.localFetch, commands), responder: brain, speechTimeoutMs: 8000 }) } });
  await c.start('qwen-local'); await until(() => c.getSnapshot().captureActive, 'capturing');
  return c;
}

let L = await launcher(env());
try {
  await provesAsync({ claim: ['v686.mic_picker'], id: 'v686.e.list_choose_and_start_fields', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'listMicInputs → /tai/native/invoke voice.inputs; appleSpeechAdapter.startCapture → VERBS.start(inputUID, voiceProcessing) → fixture twin micStarted.input' }, async () => {
    resetMicPrefsForTests();
    const { inputs, systemDefault } = await listMicInputs();
    assert.deepEqual(inputs.map(i => [i.name, i.kind]), [['Studio Interface (fixture)', 'usb'], ['iPhone Microphone (fixture)', 'iphone']]);
    assert.equal(systemDefault, 'fixture-usb-interface');
    assert.deepEqual(micStartFields(), {}, 'defaults: System default, echo cancellation off');
    let commands: Array<Record<string, unknown>> = [];
    let c = await session(L, commands);
    assert.equal(commands.find(x => x.cmd === 'start')!.inputUID, undefined); assert.equal(loadMicPrefs().lastCapture?.reason, 'system-default');
    await c.stop();
    chooseMic('fixture-iphone-mic', 'iPhone Microphone (fixture)'); setEchoCancellation(true);
    commands = []; c = await session(L, commands);
    const start = commands.find(x => x.cmd === 'start')!;
    assert.equal(start.inputUID, 'fixture-iphone-mic'); assert.equal(start.voiceProcessing, true, 'both apply at the next mic start');
    assert.equal(loadMicPrefs().lastCapture?.uid, 'fixture-iphone-mic'); assert.equal(loadMicPrefs().lastCapture?.voiceProcessing.enabled, true);
    // Mid-session: the iPhone walks away. TAI keeps listening on the system default, says so, and (round 5) KEEPS the
    // owner's preference: the restart asks for the iPhone again and LocAI Voice reports the fallback honestly.
    commands.length = 0;
    await launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', deviceLost: true });
    await until(() => commands.filter(x => x.cmd === 'start').length === 1 && c.getSnapshot().captureActive, 'restarted after the loss');
    assert.equal(commands.find(x => x.cmd === 'start')!.inputUID, 'fixture-iphone-mic', 'the preference is retried, not dropped');
    assert.notEqual(c.getSnapshot().state, 'error', 'the session goes on'); assert.equal(c.getSnapshot().error, undefined);
    let p = loadMicPrefs();
    assert.equal(p.inputUID, 'fixture-iphone-mic', 'the preference survives the fallback');
    assert.deepEqual(p.fallbacks.map(f => [f.from, f.reason]), [['fixture-iphone-mic', 'disconnected'], ['fixture-iphone-mic', 'not-available']]);
    assert.equal(p.lastCapture?.reason, 'not-available'); assert.equal(p.lastCapture?.uid, 'fixture-usb-interface', 'the capture says it is the default, not the iPhone');
    await c.stop();
    // The iPhone comes back: the next session uses it again without the owner re-choosing it (explicit route: it is not
    // the default here), and audio streaming is only recorded once the helper says real audio reached the recognizer.
    await launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', deviceBack: true });
    commands = []; c = await session(L, commands);
    p = loadMicPrefs();
    assert.equal(p.lastCapture?.uid, 'fixture-iphone-mic'); assert.equal(p.lastCapture?.reason, 'selected'); assert.equal(p.lastCapture?.route, 'explicit');
    await until(() => loadMicPrefs().lastCapture?.streaming === true, 'streaming confirmed by micStreaming');
    await c.stop();
    // A chosen device that is not there at start falls back too, says so, and is kept as the preference.
    chooseMic('fixture-gone', 'Old Mic');
    commands = []; c = await session(L, commands);
    assert.equal(loadMicPrefs().lastCapture?.reason, 'not-available'); assert.equal(loadMicPrefs().fallbacks.at(-1)?.from, 'fixture-gone'); assert.equal(loadMicPrefs().inputUID, 'fixture-gone');
    await c.stop();
  });
} finally { await L.close(); }

L = await launcher(env('mic-vp-override'));
try {
  await provesAsync({ claim: ['v686.echo_test'], id: 'v686.e.blocked_combination_disabled_with_reason', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture twin voiceProcessing.overridesDevice → noteMicCapture → echoBlockedFor → micStartFields' }, async () => {
    resetMicPrefsForTests(); await listMicInputs();
    chooseMic('fixture-iphone-mic', 'iPhone Microphone (fixture)'); setEchoCancellation(true);
    let commands: Array<Record<string, unknown>> = [];
    let c = await session(L, commands);
    assert.equal(loadMicPrefs().lastCapture?.voiceProcessing.enabled, false, 'not pretended');
    assert.match(String(echoBlockedFor('fixture-iphone-mic')), /replaced the chosen microphone/);
    await c.stop();
    commands = []; c = await session(L, commands);
    assert.equal(commands.find(x => x.cmd === 'start')!.voiceProcessing, undefined, 'the blocked combination is not requested again');
    assert.equal(commands.find(x => x.cmd === 'start')!.inputUID, 'fixture-iphone-mic', 'the owner keeps their microphone');
    await c.stop();
    chooseMic(null); assert.deepEqual(micStartFields(), { voiceProcessing: true }, 'echo cancellation still works with the system default');
  });
} finally { await L.close(); }

/* Owner-Mac round 3: with the iPhone microphone chosen, the phone's microphone stayed on but TAI heard nothing and said
   nothing. LocAI Voice now converts from the device's own format (the cause) and reports no audio plainly (the guard). */
L = await launcher(env('mic-iphone-silent'));
try {
  await provesAsync({ claim: ['v686.mic_picker'], id: 'v686.e.silent_input_is_said_not_hidden', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture twin input-silent (twin of the Listener.start 5 s watchdog) → appleSpeechAdapter error → session error' }, async () => {
    resetMicPrefsForTests(); await listMicInputs();
    chooseMic('fixture-iphone-mic', 'iPhone Microphone (fixture)');
    const c = await session(L, []);
    await until(() => /received no audio/.test(String(c.getSnapshot().error?.reason ?? '')), 'the session says the microphone sends no audio');
    assert.equal(loadMicPrefs().lastCapture?.streaming, false, 'an engine that started without audio is never recorded as streaming');
    await c.stop();
  });
} finally { await L.close(); }

/* Owner-Mac round 4 (planner corrective): a tap delivers its INSTALL format, so round 3's rebuild could never fire; the
   tap had been installed with a format read before the engine was prepared (possibly the previous device's). */
/* Owner-Mac round 5 (final corrective). Round 4 evidence: System default with the iPhone as macOS's input worked (67 tap
   buffers, 107,148 frames, 21 results); the explicit iPhone stayed bound but ran at 48 kHz against a node still at 44.1 kHz
   and the tap never fired. */
L = await launcher(env('mic-iphone-default'));
try {
  await provesAsync({ claim: ['v686.mic_picker'], id: 'v686.e.preferred_iphone_that_is_default_uses_default_path', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'micStartFields → VERBS.start(inputUID) → fixture twin of resolveCaptureRoute → noteMicCapture(route)' }, async () => {
    resetMicPrefsForTests(); const { systemDefault } = await listMicInputs();
    assert.equal(systemDefault, 'fixture-iphone-mic', 'the iPhone is macOS\'s input here');
    chooseMic('fixture-iphone-mic', 'iPhone Microphone (fixture)');
    const commands: Array<Record<string, unknown>> = []; const c = await session(L, commands);
    assert.equal(commands.find(x => x.cmd === 'start')!.inputUID, 'fixture-iphone-mic', 'the owner\'s preference is what TAI asks for');
    const cap = loadMicPrefs().lastCapture!;
    assert.equal(cap.route, 'preferred-is-default', 'no device override: the proven default path'); assert.equal(cap.uid, 'fixture-iphone-mic'); assert.equal(cap.reason, 'selected');
    assert.equal(loadMicPrefs().inputUID, 'fixture-iphone-mic', 'the picker keeps showing the iPhone');
    await c.stop();
    chooseMic(null); const c2 = await session(L, []);
    assert.equal(loadMicPrefs().lastCapture?.route, 'system-default', 'System default stays its own preference: it follows macOS');
    await c2.stop();
  });
} finally { await L.close(); }

proves({ claim: ['v686.mic_picker'], id: 'v686.e.route_fresh_graph_validated_bounded_recovery', evidence: 'source-static', sourceRef: 'Voice/VoiceModule.swift start / openInputGraph / reopenInput / observeConfiguration / watchForSilence / onBuffer (decisions: InputChoice.swift, sim E12–E15)' }, () => {
  const src = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
  const fn = (name: string) => { const i = src.indexOf(`    func ${name}(`); assert.ok(i >= 0, name); return src.slice(i, src.indexOf('\n    }\n', i)); };
  const start = fn('start'), graph = fn('openInputGraph'), reopen = fn('reopenInput'), observe = fn('observeConfiguration'), silence = fn('watchForSilence'), onBuffer = fn('onBuffer');
  // (1)(2)(3) the route is resolved before any engine; only an explicit route sets a device, on a fresh engine.
  assert.ok(start.indexOf('resolveCaptureRoute(') < start.indexOf('openInputGraph('), 'route first');
  assert.doesNotMatch(start, /selectEngineInput\(/, 'start never sets a device itself');
  assert.match(graph, /^ {4}func openInputGraph[^\n]*\n(?:[^\n]*\n){0,1}\s+engine = AVAudioEngine\(\)/, 'every graph is a fresh engine');
  assert.match(graph, /if let uid = route\.deviceToSet \{\s+g\.inputError = selectEngineInput\(engine, uid: uid\)/, 'only an explicit route sets the device');
  const order = ['selectEngineInput(engine, uid: uid)', 'alignInputClientRate(engine)', 'engine.prepare()', 'inputFormatValid(', 'installTap(onBus: 0, bufferSize: 4096, format: nil)'];
  const at = order.map(t => graph.indexOf(t)); assert.ok(at.every(i => i >= 0), JSON.stringify(at)); assert.deepEqual([...at].sort((a, b) => a - b), at, 'select → align → prepare → validate → tap(nil)');
  assert.match(graph, /"input-format-unsupported"/); assert.match(graph, /"input-not-bound"/);
  // (4) engine started ≠ streaming: micStreaming only after a real yield.
  assert.ok(onBuffer.indexOf('input?.yield(') < onBuffer.indexOf('emit("micStreaming"'), 'streaming is claimed after PCM reached the recognizer');
  assert.doesNotMatch(start, /emit\("micStreaming"/, 'start never claims streaming');
  assert.match(onBuffer, /AVAudioConverter\(from: buffer\.format, to: target\)/, 'conversion only from genuine buffers');
  // (5) bounded recovery for the SAME preferred microphone; no loops.
  assert.match(reopen, /resolveCaptureRoute\(requested: route\.preferredUID,/, 'recovery re-resolves the same preferred microphone');
  assert.match(reopen, /guard next\.effective != "unavailable" else \{ return false \}/, 'never another physical microphone');
  assert.match(silence, /silentInputAction\(recoveriesUsed: self\.recoveries\) == "recover"/); assert.match(silence, /"code": "input-silent"/);
  assert.match(observe, /self\.reroutes < MAX_REROUTES/);
  // Observers: one at a time, after the engine runs, removed on stop and before a reopen (round 2).
  assert.ok(start.indexOf('try engine.start()') < start.indexOf('observeConfiguration(target: target)'), 'observer after the engine runs');
  assert.match(observe, /if let old = configObserver \{ NotificationCenter\.default\.removeObserver\(old\) \}/);
  assert.equal((src.match(/addObserver\(forName: \.AVAudioEngineConfigurationChange/g) ?? []).length, 1);
  assert.match(reopen, /if let o = configObserver \{ NotificationCenter\.default\.removeObserver\(o\); configObserver = nil \}/);
  const stopFn = src.slice(src.indexOf('    func stop(reason: String) async {'), src.indexOf('\n    }\n', src.indexOf('    func stop(reason: String) async {')));
  assert.match(stopFn, /if let o = configObserver \{ NotificationCenter\.default\.removeObserver\(o\); configObserver = nil \}/);
  assert.match(src, /out\["capture"\] = listener\.diagnostics\(\)/);
});

const inputs: MicInput[] = [{ uid: 'usb', name: 'Studio Interface', kind: 'usb', isDefault: true, channels: 2 }, { uid: 'phone', name: 'Ty’s iPhone Microphone', kind: 'iphone', isDefault: false, channels: 1 }];
proves({ claim: ['v686.mic_picker'], id: 'v686.e.voice_phrases', evidence: 'production-behavior', sourceRef: 'micIntent.micChoiceRequest' }, () => {
  assert.deepEqual(micChoiceRequest('use my iPhone mic', inputs), { uid: 'phone', name: 'Ty’s iPhone Microphone' });
  assert.deepEqual(micChoiceRequest('Hey TAI, use the default mic', inputs), { uid: null });
  assert.deepEqual(micChoiceRequest('switch to the studio interface microphone', inputs), { uid: 'usb', name: 'Studio Interface' });
  assert.match(String((micChoiceRequest('use the Mac mic', inputs) as { none: string }).none), /no built-in microphone/, 'a Mac mini has none, and TAI says so');
  assert.deepEqual(micChoiceRequest('use the usb mic', [...inputs, { uid: 'u2', name: 'Other USB', kind: 'usb', isDefault: false, channels: 1 }]), { ambiguous: ['Studio Interface', 'Other USB'] });
  assert.equal(micChoiceRequest('what is a dynamic mic', inputs), null);
});

await provesAsync({ claim: ['v686.mic_picker'], id: 'v686.e.voice_choice_turn_and_persistence', evidence: ['production-behavior'], sourceRef: 'withMicChoice → chooseMic → localStorage; next start fields' }, async () => {
  resetMicPrefsForTests();
  const t = withMicChoice(brain, { list: async () => ({ inputs, systemDefault: 'usb' }) });
  const out = await t.respond('use my iPhone mic', { turnIndex: 1 });
  assert.match(out, /I’ll use Ty’s iPhone Microphone from the next time the mic starts/); assert.match(out, /Mac’s own input setting stays/);
  const stored = JSON.parse(localStorage.getItem('locai:tai:mic:v1')!);
  assert.equal(stored.inputUID, 'phone'); assert.equal(stored.echoCancellation, false);
  assert.equal(await t.respond('tell me a joke', { turnIndex: 3 }), 'ok tell me a joke', 'other turns pass through');
});

await provesAsync({ claim: ['v686.mic_picker', 'v686.echo_test'], id: 'v686.e.picker_popover', evidence: ['production-mount', 'production-behavior'], sourceRef: 'MicPill (voice-picker popover family) over micPrefs' }, async () => {
  resetMicPrefsForTests();
  setNativeTransportForTests((async () => new Response(JSON.stringify({ t: 'result', result: { inputs, systemDefault: 'usb' }, receipt: null }) + '\n', { status: 200 })) as typeof fetch);
  const host = document.createElement('div'); document.body.appendChild(host);
  const root = createRoot(host);
  const click = async (el: Element | null | undefined) => { assert.ok(el, 'element present'); await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await new Promise(r => setTimeout(r, 15)); }); };
  try {
    await act(async () => root.render(React.createElement(MicPill, { live: true })));
    const pill = host.querySelector('[data-tai-mic-picker] button')!;
    assert.equal(pill.textContent, 'Mic · System default ▾');
    await click(pill);
    const popup = document.querySelector('[data-tai-mic-popup]')!;
    assert.ok(popup, 'an anchored popover, portalled like the voice picker');
    const options = [...popup.querySelectorAll('[role="option"]')].map(o => o.textContent);
    assert.deepEqual(options, ['System default', 'Studio Interface · system default', 'Ty’s iPhone Microphone · iPhone'], 'System default first, then real names');
    assert.match(popup.textContent!, /Changes apply the next time the mic starts/);
    assert.match(popup.textContent!, /Echo cancellation · Test/); assert.match(popup.textContent!, /may lower other audio/);
    await click([...popup.querySelectorAll('[role="option"]')][2]);
    assert.equal(loadMicPrefs().inputUID, 'phone'); assert.equal(host.querySelector('[data-tai-mic-picker] button')!.textContent, 'Mic · Ty’s iPhone Microphone ▾');
    // A combination LocAI Voice reported it cannot honour is disabled with its reason.
    const prefs = loadMicPrefs();
    resetMicPrefsForTests(); localStorage.setItem('locai:tai:mic:v1', JSON.stringify({ ...prefs, blockedWithEcho: { phone: 'Echo cancellation replaced the chosen microphone on this Mac, so this combination is not used.' } }));
    setEchoCancellation(true);
    await click(host.querySelector('[data-tai-mic-picker] button'));
    // v6.8.8 Gate C: Echo cancellation is the shared Toggle (it was a raw checkbox); disabled and off the same way.
    const box = document.querySelector('[data-tai-mic-popup] [role="switch"]') as HTMLButtonElement;
    assert.equal(box.disabled, true); assert.equal(box.getAttribute('aria-checked'), 'false');
    assert.match(document.querySelector('[data-tai-mic-popup]')!.textContent!, /replaced the chosen microphone/);
  } finally { await act(async () => root.unmount()); host.remove(); setNativeTransportForTests(null); }
  chooseMic('phone', 'Ty’s iPhone Microphone');
  assert.equal(loadMicPrefs().inputName, 'Ty’s iPhone Microphone');
});

/* Owner-Mac round 1: LocAI Voice failed to compile because the Gate E block re-bound `target` (already the analyzer
   format) in Listener.start. Linux cannot compile AVFoundation, so this static guard catches a re-bound name there. */
proves({ claim: ['v686.mic_picker'], id: 'v686.e.listener_start_binds_each_name_once', evidence: 'source-static', sourceRef: 'Voice/VoiceModule.swift Listener.start' }, () => {
  const src = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
  const from = src.indexOf('    func start(localeId:'), body = src.slice(from, src.indexOf('\n    }\n', from));
  const names = [...body.matchAll(/^ {8}(?:guard )?(?:let|var) ([A-Za-z_]\w*)\b/gm)].map(m => m[1]);
  assert.ok(names.includes('target') && names.includes('route'), String(names));   // round 5: the device target became the route
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], 'no name is bound twice at the top level of start()');
});

/* Owner-Mac round 2: the iPhone microphone failed to start ('stop') after configuration-change events. Block observers
   were never removed (removeObserver(self) does not remove them), and the observer was registered before engine.start,
   so the device selection itself — and every earlier capture's observer — stopped the capture being started. */
finishEvidenceSuite('v6.8.6 Gate E microphone picker and echo test — Linux simulation and fixture LocAI Voice; Core Audio is owner-Mac smoke');
