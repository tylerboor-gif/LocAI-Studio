// v6.8.7 decision 4 — TAI's local brain preference. The production hybrid and Apple brain over a fake LocAI Senses invoke and a
// fake Qwen; the policy is injected exactly as host.ts supplies it. v6.8.7.3 D1: Automatic takes the typed decision on every Mac;
// Apple first and Qwen first (the owner's choices) stay deterministic.
// $0, no model, no network. Owner-Mac speed/quality comparison is the probe's hands-local-model-eval, not this file.
import '../support/setup';
import assert from 'node:assert/strict';
import { createAppleBrain } from '../../src/utils/tai/brains/appleBrain';
import { createHybridBrain, type RouteDecision } from '../../src/utils/tai/brains/hybridBrain';
import { loadLocalBrainPreference, appleFirstActive, type LocalBrainPolicy } from '../../src/utils/tai/localBrain';
import type { TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const REPORTED: LocalBrainPolicy['windowBasis'] = 'runtime-reported', FALLBACK: LocalBrainPolicy['windowBasis'] = 'fallback';

function rig(policy: LocalBrainPolicy | null, apple: { available?: boolean; fail?: boolean } = {}) {
  const ops: Array<{ op: string; args: any }> = [], qwenTurns: string[] = [];
  let routerCalls = 0;
  const appleBrain = createAppleBrain({ sessionPrefix: 'v687-local', refusalAsReply: false,
    refuseOverWindow: () => !!policy && appleFirstActive(policy),
    invoke: async (_app, _module, op, args) => {
      ops.push({ op, args });
      if (op === 'respond' && apple.fail) throw new Error('fixture failure');
      const result = op === 'availability' ? (apple.available === false ? { state: 'model-not-ready', detail: 'Apple Intelligence is not ready (fixture).' } : { state: 'available' })
        : op === 'respond' ? { text: 'apple reply', ttftMs: 1, totalMs: 2, chars: 11, estTokens: 3, prewarmed: false, turn: 1, compacted: false, overflowEvents: 0 } : {};
      return { result, receipt: { resultClass: 'ok', osBuild: 'fixture', ms: 2 } } as any;
    } });
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, close: async () => {},
    respond: async (t: string) => { qwenTurns.push(t); return 'qwen reply'; } };
  const route = async (): Promise<RouteDecision> => { routerCalls++; return { decisionId: 'typed', answer: 'qwen', tier: 'apple-model', reason: 'typed router (today)' }; };
  const brain = createHybridBrain({ qwen: qwen as never, apple: appleBrain, route, assists: false, ...(policy ? { localBrain: () => policy } : {}) });
  const ask = async (text: string) => {
    let receipt = {} as TaiTurnRoute;   // merged the way the session reducer merges route events
    const out = await brain.respond(text, { onRoute: (r: TaiTurnRoute) => { receipt = { ...receipt, ...r }; } } as never);
    return { out, receipt, appleCalled: ops.some(o => o.op === 'respond'), appleArgs: ops.filter(o => o.op === 'respond').at(-1)?.args, routerCalls };
  };
  return { brain, ask, qwenTurns };
}
const ready = async (r: ReturnType<typeof rig>) => { await r.brain.prepare!(new AbortController().signal); return r; };

await provesAsync({ ...C, id: 'v687.local_brain.macos26_automatic_keeps_todays_route', sourceRef: 'localBrainChoice → null without a runtime-reported window; hybrid falls through to the typed route' }, async () => {
  const r = await ready(rig({ preference: 'automatic', windowBasis: FALLBACK }));
  const t = await r.ask('Tell me about the history of bridges.');
  assert.equal(t.routerCalls, 1, 'the existing typed route decides on macOS 26');
  assert.equal(t.out, 'qwen reply'); assert.equal(t.receipt.reason, 'typed router (today)');
  const none = await ready(rig(null)); const n = await none.ask('Tell me about the history of bridges.');
  assert.equal(n.routerCalls, 1, 'a hybrid built without the policy behaves exactly as before');
  await r.brain.close!(); await none.brain.close!();
});

// v6.8.7.3 D1 replaces decision 4's "no model call decides who answers": Automatic on macOS 27 takes the typed decision
// (alongside Apple's answer for a light turn). The full behaviour is tests/live-session/v6873-conversation.ts.
await provesAsync({ ...C, id: 'v687.local_brain.automatic_on_macos27_takes_the_typed_decision', sourceRef: 'hybridBrain (v6.8.7.3 D1) → typed route' }, async () => {
  const r = await ready(rig({ preference: 'automatic', windowBasis: REPORTED }));
  const t = await r.ask('Tell me about the history of bridges.');
  assert.equal(t.routerCalls, 1, 'the typed route decides'); assert.equal(t.out, 'qwen reply'); assert.equal(t.receipt.answeredBy, 'qwen');
  await r.brain.close!();
});

