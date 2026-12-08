// v6.8.8.6 session 5B Gate R, items R1 and R3.
// R1 (a conversation ends only after a quiet stretch, she says so, and its record is kept whole): the reducer (mic.stopped
//   'idle', session.stopped `ended`, quietEndLine), the session controller (an idle mic.stopped ends the session; stop and
//   timeout do not), the Apple speech adapter against a scripted LocAI Voice (the start command carries idleSeconds for a live
//   capture only; a native idle stop gives her host line first, then mic.stopped 'idle'), the transcript recorder (an ended
//   conversation collects complete evidence), the stage line (micStartLine), and the Swift source (a quiet-stretch timer, not a
//   start-anchored clock, for a live capture).
// R3a: a final whose partials were held over her playback is still withheld ('held-during-playback'), except when LocAI Voice
//   kept it as his after her playback ended (`afterHerPlayback`): then it is answered and its timing carries the field.
// R3b (Swift simulation, scenario rows K3g and K3h in tests/support/voice-bargein/scenarios.swift): the part heard over her
//   playback is dropped only when it is her words. Needs a Swift toolchain (LOCAI_SWIFTC or swiftc on PATH); without one those
//   rows report NOT RUN (a failure, never a pass).
// Made-up words only (house rule 1); no test reads today's date. The launcher's VERBS.start clamp is not exported and the
// launcher needs a running broker to reach it, so it is not asserted here.
//
// Run: LOCAI_SWIFTC=/opt/swift/usr/bin/swiftc node scripts/run-suites.mjs --suite live-session tests/live-session/v6886-s5b-gate-r-voice.ts
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, provesAsync, notRun, finishEvidenceSuite } from '../support/evidence';
import { newTaiSession, reduceTaiSession, quietEndLine, type TaiSessionEvent, type TaiSessionV1, type TaiUserTurnV1, type TaiAssistantTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createAppleSpeechAdapter, keptAfterHerPlayback, LISTEN_IDLE_SECONDS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import type { TaiAdapterConnectContext, TaiAdapterEvent, TaiVoiceAdapter } from '../../src/utils/tai/voiceAdapter';
import { createTaiTranscriptRecorder } from '../../src/utils/tai/transcriptStore';
import type { SessionEvidence } from '../../src/utils/tai/sessionEvidence';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { micStartLine } from '../../src/components/tai/TaiCompanion';

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const at0 = 1_760_000_000_000;   // a fixed stand-in instant; never today's date

/* ── R1.1 the reducer ── */
proves({ claim: undefined as never, id: 'v6886.s5b.r1.reducer_accepts_idle_stop_and_keeps_ended_only_when_given', evidence: 'production-behavior', sourceRef: 'sessionProtocol.ts reduceTaiSession session.stopped (ended), quietEndLine' }, () => {
  const s0 = newTaiSession({ sessionId: 'r1-reducer', mode: 'apple-local', at: at0, epoch: 1 });
  const idle = { type: 'mic.stopped', epoch: 1, at: at0 + 10, reason: 'idle', idleSec: 300 } as TaiSessionEvent;   // type-checks: 'idle' and idleSec are in the event
  const afterIdle = reduceTaiSession(s0, idle);
  assert.equal(afterIdle.captureActive, false, 'an idle mic.stopped turns capture off like any other stop');
  const ended = { at: at0 + 20, why: 'quiet' as const, idleSec: 300, line: quietEndLine(300) };
  const withEnded = reduceTaiSession(afterIdle, { type: 'session.stopped', epoch: 1, at: at0 + 20, reason: 'ended after a quiet stretch', ended });
  assert.equal(withEnded.state, 'stopped'); assert.deepEqual(withEnded.ended, ended, 'session.stopped with `ended` sets session.ended');
  const plain = reduceTaiSession(afterIdle, { type: 'session.stopped', epoch: 1, at: at0 + 20, reason: 'stopped by owner' });
  assert.equal(plain.state, 'stopped'); assert.equal('ended' in plain, false, 'a stop without `ended` leaves no `ended` field');
  assert.equal(quietEndLine(300), "It's been quiet for 5 minutes, so I've stopped listening.");
  assert.match(quietEndLine(60), /1 minute/, '6B C5: sixty seconds is "1 minute"'); assert.doesNotMatch(quietEndLine(60), /1 minutes/); assert.match(quietEndLine(1800), /30 minutes/);
  assert.match(quietEndLine(10), /1 minute/, 'under a minute still reads "1 minute", never "0 minutes"');
});

/* ── R1.2 the controller ── */
function fakeFactory(sinkOut: { ctx?: TaiAdapterConnectContext; stops: number }) {
  return (): TaiVoiceAdapter => ({ mode: 'qwen-local', label: 'fixture', capabilities: { capture: true, playback: true, responder: 'qwen-local', remoteCancel: false, serverTruncate: 'unsupported', voiceSelection: true, onDevice: true, bargeIn: 'natural' },
    disclosure: { egress: 'none', billing: 'Local', privacy: 'Local', ratePerMinuteUsd: null, rateSource: null, rateAsOf: null }, async availability() { return { available: true }; }, async voices() { return []; },
    async connect(c) { sinkOut.ctx = c; c.sink.emit({ type: 'session.connected', at: 1 }); }, async startCapture() { sinkOut.ctx!.sink.emit({ type: 'mic.started', at: 2 }); }, async stopCapture() {}, async sendText() {}, async interrupt() {},
    async stop() { sinkOut.stops++; }, dispose() {} } as TaiVoiceAdapter);
}
await provesAsync({ claim: undefined as never, id: 'v6886.s5b.r1.controller_ends_the_session_on_an_idle_mic_stop_not_on_stop_or_timeout', evidence: 'production-behavior', sourceRef: 'sessionController.ts mic.stopped idle → stop(…, ended)' }, async () => {
  for (const reason of ['stop', 'timeout'] as const) {
    const out: { ctx?: TaiAdapterConnectContext; stops: number } = { stops: 0 };
    const c = new TaiSessionController({ adapters: { 'qwen-local': fakeFactory(out) } });
    await c.start('qwen-local'); out.ctx!.sink.emit({ type: 'mic.stopped', at: 5, reason } as TaiAdapterEvent); await sleep(30);
    assert.notEqual(c.getSnapshot().state, 'stopped', `a '${reason}' mic.stopped does not end the session`);
    assert.equal(c.getSnapshot().ended, undefined, `a '${reason}' mic.stopped sets no ended`); assert.equal(out.stops, 0, `a '${reason}' mic.stopped does not tear the adapter down`);
    await c.stop();
  }
  const out: { ctx?: TaiAdapterConnectContext; stops: number } = { stops: 0 };
  const c = new TaiSessionController({ adapters: { 'qwen-local': fakeFactory(out) } });
  await c.start('qwen-local');
  out.ctx!.sink.emit({ type: 'mic.stopped', at: 5, reason: 'idle', idleSec: 300 } as TaiAdapterEvent);
  await until(() => c.getSnapshot().state === 'stopped', 'an idle mic.stopped stops the session');
  const s = c.getSnapshot();
  assert.deepEqual(s.ended, { at: 5, why: 'quiet', idleSec: 300, line: quietEndLine(300) }, 'session.ended says why, when and in her words');
  assert.equal(out.stops, 1, 'the adapter was torn down once');
});

/* ── R1.3 and R3a: the Apple speech adapter against a scripted LocAI Voice ── */
const MIC_AT = 1_763_837_520_000;
const START = 55_000, END = 73_500;
let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let endPlayback = true;
const playing = new Map<string, string>();
const stampAt = (ms: number) => ({ at: MIC_AT + ms });
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted', ...stampAt(0) }), 1);
      if (b.cmd === 'speak') {
        const id = String(b.utteranceId); playing.set(id, String(b.text));
        setTimeout(() => push({ type: 'ttsStarted', utteranceId: id, ...stampAt(START) }), 1);
        if (endPlayback) setTimeout(() => endUtterance(id), 3);
      }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
function endUtterance(id: string) { const text = playing.get(id); if (text != null && playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: text, heardMs: 5, ...stampAt(END) }); }

