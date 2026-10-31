// v6.8.6.1 Gate A — scribe capture. (1) Voice/Scribe.swift really compiled and run (Linux simulation, scribe-sim): segment
// assembly, wall-clock mapping, the throttled tail, the control phrases (false wakes included), cancel confirmation,
// gaps, duration limits and the privacy rule with its negative controls. (2) Through the real launcher allowlist and the
// fixture LocAI Voice twin: the scribe verbs, one capture at a time, segments with wall-clock times, no turns while
// scribing, stop/cancel/status phrases, the 3 h default and 4 h maximum caps, the cap warning and the scribeStopped facts.
// (3) The Swift Listener/broker wiring is source-checked (it cannot compile on Linux); real capture is owner-Mac smoke.
// $0, loopback only.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createLocalServices } from '../../scripts/locai-local-services.mjs';
import { runScribeSim } from '../../scripts/tai-native/scribe-sim.mjs';
import { launcherSpeechBridge, type HelperEvent } from '../../src/utils/tai/appleSpeechAdapter';
import { provesAsync, provesRan, provesStatic, finishEvidenceSuite } from '../support/evidence';

const sim = runScribeSim();
provesRan({ claim: ['v6861.scribe_capture'], id: 'v6861.a.scribe_sim', evidence: 'artifact', sourceRef: `scribe-sim (${sim.compiler}): Voice/Scribe.swift + Ambient.swift unchanged + tests/support/voice-scribe/scenarios.swift`, detail: 'Linux simulation; real recognition is owner-Mac smoke' }, sim.ran, sim.reason, () => {
  const rows = sim.rows as Array<{ scenario: string; correct: boolean }>;
  assert.equal(rows.length, 20);
  for (const r of rows) assert.equal(r.correct, true, r.scenario);
  for (const id of ['S2-tail-throttled', 'S3b-stop-phrase-asr-1', 'S3b-stop-phrase-asr-3', 'S3b-stop-phrase-asr-4', 'S4-false-wake-is-transcript', 'S5-cancel-confirmed', 'S8-gap-marked', 'N1-undeclared-label-caught', 'N2-control-words-caught']) assert.ok(rows.some(r => r.scenario === id), id);
});

const realFetch = globalThis.fetch;
async function launcher(env: Record<string, string>) {
  const services = createLocalServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k] });
  const server = createServer(async (req, res) => { const json = (code: number, body: unknown) => { if (!res.headersSent) { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); } res.end(JSON.stringify(body)); }; if (!await services.handle(new URL(req.url ?? '/', 'http://127.0.0.1'), req, json, res)) json(404, {}); });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const localFetch = ((input: RequestInfo | URL, init?: RequestInit) => realFetch(String(input).replace(/^\/launcher/, `http://127.0.0.1:${port}`), init)) as typeof fetch;
  const bridge = launcherSpeechBridge(localFetch);
  const events: HelperEvent[] = [], stream = new AbortController();
  await bridge.post('/tai/speech/launch');
  for (let i = 0; i < 400 && !(await bridge.get('/tai/speech/status')).body.owned; i++) await new Promise(r => setTimeout(r, 10));
  void bridge.events(e => events.push(e), stream.signal).catch(() => undefined);
  await new Promise(r => setTimeout(r, 50));
  return { bridge, events, close: async () => { stream.abort(); await bridge.post('/tai/speech/stop').catch(() => undefined); await services.tai?.native.shutdown(); services.shutdown(); await new Promise<void>(r => server.close(() => r())); } };
}
const until = async (f: () => boolean, label: string, ms = 8000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await new Promise(r => setTimeout(r, 10)); } };
const env = (extra: Record<string, string> = {}) => ({ LOCAI_TAI_SPEECH_FIXTURE: '1', LOCAI_TAI_VOICE_PATH: 'broker', LOCAI_TAI_NATIVE_FIXTURE: '1', ...extra });
const of = (events: HelperEvent[], type: string) => events.filter(e => e.type === type);

