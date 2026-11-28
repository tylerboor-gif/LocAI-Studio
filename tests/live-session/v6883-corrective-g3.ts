// v6.8.8.3 corrective G3 — voice turn-ending and memory quality (Ty's tai-mx0jyg7v-a5np06 u5: "I work pretty fast and
// chaotically" was stored as "I work pretty"). The real Apple speech adapter + session controller against a scripted LocAI
// Voice helper; the real memory observer. A turn the browser's bound closed stays joinable (JOIN_AFTER_CAP_MS); his
// continuation, not her words, is joined to it and answered once; memory learns the joined final. No microphone, recognizer,
// voice or Mac is claimed.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createAppleSpeechAdapter, JOIN_AFTER_CAP_MS, PROVISIONAL_SETTLE_CAP_MS, type HelperEvent, type SpeechBridge } from '../../src/utils/tai/appleSpeechAdapter';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createMemoryObserver, CAPPED_TURN_SETTLE_MS } from '../../src/utils/tai/memory/observer';
import type { TaiResponder } from '../../src/utils/tai/responder';
import type { TaiAssistantTurnV1, TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

/* The browser's bound and the observer's wait, shortened (the production values are asserted below). */
const CAP = 80, OBS_WAIT = 150;
const realSetTimeout = globalThis.setTimeout;
(globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, ms === PROVISIONAL_SETTLE_CAP_MS ? CAP : ms === CAPPED_TURN_SETTLE_MS ? OBS_WAIT : ms)) as typeof setTimeout;

let push: (e: HelperEvent) => void = () => {};
const commands: Array<Record<string, unknown>> = [];
let endPlayback = false, holdStart = false;
const playing = new Set<string>();
const bridge: SpeechBridge = {
  get: async () => ({ ok: true, status: 200, body: { running: true, ready: true } }),
  post: async (path, body) => {
    const b = (body ?? {}) as Record<string, unknown>;
    if (path === '/tai/speech/command') {
      commands.push(b);
      if (b.cmd === 'hello') setTimeout(() => push({ type: 'ready', transcriberAvailable: true, fixture: true }), 1);
      if (b.cmd === 'start') setTimeout(() => push({ type: 'micStarted' }), 1);
      if (b.cmd === 'speak') {
        const id = String(b.utteranceId); playing.add(id);
        if (!holdStart) setTimeout(() => push({ type: 'ttsStarted', utteranceId: id }), 1);
        if (endPlayback) setTimeout(() => { if (playing.delete(id)) push({ type: 'ttsEnded', utteranceId: id, completed: true, heardText: String(b.text), heardMs: 5 }); }, 5);
      }
      if (b.cmd === 'interrupt') for (const id of [...playing]) { playing.delete(id); push({ type: 'ttsEnded', utteranceId: id, completed: false, heardText: '', heardMs: 0 }); }
    }
    return { ok: true, status: 200, body: { ok: true, running: true } };
  },
  events: async (onEvent, signal) => { push = onEvent; await new Promise<void>(r => signal.addEventListener('abort', () => r(), { once: true })); },
};
const REPLY = 'Sure, I added the cedar shelf to your build notes and set a reminder for Friday morning.';
const asked: string[] = [];
/* Streaming, as Qwen's is: her reply is spoken as sentence segments, so LocAI Voice's first sound of it is stamped (firstAudioAt). */
const responder: TaiResponder = { source: 'fixture', label: 'scripted', streaming: true, async respond(text, ctx) { asked.push(text); const r = /shelf|note/.test(text) ? REPLY : 'Okay.'; ctx.onText?.(r); return r; } };
const records: Array<Record<string, unknown>> = [];
let skew = 0;
const sleep = (ms: number) => new Promise(r => realSetTimeout(r, ms));
const until = async (f: () => boolean, label: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`Timed out: ${label}`); await sleep(5); } };
const timing = (closedOn: 'final' | 'provisional') => ({ closedOn, partialTurnDelayMs: 1600, finalTurnDelayMs: 900, appliedRevision: 1, pending: false });
async function session() {
  commands.length = 0; asked.length = 0; records.length = 0; playing.clear(); endPlayback = false; holdStart = false; skew = 0;
  const c = new TaiSessionController({ adapters: { 'apple-local': () => createAppleSpeechAdapter({ bridge, responder, now: () => Date.now() + skew, recordDecision: d => records.push(d), speechTimeoutMs: 3000 }) } });
  await c.start('apple-local'); await sleep(10);
  return c;
}
const users = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'user') as TaiUserTurnV1[];
const replies = (c: TaiSessionController) => c.getSnapshot().turns.filter(t => t.role === 'assistant') as TaiAssistantTurnV1[];
const speaks = () => commands.filter(x => x.cmd === 'speak');
/** The browser's bound closes his turn: provisional close, then nothing more from the helper until the bound. Her reply begins. */
async function cappedTurn(c: TaiSessionController, text: string) {
  push({ type: 'partial', turnId: 'apple-u1', text });
  push({ type: 'final', turnId: 'apple-u1', text, provisional: true, timing: timing('provisional') });
  await until(() => asked.length === 1, 'the bound closed it and her reply began');
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.settledBy, 'browser-cap');
}
/** LocAI Voice heard speech over her playback: held partials, then it drops the turn. */
function heldThenSuppressed(id: string, words: string) {
  const w = words.split(' ');
  push({ type: 'partial', turnId: id, text: w[0], held: true });
  push({ type: 'partial', turnId: id, text: words, held: true });
  push({ type: 'echoSuppressed', turnId: id, reason: 'playback-turn-without-confirmed-interruption' });
}

