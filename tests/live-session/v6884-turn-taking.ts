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
import { mock } from 'node:test';
import * as Adapter from '../../src/utils/tai/appleSpeechAdapter';
import { createAppleSpeechAdapter, CONTINUATION_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { repeatsTail, withoutFirstWords } from '../../src/utils/tai/floor/finishRule';
import type { TaiSessionEvent } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

// The constants the builder adds (read through a namespace object: today they are undefined, which is the failure).
const NS: Record<string, unknown> = Adapter;
const GUARD = () => NS.HELPER_SILENT_GUARD_MS as number | undefined;
const CONTINUATION = () => NS.CONTINUATION_MS as number | undefined;
/* A fake clock for the whole file, so the waits below cost no real time. Every page and stand-in timer is mocked, and the
   adapter's `now` moves with it (`skew`). `sleep` and `until` move the clock; `later` is a stand-in waiting on it. */
mock.timers.enable({ apis: ['setTimeout'] });
const STEP_MS = 5;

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
const records: Array<Record<string, unknown>> = [];
const events: TaiSessionEvent[] = [];
const step = async (ms: number) => { await new Promise(r => setImmediate(r)); mock.timers.tick(ms); skew += ms; await new Promise(r => setImmediate(r)); };
const sleep = async (ms: number) => { for (let left = ms; left > 0; left -= STEP_MS) await step(Math.min(STEP_MS, left)); };
const later = (ms: number) => new Promise(r => setTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { for (let gone = 0; !f(); gone += STEP_MS) { if (gone > ms) throw new Error(`Timed out: ${label}`); await step(STEP_MS); } };
const timing = (closedOn: 'final' | 'provisional' | 'settled') => ({ closedOn, partialTurnDelayMs: 2200, finalTurnDelayMs: 1400, appliedRevision: 1, pending: false });
/** A controller call that itself waits on timers: the clock moves until it is done. */
async function drive<T>(p: Promise<T>): Promise<T> { let done = false; const end = () => { done = true; }; p.then(end, end); for (let gone = 0; !done && gone < 30_000; gone += STEP_MS) await step(STEP_MS); return p; }
async function session() {
  commands.length = 0; asked.length = 0; ctxs.length = 0; records.length = 0; events.length = 0; playing.clear(); skew = 0; behave = speakReply;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, recordDecision: d => records.push(d), speechTimeoutMs: 3000 }) }, observe: e => events.push(e) });
  await drive(c.start('apple-local')); await sleep(10);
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
  await drive(c.stop());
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
  await drive(c.stop());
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
  await drive(c.stop());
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
  await drive(c.stop());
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
  await drive(c.stop());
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
  await drive(c.stop());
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
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.p4_a_turn_answered_by_the_pages_guard_is_not_settled', sourceRef: 'appleSpeechAdapter.ts HELPER_SILENT_GUARD_MS → respond with turnSettled false, settledBy helper-silent' }, async () => {
  const c = await session();
  behave = (_t, ctx) => { ctx.onText?.(REPLY); return REPLY; };
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));   // then the helper says nothing more
  await until(() => asked.length === 1, 'the page\'s guard answered the silent helper', 8000);
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, false, 'the context says the turn was not settled by LocAI Voice');
  await sleep(50);
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.settledBy, 'helper-silent');
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.p5_no_acknowledgment_on_a_turn_the_guard_answered', sourceRef: 'appleSpeechAdapter.ts answer(): no scheduleAcknowledgment when turnSettled is false' }, async () => {
  const c = await session();
  let ackAtReturn = -1;
  behave = async (_t, ctx) => { await later(1600); ackAtReturn = acks().length; ctx.onText?.(REPLY); return REPLY; };   // slower than the 1.2 s acknowledgment deadline
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));
  await until(() => ackAtReturn >= 0, 'the responder returned', 9000);
  assert.equal(ackAtReturn, 0, 'no -ack command before the responder returned');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, false);
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.p4_a_turn_settled_by_locai_voice_is_settled', sourceRef: 'appleSpeechAdapter.ts respond with turnSettled true (a final, or a settling final)' }, async () => {
  let c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: 'what is the capital of France' });
  push(finalEv('apple-u1', 'what is the capital of France'));
  await until(() => asked.length === 1, 'asked on LocAI Voice\'s own final');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, true, 'a final LocAI Voice closed: settled');
  await drive(c.stop());
  c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));
  push(finalEv('apple-u1', FRAG1, { settledBy: 'final' }));
  await until(() => asked.length === 1, 'asked on the settling final');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, true, 'a provisional close LocAI Voice settled: settled');
  await drive(c.stop());
});


