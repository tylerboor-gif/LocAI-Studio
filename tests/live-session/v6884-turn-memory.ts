// v6.8.8.4 Gate A — the session record and memory for a turn that was joined (the one rule, appleSpeechAdapter.ts CONTINUATION_MS):
//   · the reducer's `user.joined` (sessionProtocol.ts) takes the later turn out of the session; nothing else moves;
//   · the memory observer waits SPOKEN_TURN_SETTLE_MS for every spoken user.final (a continuation may still join it), learns from the
//     turn as it then stands (the whole sentence), never from a turn joined into the one before it, and never from a turn the voice
//     layer was unsure of (voiceTiming.unsure). A typed turn is learned at once.
// Pure reducer and the real observer with a stand-in learner. This replaces v6883.g3's "memory learns the joined final, not the
// fragment" (that file is retired with the page's 1,400 ms cap). $0, no network, no Mac.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionV1, type TaiUserTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { createMemoryObserver, SPOKEN_TURN_SETTLE_MS, unsureOf } from '../../src/utils/tai/memory/observer';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const realSetTimeout = globalThis.setTimeout;
const WAIT = 120;   // SPOKEN_TURN_SETTLE_MS, shortened (its production value is asserted below)
(globalThis as { setTimeout: unknown }).setTimeout = ((fn: () => void, ms?: number) => realSetTimeout(fn, ms === SPOKEN_TURN_SETTLE_MS ? WAIT : ms)) as typeof setTimeout;
const sleep = (ms: number) => new Promise(r => realSetTimeout(r, ms));

proves({ ...C, id: 'v6884.a.memory_the_spoken_turn_wait_is_6000_ms', sourceRef: 'memory/observer.ts SPOKEN_TURN_SETTLE_MS (CAPPED_TURN_SETTLE_MS is removed)' }, () => {
  assert.equal(SPOKEN_TURN_SETTLE_MS, 6000);
});

/* ── the reducer ── */
const at = 1_000;
const ev = (e: Record<string, unknown>) => ({ epoch: 0, at, ...e }) as TaiSessionEvent;
const partial = (turnId: string, text: string) => ev({ type: 'user.partial', turnId, text, source: 'apple-transcribed', cumulative: true });
const final = (turnId: string, text: string, extra: Record<string, unknown> = {}) => ev({ type: 'user.final', turnId, text, source: 'apple-transcribed', ...extra });

proves({ ...C, id: 'v6884.a.reducer_user_joined_removes_the_later_turn_only', sourceRef: 'sessionProtocol.ts reduceTaiSession user.joined' }, () => {
  let s: TaiSessionV1 = newTaiSession({ sessionId: 's', mode: 'qwen-apple', at });
  s = reduceTaiSession(s, partial('u1', 'so I was wondering if'));
  s = reduceTaiSession(s, final('u1', 'so I was wondering if'));
  s = reduceTaiSession(s, partial('u2', 'we could move'));
  assert.equal(s.state, 'transcribing'); assert.deepEqual(s.turns.map(t => t.id), ['u1', 'u2']);
  const joined = reduceTaiSession(s, ev({ type: 'user.joined', turnId: 'u2', into: 'u1' }));
  assert.deepEqual(joined.turns.map(t => t.id), ['u1'], 'the joined turn leaves the session'); assert.equal((joined.turns[0] as TaiUserTurnV1).text, 'so I was wondering if', 'the turn it joined is not touched by this event');
  assert.equal(joined.state, 'listening', 'nothing more is being transcribed');
  // Other states are kept.
  const speaking = reduceTaiSession({ ...s, state: 'speaking' }, ev({ type: 'user.joined', turnId: 'u2', into: 'u1' }));
  assert.equal(speaking.state, 'speaking');
  // An unknown turn, an assistant turn id, and a stale epoch change nothing.
  assert.equal(reduceTaiSession(s, ev({ type: 'user.joined', turnId: 'nope', into: 'u1' })), s, 'unknown turn: same object');
  assert.equal(reduceTaiSession(s, { ...ev({ type: 'user.joined', turnId: 'u2', into: 'u1' }), epoch: 9 } as TaiSessionEvent), s, 'stale epoch: same object');
});

/* ── the observer ── */
type Voice = Record<string, unknown>;
const stateOf = (turns: Array<{ id: string; text: string; unsure?: string }>) => ({ mode: 'qwen-apple', turns: turns.map(t => ({ id: t.id, role: 'user', text: t.text, ...(t.unsure ? { transcriptionReceipt: { voiceTiming: { closedOn: 'settled', unsure: t.unsure } } } : {}) })) }) as never;
const userFinal = (turnId: string, text: string, voiceTiming?: Voice) => ({ type: 'user.final', at: 1, epoch: 1, turnId, text, source: 'apple-transcribed', ...(voiceTiming ? { voiceTiming } : {}) }) as never;