proves({ claim: undefined as never, id: 'v6883.g3.the_windows_are_the_designed_ones', evidence: 'production-behavior', sourceRef: 'appleSpeechAdapter.ts JOIN_AFTER_CAP_MS, PROVISIONAL_SETTLE_CAP_MS; memory/observer.ts CAPPED_TURN_SETTLE_MS' }, () => {
  assert.equal(JOIN_AFTER_CAP_MS, 4000); assert.equal(PROVISIONAL_SETTLE_CAP_MS, 1400); assert.equal(CAPPED_TURN_SETTLE_MS, 9000);
});

await provesAsync({ claim: undefined as never, id: 'v6883.g3.a_continuation_heard_over_her_reply_joins_the_capped_turn_and_is_answered_once', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts armSettleCap (cappedAt) → partial held → echoSuppressed → maybeJoinAfterCap (suppressed) → interruptReply + restartAfterRevision; decision joined-after-cap' }, async () => {
  const c = await session();
  await cappedTurn(c, 'I work pretty');
  await until(() => replies(c)[0]?.delivery === 'playing', 'her first reply is audible');
  skew += 800;
  heldThenSuppressed('apple-u2', 'fast and chaotically');
  await until(() => asked.length === 2, 'the joined sentence is answered', 4000);
  assert.deepEqual(asked, ['I work pretty', 'I work pretty fast and chaotically'], 'answered once more, with the whole sentence');
  await sleep(60);
  assert.equal(users(c).length, 1, 'no second turn of his'); assert.equal(users(c)[0].id, 'apple-u1');
  assert.equal(users(c)[0].text, 'I work pretty fast and chaotically');
  const vt = users(c)[0].transcriptionReceipt?.voiceTiming;
  assert.equal(vt?.joinedAfterCap, true); assert.equal(vt?.lateRevision, 'joined'); assert.equal(vt?.settledBy, 'browser-cap');
  assert.ok(commands.some(x => x.cmd === 'interrupt'), 'her first reply was interrupted');
  assert.notEqual(replies(c)[0]?.delivery, 'heard', 'the reply to the fragment did not finish');
  assert.equal(speaks().length, 2, 'exactly one further reply started');
  const joined = records.filter(r => r.kind === 'joined-after-cap');
  assert.equal(joined.length, 1); assert.equal(joined[0].turnId, 'apple-u1'); assert.equal(joined[0].from, 'apple-u2'); assert.equal(joined[0].how, 'suppressed');
  assert.ok(!JSON.stringify(joined[0]).includes('chaotically'), 'the record is numbers and codes, not words');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6883.g3.her_opening_words_heard_back_are_still_dropped', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts maybeJoinAfterCap → judgeHer drop → not joined' }, async () => {
  const c = await session();
  await cappedTurn(c, 'can you note the shelf');
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  const cmdsBefore = commands.length;
  skew += 800;
  heldThenSuppressed('apple-u2', 'i added the cedar shelf to your build notes and set a reminder for friday');
  await sleep(REVISION_WAIT());
  assert.deepEqual(asked, ['can you note the shelf'], 'no restart');
  assert.equal(users(c).length, 1); assert.equal(users(c)[0].text, 'can you note the shelf', 'the capped turn is unchanged');
  assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.joinedAfterCap, undefined);
  const after = commands.slice(cmdsBefore).map(x => String(x.cmd));
  assert.ok(!after.includes('interrupt') && !after.includes('speak'), `nothing interrupted or spoken: ${after.join(',')}`);
  assert.equal(records.filter(r => r.kind === 'joined-after-cap').length, 0);
  assert.equal(replies(c).length, 1);
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6883.g3.before_audible_a_new_final_joins_the_capped_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts onFinal → maybeJoinAfterCap (before-audible): her reply has no audio yet' }, async () => {
  const c = await session();
  holdStart = true;   // her reply has been asked for but no sound has begun
  await cappedTurn(c, 'I work pretty');
  await sleep(20);
  push({ type: 'partial', turnId: 'apple-u2', text: 'fast and' });
  push({ type: 'final', turnId: 'apple-u2', text: 'fast and chaotically', provisional: false, timing: timing('final') });
  await until(() => asked.length === 2, 'answered with the joined text', 4000);
  assert.deepEqual(asked, ['I work pretty', 'I work pretty fast and chaotically']);
  await sleep(60);
  assert.equal(users(c).filter(u => u.status === 'final').length, 1, 'no second answered turn'); assert.equal(users(c)[0].text, 'I work pretty fast and chaotically');
  const vt = users(c)[0].transcriptionReceipt?.voiceTiming;
  assert.equal(vt?.joinedAfterCap, true); assert.equal(vt?.lateRevision, 'joined');
  assert.equal(asked.length, 2, 'answered once more, not twice');
  assert.equal(records.filter(r => r.kind === 'joined-after-cap' && r.how === 'before-audible').length, 1);
  await c.stop();
});

