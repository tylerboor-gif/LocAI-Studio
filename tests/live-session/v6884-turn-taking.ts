// v6.8.8.4 Gate A (page half) — turn-taking on the page: P1 LocAI Voice alone decides when a turn has closed (the page's own timer is
// only a guard for a silent helper: HELPER_SILENT_GUARD_MS), P2 one rule for words after her reply starts (CONTINUATION_MS), P3 a hold
// keeps the turn open, P4/P5 a turn the page's guard answered is `turnSettled: false` and gets no acknowledgment. The real Apple speech
// adapter and session controller against a scripted LocAI Voice helper (as v6883-corrective-g3.ts) and a scripted responder. The
// sentences are neutral stand-ins of similar length to Ty's two sessions (house rule 1). No microphone, recognizer, voice or Mac is
// claimed.
//
// Run: node <runner> tests/live-session/v6884-turn-taking.ts   (a one-file runner: `runBundledTest(entry, 'label')` from
// scripts/run-bundled-test.mjs; the permanent runner is scripts/run-suites.mjs once the file is registered in suites.ts)
import '../support/setup';
import { strict as assert } from 'node:assert';
import * as Adapter from '../../src/utils/tai/appleSpeechAdapter';
import { createAppleSpeechAdapter, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

// The constants the builder adds (read through a namespace object: today they are undefined, which is the failure).
const NS: Record<string, unknown> = Adapter;
const GUARD = () => NS.HELPER_SILENT_GUARD_MS as number | undefined;
const CONTINUATION = () => NS.CONTINUATION_MS as number | undefined;
/* The guard shortened for the cases that need to reach it (as g3 shortens the cap). Off by default: P1 waits on real time. */
let guardShort = false;
const GUARD_SHORT_MS = 80;
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, guardShort && typeof GUARD() === 'number' && ms === GUARD() ? GUARD_SHORT_MS : ms)) as typeof setTimeout;

let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
const playing = new Set<string>();
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push({ ...b, at: Date.now() });
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true, turnBoundary: 1 }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted' }), 1);
      if (b.cmd === 'speak' || b.cmd === 'ackSpeak') {
        const id = String(b.utteranceId); playing.add(id);
        setTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1);   // audible at once; never ends by itself (her reply is still playing)
        if (id.endsWith('-ack')) setTimeout(() => { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(b.text), heardMs: 5 }); }, 120);
      }
      if (b.cmd === 'interrupt') for (const id of [...playing]) { playing.delete(id); push({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: '', heardMs: 0 }); }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};

