// v6.8.8.6 session 6B Gate C, items C5 and C6.
// C5 (how long a quiet stretch lasts is Ty's setting): ttsPrefs quietMinutes (default 5; only 1, 2, 5, 10, 30), the Apple speech
//   adapter sends it as idleSeconds when the session connects and keeps that length when the setting changes mid-session, and her
//   closing line names the length in use (quietEndLine).
// C6 (the start is timed and "listening" waits for settled capture): with a LocAI Voice that says `settles`, mic.started comes only
//   after captureSettled (and never after a stop that came first); without it, at engine start as before; the start command carries
//   the time the session was asked for (askedAt). The launcher's VERBS.start window (ten minutes) and the Swift source (the settle
//   wait, CaptureDiag.timing, the start's binding) are checked from source, because the launcher's verb table is not exported and
//   there is no Swift toolchain here to run it; scenario rows that compile Swift are in v6886-s5b-gate-r-voice.ts.
// Made-up numbers only; no test reads today's date (askedAt is compared with the clock read around the call).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { quietEndLine } from '../../src/utils/tai/sessionProtocol';
import { createAppleSpeechAdapter, LISTEN_IDLE_SECONDS, quietSecondsNow, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import type { TaiAdapterEvent } from '../../src/utils/tai/voiceAdapter';
import { TTS_DEFAULTS, QUIET_MINUTES, loadTtsPrefs, saveTtsPrefs, resetTtsPrefsForTests } from '../../src/utils/tai/ttsPrefs';
import type { TaiResponder } from '../../src/utils/tai/responder';

const C = { claim: undefined as never };
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };

/* ── C5: the setting ── */
proves({ ...C, id: 'v6886.s6b.c5_quiet_minutes_default_five_and_only_one_two_five_ten_thirty', evidence: 'production-behavior', sourceRef: 'ttsPrefs.ts QUIET_MINUTES, TTS_DEFAULTS.quietMinutes, normalize' }, () => {
  resetTtsPrefsForTests();
  assert.deepEqual([...QUIET_MINUTES], [1, 2, 5, 10, 30]); assert.equal(TTS_DEFAULTS.quietMinutes, 5, 'five minutes by default'); assert.equal(loadTtsPrefs().quietMinutes, 5, 'nothing saved: the default');
  for (const m of QUIET_MINUTES) assert.equal(saveTtsPrefs({ quietMinutes: m }).quietMinutes, m, `${m} is kept`);
  for (const bad of [0, 3, 4, 15, 60, -5, 2.5, NaN, '5', null, undefined]) { resetTtsPrefsForTests(); assert.equal(saveTtsPrefs({ quietMinutes: bad as never }).quietMinutes, 5, `${String(bad)} is not a length: the default`); }
  // saved and read back from storage (a new page)
  resetTtsPrefsForTests(); saveTtsPrefs({ quietMinutes: 10 }); assert.equal(loadTtsPrefs().quietMinutes, 10); assert.equal(saveTtsPrefs({ speed: 1 }).quietMinutes, 10, 'saving another setting leaves it');
  assert.equal(quietSecondsNow(), 600, 'seconds for a session starting now'); assert.equal(LISTEN_IDLE_SECONDS, 300, 'the built-in length is still five minutes');
  resetTtsPrefsForTests();
});

proves({ ...C, id: 'v6886.s6b.c5_quiet_end_line_says_the_length_in_minutes_singular_for_one', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts quietEndLine' }, () => {
  assert.equal(quietEndLine(60), "It's been quiet for 1 minute, so I've stopped listening."); assert.equal(quietEndLine(1800), "It's been quiet for 30 minutes, so I've stopped listening.");
  assert.equal(quietEndLine(120), "It's been quiet for 2 minutes, so I've stopped listening."); assert.equal(quietEndLine(300), "It's been quiet for 5 minutes, so I've stopped listening."); assert.equal(quietEndLine(600), "It's been quiet for 10 minutes, so I've stopped listening.");
  assert.match(quietEndLine(10), /1 minute,/, 'under a minute is never "0 minutes"'); assert.doesNotMatch(quietEndLine(60), /1 minutes/);
});