/* The new turn's partial ("fast and") was already shown when the join happened: it must not stay on screen as a turn of his. */
await provesAsync({ claim: undefined as never, id: 'v6883.g3.a_before_audible_join_leaves_no_stray_partial_turn', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts maybeJoinAfterCap emits user.partial-withdrawn for the joined turn id' }, async () => {
  const c = await session();
  holdStart = true;
  await cappedTurn(c, 'I work pretty');
  push({ type: 'partial', turnId: 'apple-u2', text: 'fast and' });
  push({ type: 'final', turnId: 'apple-u2', text: 'fast and chaotically', provisional: false, timing: timing('final') });
  await until(() => asked.length === 2, 'joined', 4000);
  await sleep(60);
  assert.deepEqual(users(c).map(u => [u.id, u.status]), [['apple-u1', 'final']], 'one turn of his: the joined one');
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6883.g3.speech_after_the_window_is_not_joined', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'appleSpeechAdapter.ts maybeJoinAfterCap: began > firstAudioAt + JOIN_AFTER_CAP_MS' }, async () => {
  const c = await session();
  await cappedTurn(c, 'I work pretty');
  await until(() => replies(c)[0]?.delivery === 'playing', 'her reply is audible');
  skew += JOIN_AFTER_CAP_MS + 500;   // his continuation begins more than 4 s after her reply became audible
  heldThenSuppressed('apple-u2', 'fast and chaotically');
  await sleep(REVISION_WAIT());
  assert.deepEqual(asked, ['I work pretty'], 'not joined, not answered');
  assert.equal(users(c)[0].text, 'I work pretty'); assert.equal(users(c)[0].transcriptionReceipt?.voiceTiming?.joinedAfterCap, undefined);
  assert.equal(records.filter(r => r.kind === 'joined-after-cap').length, 0);
  await c.stop();
});