const REPLY = 'Sure, I can look into that for you and tell you what I find.';
const asked: string[] = [];
const ctxs: TaiResponderContext[] = [];
type Behave = (text: string, ctx: TaiResponderContext, n: number) => Promise<string> | string;
const speakReply: Behave = (_t, ctx) => { ctx.onText?.(REPLY); return REPLY; };
let behave: Behave = speakReply;
const responder: TaiResponder = { source: 'fixture', label: 'scripted', streaming: true, async respond(text, ctx) { asked.push(text); ctxs.push(ctx); return behave(text, ctx, asked.length); } };
let skew = 0;
const sleep = (ms: number) => new Promise(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = (closedOn: 'final' | 'provisional' | 'settled') => ({ closedOn, partialTurnDelayMs: 2200, finalTurnDelayMs: 1400, appliedRevision: 1, pending: false });
async function session() {
  commands.length = 0; asked.length = 0; ctxs.length = 0; playing.clear(); skew = 0; behave = speakReply; guardShort = false;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, recordDecision: () => undefined, speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(10);
  return c;
}
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
const speaks = () => commands.filter(x => x.cmd === 'speak' || x.cmd === 'ackSpeak');
const acks = () => speaks().filter(x => String(x.utteranceId).endsWith('-ack'));
const finalEv = (id: string, text: string, o: { provisional?: boolean; settledBy?: string; closedOn?: 'final' | 'provisional' | 'settled' } = {}): HelperEvent =>
  ({ type: 'final', turnId: id, text, provisional: o.provisional === true, ...(o.settledBy ? { settledBy: o.settledBy } : {}), timing: timing(o.closedOn ?? (o.provisional ? 'provisional' : o.settledBy ? 'settled' : 'final')) });
const C = { claim: undefined as never, evidence: ['production-behavior', 'production-callsite'] as ('production-behavior' | 'production-callsite')[] };

// Neutral sentences: a first part and the whole (similar in length to Ty's; none of his words).
const FRAG1 = 'so I was wondering if', WHOLE1 = 'so I was wondering if we could move the weekly planning meeting to thursday so everyone can go.';
const FIRST2 = 'when you get a moment could you look over the draft for the garden', WHOLE2 = 'when you get a moment could you look over the draft for the garden plan and tell me if the budget part still makes sense for next spring.';

await provesAsync({ ...C, id: 'v6884.a.p1_constants', sourceRef: 'appleSpeechAdapter.ts HELPER_SILENT_GUARD_MS (6,000), CONTINUATION_MS (1,500)' }, async () => {
  assert.equal(GUARD(), 6000, 'HELPER_SILENT_GUARD_MS is exported and is 6,000 ms');
  assert.equal(CONTINUATION(), 1500, 'CONTINUATION_MS is exported and is 1,500 ms');
});

await provesAsync({ ...C, id: 'v6884.a.p1_a_provisional_close_waits_for_locai_voices_settling_final', sourceRef: 'appleSpeechAdapter.ts onFinal provisional → no page timer answers it (only HELPER_SILENT_GUARD_MS)' }, async () => {
  const c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));
  await sleep(2000);   // 1,400 ms is the old page timer; LocAI Voice has not settled the turn
  assert.deepEqual(asked, [], 'the responder is not asked 2,000 ms after a provisional close with nothing more from the helper');
  push(finalEv('apple-u1', WHOLE1, { settledBy: 'final' }));   // LocAI Voice's settling final: same id, provisional false, the whole sentence
  await until(() => asked.length >= 1, 'asked after the settling final');
  await sleep(150);
  assert.deepEqual(asked, [WHOLE1], 'asked once, with the whole sentence');
  assert.equal(users(c).length, 1); assert.equal(users(c)[0].text, WHOLE1);
  await c.stop();
});

/** The reply to the first words is audible; more words of the same sentence arrive (same turn id) `afterMs` later. */
async function lateRevision(first: string, revised: string, afterMs: number, route: Record<string, unknown> | null, line = REPLY) {
  const c = await session();
  behave = (_t, ctx) => { if (route) ctx.onRoute?.(route as never); ctx.onText?.(line); return line; };
  push({ type: 'partial', turnId: 'apple-u1', text: first });
  push(finalEv('apple-u1', first));
  await until(() => asked.length === 1, 'the first words are answered');
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  skew += afterMs;
  push(finalEv('apple-u1', revised));
  return c;
}
const HOST_LINE = 'Nothing is waiting for you right now.';