await provesAsync({ claim: undefined as never, id: 'v6886.s5b.r1.apple_adapter_sends_idle_seconds_for_live_capture_and_says_the_quiet_line_before_mic_stopped_idle', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts startCapture (idleSeconds, not for ambient), micStopped idle → sayHostLine(quietEndLine) → mic.stopped' }, async () => {
  commands.length = 0; playing.clear(); endPlayback = true;
  const events: TaiAdapterEvent[] = [];
  const ac = new AbortController();
  const adapter = createAppleSpeechAdapter({ bridge, responder: { source: 'fixture', label: 'scripted', async respond() { return 'Okay.'; } } as TaiResponder, speechTimeoutMs: 3000 });
  await adapter.connect({ sink: { emit: e => events.push(e) }, voiceId: null, signal: ac.signal });
  await adapter.startCapture();
  const start = commands.find(c => c.cmd === 'start')!;
  assert.equal(start.idleSeconds, LISTEN_IDLE_SECONDS, 'a live capture carries the quiet limit'); assert.equal(LISTEN_IDLE_SECONDS, 300);
  assert.equal('ambient' in start, false, 'this start is not ambient');
  await until(() => events.some(e => e.type === 'mic.started'), 'mic started');
  push({ type: 'micStopped', reason: 'idle', ...stampAt(400_000) } as HelperEvent);
  await until(() => events.some(e => e.type === 'mic.stopped'), 'mic.stopped came out');
  const i = events.findIndex(e => e.type === 'mic.stopped'), host = events.findIndex(e => e.type === 'response.started');
  assert.ok(host >= 0 && host < i, `her quiet line (response.started) comes before mic.stopped: ${events.map(e => e.type).join(', ')}`);
  const started = events[host] as Extract<TaiAdapterEvent, { type: 'response.started' }>; assert.equal(started.source, 'local-echo', 'a built-in host line');
  const gen = events.find(e => e.type === 'response.generated') as Extract<TaiAdapterEvent, { type: 'response.generated' }> | undefined;
  assert.equal(gen?.text, quietEndLine(LISTEN_IDLE_SECONDS), 'her line is the quiet-end line for the limit');
  const stop = events[i] as Extract<TaiAdapterEvent, { type: 'mic.stopped' }>; assert.equal(stop.reason, 'idle'); assert.equal(stop.idleSec, LISTEN_IDLE_SECONDS);
  ac.abort(); adapter.dispose();
});