await provesAsync({ ...C, id: 'v6884.a.memory_learns_the_whole_sentence_after_the_wait_not_the_fragment', sourceRef: 'memory/observer.ts observe: every spoken user.final → SPOKEN_TURN_SETTLE_MS → heard(latest turn text) (ported from v6883.g3 memory_learns_the_joined_final_not_the_fragment)' }, async () => {
  const lessons: Array<[string, string]> = [];
  const obs = createMemoryObserver(async (id, text) => { lessons.push([id, text]); return null; });
  obs.observe(userFinal('u5', 'remember that I work pretty', { closedOn: 'final', settledBy: 'final' }), stateOf([{ id: 'u5', text: 'remember that I work pretty' }]));
  await sleep(30);
  assert.deepEqual(lessons, [], 'a spoken turn is not learned from at once, whatever closed it');
  const whole = 'remember that I work pretty fast and chaotically';
  obs.observe(userFinal('u5', whole, { closedOn: 'settled', lateRevision: 'joined' }), stateOf([{ id: 'u5', text: whole }]));   // the join arrives inside the wait
  await sleep(30);
  assert.deepEqual(lessons, [], 'the revision is the same turn, still waiting');
  await sleep(WAIT + 100);
  assert.deepEqual(lessons, [['u5', whole]], 'learned once, after the wait, with the whole sentence');
  await sleep(WAIT + 100);
  assert.equal(lessons.length, 1, 'once');
});

await provesAsync({ ...C, id: 'v6884.a.memory_does_not_learn_from_a_turn_joined_into_the_one_before_it', sourceRef: 'memory/observer.ts: the turn is gone from the session (user.joined) when the wait ends → learned there' }, async () => {
  const lessons: Array<[string, string]> = [];
  const obs = createMemoryObserver(async (id, text) => { lessons.push([id, text]); return null; });
  obs.observe(userFinal('u1', 'remember that the drummer is'), stateOf([{ id: 'u1', text: 'remember that the drummer is' }]));
  obs.observe(userFinal('u2', 'Sam'), stateOf([{ id: 'u1', text: 'remember that the drummer is' }, { id: 'u2', text: 'Sam' }]));
  // u2 joined u1: the session now holds the whole sentence under u1 only.
  obs.observe({ type: 'user.joined', at: 2, epoch: 1, turnId: 'u2', into: 'u1' } as never, stateOf([{ id: 'u1', text: 'remember that the drummer is Sam' }]));
  await sleep(WAIT + 150);
  assert.deepEqual(lessons, [['u1', 'remember that the drummer is Sam']], 'learned from the whole sentence, once; "Sam" alone never');
});

await provesAsync({ ...C, id: 'v6884.a.memory_does_not_learn_from_an_unsure_turn', sourceRef: 'memory/observer.ts: voiceTiming.unsure → not learned; unsureOf reads the turn\'s own record' }, async () => {
  assert.equal(unsureOf({ id: 'u', role: 'user', transcriptionReceipt: { voiceTiming: { closedOn: 'final', unsure: 'closed-while-voiced' } } } as never), 'closed-while-voiced');
  assert.equal(unsureOf({ id: 'u', role: 'user', text: 'x' } as never), null);
  assert.equal(unsureOf({ id: 'a', role: 'assistant' } as never), null, 'only his turns');
  for (const unsure of ['held-during-playback', 'suppressed-words', 'overlapping-audio', 'closed-while-voiced']) {
    const lessons: string[] = [];
    const obs = createMemoryObserver(async (_id, text) => { lessons.push(text); return null; });
    obs.observe(userFinal('u1', 'remember that my brother is called Ed'), stateOf([{ id: 'u1', text: 'remember that my brother is called Ed', unsure }]));
    await sleep(WAIT + 100);
    assert.deepEqual(lessons, [], `${unsure}: not learned`);
  }
  const lessons: string[] = [];
  const obs = createMemoryObserver(async (_id, text) => { lessons.push(text); return null; });
  obs.observe(userFinal('u1', 'remember that my brother is called Ed'), stateOf([{ id: 'u1', text: 'remember that my brother is called Ed' }]));
  await sleep(WAIT + 100);
  assert.deepEqual(lessons, ['remember that my brother is called Ed'], 'a sure turn is learned');
});

await provesAsync({ ...C, id: 'v6884.a.memory_a_typed_turn_is_learned_at_once', sourceRef: 'memory/observer.ts: user.typed is not a spoken turn' }, async () => {
  const lessons: string[] = [];
  const obs = createMemoryObserver(async (_id, text) => { lessons.push(text); return null; });
  obs.observe({ type: 'user.typed', at: 1, epoch: 1, turnId: 't1', text: 'remember that the drummer is Sam' } as never, { mode: 'qwen-apple', turns: [] } as never);
  await sleep(30);
  assert.deepEqual(lessons, ['remember that the drummer is Sam']);
});

(globalThis as { setTimeout: unknown }).setTimeout = realSetTimeout;
finishEvidenceSuite('v6.8.8.4 Gate A — a joined turn leaves the session; memory learns the whole sentence, never a fragment or an unsure turn');