/* ── the Apple speech adapter against a scripted LocAI Voice ── */
const MIC_AT = 1_763_837_520_000;
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let settles = false;
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted', at: MIC_AT, ...(settles ? { settles: true } : {}) } as HelperEvent), 1);
      if (b.cmd === 'speak') setTimeout(() => { push({ type: 'ttsStarted', utteranceId: b.utteranceId } as HelperEvent); push({ type: 'ttsEnded', utteranceId: b.utteranceId, heardText: b.text, heardMs: 15, completed: true } as HelperEvent); }, 1);
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
async function rig(o: { idleSeconds?: number } = {}) {
  commands.length = 0;
  const events: TaiAdapterEvent[] = [], ac = new AbortController();
  const adapter = createAppleSpeechAdapter({ bridge, responder: { source: 'fixture', label: 'scripted', async respond() { return 'Okay.'; } } as TaiResponder, speechTimeoutMs: 3000, ...o });
  await adapter.connect({ sink: { emit: e => events.push(e) }, voiceId: null, signal: ac.signal });
  return { adapter, events, stop: () => { ac.abort(); adapter.dispose(); } };
}
const startOf = () => commands.filter(c => c.cmd === 'start').at(-1)!;

await provesAsync({ ...C, id: 'v6886.s6b.c5_the_adapter_sends_idle_seconds_from_the_setting_at_connect_and_a_mid_session_change_keeps_the_current_length', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts connect (idleInUse = quietSecondsNow()), startCapture (idleSeconds: idleInUse), micStopped idle → quietEndLine' }, async () => {
  resetTtsPrefsForTests(); settles = false;
  // the default: five minutes
  const a = await rig(); await a.adapter.startCapture(); assert.equal(startOf().idleSeconds, 300, 'the default setting: 300 seconds'); a.stop();
  // each length in the setting, read when the session connects
  for (const m of QUIET_MINUTES) { saveTtsPrefs({ quietMinutes: m }); const r = await rig(); await r.adapter.startCapture(); assert.equal(startOf().idleSeconds, m * 60, `${m} minutes is sent as ${m * 60} seconds`); r.stop(); }
  // a change in the middle of a session: this session keeps the length it started with, in every capture start and in her closing line
  saveTtsPrefs({ quietMinutes: 2 });
  const s = await rig(); await s.adapter.startCapture(); assert.equal(startOf().idleSeconds, 120);
  await until(() => s.events.some(e => e.type === 'mic.started'), 'mic started');
  saveTtsPrefs({ quietMinutes: 30 });
  await s.adapter.startCapture(); assert.equal(startOf().idleSeconds, 120, 'a capture restarted after the change still carries the length the session began with');
  push({ type: 'micStopped', reason: 'idle', at: MIC_AT + 400_000 } as HelperEvent);   // LocAI Voice names no length of its own
  await until(() => s.events.some(e => e.type === 'mic.stopped'), 'mic.stopped came out');
  const gen = s.events.find(e => e.type === 'response.generated') as Extract<TaiAdapterEvent, { type: 'response.generated' }> | undefined;
  assert.equal(gen?.text, quietEndLine(120), 'her line names the two minutes the session began with'); assert.match(gen?.text ?? '', /2 minutes/);
  const stop = s.events.find(e => e.type === 'mic.stopped') as Extract<TaiAdapterEvent, { type: 'mic.stopped' }>; assert.equal(stop.idleSec, 120);
  s.stop();
  // the next session reads the setting again
  const n = await rig(); await n.adapter.startCapture(); assert.equal(startOf().idleSeconds, 1800, 'the next conversation uses the new length'); n.stop();
  // the option given to the adapter (tests) wins over the setting
  saveTtsPrefs({ quietMinutes: 5 }); const o = await rig({ idleSeconds: 45 }); await o.adapter.startCapture(); assert.equal(startOf().idleSeconds, 45, 'the option given to the adapter wins over the setting'); o.stop();
  resetTtsPrefsForTests();
});