let L = await launcher(env());
try {
  await provesAsync({ claim: ['v6861.scribe_capture'], id: 'v6861.a.segments_no_turns_stop_phrase', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'locai-tai-services VERBS.scribeStart → native voice.scribeStart (fixture twin of ScribeEngine) → scribeSegment/scribeTail/scribeStopped events' }, async () => {
    const { bridge, events } = L;
    let r = await bridge.post('/tai/speech/command', { cmd: 'scribeStart', locale: 'en-US' });
    assert.equal(r.status, 202);
    await until(() => of(events, 'scribeStarted').length === 1, 'scribeStarted');
    const started = of(events, 'scribeStarted')[0];
    assert.equal(started.capSec, 10800, 'default cap is 3 hours');
    // One capture at a time: a live capture start is refused while scribing.
    await bridge.post('/tai/speech/command', { cmd: 'start', locale: 'en-US' });
    await until(() => events.some(e => e.type === 'error' && e.code === 'already-capturing'), 'second capture refused');
    for (const text of ['Okay, let us start with the budget.', 'Dana will send the draft by Friday.', 'TAI, what do you think about that?', 'Thai food is great tonight.'])
      await bridge.post('/tai/speech/command', { cmd: 'simulate', text });
    await until(() => of(events, 'scribeSegment').length === 4, 'four segments');
    const segs = of(events, 'scribeSegment');
    assert.deepEqual(segs.map(s => s.seq), [1, 2, 3, 4]);
    assert.ok(segs.every(s => s.kind === 'speech' && typeof s.wallStart === 'number' && s.wallStart >= Number(started.wallStart) && Number(s.wallEnd) >= Number(s.wallStart)));
    assert.equal(of(events, 'final').length, 0, 'nothing becomes a TAI turn while scribing, even when addressed');
    assert.equal(of(events, 'partial').length, 0);
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'TAI, are you still taking minutes?' });
    await until(() => of(events, 'scribeStatus').length === 1, 'status');
    assert.equal(of(events, 'scribeStatus')[0].segments, 4, 'status comes from counts');
    r = await bridge.post('/tai/speech/command', { cmd: 'scribeStatus' });
    assert.equal((r.body.status as Record<string, unknown>).scribing, true);
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: "TAI, that's a wrap." });
    await until(() => of(events, 'scribeStopped').length === 1, 'stopped');
    const stopped = of(events, 'scribeStopped')[0];
    assert.equal(stopped.reason, 'phrase'); assert.equal(stopped.segments, 4); assert.equal(stopped.discarded, false);
    assert.ok(!segs.some(s => /wrap|still taking minutes/i.test(String(s.text))), 'control phrases are not transcript');
    r = await bridge.post('/tai/speech/command', { cmd: 'scribeStop' });
    assert.equal(r.status, 409, 'stopping when not scribing is refused, not pretended');
  });

  await provesAsync({ claim: ['v6861.scribe_capture'], id: 'v6861.a.tail_throttle_gap_cancel', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture twin scribeTail (≤2/s), scribeGap (>20 s wordless), cancel + "yes, discard" within 8 s' }, async () => {
    const { bridge, events } = L;
    events.length = 0;
    await bridge.post('/tai/speech/command', { cmd: 'scribeStart', maxSeconds: 999999 });
    await until(() => of(events, 'scribeStarted').length === 1, 'started');
    assert.equal(of(events, 'scribeStarted')[0].capSec, 14400, 'the launcher clamps to the 4-hour maximum');
    const t0 = Date.now();
    for (let i = 0; i < 12; i++) await bridge.post('/tai/speech/command', { cmd: 'simulate', text: `volatile ${i}`, partial: true });
    await new Promise(r => setTimeout(r, 700));
    const tails = of(events, 'scribeTail').filter(e => Number(e.at) >= t0);
    for (const t of tails) assert.ok(tails.filter(x => Number(x.at) >= Number(t.at) && Number(x.at) < Number(t.at) + 1000).length <= 2, 'at most two tail updates per second');
    assert.equal(tails.at(-1)?.text, 'volatile 11', 'the latest words are never lost');
    assert.equal(of(events, 'scribeSegment').length, 0, 'volatile words are never segments');
    await bridge.post('/tai/speech/command', { cmd: 'simulate', gapSec: 30, text: 'Sorry, we lost you there.' });
    await until(() => of(events, 'scribeSegment').length === 1, 'segment after gap');
    const gap = of(events, 'scribeGap')[0];
    assert.equal(gap?.kind, 'gap'); assert.equal(gap?.note, 'inaudible or unrecognized'); assert.ok(Number(gap?.audioEndSec) - Number(gap?.audioStartSec) >= 29.9);
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'TAI, cancel minutes.' });
    await until(() => of(events, 'scribeCancelPending').length === 1, 'cancel pending');
    await bridge.post('/tai/speech/command', { cmd: 'simulate', text: 'Yes, discard.' });
    await until(() => of(events, 'scribeStopped').length === 1, 'cancelled');
    assert.equal(of(events, 'scribeStopped')[0].reason, 'cancel'); assert.equal(of(events, 'scribeStopped')[0].discarded, true);
  });
} finally { await L.close(); }