/* ── v6.8.8.4 Gate A additions: ports of the v6.8.8.3 G3 promises (that file is retired: the page's 1,400 ms cap and JOIN_AFTER_CAP_MS are gone),
      and the builder's later rules (a hold read from the merged route, the re-reported tail, overlapping audio, a 'next-turn' settle) ── */
const HER_OPENING = 'sure I can look into that for you and tell you what';
/** LocAI Voice heard speech over her playback: held partials, then it drops the turn (echoSuppressed). */
function heldThenSuppressed(id: string, words: string) {
  const w = words.split(' ');
  push({ type: 'partial', turnId: id, text: w[0], held: true });
  push({ type: 'partial', turnId: id, text: words, held: true });
  push({ type: 'echoSuppressed', turnId: id, reason: 'playback-turn-without-confirmed-interruption' });
}
const joinedRecords = () => records.filter(r => r.kind === 'joined-continuation');

await provesAsync({ ...C, id: 'v6884.a.g3port_words_heard_over_her_reply_join_the_turn_and_are_answered_once', sourceRef: 'appleSpeechAdapter.ts echoSuppressed → joinToAnswered(suppressed) → interruptReply + restartAfterRevision; user.joined; record joined-continuation (ported from v6883.g3 a_continuation_heard_over_her_reply_joins_the_capped_turn)' }, async () => {
  const c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1));
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  skew += 800;
  heldThenSuppressed('apple-u2', 'we could move the weekly meeting');
  await until(() => asked.length === 2, 'the joined sentence is answered', 4000);
  assert.deepEqual(asked, [FRAG1, `${FRAG1} we could move the weekly meeting`], 'answered once more, with the whole sentence');
  await sleep(100);
  assert.equal(users(c).length, 1, 'no second turn of his'); assert.equal(users(c)[0].id, 'apple-u1');
  assert.equal(users(c)[0].text, `${FRAG1} we could move the weekly meeting`);
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.lateRevision, 'joined');
  assert.ok(commands.some(x => x.cmd === 'interrupt'), 'her first reply was interrupted');
  assert.equal(commands.filter(x => x.cmd === 'speak').length, 2, 'exactly one further reply started');
  const j = joinedRecords(); assert.equal(j.length, 1); assert.equal(j[0].turnId, 'apple-u1'); assert.equal(j[0].from, 'apple-u2'); assert.equal(j[0].how, 'suppressed');
  assert.ok(!JSON.stringify(j[0]).includes('weekly'), 'the record is numbers and codes, not words');
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a6.words_held_as_her_audio_are_not_kept_and_never_join_the_answered_turn', sourceRef: 'appleSpeechAdapter.ts partial held+from (not heldText.set), echoSuppressed her-sound/her-words/her-audio-again → heldText.delete; a later playback-turn verdict for the id joins nothing' }, async () => {
  for (const rule of ['her-sound', 'her-words', 'her-audio-again'] as const) {
    const c = await session();
    push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
    push(finalEv('apple-u1', FRAG1));
    await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
    skew += 800;
    // LocAI Voice judged this audio hers: held with its rule, then dropped with it. Even a stale playback-turn verdict for the same id then has nothing to join.
    push({ type: 'partial', turnId: 'apple-u2', text: 'we could move', held: true, from: rule });
    push({ type: 'partial', turnId: 'apple-u2', text: 'we could move the weekly meeting', held: true, from: rule });
    push({ type: 'echoSuppressed', turnId: 'apple-u2', reason: rule });
    push({ type: 'echoSuppressed', turnId: 'apple-u2', reason: 'playback-turn-without-confirmed-interruption' });
    await sleep(250);
    assert.deepEqual(asked, [FRAG1], `${rule}: not answered again`);
    assert.equal(users(c).length, 1); assert.equal(users(c)[0].text, FRAG1, `${rule}: nothing joined`);
    assert.equal(joinedRecords().length, 0, JSON.stringify(records));
    await drive(c.stop());
  }
});