/* ── C6: "listening" waits for settled capture ── */
await provesAsync({ ...C, id: 'v6886.s6b.c6_listening_appears_only_after_capture_settled_when_voice_says_it_settles_and_at_engine_start_otherwise', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts micStarted (settles) → awaitingSettle; captureSettled → mic.started; micStopped clears it' }, async () => {
  resetTtsPrefsForTests();
  const started = (r: { events: TaiAdapterEvent[] }) => r.events.filter(e => e.type === 'mic.started').length;
  // a LocAI Voice that says it settles: nothing until captureSettled, then once
  settles = true;
  const a = await rig(); await a.adapter.startCapture(); await sleep(40);
  assert.equal(started(a), 0, 'engine started, capture not settled: the page is not told it is listening');
  push({ type: 'captureSettled', at: MIC_AT + 900 } as HelperEvent); await until(() => started(a) === 1, 'listening after settled');
  push({ type: 'captureSettled', at: MIC_AT + 950 } as HelperEvent); await sleep(30); assert.equal(started(a), 1, 'a second captureSettled says nothing more');
  a.stop();
  // without `settles` (an older LocAI Voice): at engine start, and a captureSettled adds nothing
  settles = false;
  const b = await rig(); await b.adapter.startCapture(); await until(() => started(b) === 1, 'listening at engine start');
  push({ type: 'captureSettled', at: MIC_AT + 900 } as HelperEvent); await sleep(30); assert.equal(started(b), 1, 'nothing settles later: it was already said'); b.stop();
  // a stop before it settled: never listening, and a late captureSettled does not bring it back
  settles = true;
  const c = await rig(); await c.adapter.startCapture(); await sleep(40); assert.equal(started(c), 0);
  push({ type: 'micStopped', reason: 'stop', at: MIC_AT + 300 } as HelperEvent); await until(() => c.events.some(e => e.type === 'mic.stopped'), 'stopped');
  push({ type: 'captureSettled', at: MIC_AT + 900 } as HelperEvent); await sleep(40); assert.equal(started(c), 0, 'the stop came first: she never showed "listening"'); c.stop();
  // a captureSettled with no capture waiting for it says nothing
  const d = await rig(); push({ type: 'captureSettled', at: MIC_AT + 10 } as HelperEvent); await sleep(30); assert.equal(started(d), 0); d.stop();
  // a second capture in the same session settles on its own (the flag is re-armed by its micStarted)
  const e = await rig(); await e.adapter.startCapture(); await sleep(30); push({ type: 'captureSettled', at: MIC_AT + 500 } as HelperEvent); await until(() => started(e) === 1, 'first listening');
  push({ type: 'micStopped', reason: 'stop', at: MIC_AT + 600 } as HelperEvent); await until(() => e.events.some(x => x.type === 'mic.stopped'), 'stopped');
  await e.adapter.startCapture(); await sleep(40); assert.equal(started(e), 1, 'the second capture is not listening until it settles'); push({ type: 'captureSettled', at: MIC_AT + 1500 } as HelperEvent); await until(() => started(e) === 2, 'second listening'); e.stop();
  settles = false;
});

await provesAsync({ ...C, id: 'v6886.s6b.c6_the_start_command_carries_the_time_the_session_was_asked_for', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts connect (sessionAskedAt), startCapture (askedAt)' }, async () => {
  resetTtsPrefsForTests();
  const before = Date.now(), r = await rig(); await r.adapter.startCapture(); const after = Date.now();
  const askedAt = startOf().askedAt as number; assert.equal(typeof askedAt, 'number'); assert.ok(Number.isFinite(askedAt) && askedAt >= before && askedAt <= after, 'the first capture is timed from when the session connected, a wall-clock number');
  await until(() => r.events.some(e => e.type === 'mic.started'), 'mic started');
  push({ type: 'micStopped', reason: 'stop', at: MIC_AT + 100 } as HelperEvent); await until(() => r.events.some(e => e.type === 'mic.stopped'), 'stopped');
  await sleep(15); const again = Date.now(); await r.adapter.startCapture(); const later = startOf().askedAt as number;
  assert.ok(later >= again && later > askedAt - 1, 'a later capture of the session is timed from its own start, not from the connect'); r.stop();
});

/* ── the launcher's window and the Swift source ── */
proves({ ...C, id: 'v6886.s6b.c6_the_launcher_passes_asked_at_only_when_within_the_last_ten_minutes', evidence: 'source-static', sourceRef: 'scripts/locai-tai-services.mjs VERBS.start (askedAt: a number, not in the future, at most 600000 ms old)' }, () => {
  const src = readFileSync('scripts/locai-tai-services.mjs', 'utf8');
  const guard = 'Number.isFinite(c.askedAt) && c.askedAt <= Date.now() + 1000 && Date.now() - c.askedAt <= 600000 ? { askedAt: Math.round(c.askedAt) } : {}';
  assert.equal(src.split(guard).length - 1, 1, 'the start verb names the window once: a finite time, no more than a second in the future, no more than ten minutes (600,000 ms) old');
  const startAt = src.indexOf('  start: (c) =>'); assert.ok(startAt > 0, 'the start verb is in the table');
  assert.ok(src.indexOf(guard) > startAt && src.indexOf(guard) < src.indexOf('  stop:', startAt), 'and it is the start verb\'s');
  const startEnd = src.indexOf('\n  stop:', startAt), outside = src.slice(0, startAt) + src.slice(startEnd > 0 ? startEnd : src.length); assert.ok(!outside.includes('askedAt'), 'askedAt is named only inside the start verb');
});