await provesAsync({ claim: undefined as never, id: 'v6886.s5b.r1.apple_adapter_native_timeout_still_maps_to_timeout_and_says_nothing', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter.ts micStopped mapping' }, async () => {
  commands.length = 0; playing.clear(); endPlayback = true;
  const events: TaiAdapterEvent[] = []; const ac = new AbortController();
  const adapter = createAppleSpeechAdapter({ bridge, responder: { source: 'fixture', label: 'scripted', async respond() { return 'Okay.'; } } as TaiResponder, speechTimeoutMs: 3000 });
  await adapter.connect({ sink: { emit: e => events.push(e) }, voiceId: null, signal: ac.signal });
  await adapter.startCapture(); await until(() => events.some(e => e.type === 'mic.started'), 'mic started');
  push({ type: 'micStopped', reason: 'timeout', ...stampAt(400_000) } as HelperEvent);
  await until(() => events.some(e => e.type === 'mic.stopped'), 'mic.stopped came out');
  assert.equal((events.find(e => e.type === 'mic.stopped') as { reason: string }).reason, 'timeout');
  assert.equal(events.some(e => e.type === 'response.started'), false, 'no host line for a timeout');
  ac.abort(); adapter.dispose();
});

/* R3a: the controller + adapter with a scripted LocAI Voice and responder. */
const asked: string[] = [];
const answers: string[] = [];
const responder: TaiResponder = { source: 'fixture', label: 'scripted', async respond(text) { asked.push(text); return answers.length ? answers.shift()! : 'Okay.'; } };
const R4 = 'Honestly the simplest way to picture a cache is a small shelf by the door where the things you reach for most often are kept.';
const timing = (closedOn: 'final' | 'provisional') => ({ closedOn, partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 1, pending: false });
let skew = 0;   // moves the page clock past the continuation window, so his next turn is not joined to the one before
async function session() {
  skew = 0; commands.length = 0; asked.length = 0; playing.clear(); endPlayback = true; answers.length = 0;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(10);
  return c;
}
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
async function firstReply(c: TaiSessionController) {
  answers.push(R4);
  push({ type: 'partial', turnId: 'apple-u1', text: 'How does a cache work?' });
  push({ type: 'final', turnId: 'apple-u1', text: 'How does a cache work?', provisional: false, timing: timing('final'), audioMs: [40_000, 42_000] });
  await until(() => replies(c).some(r => r.delivery === 'heard'), 'her reply played');
  skew += 3000;
}
const TURN = 'Tell me about queues please';
await provesAsync({ claim: undefined as never, id: 'v6886.s5b.r3a.held_final_is_withheld_unless_locai_voice_kept_it_after_her_playback', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts unsure: held-during-playback && !keptAfterHerPlayback(e.afterHerPlayback); timing.afterHerPlayback' }, async () => {
  // Control: held partials, no afterHerPlayback: withheld as before.
  const c1 = await session(); await firstReply(c1);
  push({ type: 'partial', turnId: 'apple-u8', text: 'Tell me about queues', held: true });
  push({ type: 'final', turnId: 'apple-u8', text: TURN, provisional: false, timing: timing('final'), audioMs: [END + 400, END + 3000] });
  await sleep(150);
  assert.equal(asked.length, 1, 'control: held partials with no afterHerPlayback are withheld (held-during-playback), not answered');
  await c1.stop();
  // R3a: the same, but the final carries afterHerPlayback: answered, and the timing carries the field.
  const c2 = await session(); await firstReply(c2);
  answers.push('Queues hold work in order.');
  push({ type: 'partial', turnId: 'apple-u8', text: 'Tell me about queues', held: true });
  push({ type: 'final', turnId: 'apple-u8', text: TURN, provisional: false, timing: timing('final'), audioMs: [END + 400, END + 3000], afterHerPlayback: { droppedWords: 0, voicedAfterMs: 2400 } } as HelperEvent);
  await until(() => asked.length === 2, 'a final LocAI Voice kept as his after her playback is answered');
  assert.equal(asked[1], TURN);
  const u = users(c2).at(-1)!;
  assert.equal(u.text, TURN);
  const vt = (u.transcriptionReceipt as { voiceTiming?: { afterHerPlayback?: unknown; unsure?: unknown } } | undefined)?.voiceTiming;
  assert.deepEqual(vt?.afterHerPlayback, { droppedWords: 0, voicedAfterMs: 2400 }, `voiceTiming carries afterHerPlayback: ${JSON.stringify(vt)}`);
  assert.equal(vt?.unsure, undefined, 'it is not marked held-during-playback');
  await c2.stop();
});

