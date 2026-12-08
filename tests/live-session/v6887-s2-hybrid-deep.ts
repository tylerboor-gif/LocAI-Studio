// v6.8.8.7 session 2, Gate D2/D3 in the hybrid brain: his pick from the pills goes straight to the deep seat, and what LocAI read
// never stays in Apple's session. Real createHybridBrain with a stub typed decision, stub Apple and stub deep seat; made-up
// sentences; nothing reads today's date. $0.
// Proves: a pending deepPick sends that one message to the deep seat with context.deepPick and asks no decision and no Apple; no pick
// is the ordinary path; an Apple light answer whose context carried hostRead (or hostData) is discarded from Apple's session by its
// ref and the route says appleLeftOut 'host-read'; one without is kept (never discarded).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

async function build(pick: () => 'qwen' | 'retry' | null) {
  const seen = { decide: 0, apple: 0, qwen: 0 }, discarded: unknown[] = [], qwenCtx: TaiResponderContext[] = [];
  const REF = { id: 'ref-1' };
  const decide: Decide = (async () => { seen.decide++; return { values: {}, ms: 1 }; }) as unknown as Decide, facts: Facts = (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => REF, discardReply: (r: unknown) => { discarded.push(r); },
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.qwen++; qwenCtx.push(c); c.onText?.('Qwen answers.'); return 'Qwen answers.'; } };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepPick: pick });
  await hybrid.prepare!(new AbortController().signal);
  let n = 0;
  const turn = async (text: string, extra: Record<string, unknown> = {}) => {
    n++; const routes: Array<Record<string, unknown>> = [], said: string[] = [];
    const out = await (hybrid as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'deep-pick', origin: 'typed', onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: (t: string) => { said.push(t); }, ...extra } as unknown as TaiResponderContext);
    return { out, routes, said };
  };
  return { seen, discarded, qwenCtx, turn, REF };
}

await provesAsync({ ...C, id: 'v6887.s2.d2.a_pending_pick_sends_the_message_straight_to_the_deep_seat', sourceRef: 'hybridBrain.ts respond (deepPick)' }, async () => {
  const picks: Array<'qwen' | 'retry' | null> = ['qwen', 'retry', null]; const h = await build(() => picks.shift() ?? null);
  const a = await h.turn('Why is my mix muddy?');
  assert.equal(a.out, 'Qwen answers.'); assert.deepEqual([h.seen.decide, h.seen.apple, h.seen.qwen], [0, 0, 1], 'no decision, no Apple: the deep seat answers');
  assert.equal((h.qwenCtx[0] as { deepPick?: string }).deepPick, 'qwen', 'the deep seat is told his pick');
  assert.ok(a.routes.some(r => r.answeredBy === 'qwen' && r.tier === 'rules' && /Ask Qwen/.test(String(r.reason))), 'the route says why, by LocAI\'s rule');
  const b = await h.turn('Why is my mix muddy?');
  assert.deepEqual([h.seen.decide, h.seen.apple, h.seen.qwen], [0, 0, 2]); assert.equal((h.qwenCtx[1] as { deepPick?: string }).deepPick, 'retry', 'Try again goes to the deep seat too');
  assert.ok(b.routes.some(r => /Try again/.test(String(r.reason))));
  // no pick: the ordinary path (the typed decision is asked; the pick is not carried)
  await h.turn('Why is my mix muddy?');
  assert.ok(h.seen.decide >= 1, 'with no pick, the turn is decided as before');
  assert.ok(h.qwenCtx.slice(2).every(c => (c as { deepPick?: string }).deepPick === undefined), 'a pick is for one message only');
});

await provesAsync({ ...C, id: 'v6887.s2.d3.what_apple_answers_from_what_locai_read_is_discarded_from_its_session', sourceRef: 'hybridBrain.ts appleAnswer (hostRead / hostData → discardReply)' }, async () => {
  // a turn that carries what LocAI read (not web pages): Apple answers it as a light turn, then it leaves Apple's session
  let h = await build(() => null);
  let t = await h.turn('What did the note say about the mix?', { hostRead: 'Read from your notes: the mix is due Friday.' });
  assert.equal(t.out, 'Apple answers.'); assert.equal(h.seen.apple, 1);
  assert.deepEqual(h.discarded, [h.REF], 'the reply was discarded from Apple\'s session by its ref');
  assert.ok(t.routes.some(r => r.appleLeftOut === 'host-read'), 'the route says it was left out');
  // the same with host data
  h = await build(() => null);
  t = await h.turn('What did the note say about the mix?', { hostRead: 'Read from your notes.', hostData: { text: 'The mix is due Friday.', items: [] } });
  assert.deepEqual(h.discarded, [h.REF]);
  // a light turn that carried nothing LocAI read stays in Apple's session
  h = await build(() => null);
  t = await h.turn('Say hello.', { heavyBusy: { title: 'Mixing the album' } });
  assert.equal(h.seen.apple, 1, 'Apple answered the light turn'); assert.equal(t.out, 'Apple answers.');
  assert.deepEqual(h.discarded, [], 'nothing read: the reply is kept, not discarded'); assert.ok(!t.routes.some(r => r.appleLeftOut));
});

finishEvidenceSuite('v6.8.8.7 s2 Gate D: his pick goes to the deep seat, and what LocAI read leaves Apple\'s session');