const inputSwift = readFileSync('scripts/tai-native/Voice/InputChoice.swift', 'utf8'), voiceSwift = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
const once = (src: string, needle: string | RegExp, why: string) => { const n = typeof needle === 'string' ? src.split(needle).length - 1 : (src.match(new RegExp(needle.source, 'g')) ?? []).length; assert.equal(n, 1, `${why}: ${n} times`); };
proves({ ...C, id: 'v6886.s6b.c6_swift_source_the_settle_wait_the_capture_timing_and_the_start_binding_each_exist_once', evidence: 'source-static', sourceRef: 'InputChoice.swift captureSettleWaitMs, CaptureDiag.timing; VoiceModule.swift armSettled, start(askedAt:), micStarted settles, captureSettled' }, () => {
  once(inputSwift, 'func captureSettleWaitMs(msSinceStart: Int, restartsSoFar: Int) -> Int {', 'the settle wait is one function');
  assert.match(inputSwift, /func captureSettleWaitMs\(msSinceStart: Int, restartsSoFar: Int\) -> Int \{\s*restartsSoFar >= 3 \? 0 : max\(0, INPUT_SETTLE_MS \+ 1 - msSinceStart\)\s*\}/, 'settled at once after three restarts, else after the settle window has passed');
  once(inputSwift, 'func timing() -> [String: Any] {', 'CaptureDiag.timing is one function'); once(inputSwift, 'd["timing"] = timing()', 'the capture report carries it');
  for (const key of ['askToFirstFrameMs', 'askToSettledMs', 'restartsFirst10s', 'firstWordBeforeLastRestart', 'stagesMs', 'lastRestartAudioMs', 'firstWordAudioMs']) once(inputSwift, `"${key}"`, `timing names ${key}`);
  once(inputSwift, 'mutating func noteSettled(nowMs: Double)', 'settling is noted once per capture'); once(inputSwift, 'mutating func noteFirstWord(audioMs: Int) -> Bool', 'the first word is noted once');
  once(voiceSwift, 'func armSettled() {', 'armSettled is one function'); once(voiceSwift, 'emit("captureSettled", ["timing": timing])', 'captureSettled is sent from one place'); once(voiceSwift, '"settles": true])', 'micStarted says it settles');
  once(voiceSwift, 'let askedAt = (cmd["askedAt"] as? Double) ?? (cmd["askedAt"] as? Int).map(Double.init)', 'the start command\'s askedAt is bound once'); once(voiceSwift, 'askedAt: askedAt) }', 'and handed to start');
  once(voiceSwift, 'let enteredMs = nowMs(), askedAtMs = askedAt ?? enteredMs', 'start times from askedAt, else from reaching LocAI Voice');
  assert.match(voiceSwift, /guard running, !settledClaimed else \{ return \}/, 'a capture is settled at most once'); assert.match(voiceSwift, /settleCheck\?\.cancel\(\); settleCheck = nil; idleDeadline\?\.cancel\(\)/, 'stopping a capture cancels the pending settle check');
  assert.match(voiceSwift, /emit\("micStreaming", \["route": routeNow\]\); self\?\.armSettled\(\)/, 'the check is armed when the first audio reaches the recognizer');
  const bargeSwift = readFileSync('scripts/tai-native/Voice/BargeIn.swift', 'utf8'); once(bargeSwift, 'func noteCaptureTiming(_ timing: [String: Any]) { note("captureTiming", timing) }', 'the timing goes to the voice log as a captureTiming row (the probe reads those rows)');
});

finishEvidenceSuite('v6.8.8.6 session 6B Gate C (C5, C6): the quiet-stretch setting, "listening" after settled capture, the start timed from askedAt');