await provesAsync({ ...C, id: 'v6884.a.g3port_her_opening_words_heard_back_are_never_joined', sourceRef: 'appleSpeechAdapter.ts joinToAnswered: judgeHer drop → not joined (ported from v6883.g3 her_opening_words_heard_back_are_still_dropped)' }, async () => {
  const c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1));
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  const before = commands.length;
  skew += 800;
  heldThenSuppressed('apple-u2', HER_OPENING);   // her echo after her reply started
  await sleep(1000);
  assert.deepEqual(asked, [FRAG1], 'no restart'); assert.equal(users(c).length, 1); assert.equal(users(c)[0].text, FRAG1, 'his turn is unchanged');
  const after = commands.slice(before).map(x => String(x.cmd));
  assert.ok(!after.includes('interrupt') && !after.includes('speak'), `nothing interrupted or spoken: ${after.join(',')}`);
  assert.equal(joinedRecords().length, 0); assert.ok(!events.some(e => e.type === 'user.joined'));
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.g3port_a_new_final_before_her_reply_sounds_joins_and_leaves_no_stray_partial', sourceRef: 'appleSpeechAdapter.ts onFinal → joinToAnswered(new-turn): user.joined withdraws the later turn (ported from v6883.g3 before_audible_* and a_before_audible_join_leaves_no_stray_partial_turn)' }, async () => {
  const c = await session();
  behave = async (_t, ctx) => { await later(600); ctx.onText?.(REPLY); return REPLY; };   // her reply is still being worked out
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1));
  await until(() => asked.length === 1, 'asked');
  push({ type: 'partial', turnId: 'apple-u2', text: 'we could' });
  push(finalEv('apple-u2', 'we could move the weekly meeting'));
  await until(() => asked.length === 2, 'answered with the joined text', 4000);
  await sleep(100);
  assert.equal(asked[1], `${FRAG1} we could move the weekly meeting`);
  assert.deepEqual(users(c).map(u => [u.id, u.status]), [['apple-u1', 'final']], 'one turn of his; no stray partial');
  assert.ok(events.some(e => e.type === 'user.joined'));
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.g3port_speech_after_the_window_is_not_joined_and_a_turn_joins_once_per_words', sourceRef: 'appleSpeechAdapter.ts continuesTurn: began >= audibleAt + CONTINUATION_MS → a new turn (ported from v6883.g3 speech_after_the_window_is_not_joined)' }, async () => {
  const c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1));
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  skew += CONTINUATION_MS + 500;
  push({ type: 'partial', turnId: 'apple-u2', text: 'we could move' });
  push(finalEv('apple-u2', 'we could move the weekly meeting'));
  await until(() => asked.length === 2, 'a new turn is answered');
  assert.equal(asked[1], 'we could move the weekly meeting'); assert.equal(users(c).length, 2); assert.equal(users(c)[0].text, FRAG1, 'the answered turn is unchanged');
  assert.ok(!events.some(e => e.type === 'user.joined')); assert.equal(joinedRecords().length, 0);
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.p3c_a_hold_read_from_two_route_calls_still_resumes', sourceRef: 'appleSpeechAdapter.ts a hold is read from the reply\'s MERGED route: the real hybrid brain sends request hold and answeredBy none in two onRoute calls' }, async () => {
  const c = await session();
  behave = (_t, ctx, n) => { if (n === 1) { ctx.onRoute?.({ request: 'hold', tier: 'apple-model' } as never); ctx.onRoute?.({ answeredBy: 'none' } as never); return ''; } ctx.onText?.(REPLY); return REPLY; };
  const part1 = 'could you add milk to the', part2 = 'shopping list for tomorrow';
  push({ type: 'partial', turnId: 'apple-u1', text: part1 });
  push(finalEv('apple-u1', part1));
  await until(() => asked.length === 1, 'the first part was decided on (a hold)');
  await sleep(1500);
  assert.equal(acks().length, 0, 'no acknowledgment for the held turn');
  push({ type: 'partial', turnId: 'apple-u2', text: part2 });
  push(finalEv('apple-u2', part2));
  await until(() => asked.length === 2, 'asked once more', 4000);
  await sleep(200);
  assert.deepEqual(asked, [part1, `${part1} ${part2}`]);
  assert.equal((ctxs[1] as { resumedHold?: boolean }).resumedHold, true);
  assert.equal(users(c).length, 1); assert.equal(speaks().length, 1, 'only the whole sentence was spoken');
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.a3_a_re_reported_tail_is_not_said_twice_when_a_new_turn_joins', sourceRef: 'appleSpeechAdapter.ts joinToAnswered: repeatsTail → withoutFirstWords ("...oh is" + "oh is that..." → no repeat)' }, async () => {
  const c = await session();
  const first = 'so I was reading the notes and oh is', next = 'oh is that the final version of the plan';
  behave = async (_t, ctx) => { await later(500); ctx.onText?.(REPLY); return REPLY; };
  push({ type: 'partial', turnId: 'apple-u1', text: first }); push(finalEv('apple-u1', first));
  await until(() => asked.length === 1, 'asked');
  push({ type: 'partial', turnId: 'apple-u2', text: 'oh is that' }); push(finalEv('apple-u2', next));
  await until(() => asked.length === 2, 'joined', 4000);
  await sleep(100);
  assert.equal(asked[1], 'so I was reading the notes and oh is that the final version of the plan', 'the re-reported "oh is" is not repeated');
  assert.doesNotMatch(users(c)[0].text, /oh is.*oh is/); assert.equal(users(c).length, 1);
  await drive(c.stop());
});