await provesAsync({ ...C, id: 'v6884.a.p2a_a_revision_500_ms_into_her_reply_joins_the_turn', sourceRef: 'appleSpeechAdapter.ts onFinal late revision: inside CONTINUATION_MS → joined (interrupt, whole sentence, one turn)' }, async () => {
  const c = await lateRevision('could we met on thursday', 'could we meet on thursday afternoon', 500, { answeredBy: 'qwen', tier: 'rules', reason: 'scripted' });
  await until(() => asked.length === 2, 'the whole sentence is asked again', 4000);
  assert.deepEqual(asked, ['could we met on thursday', 'could we meet on thursday afternoon']);
  await sleep(100);
  assert.ok(commands.some(x => x.cmd === 'interrupt'), 'her reply was interrupted');
  assert.equal(users(c).length, 1, 'one user turn'); assert.equal(users(c)[0].text, 'could we meet on thursday afternoon');
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'joined');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p2b_the_same_when_her_first_reply_was_a_host_line', sourceRef: 'appleSpeechAdapter.ts onFinal late revision: a host line (answeredBy none, request waiting) is no reason to make the words a new turn' }, async () => {
  const route = { answeredBy: 'none', tier: 'rules', reason: 'host line', host: { kind: 'status', whole: true }, request: 'waiting' };
  const c = await lateRevision('what is waiting for', 'what is waiting for me right now', 500, route, HOST_LINE);
  await until(() => asked.length === 2, 'the whole sentence is asked again', 4000);
  assert.deepEqual(asked, ['what is waiting for', 'what is waiting for me right now'], 'asked again with the whole sentence');
  await sleep(100);
  assert.ok(commands.some(x => x.cmd === 'interrupt'), 'the host line was interrupted');
  assert.equal(users(c).length, 1, 'one user turn, not a new turn of the extra words');
  assert.equal(users(c)[0].text, 'what is waiting for me right now');
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'joined');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p2c_a_revision_after_1500_ms_is_a_new_turn_that_continues', sourceRef: 'appleSpeechAdapter.ts onFinal late revision: past CONTINUATION_MS → new-turn with `continues` (barge-in)' }, async () => {
  const c = await lateRevision(FIRST2, WHOLE2, 2500, { answeredBy: 'qwen', tier: 'rules', reason: 'scripted' });   // still inside 4 s of the close
  await until(() => asked.length === 2, 'the new words are answered', 4000);
  const extra = WHOLE2.slice(FIRST2.length).trim();
  assert.equal(asked[1], extra, 'the new turn is only the words beyond the answered ones');
  assert.deepEqual(ctxs[1].continues, { turnId: 'apple-u1', joined: WHOLE2 }, 'the brain is told what it continues');
  const u = users(c);
  assert.equal(u.length, 2, 'a new user turn'); assert.equal(u[0].text, FIRST2, 'the answered turn is unchanged'); assert.equal(u[1].text, extra);
  assert.equal(u[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'new-turn');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p2d_a_revision_that_starts_with_the_answered_words_does_not_repeat_them', sourceRef: 'appleSpeechAdapter.ts onFinal joined: turn.text = the revision (replaced, never appended)' }, async () => {
  const first = 'what is the best way', whole = 'what is the best way to clean an old guitar';
  const c = await lateRevision(first, whole, 500, { answeredBy: 'qwen', tier: 'rules', reason: 'scripted' });
  await until(() => asked.length === 2, 'asked again', 4000);
  assert.deepEqual(asked, [first, whole]);
  await sleep(100);
  assert.equal(users(c).length, 1); assert.equal(users(c)[0].text, whole, 'the user turn\'s text equals the revision exactly');
  assert.doesNotMatch(users(c)[0].text, /what is the best way.*what is the best way/);
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'joined');
  await c.stop();
});

