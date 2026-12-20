// v6.8.8.9 session 8, item 0.1: she never says she did what she did not. The real brains/deepSeat.ts (createDeepSeat: the local seat, the
// private cloud's seat and the paid brain's seat), turn/deepTools.ts (runDeepTool) and mac/commands.ts over stand-in hands; capabilities/
// actionTruth.ts (withActionTruth, claimsAction via actionState.ts) and memory/rollingSummary.ts (actionNotDone). Made-up text, fixed T0,
// no clock read. No Mac, no model, no network. $0.
// Proves:
//   1 on a turn read as acting in an app (`actExpected: 'in_app'`) a seat that says "I've typed milk and eggs into Notes." with no call has
//     its words held, is asked once more with turnTools and tried === ACT_ROUND_LINE, and with no call again LocAI says NOT_ACTED_LINE; the
//     route carries actExpected, actRan false, rounds 1 (local, private cloud, paid).
//   2 a call in that round runs on the stand-in hands; her claim is not the reply; the route says actRan true, rounds 1.
//   3 a call at once runs with her words held and no extra ask (rounds 0).
//   4 a turn without actExpected is untouched: her words stream, one ask only.
//   5 withActionTruth replaces a typed claim on a turn where nothing was done with NOTHING_DONE; claimsAction reads typed and paused.
//   6 actionNotDone is true for actRan false and false for an empty route.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createDeepSeat, saveDeepBrain, ACT_ROUND_LINE, NOT_ACTED_LINE } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { runMacSteps, resetMacCommandsForTests, type MacCommandDeps } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { resetAppHandsForTests, setTypingChoice, setPressingChoice } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { withActionTruth, NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { claimsAction } from '../../src/utils/tai/capabilities/actionState';
import { actionNotDone } from '../../src/utils/tai/memory/rollingSummary';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000, MILK = 'milk and eggs', CLAIM = "I've typed milk and eggs into Notes.";
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: JSON.stringify(args) });
const TYPE = call('type_in_app', { text: MILK, app: 'Notes' });
const reset = () => { resetMacCommandsForTests(); resetAppHandsForTests(); resetTimersForTests(); resetWorkForTests(); setTypingChoice('free'); setPressingChoice('free'); resetPaidChoiceForTests(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); saveDeepBrain('pcc'); };

/** Stand-in hands: Notes with a note open; a type is logged. */
function hands() {
  const log: string[] = [];
  const deps: MacCommandDeps = {
    dispatch: (async (req: { id: string }) => { log.push(`dispatch:${req.id}`); return { status: 'ran', result: { value: { opened: true, app: 'Notes' } } }; }) as never,
    snapshot: (async () => ({ entries: [] })) as never, now: () => T0,
    typeIn: (async (app: string | null) => { log.push(`type:${app}`); return { line: `Typed it in ${app}.`, outcome: 'done' }; }) as never,
    pressIn: (async (app: string | null, control: string) => { log.push(`press:${app}:${control}`); return { line: `Pressed “${control}” in ${app}.`, outcome: 'done' }; }) as never,
  };
  return { deps, log };
}
/** A seat's responder: ask n makes `script[n-1]` (calls, words); every context it is given is kept. Her words stream through context.onText. */
function responder(source: string, script: Array<{ calls: DeepToolCall[]; words: string }>) {
  const seen: TaiResponderContext[] = [];
  const r = { source, label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), close: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { if (c.didThis) return ''; seen.push(c); const s = script[Math.min(seen.length, script.length) - 1]!;
      for (const x of s.calls) c.turnTools?.onCall(x); c.onText?.(s.words); return s.words; } } as unknown as TaiResponder;
  return { r, seen };
}
const never = (name: string) => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), close: async () => {},
  respond: async () => { throw new Error(`${name} is never asked here`); } }) as unknown as TaiResponder;
