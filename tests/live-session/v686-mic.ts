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
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const sim = runVoiceInputSim();
if (!sim.ran) console.log(`NOT RUN v686.e.input_choice_sim — ${sim.reason}${sim.output ? `\n${sim.output}` : ''}`);
else proves({ claim: ['v686.mic_picker'], id: 'v686.e.input_choice_sim', evidence: 'artifact', sourceRef: `voice-input-sim (${sim.compiler}): Voice/InputChoice.swift unchanged + tests/support/voice-input/scenarios.swift`, detail: 'Linux simulation of the decisions; Core Audio is owner-Mac smoke' }, () => {
  assert.equal(sim.rows.length, 8); for (const r of sim.rows as Array<{ scenario: string; correct: boolean }>) assert.equal(r.correct, true, r.scenario);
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
    // Mid-session: the iPhone walks away. TAI switches to the system default, records it once and keeps listening.
    commands.length = 0;
    await launcherSpeechBridge(L.localFetch).post('/tai/speech/command', { cmd: 'simulate', deviceLost: true });
    await until(() => commands.filter(x => x.cmd === 'start').length === 1 && c.getSnapshot().captureActive, 'restarted on the default');
    assert.equal(commands.find(x => x.cmd === 'start')!.inputUID, undefined, 'restarted with the system default');
    assert.notEqual(c.getSnapshot().state, 'error', 'the session goes on'); assert.equal(c.getSnapshot().error, undefined);
    const p = loadMicPrefs();
    assert.equal(p.inputUID, null); assert.equal(p.fallbacks.length, 1); assert.equal(p.fallbacks[0].from, 'fixture-iphone-mic'); assert.equal(p.fallbacks[0].reason, 'disconnected');
    await c.stop();
    // A chosen device that is not there at start falls back too, and says so.
    chooseMic('fixture-gone', 'Old Mic');
    commands = []; c = await session(L, commands);
    assert.equal(loadMicPrefs().lastCapture?.reason, 'not-available'); assert.equal(loadMicPrefs().fallbacks.at(-1)?.from, 'fixture-gone'); assert.equal(loadMicPrefs().inputUID, null);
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
    await c.stop();
  });
} finally { await L.close(); }

proves({ claim: ['v686.mic_picker'], id: 'v686.e.converter_follows_device_format', evidence: 'source-static', sourceRef: 'Voice/VoiceModule.swift onBuffer / settle restart / watchdog / levels' }, () => {
  const src = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
  const onBuffer = src.slice(src.indexOf('    func onBuffer('), src.indexOf('    func levels(of b'));
  assert.match(onBuffer, /if converter\.inputFormat != buffer\.format, buffer\.format\.sampleRate > 0, let rebuilt = AVAudioConverter\(from: buffer\.format, to: target\)/, 'the converter is rebuilt from the buffer format');
  assert.ok(onBuffer.indexOf('rebuilt') < onBuffer.indexOf('converter.convert(to: out'), 'before converting');
  assert.match(onBuffer, /yieldedBuffers \+= 1/);
  assert.match(src, /node\.removeTap\(onBus: 0\)\n\s+let fresh = node\.outputFormat\(forBus: 0\)/, 'a settle restart re-taps with the fresh format');
  assert.match(src, /"code": "input-silent"/); assert.match(src, /out\["yieldedBuffers"\] = listener\.yieldedBuffers/);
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
    const box = document.querySelector('[data-tai-mic-popup] input[type=checkbox]') as HTMLInputElement;
    assert.equal(box.disabled, true); assert.equal(box.checked, false);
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
  assert.ok(names.includes('target') && names.includes('inputTarget'), String(names));
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], 'no name is bound twice at the top level of start()');
});

/* Owner-Mac round 2: the iPhone microphone failed to start ('stop') after configuration-change events. Block observers
   were never removed (removeObserver(self) does not remove them), and the observer was registered before engine.start,
   so the device selection itself — and every earlier capture's observer — stopped the capture being started. */
proves({ claim: ['v686.mic_picker'], id: 'v686.e.config_observer_one_at_a_time_after_start', evidence: 'source-static', sourceRef: 'Voice/VoiceModule.swift Listener.start/stop + InputChoice.swift (sim E7/E8)' }, () => {
  const src = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
  const from = src.indexOf('    func start(localeId:'), body = src.slice(from, src.indexOf('\n    }\n', from));
  assert.ok(body.indexOf('try engine.start()') < body.indexOf('configObserver = NotificationCenter.default.addObserver'), 'the observer is registered after the engine runs');
  assert.equal((body.match(/addObserver\(forName: \.AVAudioEngineConfigurationChange/g) ?? []).length, 1);
  assert.match(body, /if let old = configObserver \{ NotificationCenter\.default\.removeObserver\(old\) \}/);
  assert.match(body, /configurationChangeAction\(/); assert.match(body, /engineStartRetryDelayMs\(/);
  const stop = src.slice(src.indexOf('    func stop(reason: String) async {'), src.indexOf('    func stop(reason: String) async {') + 1200);
  assert.match(stop, /if let o = configObserver \{ NotificationCenter\.default\.removeObserver\(o\); configObserver = nil \}/, 'stop removes the block observer by its token');
});

finishEvidenceSuite('v6.8.6 Gate E microphone picker and echo test — Linux simulation and fixture LocAI Voice; Core Audio is owner-Mac smoke');