// v6.8.8.11 s5 (Gate B, rule 19; was v687.local_brain.three_positions, which saved and loaded his choice): the switch is gone and nothing
// reads a saved value; the rules a policy names are still the hybrid's, and are proven with the policy injected.
await provesAsync({ ...C, id: 'v687.local_brain.a_saved_value_is_not_read_and_the_policy_rules_still_hold', sourceRef: 'loadLocalBrainPreference; localBrainChoice' }, async () => {
  try {
    localStorage.setItem('locai:tai:local-brain:v1', 'qwen-first');
    assert.equal(loadLocalBrainPreference(), 'automatic'); assert.equal(localStorage.getItem('locai:tai:local-brain:v1'), 'qwen-first', 'left in place');
  } finally { localStorage.removeItem('locai:tai:local-brain:v1'); }
  const apple = await ready(rig({ preference: 'apple-first', windowBasis: FALLBACK }));
  const a = await apple.ask('Tell me about the history of bridges.');
  assert.equal(a.out, 'apple reply', 'Apple first applies even without a reported window'); assert.equal(a.routerCalls, 0); assert.match(a.receipt.reason!, /^Apple first \(your setting\)/);
  for (const windowBasis of [FALLBACK, REPORTED]) {
    const q = await ready(rig({ preference: 'qwen-first', windowBasis }));
    const t = await q.ask('Tell me about the history of bridges.');
    assert.equal(t.out, 'qwen reply'); assert.equal(t.appleCalled, false); assert.equal(t.routerCalls, 0);
    assert.equal(t.receipt.answeredBy, 'qwen'); assert.match(t.receipt.reason!, /^Qwen first \(your setting/);
    await q.brain.close!();
  }
  await apple.brain.close!();
});

await provesAsync({ ...C, id: 'v687.local_brain.qwen_conditions_are_stated', sourceRef: 'look rule precedence; localBrainChoice ownerAskedQwen/appleReady; AppleOverWindow before any Apple model call; hybrid escalation' }, async () => {
  // An image turn: Apple's model cannot take it, so LocAI's look rule sends it to Qwen in every position.
  const img = await ready(rig({ preference: 'apple-first', windowBasis: REPORTED }));
  const i = await img.ask('Look at my screen and tell me what is wrong.');
  assert.equal(i.out, 'qwen reply'); assert.equal(i.appleCalled, false); assert.equal(i.receipt.intent, 'look'); assert.match(i.receipt.reason!, /the deep seat looks/);   // v6.8.8.2 B6: a picture goes to the deep seat (private cloud or Apple on device; Qwen when chosen)
  // The owner asked for Qwen for this turn.
  const asked = await img.ask('Ask Qwen what a suspension bridge is.');
  assert.equal(asked.out, 'qwen reply'); assert.match(asked.receipt.reason!, /You asked for Qwen/);
  // The packed request exceeds Apple's window: refused before Apple's model runs; the receipt says so.
  const long = await ready(rig({ preference: 'apple-first', windowBasis: REPORTED }));
  const o = await long.ask(`Summarize this: ${'bridge span '.repeat(1200)}`);
  assert.equal(o.appleCalled, false, 'nothing was sent to Apple\'s model'); assert.equal(o.out, 'qwen reply');
  assert.equal(o.receipt.answeredBy, 'qwen'); assert.equal(o.receipt.contextOverflow, true); assert.match(o.receipt.reason!, /exceeds Apple Intelligence's \d+-token window\. Qwen answered\./);
  // Apple unavailable.
  const off = await ready(rig({ preference: 'apple-first', windowBasis: REPORTED }, { available: false }));
  const u = await off.ask('Tell me about the history of bridges.');
  assert.equal(u.out, 'qwen reply'); assert.equal(u.receipt.answeredBy, 'qwen'); assert.match(u.receipt.reason!, /Apple Intelligence is unavailable, so Qwen answered/);
  // Apple fails mid-turn: Qwen answers and the receipt records the fallback (never silent).
  const bad = await ready(rig({ preference: 'apple-first', windowBasis: REPORTED }, { fail: true }));
  const f = await bad.ask('Tell me about the history of bridges.');
  assert.equal(f.out, 'qwen reply'); assert.equal(f.receipt.answeredBy, 'apple-then-qwen'); assert.match(f.receipt.escalationReason!, /^Apple failed \(fixture failure\); Qwen answered\./);
  for (const b of [img, long, off, bad]) await b.brain.close!();
});

finishEvidenceSuite('v6.8.7 decision 4 — AFM-first local brain: deterministic route, three positions, stated Qwen fallbacks');