type Seat = 'local' | 'pcc' | 'paid';
async function turn(seatOf: Seat, script: Array<{ calls: DeepToolCall[]; words: string }>, actExpected: boolean) {
  reset(); const h = hands(), s = responder(seatOf === 'local' ? 'qwen-local' : 'pcc', script), routes: Array<Record<string, any>> = [], said: string[] = [];
  if (seatOf === 'local') setQwenTools(true);
  saveDeepBrain(seatOf === 'local' ? 'qwen' : 'pcc');
  const seat = createDeepSeat({ pcc: seatOf === 'pcc' ? s.r : never('pcc'), qwen: seatOf === 'local' ? s.r : never('qwen'), apple: never('apple'), cloudPro: never('pro'),
    ...(seatOf === 'paid' ? { paid: s.r, paidState: () => ({ chosen: true, name: 'Made-up Paid', ready: true, withheld: null }) } : {}),
    setting: () => (seatOf === 'local' ? 'qwen' : 'pcc'), preference: () => 'automatic', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, idleStopMs: 1,
    toolDeps: { macSteps: ((cmds: MacCommand[], c: TaiResponderContext, by: string, _d: unknown, seed: unknown) => runMacSteps(cmds, c, by as never, h.deps, seed as never)) as never, browsers: () => [], now: () => T0 } } as never);
  const out = await seat.respond('Type milk and eggs in Notes.', { turnIndex: 1, origin: 'typed', currentTurnId: `a-${seatOf}-${script.length}-${actExpected}`, sessionId: 's-a8', signal: new AbortController().signal,
    ...(actExpected ? { actExpected: 'in_app' as const } : {}),
    onText: (t: string) => { said.push(t); }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext);
  const route = Object.assign({}, ...routes) as Record<string, any>;
  return { out, h, s, routes, route, said };
}
const SEATS: Seat[] = ['local', 'pcc', 'paid'];
const CLAIMS = { calls: [] as DeepToolCall[], words: CLAIM };

for (const seatOf of SEATS) {
  await provesAsync({ ...C, id: `v6889.s8.a1.${seatOf}_seat_claims_with_no_call_words_held_asked_once_more_then_LocAI_says_not_acted`, sourceRef: 'brains/deepSeat.ts actOrSay (askQwen / respond pcc / askPaid); ACT_ROUND_LINE, NOT_ACTED_LINE' }, async () => {
    const t = await turn(seatOf, [CLAIMS, CLAIMS], true);
    assert.equal(t.s.seen.length, 2, 'asked, then once more, never a third');
    assert.ok(t.s.seen[0]!.turnTools, 'the first ask carries the tools');
    const c = t.s.seen[1]!;
    assert.ok(c.turnTools, 'the extra ask carries turnTools'); assert.equal(c.tried, ACT_ROUND_LINE); assert.equal(c.afterTool, true); assert.equal(c.onRoute, undefined);
    assert.ok(!t.said.some(x => x.includes('typed milk')), 'her claim is never said'); assert.deepEqual(t.said.filter(Boolean).slice(-1), [NOT_ACTED_LINE]);
    assert.equal(t.out.includes(NOT_ACTED_LINE), true); assert.ok(!t.out.includes('typed milk'));
    assert.equal(t.route.actExpected, 'in_app'); assert.equal(t.route.actRan, false); assert.equal(t.route.rounds, 1);
    assert.deepEqual(t.h.log, [], 'nothing was typed');
  });
  await provesAsync({ ...C, id: `v6889.s8.a2.${seatOf}_seat_calls_type_in_app_in_the_extra_round_it_runs_and_her_claim_is_not_the_reply`, sourceRef: 'brains/deepSeat.ts actOrSay → runWhatItCalled → turn/deepTools.ts runDeepTool' }, async () => {
    const t = await turn(seatOf, [CLAIMS, { calls: [TYPE], words: 'Typing it.' }], true);
    assert.equal(t.s.seen.length, 2); assert.equal(t.s.seen[1]!.tried, ACT_ROUND_LINE);
    assert.deepEqual(t.h.log.filter(x => !x.startsWith('dispatch')), ['type:Notes'], 'the hands typed once');
    assert.ok(!t.out.includes("I've typed") && !t.said.some(x => x.includes("I've typed")), 'her claim is not said'); assert.ok(!t.out.includes(NOT_ACTED_LINE));
    assert.match(t.out, /Typed it in Notes\./);
    assert.equal(t.route.actExpected, 'in_app'); assert.equal(t.route.actRan, true); assert.equal(t.route.rounds, 1);
  });
}
await provesAsync({ ...C, id: 'v6889.s8.a3.a_call_at_once_runs_with_her_words_held_and_no_extra_ask', sourceRef: 'brains/deepSeat.ts actOrSay (firstKnownCall)' }, async () => {
  for (const seatOf of SEATS) {
    const t = await turn(seatOf, [{ calls: [TYPE], words: CLAIM }], true);
    assert.equal(t.s.seen.length, 1, `${seatOf}: one ask`); assert.deepEqual(t.h.log.filter(x => !x.startsWith('dispatch')), ['type:Notes']);
    assert.ok(!t.out.includes("I've typed")); assert.equal(t.route.actExpected, 'in_app'); assert.equal(t.route.rounds, 0); assert.equal(t.route.actRan, undefined);
  }
});
await provesAsync({ ...C, id: 'v6889.s8.a4.a_turn_without_actExpected_is_untouched_her_words_stream_and_one_ask_only', sourceRef: 'brains/deepSeat.ts (actHeld false)' }, async () => {
  for (const seatOf of SEATS) {
    const t = await turn(seatOf, [CLAIMS, CLAIMS], false);
    assert.equal(t.s.seen.length, 1, `${seatOf}: one ask only`); assert.ok(t.said.some(x => x.includes(CLAIM)), 'her words streamed as before');
    assert.equal(t.out.includes(CLAIM), true); assert.equal(t.route.actExpected, undefined); assert.equal(t.route.actRan, undefined);
    assert.ok(!t.out.includes(NOT_ACTED_LINE));
  }
});

/* ── 5: the guard ── */
await provesAsync({ ...C, id: 'v6889.s8.a5.a_typed_claim_on_a_turn_where_nothing_was_done_ends_as_NOTHING_DONE', sourceRef: 'capabilities/actionTruth.ts withActionTruth; capabilities/actionState.ts CLAIM' }, async () => {
  assert.equal(claimsAction(CLAIM), 'typed'); assert.equal(claimsAction("I've paused Music."), 'paused'); assert.equal(claimsAction('Nothing here claims a deed.'), null);
  const r = { source: 'x', label: 'x', streaming: true, model: { requested: 'x', resolved: 'x' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), close: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { c.onText?.(CLAIM); return CLAIM; } } as unknown as TaiResponder;
  const said: string[] = [];
  const out = await withActionTruth(r).respond('Type milk and eggs in Notes.', { turnIndex: 1, origin: 'typed', currentTurnId: 'a8-truth-1', sessionId: 's-a8t', signal: new AbortController().signal, onText: (t: string) => { said.push(t); }, onRoute: () => {} } as unknown as TaiResponderContext);
  assert.ok(out.includes(NOTHING_DONE), `the reply ends as LocAI's correction, got: ${out}`); assert.ok(!out.includes("I've typed"));
  assert.ok(!said.join('').includes("I've typed"), 'her claim was never streamed');
});

/* ── 6: the carry ── */
proves({ ...C, id: 'v6889.s8.a6.actionNotDone_is_true_for_actRan_false_and_false_for_an_empty_route', sourceRef: 'memory/rollingSummary.ts actionNotDone' }, () => {
  assert.equal(actionNotDone({ actRan: false }), true); assert.equal(actionNotDone({}), false); assert.equal(actionNotDone({ actRan: true }), false); assert.equal(actionNotDone(undefined), false);
});

finishEvidenceSuite('v6889-s8-gate-0-act');