proves({ claim: undefined as never, id: 'v6886.s5b.r3a.kept_after_her_playback_reads_only_its_own_fields', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter.ts keptAfterHerPlayback' }, () => {
  assert.deepEqual(keptAfterHerPlayback({ droppedWords: 2, voicedAfterMs: 5200 }), { droppedWords: 2, voicedAfterMs: 5200 });
  assert.deepEqual(keptAfterHerPlayback({ droppedWords: 0, voicedAfterMs: 0, extra: 'x' }), { droppedWords: 0, voicedAfterMs: 0 }, 'zero is valid; extra fields are dropped');
  assert.equal(keptAfterHerPlayback({ droppedWords: 2 }), null, 'voicedAfterMs missing'); assert.equal(keptAfterHerPlayback({ voicedAfterMs: 2 }), null, 'droppedWords missing');
  assert.equal(keptAfterHerPlayback({ droppedWords: -1, voicedAfterMs: 5 }), null, 'a negative count'); assert.equal(keptAfterHerPlayback({ droppedWords: 1, voicedAfterMs: -5 }), null, 'a negative time');
  assert.equal(keptAfterHerPlayback({ droppedWords: '2', voicedAfterMs: 5 }), null, 'a string'); assert.equal(keptAfterHerPlayback({ droppedWords: NaN, voicedAfterMs: 5 }), null, 'NaN');
  for (const v of [null, undefined, 3, 'x', true]) assert.equal(keptAfterHerPlayback(v), null, `${String(v)} is not an object`);
});