await provesAsync({ claim: undefined as never, id: 'v6883.g3.a_capped_turn_is_joined_only_once', evidence: ['production-behavior'], sourceRef: 'appleSpeechAdapter.ts maybeJoinAfterCap: t.joinedAfterCap' }, async () => {
  const c = await session();
  await cappedTurn(c, 'I work pretty');
  await until(() => replies(c)[0]?.delivery === 'playing', 'audible');
  heldThenSuppressed('apple-u2', 'fast and chaotically');
  await until(() => asked.length === 2, 'joined', 4000);
  await until(() => speaks().length === 2, 'the second reply started');
  heldThenSuppressed('apple-u3', 'and a bit loud');
  await sleep(REVISION_WAIT());
  assert.equal(asked.length, 2); assert.equal(users(c)[0].text, 'I work pretty fast and chaotically');
  assert.equal(records.filter(r => r.kind === 'joined-after-cap').length, 1);
  await c.stop();
});
function REVISION_WAIT() { return 900; }   // longer than REVISION_SETTLE_MS (700): a restart would have begun by now

/* ── (b) memory learns the joined final, never the fragment ── */
await provesAsync({ claim: undefined as never, id: 'v6883.g3.memory_learns_the_joined_final_not_the_fragment', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'memory/observer.ts observe: browser-cap final → CAPPED_TURN_SETTLE_MS → heard(latest turn text)' }, async () => {
  const lessons: Array<[string, string]> = [];
  const obs = createMemoryObserver(async (id, text) => { lessons.push([id, text]); return null; });
  const state = (text: string) => ({ mode: 'qwen-apple', turns: [{ id: 'u5', role: 'user', text }] }) as never;
  const final = (text: string, voiceTiming?: Record<string, unknown>) => ({ type: 'user.final', at: 1, epoch: 1, turnId: 'u5', text, source: 'apple-transcribed', revision: true, ...(voiceTiming ? { voiceTiming } : {}) }) as never;
  // A turn the bound closed: nothing is learned at once.
  obs.observe(final('remember that I work pretty', { closedOn: 'settled', settledBy: 'browser-cap' }), state('remember that I work pretty'));
  await sleep(30);
  assert.deepEqual(lessons, [], 'a browser-cap final is not learned from at once');
  // The join arrives inside the wait: a revision with the joined text (joinedAfterCap) is the same turn.
  const joined = 'remember that I work pretty fast and chaotically';
  obs.observe(final(joined, { closedOn: 'settled', settledBy: 'browser-cap', lateRevision: 'joined', joinedAfterCap: true }), state(joined));
  await sleep(30);
  assert.deepEqual(lessons, [], 'the revision is not learned at once either (it is the same turn, still waiting)');
  await sleep(OBS_WAIT + 100);
  assert.deepEqual(lessons, [['u5', joined]], 'learned once, after the wait, with the joined text');
  await sleep(OBS_WAIT + 100);
  assert.equal(lessons.length, 1, 'once');
  // A turn that was not closed by the bound is learned at once, as before.
  const obs2 = createMemoryObserver(async (id, text) => { lessons.push([id, text]); return null; });
  obs2.observe({ type: 'user.final', at: 1, epoch: 1, turnId: 'u6', text: 'remember that the drummer is Sam', source: 'apple-transcribed', voiceTiming: { closedOn: 'final', settledBy: 'final' } } as never, { mode: 'qwen-apple', turns: [] } as never);
  await sleep(30);
  assert.deepEqual(lessons.at(-1), ['u6', 'remember that the drummer is Sam']); assert.equal(lessons.length, 2);
});

(globalThis as { setTimeout: unknown }).setTimeout = realSetTimeout;
finishEvidenceSuite('v6.8.8.3 corrective G3 — turns the bound closed stay joinable; memory learns the joined final');