const HOLD = { request: 'hold', answeredBy: 'none', tier: 'apple-model' };
await provesAsync({ ...C, id: 'v6884.a.p3_a_hold_keeps_the_turn_open_and_the_next_words_join_it', sourceRef: 'appleSpeechAdapter.ts a hold route (request hold, answeredBy none) → the next turn id joins; resumedHold; no acknowledgment' }, async () => {
  const c = await session();
  behave = (_t, ctx, n) => { if (n === 1) { ctx.onRoute?.(HOLD as never); return ''; } ctx.onText?.(REPLY); return REPLY; };
  const part1 = 'could you add milk to the', part2 = 'shopping list for tomorrow';
  push({ type: 'partial', turnId: 'apple-u1', text: part1 });
  push(finalEv('apple-u1', part1));
  await until(() => asked.length === 1, 'the first part was decided on (a hold)');
  await sleep(1500);   // inside 2 s; past the 1.2 s acknowledgment deadline
  assert.equal(acks().length, 0, 'no acknowledgment was spoken for the held turn');
  push({ type: 'partial', turnId: 'apple-u2', text: part2 });
  push(finalEv('apple-u2', part2));   // a NEW native turn id
  await until(() => asked.length === 2, 'asked once more', 4000);
  await sleep(300);
  assert.deepEqual(asked, [part1, `${part1} ${part2}`], 'asked once more, with both parts joined');
  assert.equal((ctxs[1] as { resumedHold?: boolean }).resumedHold, true, 'the responder\'s context says it resumed a hold');
  assert.equal(users(c).length, 1, 'one user turn'); assert.equal(users(c)[0].text, `${part1} ${part2}`);
  assert.equal(acks().length, 0, 'no -ack speak or ackSpeak command for the held turn');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p3b_a_hold_with_no_more_speech_ends_quietly', sourceRef: 'appleSpeechAdapter.ts hold window (4,000 ms) → nothing spoken' }, async () => {
  const c = await session();
  behave = (_t, ctx) => { ctx.onRoute?.(HOLD as never); return ''; };
  push({ type: 'partial', turnId: 'apple-u1', text: 'give me a second to think' });
  push(finalEv('apple-u1', 'give me a second to think'));
  await until(() => asked.length === 1, 'decided (a hold)');
  await sleep(4500);   // past the 4 s hold window
  assert.equal(speaks().length, 0, `nothing spoken: ${JSON.stringify(speaks().map(x => x.utteranceId))}`);
  assert.equal(asked.length, 1, 'not asked again');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p4_a_turn_answered_by_the_pages_guard_is_not_settled', sourceRef: 'appleSpeechAdapter.ts HELPER_SILENT_GUARD_MS → respond with turnSettled false, settledBy helper-silent' }, async () => {
  const c = await session(); guardShort = true;
  behave = (_t, ctx) => { ctx.onText?.(REPLY); return REPLY; };
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));   // then the helper says nothing more
  await until(() => asked.length === 1, 'the page\'s guard answered the silent helper', 8000);
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, false, 'the context says the turn was not settled by LocAI Voice');
  await sleep(50);
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.settledBy, 'helper-silent');
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p5_no_acknowledgment_on_a_turn_the_guard_answered', sourceRef: 'appleSpeechAdapter.ts answer(): no scheduleAcknowledgment when turnSettled is false' }, async () => {
  const c = await session(); guardShort = true;
  let ackAtReturn = -1;
  behave = async (_t, ctx) => { await sleep(1600); ackAtReturn = acks().length; ctx.onText?.(REPLY); return REPLY; };   // slower than the 1.2 s acknowledgment deadline
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));
  await until(() => ackAtReturn >= 0, 'the responder returned', 9000);
  assert.equal(ackAtReturn, 0, 'no -ack command before the responder returned');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, false);
  await c.stop();
});

await provesAsync({ ...C, id: 'v6884.a.p4_a_turn_settled_by_locai_voice_is_settled', sourceRef: 'appleSpeechAdapter.ts respond with turnSettled true (a final, or a settling final)' }, async () => {
  let c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: 'what is the capital of France' });
  push(finalEv('apple-u1', 'what is the capital of France'));
  await until(() => asked.length === 1, 'asked on LocAI Voice\'s own final');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, true, 'a final LocAI Voice closed: settled');
  await c.stop();
  c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));
  push(finalEv('apple-u1', FRAG1, { settledBy: 'final' }));
  await until(() => asked.length === 1, 'asked on the settling final');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, true, 'a provisional close LocAI Voice settled: settled');
  await c.stop();
});

(globalThis as { setTimeout: unknown }).setTimeout = realSetTimeout;
finishEvidenceSuite('v6.8.8.4 Gate A (page) — LocAI Voice decides the close; one rule for words after her reply starts; a hold keeps the turn open; the guard\'s turns are unsettled');