/* ── R1.5 the transcript recorder ── */
await provesAsync({ claim: undefined as never, id: 'v6886.s5b.r1.recorder_collects_complete_evidence_when_listening_ended_not_on_stop_or_switch', evidence: 'production-behavior', sourceRef: 'transcriptStore.ts createTaiTranscriptRecorder terminal (mic.stopped except switch/stop)' }, async () => {
  for (const [reason, collects] of [['idle', true], ['error', true], ['device-lost', true], ['switch', false], ['stop', false]] as const) {
    let collected = 0;
    const evidence: SessionEvidence = { observe() {}, snapshot: () => ({}) as never, collect: async () => { collected++; return ({}) as never; } };
    const recorder = createTaiTranscriptRecorder(undefined, { evidence });
    let s: TaiSessionV1 = newTaiSession({ sessionId: `r1-rec-${reason}`, mode: 'apple-local', at: at0, epoch: 1 });
    s = reduceTaiSession(s, { type: 'user.typed', epoch: 1, at: at0 + 1, turnId: 'u1', text: 'A line for the record.' } as TaiSessionEvent);
    const ev = { type: 'mic.stopped', epoch: 1, at: at0 + 2, reason } as TaiSessionEvent;
    s = reduceTaiSession(s, ev);
    recorder.observe(ev, s); await sleep(30);
    assert.equal(collected > 0, collects, `mic.stopped '${reason}' ${collects ? 'collects' : 'does not collect'} the launcher's readings now (collect called ${collected} times)`);
    await recorder.flush(); recorder.dispose();
  }
});

/* ── R1.6 the stage ── */
proves({ claim: undefined as never, id: 'v6886.s5b.r1.stage_line_says_the_conversation_ended_quietly', evidence: 'production-behavior', sourceRef: 'TaiCompanion.tsx micStartLine (session.ended)' }, () => {
  let s = newTaiSession({ sessionId: 'r1-stage', mode: 'apple-local', at: at0, epoch: 1 });
  const ended = { at: at0 + 20, why: 'quiet' as const, idleSec: 300, line: quietEndLine(300) };
  const stopped = reduceTaiSession(s, { type: 'session.stopped', epoch: 1, at: at0 + 20, reason: 'ended after a quiet stretch', ended });
  assert.equal(micStartLine(stopped), quietEndLine(300), 'a stopped session with `ended` and no error shows her line');
  assert.equal(micStartLine(reduceTaiSession(s, { type: 'session.stopped', epoch: 1, at: at0 + 20, reason: 'stopped by owner' })), null, 'an ordinary stop says nothing');
  assert.equal(micStartLine({ ...stopped, error: { at: at0, reason: 'Microphone is busy.', retryable: true } }), 'Microphone is busy.', 'an error wins over the ended line');
  s = stopped; assert.equal(micStartLine(s, 'Host said this.'), 'Host said this.', 'the host error still wins');
});

/* ── R1.7 the Swift source (no toolchain needed) ── */
const voiceSwift = readFileSync('scripts/tai-native/Voice/VoiceModule.swift', 'utf8');
proves({ claim: undefined as never, id: 'v6886.s5b.r1.swift_live_capture_uses_a_quiet_timer_and_the_start_anchored_cap_is_ambient_or_scribe_only', evidence: 'source-static', sourceRef: 'VoiceModule.swift Listener.noteActivity / start' }, () => {
  assert.match(voiceSwift, /func noteActivity\(\)[\s\S]{0,400}idleLimitSeconds[\s\S]{0,600}stop\(reason: "idle"\)/, 'noteActivity re-arms a quiet-stretch deadline that stops with reason "idle"');
  /* v6.8.8.6 session 5B CI fix: the promise, not one shape of the line. The live branch sets the quiet limit and re-arms it and arms
     no timer of its own; the start-anchored deadline is only in the else (ambient or scribe) branch; `cap` is declared before the branch. */
  const ifAt = voiceSwift.indexOf('if !scribeMode && ambient == nil {'); assert.ok(ifAt > 0, 'the live-capture branch exists');
  const elseAt = voiceSwift.indexOf('} else {', ifAt); assert.ok(elseAt > ifAt, 'it has an else (ambient or scribe) branch');
  const live = voiceSwift.slice(ifAt, elseAt);
  const elseEnd = voiceSwift.indexOf('\n        }\n', elseAt), other = voiceSwift.slice(elseAt, elseEnd > 0 ? elseEnd : elseAt + 600);
  assert.match(live, /idleLimitSeconds = Listener\.clampIdle\(idleSeconds\)/, 'the live branch sets the quiet limit'); assert.match(live, /noteActivity\(\)/, 'and starts it');
  assert.ok(!/asyncAfter/.test(live) && !/captureDeadline/.test(live), 'the live branch arms no start-anchored timer');
  const deadlineCall = 'asyncAfter(deadline: .now() + .seconds(cap), execute: deadline)';
  assert.equal(voiceSwift.split(deadlineCall).length - 1, 1, 'the start-anchored deadline appears once'); assert.ok(other.includes(deadlineCall), 'and it is in the else (ambient or scribe) branch');
  const capAt = voiceSwift.search(/\blet cap\b/); assert.ok(capAt > 0 && capAt < ifAt, '`let cap` is declared before the branch, so the scribe block below can read it');
});