/* Pure helpers (floor/finishRule.ts). */
proves({ ...C, id: 'v6884.a.a3_repeatsTail_and_withoutFirstWords', sourceRef: 'floor/finishRule.ts repeatsTail, withoutFirstWords' }, () => {
  assert.equal(repeatsTail('so I was reading and oh is', 'oh is that the plan'), 2);
  assert.equal(repeatsTail('so I was reading and oh is', 'Oh, is that the plan'), 2, 'punctuation and case do not matter');
  assert.equal(repeatsTail('the garden plan', 'plan for spring'), 1);
  assert.equal(repeatsTail('the garden plan', 'for spring'), 0);
  assert.equal(repeatsTail('', 'anything'), 0); assert.equal(repeatsTail('anything', ''), 0);
  assert.equal(repeatsTail('what is that', 'what is that'), 3, 'the whole of it');
  assert.equal(repeatsTail('go to the shop', 'to the market'), 0, 'only the tail counts, not the middle');
  assert.equal(withoutFirstWords('oh is that the plan', 2), 'that the plan');
  assert.equal(withoutFirstWords('oh is', 2), ''); assert.equal(withoutFirstWords('one two', 0), 'one two'); assert.equal(withoutFirstWords('  one   two  ', 1), 'two');
});

/** Two turns of his: u1 at audio [0, 3000], then (past the one rule's window) u2 with audio [from, from + 3000]. */
async function overlapCase(second: string, from: number) {
  const c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: 'so what do you think about the red one' });
  push({ ...finalEv('apple-u1', 'so what do you think about the red one'), audioMs: [0, 3000] } as HelperEvent);
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  skew += CONTINUATION_MS + 500;
  push({ type: 'partial', turnId: 'apple-u2', text: second });
  push({ ...finalEv('apple-u2', second), audioMs: [from, from + 3000] } as HelperEvent);
  await until(() => asked.length === 2, 'the second turn is answered', 4000);
  return c;
}
await provesAsync({ ...C, id: 'v6884.a.a3_a_new_turn_is_overlapping_audio_only_when_it_also_repeats_the_last_words', sourceRef: 'appleSpeechAdapter.ts onFinal unsure: audio starts inside the previous turn AND repeatsTail > 0 → overlapping-audio' }, async () => {
  let c = await overlapCase('the red one and the blue one too', 2900);   // audio inside the last turn (cumulative ranges), and its first words repeat that turn's last words
  assert.equal(users(c)[1].transcriptionReceipt?.voiceTiming?.unsure, 'overlapping-audio', 'inside its audio and repeats its tail');
  await drive(c.stop());
  c = await overlapCase('and what about the garden', 2900);   // audio starts inside (cumulative ranges), but the words are new
  assert.equal(users(c)[1].transcriptionReceipt?.voiceTiming?.unsure, undefined, 'cumulative ranges alone never mark it');
  await drive(c.stop());
  c = await overlapCase('the red one and the blue one too', 3500);   // repeats the tail, but its audio starts after the previous turn
  assert.equal(users(c)[1].transcriptionReceipt?.voiceTiming?.unsure, undefined, 'repeated words alone never mark it');
  await drive(c.stop());
});

await provesAsync({ ...C, id: 'v6884.a.a2_a_turn_settled_by_next_turn_is_not_settled', sourceRef: 'appleSpeechAdapter.ts settledBy next-turn → respond with turnSettled false (no host action; no ack before the decision)' }, async () => {
  const c = await session();
  push({ type: 'partial', turnId: 'apple-u1', text: FRAG1 });
  push(finalEv('apple-u1', FRAG1, { provisional: true }));
  push(finalEv('apple-u1', FRAG1, { settledBy: 'next-turn' }));
  await until(() => asked.length === 1, 'asked on the next-turn settle');
  assert.equal((ctxs[0] as { turnSettled?: boolean }).turnSettled, false, 'settled only because he started another turn: not settled');
  await drive(c.stop());
});

mock.timers.reset();
finishEvidenceSuite('v6.8.8.4 Gate A (page) — LocAI Voice decides the close; one rule for words after her reply starts; a hold keeps the turn open; the guard\'s turns are unsettled');