/* The cap and its warning, observed with the fixture's seconds scaled down (tests only). */
L = await launcher(env({ LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: 'scribe-fast' }));
try {
  await provesAsync({ claim: ['v6861.scribe_capture'], id: 'v6861.a.cap_warning_then_stop', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'fixture twin capTimer/warnTimer (twin of ScribeLimits.warnAt and the Listener deadline)' }, async () => {
    const { bridge, events } = L;
    await bridge.post('/tai/speech/command', { cmd: 'scribeStart', maxSeconds: 3600 });
    await until(() => of(events, 'scribeStopped').length === 1, 'cap reached', 4000);
    assert.equal(of(events, 'scribeWarning')[0]?.kind, 'cap-approaching'); assert.equal(of(events, 'scribeWarning')[0]?.remainingSec, 600);
    assert.equal(of(events, 'scribeStopped')[0].reason, 'cap');
    assert.ok(events.findIndex(e => e.type === 'scribeWarning') < events.findIndex(e => e.type === 'scribeStopped'));
  });
} finally { await L.close(); }

provesStatic({ claim: ['v6861.scribe_capture'], id: 'v6861.a.listener_wiring', sourceRef: 'scripts/tai-native/Voice/VoiceModule.swift Listener scribe mode + VoiceModule scribe ops', detail: 'Swift with AVFoundation cannot compile on Linux; the wiring is source-checked here and smoke-checked on the owner\'s Mac (Gate S)' }, () => {
  const src = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
  for (const op of ['scribeStart', 'scribeStop', 'scribeCancel', 'scribeStatus']) assert.ok(src.includes(`"${op}"`), op);
  assert.match(src, /if let s = self\.scribe \{ s\.result\(/, 'results go to ScribeEngine, never to the turn engine, while scribing');
  assert.match(src, /let cap = scribeMode \? ScribeLimits\.clamp\(maxSeconds\) : max\(10, min\(maxSeconds, 1800\)\)/, 'live/ambient clamp unchanged');
  assert.match(src, /finalizeAndFinishThroughEndOfInput\(\) \}\n\s+await resultsTask\?\.value/, 'stop lets the recognizer finish the last words');
  assert.doesNotMatch(src.slice(src.indexOf('if scribeMode {'), src.indexOf('if scribeMode {') + 600), /SoundGate\(/, 'scribe mode creates no SoundGate (B4)');
  const twin = readFileSync('scripts/tai-native/fixture-broker.mjs', 'utf8'), swift = readFileSync('scripts/tai-native/Voice/Scribe.swift', 'utf8');
  for (const [k, set] of [['stop', 'stopPhrases'], ['cancel', 'cancelPhrases'], ['status', 'statusPhrases'], ['confirm', 'confirmPhrases']] as const) {
    const swiftSet = [...(new RegExp(`static let ${set}: Set<String> = \\[([^\\]]*)\\]`).exec(swift)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map(m => m[1]).sort();
    const twinSet = [...(new RegExp(`${k}: \\[([^\\]]*)\\]`).exec(twin)?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
    assert.deepEqual(twinSet, swiftSet, `fixture ${k} phrases match Scribe.swift`);
  }
});

finishEvidenceSuite('v6861-scribe-capture');