/* ── R3b: the Swift simulation (K3a is rewritten in v6886-s5a-gate-k-voice.ts) ── */
type Ev = { type: string; atMs: number; turnId?: string; held?: boolean; reason?: string; text?: string; chars?: number; afterHerPlayback?: { droppedWords: number; voicedAfterMs: number } };
type Log = { kind: string; at: number; turnId?: string; reason?: string; chars?: number; voicedAfterMs?: number };
type Row = { turnTakingScenario: string; events: Ev[]; log: Log[]; counters: Record<string, number> };
const sim = runSim();
const row = (id: string): Row => { const r = ((sim.turnTaking as Row[] | undefined) ?? []).find(x => x.turnTakingScenario === id); if (!r) throw new Error(`scenario ${id} produced no row`); return r; };
const finals = (r: Row) => r.events.filter(e => e.type === 'final');
const notes = (r: Row) => r.log.filter(l => l.kind === 'suppressed');
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v6886.s5b.r3b.native.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason);
  else proves(meta(id, claim, sourceRef), fn);
}
check('k3g_his_how_over_her_last_half_second_stays_at_the_front_of_his_turn', 'her reply ends at 14238; "how" (not her words) at 13800; his voice 14900-17500 at 0.03; the results grow to the whole question, a final at 17800', 'K3g (BargeIn.swift hisPartAfterPlayback: lead not hers → (text, 0))', () => {
  const r = row('K3g-his-how-over-her-last-half-second-stays-his');
  const f = finals(r); assert.equal(f.length, 1, `exactly one final: ${JSON.stringify(r.events)}`);
  assert.equal(f[0].text, 'how many legs does a spider have', 'the whole question, "how" kept');
  assert.equal(f[0].afterHerPlayback?.droppedWords, 0, 'nothing dropped as hers');
  assert.ok((f[0].afterHerPlayback?.voicedAfterMs ?? 0) >= 200, `the voice after her end was measured (${f[0].afterHerPlayback?.voicedAfterMs} ms)`);
  assert.deepEqual(notes(r), [], 'no playback-part note'); assert.equal(r.counters['playbackTurnsKeptAfterHerEnd'], 1); assert.equal(r.counters['playbackTurnsSuppressed'] ?? 0, 0);
});
check('k3h_her_own_last_words_heard_over_her_playback_are_dropped_and_his_words_after_are_his_turn', 'her last words ("the bed") recognized over her last half second, then his voice and words after: only his words, droppedWords 2, an echo note for the partial then a playback-part note at the close', 'K3h (hisPartAfterPlayback: lead is hers → (rest, count))', () => {
  const r = row('K3h-her-own-last-words-over-her-playback-are-dropped');
  const f = finals(r); assert.equal(f.length, 1, `exactly one final: ${JSON.stringify(r.events)}`);
  assert.equal(f[0].text, 'which one costs less', 'only his words after her last words'); assert.ok(!/the bed/.test(f[0].text ?? ''), 'her words are not in his turn');
  assert.equal(f[0].afterHerPlayback?.droppedWords, 2, 'her two words were dropped');
  const n = notes(r); assert.deepEqual(n.map(x => x.reason), ['echo', 'playback-part'], `an echo note for her words arriving as a partial while she plays (BargeIn.result, unchanged by R3b), then one playback-part note at the close: ${JSON.stringify(n)}`); assert.equal(n[0].at, 13800, 'the echo note is the partial at 13800');
  assert.equal(r.counters['playbackTurnsKeptAfterHerEnd'], 1);
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate R: a conversation ends after a quiet stretch and says so; a final kept as his after her playback is answered; the part heard over her playback is dropped only when it is hers');
