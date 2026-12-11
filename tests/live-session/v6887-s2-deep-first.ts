// v6.8.8.7 session 2, Gate T3 in the hybrid brain: under the `deep-first` arrangement an ordinary turn goes straight to the deep seat.
// Real createHybridBrain with a fake typed router, fake Apple and fake deep seat; made-up sentences; nothing reads today's date. $0.
// Proves: under setArrangementForRun({arrangement:'deep-first', deepTools:true}) with deepFirstReady true, an ordinary turn goes to the
// deep seat with context.deepFirst, the route says turnArrangement 'deep-first' by rules, and the router is never called; with
// deepFirstReady false (or under the held `split`) the router is called as before; the errand pill's turn still goes to the errand.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };

async function build(ready: () => Promise<boolean>, armed = false) {
  const seen = { decide: 0, facts: 0, apple: 0, qwen: 0, errand: 0 }, qwenCtx: TaiResponderContext[] = [];
  const decide: Decide = (async () => { seen.decide++; return { values: {}, ms: 1 }; }) as unknown as Decide, facts: Facts = (async () => { seen.facts++; return { values: { request: 'none' }, ms: 1 }; }) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.qwen++; qwenCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: ready,
    errand: { follows: () => false, revise: async () => null, start: async () => { seen.errand++; return 'I started that errand.'; } }, errandArmed: () => armed } as never);
  await hybrid.prepare!(new AbortController().signal);
  let n = 0;
  const turn = async (text: string, extra: Record<string, unknown> = {}) => {
    n++; const routes: Array<Record<string, unknown>> = [];
    const out = await (hybrid as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'deep-first', origin: 'typed', onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: () => {}, ...extra } as unknown as TaiResponderContext);
    return { out, routes };
  };
  return { seen, qwenCtx, turn };
}

await provesAsync({ ...C, id: 'v6887.s2.t3.deep_first_sends_an_ordinary_turn_to_the_deep_seat_and_never_asks_the_router', sourceRef: 'hybridBrain.ts respond (turnArrangement deep-first, deepFirstReady)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const h = await build(async () => true);
    const t = await h.turn('Why is my mix muddy in the low mids?');
    assert.equal(t.out, 'Deep answers.'); assert.equal((h.qwenCtx[0] as { deepFirst?: boolean }).deepFirst, true, 'the deep seat is told');
    assert.deepEqual([h.seen.decide, h.seen.facts, h.seen.apple, h.seen.qwen], [0, 0, 0, 1], 'the router (decision and facts) is never called, nor Apple');
    assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && r.answeredBy === 'qwen' && r.tier === 'rules'), 'the route says deep-first, by rules');
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s2.t3.not_ready_or_split_the_router_is_asked_as_before', sourceRef: 'hybridBrain.ts respond (deepFirstReady false; split)' }, async () => {
  /* v6.8.8.7 s4 (M3): a replay's held arrangement no longer asks deepFirstReady (that is proved in v6887-s4-measure.ts); the
     readiness still decides for a turn of his own. v6.8.8.8 s3 (A0): the private cloud's live arrangement is deep-first, so
     "not ready" is proved on the live value (it was Ty's trial's before), and the split is the held "On-device decision first". */
  try {
    const h = await build(async () => false);
    const t = await h.turn('Why is my mix muddy in the low mids?');
    assert.ok(h.seen.decide + h.seen.facts >= 1, 'the router is called'); assert.ok(!t.routes.some(r => r.turnArrangement === 'deep-first'));
    assert.ok(h.qwenCtx.every(c => (c as { deepFirst?: boolean }).deepFirst === undefined), 'no turn is marked deepFirst');
    const thrown = await build(async () => { throw new Error('account unreadable'); });
    await thrown.turn('Why is my mix muddy in the low mids?'); assert.ok(thrown.seen.decide + thrown.seen.facts >= 1, 'a readiness that throws is not ready');
    // the split (the replay's "On-device decision first") never asks deepFirstReady
    setArrangementForRun({ arrangement: 'split', deepTools: false });
    let asked = 0; const s = await build(async () => { asked++; return true; });
    await s.turn('Why is my mix muddy in the low mids?');
    assert.equal(asked, 0); assert.ok(s.seen.decide + s.seen.facts >= 1);
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6887.s2.t3.the_errand_pill_turn_still_goes_to_the_errand', sourceRef: 'hybridBrain.ts respond (errand turn above deep-first)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const h = await build(async () => true, true);
    const t = await h.turn('Book a table for two on Friday.');
    assert.equal(t.out, 'I started that errand.'); assert.equal(h.seen.errand, 1); assert.deepEqual([h.seen.decide, h.seen.facts, h.seen.qwen], [0, 0, 0], 'neither the router nor the deep seat');
    assert.ok(!t.routes.some(r => r.turnArrangement === 'deep-first'));
  } finally { setArrangementForRun(null); }
});

finishEvidenceSuite('v6.8.8.7 s2 Gate T3: deep brain first in the hybrid brain');
