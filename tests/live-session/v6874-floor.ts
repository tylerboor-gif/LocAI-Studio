// v6.8.7.4 Gate 1 (the floor) — D1.2 the acknowledgment, D1.3 knowing when Ty has finished, D1.4 starting early (the
// caller), D1.7 replies that are never heard, D1.9 conversations that drop out at the start (measured). The real Apple
// speech adapter, session controller and turn recorder against a scripted LocAI Voice helper and a scripted responder.
// No microphone, recognizer, voice or Mac is claimed: real timings on the Mac are the probe kit's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { startVirtualClock } from '../support/virtualClock';
import { LATE_JOIN_MS, CONTINUATION_MS, createAppleSpeechAdapter, EARLY_START_STABLE_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { submitTypedTurn } from '../../src/utils/tai/typedTurn';
import { createTurnRecorder } from '../../src/utils/tai/telemetry/turnRecorder';
import { resetTurnTimingsForTests, timedWait, waitsInFlight, noteUnheardCause, recentUnheardCause, setTurnTimingClockForTests } from '../../src/utils/tai/telemetry/turnTimings';
import { ACK_LINES, ALL_ACK_LINES, ACK_DEADLINE_MS, ACK_LIGHT_DEADLINE_MS, chooseAckLine, noteAckSpoken, resetAcknowledgmentForTests, scheduleAcknowledgment, type AckClock } from '../../src/utils/tai/floor/acknowledgment';
import { createAckVoiceBank } from '../../src/utils/tai/floor/ackVoice';
import { COMPLETE_REQUEST_SILENCE_MS, finishSilenceMs, setEarlyClose, earlyCloseEnabled, wordsBeyond } from '../../src/utils/tai/floor/finishRule';
import { conversationStartRecord } from '../../src/utils/tai/floor/conversationStart';
import { registerEarlyWork, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { beginTurnFloor, noteTurnDoing, noteTurnPath, resetTurnFloorForTests, type TurnFloorState } from '../../src/utils/tai/floor/turnFloor';
import { newTaiSession, type TaiAssistantTurnV1, type TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { shortPointingQuestion } from '../../src/utils/tai/floor/finishRule';
import { REPLY_RELEASE_MS } from '../../src/utils/tai/appleSpeechAdapter';
import { noteReplacingCause, replySpeaking, setReplySpeakingProbe } from '../../src/utils/tai/floor/replySpeaking';
import { ttsLauncher } from '../support/v6861-tts-launcher';
import { ackPrepareProblem } from '../../scripts/tai-native/ack-limits.mjs';   // v6.8.8.10 s2 (0.2)

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 5000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };

// ── a fake clock for the acknowledgment's timing ──
function fakeClock() {
  let t = 0, seq = 0; const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: AckClock = { now: () => t, set: (fn, ms) => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; }, clear: id => { timers.delete(id as number); } };
  const advance = (ms: number) => { const end = t + ms; for (;;) { const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; t = next[1].at; timers.delete(next[0]); next[1].fn(); } t = end; };
  return { clock, advance };
}
function floorStub(initial: Partial<TurnFloorState> = {}) {
  let s: TurnFloorState = { turnId: 'u', path: null, doing: 'thinking', at: 0, ...initial };
  const listeners = new Set<(s: TurnFloorState) => void>();
  return { floor: () => ({ ...s }), subscribe: (fn: (s: TurnFloorState) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, set: (p: Partial<TurnFloorState>) => { s = { ...s, ...p }; for (const f of listeners) f({ ...s }); }, listeners };
}

proves({ claim: undefined as never, id: 'v6874.d1_2.ack_timing_rules', evidence: 'production-behavior', sourceRef: 'floor/acknowledgment.scheduleAcknowledgment (1.2 s, light → 3.0 s, slow → at once, answer/Stop/not-ready → none)' }, () => {
  resetAcknowledgmentForTests();
  const said: string[] = [];
  const plan = (o: { endedAt?: number; floor?: ReturnType<typeof floorStub>; ready?: (t: string) => boolean }) => {
    const { clock, advance } = fakeClock(), f = o.floor ?? floorStub();
    const h = scheduleAcknowledgment({ turnId: 'u', endedAt: o.endedAt ?? 0, clock, ready: o.ready ?? (() => true), speak: c => said.push(c.text), floor: f.floor, subscribe: f.subscribe });
    return { h, advance, f };
  };
  // No answer sound 1.2 s after the turn ended: one line, not before.
  let p = plan({}); p.advance(ACK_DEADLINE_MS - 1); assert.equal(said.length, 0); p.advance(1); assert.equal(said.length, 1); assert.ok(ACK_LINES.thinking.includes(said[0]!), 'one line of the thinking row (v6.8.8.10 s1 A1: a random one, not the first)'); assert.equal(p.h.state, 'fired');
  // The answer's first sound was requested in time: none, ever.
  said.length = 0; p = plan({}); p.advance(1100); p.h.answerSoundRequested(); p.advance(5000); assert.equal(said.length, 0); assert.equal(p.h.state, 'answered');
  // Stop / a newer turn: none (house rule 3).
  p = plan({}); p.advance(500); p.h.cancel(); p.advance(5000); assert.equal(said.length, 0);
  // The line's audio is not ready in this voice: nothing is said (never a synthesis on the turn).
  p = plan({ ready: () => false }); p.advance(5000); assert.equal(said.length, 0); assert.equal(p.h.state, 'not-ready');
  // A light turn waits until 3.0 s: answered in time, it gets none; not answered, the line comes at 3.0 s.
  let f = floorStub({ path: 'light' }); p = plan({ floor: f }); p.advance(2500); assert.equal(said.length, 0); assert.equal(p.h.state, 'postponed'); p.h.answerSoundRequested(); p.advance(5000); assert.equal(said.length, 0);
  assert.equal(f.listeners.size, 0, 'the floor subscription ends with the plan');
  f = floorStub({ path: 'light' }); p = plan({ floor: f }); p.advance(ACK_LIGHT_DEADLINE_MS - 1); assert.equal(said.length, 0); p.advance(1); assert.equal(said.length, 1);
  // Handed up (slow) after 1.2 s: at once.
  said.length = 0; f = floorStub({ path: 'light' }); p = plan({ floor: f }); p.advance(1500); f.set({ path: 'slow' }); assert.equal(said.length, 1, 'the line comes as soon as the turn is slow');
  // The turn ended a while ago (a late start): the deadline is already past, so it comes at once, still only once.
  said.length = 0; p = plan({ endedAt: -5000 }); p.advance(0); p.advance(10_000); assert.equal(said.length, 1);
});

proves({ claim: undefined as never, id: 'v6874.d1_2.ack_table_true_lines_never_twice', evidence: 'production-behavior', sourceRef: 'floor/acknowledgment ACK_LINES + chooseAckLine' }, () => {
  resetAcknowledgmentForTests();
  assert.deepEqual(Object.keys(ACK_LINES).sort(), ['calendar', 'looking', 'looking-up', 'opening', 'private-cloud', 'thinking', 'working']);   // v6.9 s7 (B2): opening a page, doing a step
  for (const row of Object.values(ACK_LINES)) for (const l of row) assert.equal(ackPrepareProblem([l]), null, `within what the helper takes: ${l}`);
  let last: string | null = null;
  for (let i = 0; i < 12; i++) { const doing = (['thinking', 'thinking', 'looking', 'calendar'] as const)[i % 4]; const c = chooseAckLine(doing, last); assert.ok(ACK_LINES[doing].includes(c.text)); assert.notEqual(c.text, last, 'never the same line twice running'); assert.equal(ACK_LINES[doing][c.line], c.text); last = c.text; }
  noteAckSpoken('Looking at it.'); for (let i = 0; i < 4; i++) { const c = chooseAckLine('looking'); assert.notEqual(c.text, 'Looking at it.'); noteAckSpoken(c.text === 'Looking at it.' ? '' : 'Looking at it.'); }
  // The bank: an Apple voice is ready at once; a generated (Pocket) voice has no kept audio, so no line is ready; changing voice rebuilds.
  const bank = createAckVoiceBank();
  assert.equal(bank.ready('Let me think.'), false, 'nothing before warm-up');
  bank.prepare(null); assert.equal(bank.ready('Let me think.'), true); assert.equal(bank.ready('Something a model wrote.'), false);
  bank.prepare('pocket:jean'); assert.equal(bank.ready('Let me think.'), false);
  bank.prepare('com.apple.voice.premium.en-US.Zoe'); assert.equal(bank.ready('One moment.'), true);
});

proves({ claim: undefined as never, id: 'v6874.d1_3.complete_request_silence_rule', evidence: 'production-behavior', sourceRef: 'floor/finishRule.finishSilenceMs (completeRequest; Ty\'s delays are the maximum)' }, () => {
  assert.equal(finishSilenceMs('What is the capital of France?'), COMPLETE_REQUEST_SILENCE_MS);
  assert.equal(COMPLETE_REQUEST_SILENCE_MS, 350);
  assert.equal(finishSilenceMs('so I was'), null, 'not a complete request: LocAI Voice\'s own delay');
  assert.equal(finishSilenceMs('What is the capital of France?', { partialTurnDelayMs: 300, finalTurnDelayMs: 900 }), 300, 'Ty\'s shorter value is kept');
  assert.equal(finishSilenceMs('What is the capital of France?', { partialTurnDelayMs: 4000, finalTurnDelayMs: 3000 }), 350);
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1.waits_in_flight', evidence: 'production-behavior', sourceRef: 'telemetry/turnTimings.waitsInFlight' }, async () => {
  resetTurnTimingsForTests(); setTurnTimingClockForTests(null);
  let release: () => void = () => {};
  const p = timedWait('u-w', 'memory-recall', new Promise<void>(r => { release = r; }));
  const q = timedWait('u-w', 'calendar-read', Promise.reject(new Error('x'))); q.catch(() => undefined);
  assert.deepEqual(waitsInFlight('u-w'), ['memory-recall', 'calendar-read']);
  await q.catch(() => undefined); await sleep(0);
  assert.deepEqual(waitsInFlight('u-w'), ['memory-recall']);
  release(); await p; await sleep(0);
  assert.deepEqual(waitsInFlight('u-w'), []); assert.deepEqual(waitsInFlight('nobody'), []);
});

proves({ claim: undefined as never, id: 'v6874.d1_9.conversation_start_record', evidence: 'production-behavior', sourceRef: 'floor/conversationStart.conversationStartRecord' }, () => {
  const s = { ...newTaiSession({ sessionId: 'tai-1', mode: 'qwen-apple', at: 1000 }), microphoneStartedAt: 1200, error: { reason: 'Speech helper: the recognizer said "my secret words"', retryable: true, at: 3000 } };
  const r = conversationStartRecord(s, { firstSoundAt: null, endedAt: 4000, endedBy: 'Adapter connection ended' })!;
  assert.deepEqual(r, { id: 'start-tai-1-ended', kind: 'conversation-start', at: 1000, sessionId: 'tai-1', mode: 'qwen-apple', outcome: 'ended-before-reply', endedBy: 'adapter-connection-ended', msToEnd: 3000, turns: 0, micStarted: true, errorCode: 'helper-error' });
  assert.doesNotMatch(JSON.stringify(r), /secret/, 'an error code, never its message');
  assert.equal(conversationStartRecord(s, { firstSoundAt: null, endedAt: 1000 + 25_000, endedBy: 'x' }), null, 'after 20 s it is not an early drop');
  assert.equal(conversationStartRecord(s, { firstSoundAt: 2000, endedAt: 4000, endedBy: 'x' }), null, 'it made a sound: not a drop');
  assert.deepEqual(conversationStartRecord(s, { firstSoundAt: 2500 }), { id: 'start-tai-1-answered', kind: 'conversation-start', at: 1000, sessionId: 'tai-1', mode: 'qwen-apple', outcome: 'answered', firstSoundMs: 1500 });
});

// This one runs first, on the real clock: it talks to a real launcher over HTTP.
await provesAsync({ claim: undefined as never, id: 'v6874.d1_2.launcher_keeps_pocket_lines_and_replays_them', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'locai-tai-services ackPrepare → ackWarmLoop (pocket.synthesize, yields to a reply) → ackReady; ackSpeak → playAudio (fixture LocAI Voice); interrupt; voice change drops' }, async () => {
  const L = await ttsLauncher('all-downloaded', { LOCAI_POCKET_FIXTURE: '1' });
  const post = (body: Record<string, unknown>) => L.bridge.post('/tai/speech/command', body);
  const pocketJson = (path: string, body?: unknown) => L.fetcher(`/launcher/tai/pocket/${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then(r => r.json());
  const ackReceipts = async () => ((await pocketJson('status')).receipts as Array<{ purpose?: string; outcome?: string }>).filter(r => r.purpose === 'acknowledgment');
  try {
    await L.listen();
    await pocketJson('warm', { voiceId: 'pocket:jane' });
    assert.equal((await post({ cmd: 'ackSpeak', utteranceId: 'r0-ack', replyId: 'r0', voiceId: 'pocket:jane', text: 'Let me think.' })).status, 409, 'nothing kept yet: refused, nothing said');
    const prep = await post({ cmd: 'ackPrepare', voiceId: 'pocket:jane', lines: ['Let me think.', 'One moment.'] });
    assert.equal(prep.ok, true); assert.deepEqual(prep.body.ready, []);
    // A reply's sentence arrives during the warm-up: the warm-up yields to it.
    await post({ cmd: 'speakGenerated', utteranceId: 'rr-s1', replyId: 'rr', voiceId: 'pocket:jane', fallbackVoiceId: 'fixture.voice.ava', text: 'The reply comes first.', whenNotReady: 'apple', final: true });
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'rr-s1'), 'the reply spoke');
    assert.ok(!L.events.some(e => e.type === 'ttsFallback' && e.utteranceId === 'rr-s1'), 'the reply was not pushed to the fallback voice');
    await until(() => L.events.filter(e => e.type === 'ackReady' && e.voiceId === 'pocket:jane').length === 2, 'both lines kept', 8000);
    const made = (await ackReceipts()).filter(r => r.outcome === 'completed').length;
    assert.equal(made, 2, 'each line synthesised once');
    assert.deepEqual((await post({ cmd: 'ackPrepare', voiceId: 'pocket:jane', lines: ['Let me think.', 'One moment.'] })).body.ready, ['Let me think.', 'One moment.'], 'kept: nothing is made again');
    // Replayed through LocAI Voice's playback, as a sentence of the reply; no synthesis.
    assert.equal((await post({ cmd: 'ackSpeak', utteranceId: 'r1-ack', replyId: 'r1', voiceId: 'pocket:jane', text: 'Let me think.' })).status, 202);
    await until(() => L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r1-ack'), 'the line played');
    assert.ok(L.events.some(e => e.type === 'ttsStarted' && e.utteranceId === 'r1-ack' && e.generated === true), 'LocAI Voice played it as generated speech');
    assert.equal((await ackReceipts()).filter(r => r.outcome === 'completed').length, made, 'replay is not synthesis');
    // Stop while it is handed over: nothing more of it plays.
    await post({ cmd: 'ackSpeak', utteranceId: 'r2-ack', replyId: 'r2', voiceId: 'pocket:jane', text: 'One moment.' });
    await post({ cmd: 'interrupt', cause: 'stop-control' });
    await sleep(800);
    assert.ok(!L.events.some(e => e.type === 'ttsEnded' && e.utteranceId === 'r2-ack' && e.completed === true), 'Stop stops the line');
    // Another voice: Jane's lines are dropped.
    await post({ cmd: 'ackPrepare', voiceId: 'pocket:anna', lines: ['Let me think.'] });
    assert.equal((await post({ cmd: 'ackSpeak', utteranceId: 'r3-ack', replyId: 'r3', voiceId: 'pocket:jane', text: 'Let me think.' })).status, 409);
  } finally { await L.close(); }
});

/* The scenarios below wait on the adapter's and the stand-in helper's timers (about 37 s of them). On the virtual clock
   they keep their length and take no real time (support/virtualClock.ts). */
const realClock = startVirtualClock();

// ── the scripted LocAI Voice helper ──
type Cmd = { at: number; cmd: string; utteranceId?: string; text?: string; replyId?: string; turnId?: string; why?: string };
let push: (e: HelperEvent) => void = () => {};
const cmds: Cmd[] = [], events: Array<{ at: number; type: string; utteranceId?: string }> = [];
const playing = new Map<string, { timers: Array<ReturnType<typeof setTimeout>>; started: boolean }>();
let startDelay = 20, speakMs = 120, ackMs = 120;
// The fake launcher's kept acknowledgment audio: a line is "synthesised" once per voice at warm-up (after warmMs), then replayed.
const kept = new Map<string, Set<string>>(), synthesised: Array<{ voiceId: string; text: string }> = [];
let warmMs = 150;
let boundaryCapable = true;   // round 3 (K1): this LocAI Voice takes LocAI's turn boundaries
const send = (e: HelperEvent) => { events.push({ at: Date.now(), type: e.type, utteranceId: e.utteranceId as string | undefined }); push(e); };
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      cmds.push({ at: Date.now(), cmd: String(b.cmd), utteranceId: b.utteranceId as string | undefined, text: b.text as string | undefined, replyId: b.replyId as string | undefined, turnId: b.turnId as string | undefined, why: b.why as string | undefined });
      if (b.cmd === 'hello') setTimeout(() => send({ type: 'ready', transcriberAvailable: true, fixture: true, ...(boundaryCapable ? { turnBoundary: 1 } : {}) }), 1);
      if (b.cmd === 'start') setTimeout(() => send({ type: 'micStarted' }), 1);
      if (b.cmd === 'ackPrepare') {
        // v6.8.8.10 s2 (0.2, rule 22): the stand-in obeys the real launcher's gate (scripts/tai-native/ack-limits.mjs); it held no bound, so the 16-line refusal went unseen.
        const problem = ackPrepareProblem(b.lines); if (problem) return { ok: false, status: 422, body: { error: problem } };
        const v = String(b.voiceId), lines = b.lines as string[], have = kept.get(v) ?? new Set<string>();
        if (!kept.has(v)) { kept.clear(); kept.set(v, have); }   // another voice: the old one's audio is dropped
        setTimeout(() => { for (const text of lines) if (kept.get(v) === have && !have.has(text)) { synthesised.push({ voiceId: v, text }); have.add(text); send({ type: 'ackReady', voiceId: v, text }); } }, warmMs);
        return { ok: true, status: 200, body: { ok: true, ready: lines.filter(l => have.has(l)) } };
      }
      if (b.cmd === 'ackSpeak' && !kept.get(String(b.voiceId))?.has(String(b.text))) return { ok: false, status: 409, body: { error: 'not ready', code: 'not-ready' } };
      if (b.cmd === 'speak' || b.cmd === 'speakGenerated' || b.cmd === 'ackSpeak') {
        const id = String(b.utteranceId), dur = id.endsWith('-ack') ? ackMs : speakMs, p = { timers: [] as Array<ReturnType<typeof setTimeout>>, started: false };
        playing.set(id, p);
        p.timers.push(setTimeout(() => { p.started = true; send({ type: 'ttsStarted', utteranceId: id }); }, startDelay));
        p.timers.push(setTimeout(() => { playing.delete(id); send({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: b.text, heardMs: dur }); }, startDelay + dur));
      }
      if (b.cmd === 'interrupt') for (const [id, p] of [...playing]) { p.timers.forEach(clearTimeout); playing.delete(id); if (p.started) send({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: '', heardMs: 0 }); }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
let replyDelay = 0, replyText = 'Paris.', onAsk: (turnId: string) => void = () => {}, stubborn = 0;
const asked: string[] = [];
/* v6.8.8 U2 (item 1): what each turn was told it continues, and the route fact the scripted reply reports. */
const continued: Array<{ turnId: string; joined: string } | null> = [];
let routeAs: Record<string, unknown> | null = null;
const responder: TaiResponder = {
  source: 'qwen-local', label: 'scripted',
  async respond(text, ctx) {
    asked.push(text); onAsk(ctx.currentTurnId ?? ''); continued.push(ctx.continues ?? null);
    if (routeAs) ctx.onRoute?.(routeAs as never);   // v6.8.8 U2: how this reply says it is being answered (none by default, as before)
    const deaf = stubborn > 0 && stubborn-- > 0;   // a reply that does not notice it was cancelled (stuck in a call that ignores the signal)
    await new Promise<void>((resolve, reject) => { const t = setTimeout(resolve, deaf ? 3000 : replyDelay); ctx.signal?.addEventListener('abort', () => { if (deaf) return; clearTimeout(t); reject(new DOMException('aborted', 'AbortError')); }, { once: true }); });
    return text.startsWith('again') ? `Again: ${text}` : `${replyText} (${text})`;
  },
};
const records: TaiTurnRecord[] = [], decisions: Array<Record<string, unknown>> = [];
const recorder = createTurnRecorder({ queue: r => { const i = records.findIndex(x => x.turnId === r.turnId); if (i >= 0) records[i] = r; else records.push(r); }, queueDecision: d => decisions.push(d) });
/* v6.8.8.2 R6: the adapter's clock can run ahead (a late result after LocAI Voice's late-final window, LATE_JOIN_MS). */
let skew = 0;
async function session(voiceId: string | null = null) {
  skew = 0;
  resetTurnTimingsForTests(); setTurnTimingClockForTests(null); resetTurnFloorForTests(); resetAcknowledgmentForTests(); resetEarlyStartForTests(); setEarlyClose(false);
  cmds.length = 0; events.length = 0; asked.length = 0; continued.length = 0; routeAs = null; records.length = 0; decisions.length = 0; replyDelay = 0; stubborn = 0; startDelay = 20; speakMs = 120; ackMs = 120; onAsk = () => {};
  const c = new TaiSessionController({ adapters: { 'qwen-local': () => createAppleSpeechAdapter({ mode: 'qwen-local', allowFixtureSpeech: true, bridge, responder, speechTimeoutMs: 5000, now: () => Date.now() + skew }) }, observe: (e, s) => recorder.observe(e, s) });
  await c.start('qwen-local', { voiceId }); await sleep(10);
  return c;
}
const speaks = () => cmds.filter(x => x.cmd === 'speak');
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const settled = (c: TaiSessionController) => () => !c.getSnapshot().activeResponseId;

await provesAsync({ claim: undefined as never, id: 'v6874.d1_2.ack_plays_before_a_slow_answer_and_is_not_the_answer', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.answer → scheduleAcknowledgment → playAck (speak, replyId) → ttsStarted ackOut; speakSegment/answerSoundDue queue the answer behind it' }, async () => {
  const c = await session();
  replyDelay = 1500; ackMs = 300;
  const out = await c.submitTyped('Tell me about the moon');
  assert.equal(out.outcome, 'accepted');
  await until(() => replies(c)[0]?.delivery === 'heard', 'the answer was heard');
  const s = speaks();
  assert.equal(s.length, 2, 'one acknowledgment, then the answer'); assert.ok(ACK_LINES.thinking.includes(s[0].text!), 'a thinking line (random since v6.8.8.10 s1 A1)'); assert.equal(s[1].text, `Paris. (Tell me about the moon)`);
  assert.equal(s[0].replyId, s[1].replyId, 'the line belongs to the reply: talking over it or Stop stops it with the reply');
  const ackEnd = events.find(e => e.type === 'ttsEnded' && e.utteranceId?.endsWith('-ack'))!.at;
  assert.ok(s[1].at >= ackEnd, 'the answer queued behind the line (never cut mid-word)');
  const r = replies(c)[0];
  assert.ok(!(r.generatedText + r.heardText).includes(s[0].text!), 'the line is not reply text or history');
  await until(() => records.length === 1, 'turn record');
  const rec = records[0];
  assert.deepEqual(rec.ack, { doing: 'thinking', line: ACK_LINES.thinking.indexOf(s[0].text!), heard: true });
  assert.ok(rec.stages.ackOut! < rec.stages.firstAudioOut!, 'firstAudioOut stays the answer\'s first sound');
  assert.doesNotMatch(rec.text.response, /Thinking/);
  // The next slow turn says a different line, and what the turn is doing picks the row.
  onAsk = id => noteTurnDoing(id, 'calendar');
  await c.submitTyped('What is on my calendar Friday'); await until(settled(c), 'second reply');
  await until(() => speaks().length === 4, 'second ack and answer');
  assert.ok(ACK_LINES.calendar.includes(speaks()[2].text!), 'a calendar line');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_2.no_ack_when_answered_in_time_light_or_stopped', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter: answer in time, light path, Stop, a newer turn' }, async () => {
  let c = await session();
  replyDelay = 200;
  await c.submitTyped('Quick one please friend'); await until(() => replies(c)[0]?.delivery === 'heard', 'heard');
  await sleep(ACK_DEADLINE_MS + 200);
  assert.deepEqual(speaks().map(x => x.text), ['Paris. (Quick one please friend)'], 'answered in time: no line');
  // A light turn answered at 1.8 s: none (its deadline is 3.0 s).
  replyDelay = 1800; onAsk = id => noteTurnPath(id, 'light');
  await c.submitTyped('Light one please friend'); await until(() => replies(c)[1]?.delivery === 'heard', 'light heard', 6000);
  assert.equal(speaks().filter(x => x.utteranceId?.endsWith('-ack')).length, 0, 'a light turn answered in time gets none');
  await c.stop();
  // Stop before the deadline: nothing, ever (house rule 3).
  c = await session(); replyDelay = 4000;
  await c.submitTyped('This one will be stopped'); await sleep(400);
  noteUnheardCause('owner-stop'); await c.interrupt('stop-control');
  await sleep(ACK_DEADLINE_MS + 400);
  assert.equal(speaks().length, 0, 'Stop stops the acknowledgment too');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_3.complete_request_closes_after_short_silence', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.onPartial → finishSilenceMs → closeOnCompleteRequest; onFinal absorbs LocAI Voice\'s own close on the same words' }, async () => {
  const c = await session(); setEarlyClose(true);   // round 3 (K1): the rule is off by default; this proves it when on
  const q = 'What is the capital of France?';
  push({ type: 'partial', turnId: 'apple-u1', text: q, cumulative: true });
  await sleep(COMPLETE_REQUEST_SILENCE_MS - 120);
  assert.equal(users(c)[0]?.status, 'partial', 'not before the silence');
  await until(() => users(c)[0]?.status === 'final', 'closed by LocAI', 1000);
  await until(() => asked.length === 1, 'the reply began without LocAI Voice\'s final');
  // LocAI Voice closes it too (its own delay), on the same words with a full stop: nothing changes.
  push({ type: 'final', turnId: 'apple-u1', text: 'what is the capital of France', provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 1600, finalTurnDelayMs: 900 } });
  await until(settled(c), 'answered'); await sleep(50);
  assert.equal(asked.length, 1, 'one request, never restarted'); assert.equal(replies(c).length, 1);
  await until(() => records.length === 1, 'record');
  assert.deepEqual(records[0].finish, { rule: 'complete-request', silenceMs: 350 });
  assert.deepEqual(records[0].waits?.find(w => w.name === 'end-of-speech-delay'), { name: 'end-of-speech-delay', ms: 350, phase: 'before-reply' });
  assert.equal(records[0].outcome.cutOff, undefined);
  // Not a complete request: LocAI waits for LocAI Voice, and its close is recorded as the default rule.
  skew += CONTINUATION_MS + 100;   // v6.8.8.4: her first reply has been audible long enough that this is a new turn, not a continuation
  push({ type: 'partial', turnId: 'apple-u2', text: 'so I was thinking', cumulative: true });
  await sleep(700);
  assert.equal(users(c).find(u => u.id === 'apple-u2')?.status, 'partial', 'no early close');
  push({ type: 'final', turnId: 'apple-u2', text: 'so I was thinking about lunch', provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 1600, finalTurnDelayMs: 900 } });
  await until(() => records.length === 2, 'second record');
  assert.deepEqual(records[1].finish, { rule: 'default', silenceMs: 900 });
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_3.cut_off_counted_and_reply_restarted', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter.onFinal late revision → noteTurnCutOff + speakReply(late-revision) → turnRecorder cutOff/unheardReason' }, async () => {
  const c = await session(); setEarlyClose(true);   // round 3 (K1): the rule is off by default; this proves it when on
  replyDelay = 800;
  push({ type: 'partial', turnId: 'apple-u1', text: 'What is the weather like today', cumulative: true });
  await until(() => asked.length === 1, 'closed early and asked');
  push({ type: 'final', turnId: 'apple-u1', text: 'What is the weather like today in Paris and Lyon', provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 1600, finalTurnDelayMs: 900 } });
  await until(() => asked.length === 2, 'restarted with the full words');
  assert.equal(asked[1], 'What is the weather like today in Paris and Lyon');
  await until(() => records.length === 2 && records.every(r => r.outcome.delivery !== 'playing'), 'both records', 6000);
  const [first, second] = records;
  assert.equal(first.outcome.unheardReason, 'late-revision', 'the restarted reply says why it was not heard');
  assert.equal(first.outcome.cutOff, true); assert.equal(second.outcome.cutOff, true, 'the turn was cut off, on every reply to it');
  assert.ok(!speaks().some(x => x.replyId === replies(c)[0].responseId), 'nothing of the first reply was spoken');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6883.g0_3.cut_off_while_her_reply_plays_records_the_facts', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter.onFinal late revision → noteTurnCutOff(facts) → turnRecorder outcome.cutOffFacts (v6.8.8.3 G0.3, g0-cutoffs)' }, async () => {
  const c = await session(); setEarlyClose(true);
  replyText = 'Paris is lovely and mild today.'; speakMs = 1500;
  try {
  push({ type: 'micStarted', at: 1_000_000 });   // the audio clock's zero, so her sound is on the clock (this harness stamps nothing itself)
  push({ type: 'partial', turnId: 'apple-u1', text: 'What is the weather like today', cumulative: true });
  await until(() => asked.length === 1, 'closed early and asked');
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is playing');
  push({ type: 'ttsStarted', utteranceId: cmds.filter(x => x.cmd === 'speak').at(-1)!.utteranceId, at: 1_000_400 });
  // Ty was not finished: the late final carries more of his words while her reply sounds.
  push({ type: 'final', turnId: 'apple-u1', text: 'What is the weather like today in Paris and Lyon', provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 1600, finalTurnDelayMs: 900 } });
  await until(() => records.length >= 1 && records.every(r => r.outcome.cutOff === true), 'the cut-off is on the record', 6000);
  const spoken = cmds.find(x => x.cmd === 'speak')!.text!;
  const facts = records.find(r => r.outcome.unheardReason === 'late-revision')?.outcome.cutOffFacts;
  assert.ok(facts, 'the cut-off reply\'s record carries the cut-off facts');
  assert.equal(facts!.echo, 'none', 'his own late words are not her echo');
  assert.equal(facts!.playing, true, 'her playback was running');
  assert.equal(facts!.replyStarted, true);
  assert.equal(facts!.replyChars, spoken.length, 'the length of her reply as it stood');
  assert.deepEqual(Object.keys(facts!).sort(), ['echo', 'playing', 'replyChars', 'replyStarted'], 'numbers and flags: no words');
  assert.doesNotMatch(JSON.stringify(records.map(r => r.outcome.cutOffFacts)), /Paris|Lyon|weather/);
  } finally { await c.stop(); }
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_4.early_start_caller', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.onPartial → beginEarly after 300 ms unchanged; stop/interrupt → discardEarly; typed turns never' }, async () => {
  const c = await session();
  replyDelay = 3000; void c.submitTyped('a typed turn starts nothing early'); await sleep(20);   // a reply in progress, still thinking
  const begun: Array<{ text: string; signal: AbortSignal }> = [];
  registerEarlyWork('probe', async (text, signal) => { begun.push({ text, signal }); return text; });
  push({ type: 'partial', turnId: 'apple-u1', text: 'remind me about', cumulative: true });
  await sleep(EARLY_START_STABLE_MS - 150);
  push({ type: 'partial', turnId: 'apple-u1', text: 'remind me about the', cumulative: true });
  await sleep(EARLY_START_STABLE_MS - 100); assert.equal(begun.length, 0, 'a changing partial starts nothing');
  await sleep(200); assert.deepEqual(begun.map(b => b.text), ['remind me about the']);
  assert.equal(speaks().length, 0, 'nothing is spoken on a partial'); assert.deepEqual(asked, ['a typed turn starts nothing early'], 'nothing is asked on a partial');
  noteUnheardCause('owner-stop'); await c.interrupt('stop-control');
  assert.equal(begun[0].signal.aborted, true, 'Stop throws the early work away');
  assert.equal(begun.length, 1, 'the typed turn started nothing early');
  push({ type: 'partial', turnId: 'apple-u2', text: 'tell me', cumulative: true }); await sleep(EARLY_START_STABLE_MS + 50);
  assert.equal(begun.length, 2);
  await c.stop(); assert.equal(begun[1].signal.aborted, true, 'the conversation ending throws it away');
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_7.speaking_reply_not_cancelled_by_newer_typed_or_desk_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'sessionController.sendTyped/say → isSpeaking → wait (one waiting, latest wins) → runWaiting; interrupt/stop drop it' }, async () => {
  let c = await session();
  speakMs = 600;
  await c.submitTyped('First question for you'); await until(() => replies(c)[0]?.delivery === 'playing', 'speaking');
  const b = await submitTypedTurn(c, 'again B', { preferredMode: 'qwen-local', start: async () => {}, starting: { current: false } });
  const deskAsk = c.say('again desk C');   // the Desk Lab hands TAI something
  assert.equal(b.accepted, true);
  await sleep(50);
  assert.equal(cmds.filter(x => x.cmd === 'interrupt').length, 0, 'the speaking reply is not cut off');
  assert.equal(replies(c)[0].delivery, 'playing');
  assert.equal(recentUnheardCause(), null, 'a newer typed turn that waits notes no stop cause');
  await until(() => replies(c).length === 2 && replies(c)[1].delivery === 'heard', 'the waiting turn ran after the reply finished', 6000);
  assert.equal(replies(c)[0].delivery, 'heard', 'the first reply was heard in full');
  assert.deepEqual(asked, ['First question for you', 'again desk C'], 'at most one waits: the later one replaced it');
  assert.equal(typeof await deskAsk, 'string'); await b.done;
  // Stop drops a waiting turn too (house rule 3).
  await c.submitTyped('Second question for you'); await until(() => replies(c)[2]?.delivery === 'playing', 'speaking again');
  const d = await c.submitTyped('again D');
  assert.equal(d.outcome, 'accepted');
  noteUnheardCause('owner-stop'); await c.interrupt('stop-control');
  await sleep(speakMs + 200);
  assert.ok(!asked.includes('again D'), 'Stop: the waiting turn never runs');
  await c.stop();
  // A reply replaced while still thinking is dropped silently and counted apart.
  c = await session(); replyDelay = 600;
  await submitTypedTurn(c, 'Slow first question', { preferredMode: 'qwen-local', start: async () => {}, starting: { current: false } });
  await sleep(100);
  await submitTypedTurn(c, 'Faster second question', { preferredMode: 'qwen-local', start: async () => {}, starting: { current: false } });
  await until(() => records.length === 2, 'two records', 6000);
  assert.equal(records[0].outcome.unheardReason, 'replaced-before-sound');
  assert.ok(!speaks().some(x => /Slow first/.test(x.text ?? '')), 'nothing of the replaced reply was spoken');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_9.conversation_start_recorded_by_the_recorder', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'turnRecorder.observe session.stopped / playback.started → conversationStartRecord → queueDecisionRecord' }, async () => {
  let c = await session();
  await c.stop('stopped by owner');
  assert.equal(decisions.length, 1);
  assert.equal(decisions[0].outcome, 'ended-before-reply'); assert.equal(decisions[0].endedBy, 'stopped-by-owner'); assert.equal(decisions[0].micStarted, true); assert.equal(decisions[0].turns, 0);
  assert.ok(Number(decisions[0].msToEnd) < 20_000);
  c = await session();
  await c.submitTyped('Say something please friend'); await until(() => replies(c)[0]?.delivery === 'heard', 'heard');
  await c.stop('stopped by owner');
  assert.deepEqual(decisions.map(d => d.outcome), ['answered'], 'answered once, and no early-drop record');
  assert.ok(Number(decisions[0].firstSoundMs) >= 0);
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_2.pocket_ack_kept_at_warm_up_and_replayed', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.connect → prepareAckLines (ackPrepare) → ackReady → ackBank.markReady; playAck → ackSpeak (replay); Stop' }, async () => {
  kept.clear(); synthesised.length = 0; warmMs = 1500;
  let c = await session('pocket:jane');
  replyDelay = 1500;
  assert.deepEqual(cmds.filter(x => x.cmd === 'ackPrepare').length, 1, 'warm-up asks for the lines once, at connect');
  // Before the lines are kept: a slow turn gets no acknowledgment (never a synthesis on the turn).
  await c.submitTyped('Tell me about the tides'); await until(() => replies(c)[0]?.delivery === 'heard', 'first answer', 6000);
  assert.equal(cmds.filter(x => x.cmd === 'ackSpeak' || (x.text && ACK_LINES.thinking.includes(x.text))).length, 0, 'not ready: nothing said');
  await until(() => synthesised.length === ALL_ACK_LINES.length, 'every line kept in Pocket', 3000);
  assert.ok(synthesised.every(x => x.voiceId === 'pocket:jane'));
  // Kept: replayed, and only replayed.
  const before = synthesised.length;
  await c.submitTyped('Tell me about the moon'); await until(() => replies(c)[1]?.delivery === 'heard', 'second answer', 6000);
  const ackCmds = cmds.filter(x => x.cmd === 'ackSpeak');
  assert.equal(ackCmds.length, 1); assert.ok(ACK_LINES.thinking.includes(ackCmds[0].text!)); assert.equal(ackCmds[0].replyId, replies(c)[1].responseId);
  assert.equal(synthesised.length, before, 'no synthesis on the turn');
  assert.ok(!cmds.some(x => (x.cmd === 'speakGenerated' || x.cmd === 'ttsPrefetch' || x.cmd === 'speak') && ACK_LINES.thinking.includes(x.text ?? '')), 'the line is never sent for synthesis');
  await until(() => records.length === 2, 'records'); assert.deepEqual(records[1].ack, { doing: 'thinking', line: ACK_LINES.thinking.indexOf(ackCmds[0].text!), heard: true }); assert.equal(records[0].ack, undefined);
  // Stop while the line plays: it stops, and the answer never speaks.
  ackMs = 1500; replyDelay = 1300;
  await c.submitTyped('One more question for you'); await until(() => events.some(e => e.type === 'ttsStarted' && e.utteranceId === `${replies(c)[2]?.responseId}-ack`), 'line playing', 4000);
  noteUnheardCause('owner-stop'); await c.interrupt('stop-control');
  await sleep(500);
  assert.ok(events.some(e => e.type === 'ttsEnded' && e.utteranceId?.endsWith('-ack')), 'the line was stopped');
  assert.ok(!speaks().some(x => x.replyId === replies(c)[2].responseId && x.cmd !== 'ackSpeak'), 'Stop: the answer never speaks');
  await c.stop();
  // Another voice: rebuilt. Jane's lines are not Anna's; a stale ackReady for Jane is ignored.
  warmMs = 2500; c = await session('pocket:anna'); replyDelay = 1500;
  push({ type: 'ackReady', voiceId: 'pocket:jane', text: 'Thinking about that.' });
  await c.submitTyped('Question in a new voice'); await until(() => replies(c)[0]?.delivery === 'heard', 'answer in anna', 6000);
  assert.equal(cmds.filter(x => x.cmd === 'ackSpeak').length, 0, 'Anna\'s lines were not ready yet');
  await until(() => synthesised.some(x => x.voiceId === 'pocket:anna'), 'rebuilt for anna', 4000);
  await c.stop();
  warmMs = 150;
});

await provesAsync({ claim: undefined as never, id: 'v6874.d1_7.callers_note_no_cause_while_a_reply_speaks', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'floor/replySpeaking.noteReplacingCause (TaiAppHost probe; deskLook, replicaStage, TaiAppHost callers)' }, async () => {
  const c = await session();
  const off = setReplySpeakingProbe(() => replySpeaking(c.getSnapshot()));
  speakMs = 600;
  await c.submitTyped('First question for you'); await until(() => replies(c)[0]?.delivery === 'playing', 'speaking');
  resetTurnTimingsForTests();
  noteReplacingCause('desk-event'); const ask = c.say('again from the desk');
  assert.equal(recentUnheardCause(), null, 'a Desk Lab event that waits notes nothing');
  await until(() => replies(c)[1]?.delivery === 'heard', 'the desk ask ran after the reply', 6000); await ask;
  await until(() => records.length >= 2, 'records');
  assert.equal(records[0].outcome.delivery, 'heard'); assert.equal(records[0].outcome.unheardReason, undefined, 'finished normally, no desk-event cause');
  // Not speaking (thinking): the cause is noted, because the reply will be replaced.
  replyDelay = 800; void c.submitTyped('Slow thinking question'); await sleep(50);
  noteReplacingCause('desk-event'); assert.equal(recentUnheardCause(), 'desk-event');
  off(); await c.stop();
});

// ── Owner Checkpoint A correctives (C2, C7): Ty's desk session, where "What's this?" arrived as "What", "Whats", "What's this?" ──
await provesAsync({ claim: undefined as never, id: 'v6874.cpa.c2.short_pointing_question_closes_early', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'floor/finishRule.shortPointingQuestion → appleSpeechAdapter.onPartial → closeOnCompleteRequest' }, async () => {
  for (const t of ["What's this?", 'whats this', 'what is that', 'Who is that?', 'what are these', 'where does this go']) assert.ok(shortPointingQuestion(t), t);
  for (const t of ['What', 'Whats', 'this', 'what time', 'remind me about this', 'what is the weather like in this town today then']) assert.ok(!shortPointingQuestion(t), t);
  assert.equal(finishSilenceMs("What's this"), COMPLETE_REQUEST_SILENCE_MS, 'two words that lack nothing: the short silence, not Ty’s 2.2 s');
  const c = await session(); setEarlyClose(true);   // round 3 (K1): the rule is off by default; this proves it when on
  const t0 = Date.now();
  push({ type: 'partial', turnId: 'apple-u1', text: "What's this", cumulative: true });
  await until(() => asked.length === 1, 'closed on the short question', 1500);
  assert.ok(Date.now() - t0 < 900, 'well inside a second');
  await until(() => records.length === 1, 'record');
  assert.equal(records[0].finish?.rule, 'complete-request');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.cpa.c2.revised_sentence_starts_one_reply_not_a_chain', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.onFinal → restartAfterRevision (REVISION_SETTLE_MS) → speakReply once; one acknowledgment per owner turn' }, async () => {
  const c = await session();
  replyDelay = 1700;
  const final = (text: string) => push({ type: 'final', turnId: 'apple-u1', text, provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 2200 } });
  final('What');
  await until(() => asked.length === 1, 'the first close is answered');
  await sleep(60); final('Whats');
  await sleep(60); final("What's this?");
  await until(() => asked.length === 2, 'one restart, with the settled words', 3000);
  assert.equal(asked[1], "What's this?");
  await until(() => records.length === 2 && records.every(r => r.outcome.delivery !== 'playing') && !c.getSnapshot().activeResponseId, 'both replies recorded', 8000);
  assert.deepEqual(asked, ['What', "What's this?"], 'three closes, two replies: the middle revision started nothing');
  assert.equal(records[0].outcome.unheardReason, 'late-revision');
  const acks = cmds.filter(x => x.utteranceId?.endsWith('-ack'));
  assert.equal(acks.length, 1, 'one acknowledgment for the owner turn, however many replies it took');
  assert.ok(records.some(r => r.waits?.some(w => w.name === 'revision-settle')), 'the wait for the words to settle is named in the record');
  assert.ok(!records[1].waits?.some(w => w.name === 'previous-reply-settle' && w.ms > REPLY_RELEASE_MS + 150), 'the restarted reply did not wait on the cancelled one');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.cpa.c2.cancelled_reply_releases_the_next_at_once', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.speakReply: previous-reply-interrupt, then at most REPLY_RELEASE_MS for the old reply to settle' }, async () => {
  const c = await session();
  stubborn = 1;                                            // the first reply ignores its cancellation for 3 s (Ty's 12.8 s settle)
  void c.submitTyped('a question that gets stuck');
  await until(() => asked.length === 1, 'first asked');
  const t0 = Date.now();
  void c.submitTyped('the next question');
  await until(() => asked.length === 2, 'the next reply starts', 2000);
  assert.ok(Date.now() - t0 < REPLY_RELEASE_MS + 400, `released at once (${Date.now() - t0} ms), not when the stuck reply finally ends`);
  await until(() => records.some(r => r.text.prompt === 'the next question' && r.outcome.delivery !== 'playing' && r.stages.firstAudioOut != null), 'the next reply is spoken', 6000);
  const next = records.find(r => r.text.prompt === 'the next question')!;
  assert.ok((next.waits ?? []).filter(w => w.name === 'previous-reply-settle').every(w => w.ms <= REPLY_RELEASE_MS + 150));
  await sleep(3100);                                       // the stuck reply ends at last: nothing of it is shown or spoken
  assert.ok(!speaks().some(x => /gets stuck/.test(x.text ?? '')), 'the cancelled reply never spoke');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.cpa.c7.ack_record_matches_what_was_asked_for', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.playAck → noteTurnAck(heard:false) → ttsStarted heard:true; reply end → noteTurnAckState' }, async () => {
  const c = await session();
  // A quick answer: no line, and the record says why.
  void c.submitTyped('quick one');
  await until(() => records.length === 1 && records[0].outcome.delivery !== 'playing' && !c.getSnapshot().activeResponseId, 'quick record');
  assert.equal(records[0].ack, undefined); assert.equal(records[0].ackState, 'answered');
  // A line that was asked for and whose sound LocAI Voice never reports stays on the record, marked not heard.
  replyDelay = 1500; startDelay = 100_000;                 // the voice never reports a start
  void c.submitTyped('slow one');
  await until(() => cmds.some(x => x.utteranceId?.endsWith('-ack')), 'the line was asked for', 3000);
  await c.interrupt('stop-control');
  await until(() => records.length === 2, 'second record', 3000);
  assert.deepEqual([records[1].ack?.doing, records[1].ack?.heard], ['thinking', false], 'asked for, never reported as sounding: recorded as such');
  await c.stop();
});


// ── Corrective round 3 (K1): Ty's session tai-mwjxxavm-p1504q. LocAI closed "What is that?" after 350 ms, LocAI Voice kept
// the same turn open, and everything he said next arrived as revisions of a turn already answered and was dropped. ──
proves({ claim: undefined as never, id: 'v6874.k1.words_beyond_what_was_answered', evidence: 'production-behavior', sourceRef: 'floor/finishRule.wordsBeyond' }, () => {
  assert.equal(wordsBeyond('What is that?', 'What is that the thing on my screen'), 'the thing on my screen');
  assert.equal(wordsBeyond('What is that', "What's that the screen"), 'the screen', 'a re-heard answered word ("what is" → "what\'s")');
  assert.equal(wordsBeyond('What is that', 'what is that?'), '', 'the same words again: nothing new');
  assert.equal(wordsBeyond('What is that', 'What is this'), '', 'a re-wording of the same request: nothing new');
  assert.equal(wordsBeyond('What is that', 'What'), '');
  assert.equal(wordsBeyond('', 'anything at all'), '');
  assert.equal(wordsBeyond('What is that the thing on my screen', 'What is that the thing on my screen. What is the capital of France?'), 'What is the capital of France?', 'measured from everything said so far');
});

await provesAsync({ claim: undefined as never, id: 'v6874.k1.early_close_off_turns_close_on_tys_delay', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'floor/finishRule.earlyCloseEnabled (off) → appleSpeechAdapter.onPartial: no closeOnCompleteRequest; LocAI Voice\'s own close' }, async () => {
  const c = await session();
  assert.equal(earlyCloseEnabled(), false, 'Ty\'s decision: off');
  push({ type: 'partial', turnId: 'apple-u1', text: 'What is that', cumulative: true });
  await sleep(COMPLETE_REQUEST_SILENCE_MS + 400);
  assert.equal(users(c)[0]?.status, 'partial', 'a complete short question is not closed by LocAI');
  assert.equal(asked.length, 0); assert.ok(!cmds.some(x => x.cmd === 'turnBoundary'), 'LocAI closed nothing, so it names no boundary');
  push({ type: 'final', turnId: 'apple-u1', text: 'What is that', provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 2200 } });
  await until(() => asked.length === 1, 'answered on LocAI Voice\'s close');
  await until(() => records.length === 1, 'record');
  assert.equal(records[0].finish?.rule, 'default');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.k1.words_after_reply_began_are_a_new_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.onFinal late revision → wordsBeyond → new turn (respond); ttsStarted → turnBoundary answered' }, async () => {
  const c = await session();
  speakMs = 400;
  const final = (text: string) => push({ type: 'final', turnId: 'apple-u1', text, provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 2200 } });
  final('What is that?');
  await until(() => replies(c)[0]?.delivery === 'playing', 'TAI is answering');
  await until(() => cmds.some(x => x.cmd === 'turnBoundary'), 'LocAI names the boundary at the answer\'s first sound');
  assert.deepEqual(cmds.filter(x => x.cmd === 'turnBoundary').map(x => [x.turnId, x.why]), [['apple-u1', 'answered']]);
  // An older LocAI Voice (or the recognizer anyway) reports what he said next as more words of the answered turn, after
  // LocAI Voice's late-final window (v6.8.8.2 R6: inside it, the words join the turn; proved below).
  skew += LATE_JOIN_MS + 500;
  final('What is that? The thing on my screen');
  await until(() => asked.length === 2, 'the new words get their own reply');
  assert.deepEqual(asked, ['What is that?', 'The thing on my screen'], 'never dropped; never the answered words again');
  const u = users(c);
  assert.equal(u[0].text, 'What is that?', 'the answered turn is unchanged');
  assert.equal(u[1].id, 'apple-u1-l1'); assert.equal(u[1].text, 'The thing on my screen');
  // The same words once more: nothing new, nothing asked.
  await until(settled(c), 'answered'); final('What is that? The thing on my screen.');
  await sleep(200); assert.equal(asked.length, 2);
  // More words again, measured from everything said so far.
  final('What is that? The thing on my screen. What is the capital of France?');
  await until(() => asked.length === 3, 'the third sentence is answered too');
  assert.equal(asked[2], 'What is the capital of France?');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v688.u2.words_after_reply_began_say_which_turn_they_continue', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.onFinal late revision → new turn with `continues` {turnId, joined} only while a model\'s plain answer was under way (noteAnswerRoute)' }, async () => {
  const final = (text: string) => push({ type: 'final', turnId: 'apple-u1', text, provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 2200 } });
  // A model's plain answer was under way: the later words are their own turn, and it says what it continues.
  let c = await session(); speakMs = 400; routeAs = { answeredBy: 'qwen', tier: 'rules', reason: 'scripted' };
  final('Have you heard anything about');
  await until(() => replies(c)[0]?.delivery === 'playing', 'TAI is answering the first half');
  skew += LATE_JOIN_MS + 500;   // v6.8.8.2 R6: after LocAI Voice's late-final window
  final('Have you heard anything about GPT 6.2 that came out this week');
  await until(() => asked.length === 2, 'the later words are answered');
  assert.equal(asked[1], 'GPT 6.2 that came out this week', 'the turn itself is the new words (host rules never see the first half twice)');
  assert.deepEqual(continued[1], { turnId: 'apple-u1', joined: 'Have you heard anything about GPT 6.2 that came out this week' }, 'and the brain is told the joined sentence');
  assert.equal(continued[0], null);
  const u = users(c); assert.equal(u[0].text, 'Have you heard anything about'); assert.equal(u[1].text, 'GPT 6.2 that came out this week', 'the transcript shows what was said, once');
  await c.stop();
  // v6.8.8.4 A3 (one rule): whatever her first reply was (a Hub job started, an object named, a look, a tool), more words
  // while her reply has been audible less than CONTINUATION_MS extend the turn (joined: the whole sentence, once); after it
  // they are a new turn that says what it continues, like every other barge-in split.
  for (const acted of [{ answeredBy: 'none', tier: 'rules', intent: 'hub' }, { answeredBy: 'qwen', tier: 'rules', intent: 'look' }, { answeredBy: 'apple', tools: [{ capability: 'sense.calendar.read', outcome: 'ok' }] }]) {
    c = await session(); speakMs = 400; routeAs = acted;
    final('Make me a web page'); await until(() => replies(c)[0]?.delivery === 'playing', 'answering');
    skew += 200;   // inside CONTINUATION_MS: the same turn
    final('Make me a web page with a countdown'); await until(() => asked.length === 2, 'the whole sentence is answered');
    assert.equal(asked[1], 'Make me a web page with a countdown', `${JSON.stringify(acted)}: joined, answered once with the whole sentence`);
    assert.equal(users(c).length, 1); assert.equal(continued[1], null);
    await c.stop();
    c = await session(); speakMs = 400; routeAs = acted;
    final('Make me a web page'); await until(() => replies(c)[0]?.delivery === 'playing', 'answering');
    skew += CONTINUATION_MS + 200;   // her reply has been audible long enough: a barge-in
    final('Make me a web page with a countdown'); await until(() => asked.length === 2, 'the later words are answered');
    assert.equal(asked[1], 'with a countdown'); assert.deepEqual(continued[1], { turnId: 'apple-u1', joined: 'Make me a web page with a countdown' }, `${JSON.stringify(acted)}: a new turn that says what it continues`);
    await c.stop();
  }
});

/* v6.8.8.2 R6 (Ty's tai-mwwo7amn: "Second option typh" then "phone camera." were two turns, each answered): a
   continuation of the same audio inside LocAI Voice's late-final window joins the turn before any answer stands. The
   reply to the half stops; the whole is answered once, as a restart (lateRevision `joined`). */
await provesAsync({ claim: undefined as never, id: 'v6882.r6.a_continuation_inside_the_window_joins_its_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.onFinal late revision → LATE_JOIN_MS → joined → interruptReply + restartAfterRevision' }, async () => {
  const c = await session(); speakMs = 400; routeAs = { answeredBy: 'qwen', tier: 'rules', reason: 'scripted' };
  const final = (text: string) => push({ type: 'final', turnId: 'apple-u1', text, provisional: false, timing: { closedOn: 'final', partialTurnDelayMs: 2200, finalTurnDelayMs: 2200 } });
  final('Second option typh');
  await until(() => replies(c)[0]?.delivery === 'playing', 'TAI is answering the half');
  skew += 500;   // inside CONTINUATION_MS
  final('Second option typhphone camera');
  await until(() => asked.length === 2, 'the whole is answered');
  assert.equal(asked[1], 'Second option typhphone camera', 'one turn, the whole sentence');
  assert.equal(users(c).length, 1, 'no second turn'); assert.equal(users(c)[0].text, 'Second option typhphone camera');
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'joined');
  assert.notEqual(replies(c)[0]?.delivery, 'heard', 'the reply to the half was stopped');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6874.k1.boundary_only_to_a_voice_that_takes_it', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter ready.turnBoundary → sendTurnBoundary; closeOnCompleteRequest → closed' }, async () => {
  boundaryCapable = false;
  try {
    const c = await session();
    await c.submitTyped('Say something please friend'); await until(() => replies(c)[0]?.delivery === 'heard', 'heard');
    assert.ok(!cmds.some(x => x.cmd === 'turnBoundary'), 'an older LocAI Voice is sent nothing it would refuse');
    await c.stop();
  } finally { boundaryCapable = true; }
  const c = await session(); setEarlyClose(true);
  push({ type: 'partial', turnId: 'apple-u1', text: 'What is the capital of France?', cumulative: true });
  await until(() => asked.length === 1, 'closed early by LocAI (switched on)');
  assert.deepEqual(cmds.filter(x => x.cmd === 'turnBoundary').map(x => [x.turnId, x.why])[0], ['apple-u1', 'closed'], 'LocAI Voice is told at once, so it starts a new turn');
  await c.stop();
});

realClock();
finishEvidenceSuite('v6.8.7.4 Gate 1 — the floor: acknowledgment, finishing, early start, unheard replies, start drops');
