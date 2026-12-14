// v6.8.8.8 session 1, Gate D2: the false correction. A claim sentence ("I've added that to your notes.") with no dispatched action
// is judged against the turn's own record (its route patches, scripts/tai-native/turn-done.mjs doneOnRoute), and while the reply
// streams it waits, with every sentence after it, until the inner responder has resolved. Real capabilities/actionTruth.ts
// withActionTruth around a stub inner responder that streams made-up sentences and reports route patches after streaming; the real
// dispatcher log for a dispatched action. Fixed turn ids; no network, no model. $0.
// Proves: a claim followed by a kept memory on the route stands (no NOTHING_DONE, no "Action claim replaced" note), in the
// streamed and the non-streamed path; the same stream with no route says NOTHING_DONE; a deep tool that ran (calculate), an
// errand id and a held turn count, a kept outcome of not-kept and a look-up that was only asked do not; text after a held claim is
// emitted after it, in order, and nothing is emitted before the reply resolves; a claim with a dispatched action is still
// corrected with the dispatcher's facts; something dispatched or a job made on the turn lets her claim stand; a promise is
// recorded as not started only when nothing was done by the time the reply resolved.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { withActionTruth, NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { claimsAction, promisesAction, setActionState, actionStatesFor, actionSentence, resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { dispatchCapability, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const CLAIM = "I've added that to your notes.";
type Patch = Record<string, unknown>;
type Seen = { out: string; shown: string[]; routes: Patch[]; firstShownAt: number; resolvedAt: number };
/** An inner responder that streams `pieces` (or returns `reply` unstreamed when stream is false), then reports `routes` (the work after her words). */
const inner = (pieces: string[], routes: Patch[], stream = true, marks: { streamedAll: number; resolved: number } = { streamedAll: 0, resolved: 0 }): TaiResponder => ({
  source: 'qwen-local', label: 'stub', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {},
  respond: async (_t: string, c: TaiResponderContext) => {
    if (stream && c.onText) for (const p of pieces) c.onText(p);
    marks.streamedAll = 1;
    await new Promise(r => setTimeout(r, 1));
    for (const r of routes) c.onRoute?.(r as never);
    marks.resolved = 1;
    return pieces.join('');
  } }) as unknown as TaiResponder;
let n = 0;
async function run(pieces: string[], routes: Patch[], o: { stream?: boolean; turnId?: string } = {}) {
  const shown: string[] = [], out: Patch[] = [], marks = { streamedAll: 0, resolved: 0 }; const shownBeforeResolve: string[] = [];
  const turnId = o.turnId ?? `d2-turn-${++n}`;
  const text = await withActionTruth(inner(pieces, routes, o.stream ?? true, marks)).respond('Remember that.', { turnIndex: 1, sessionId: 's', currentTurnId: turnId,
    onText: (t: string) => { shown.push(t); if (!marks.resolved) shownBeforeResolve.push(t); }, onRoute: (x: never) => out.push(x) } as unknown as TaiResponderContext);
  return { text, shown: shown.join(''), shownBeforeResolve: shownBeforeResolve.join(''), routes: out as Array<{ reason?: string; promiseNotStarted?: string }> };
}
const replaced = (r: { routes: Array<{ reason?: string }> }) => r.routes.some(x => /Action claim replaced/.test(x.reason ?? ''));

proves({ ...C, id: 'v6888.s1.d2.the_claim_sentence_is_one_the_guard_reads_as_a_claim', sourceRef: 'capabilities/actionState.ts claimsAction, promisesAction' }, () => {
  assert.equal(claimsAction(CLAIM), 'added'); assert.equal(promisesAction("I'll add that to your notes."), 'add');
});

await provesAsync({ ...C, id: 'v6888.s1.d2.a_claim_stands_when_a_kept_memory_comes_on_the_route_after_her_words', sourceRef: 'capabilities/actionTruth.ts withActionTruth (onRoute, doneOnRoute, held claim)' }, async () => {
  resetDispatcherForTests();
  for (const stream of [true, false]) {
    const r = await run([CLAIM], [{ kept: { outcome: 'kept' } }], { stream });
    assert.equal(r.text, CLAIM, `her sentence stands (streaming=${stream})`); assert.ok(!r.text.includes('nothing was actually done'));
    assert.equal(replaced(r), false, 'no "Action claim replaced" note'); assert.ok(r.routes.some(x => (x as Patch).kept), 'the inner route patch is still passed up');
    if (stream) assert.equal(r.shown, CLAIM, 'and it is what was shown');
  }
  for (const outcome of ['corrected', 'already']) assert.equal((await run([CLAIM], [{ kept: { outcome } }])).text, CLAIM, outcome);
});

await provesAsync({ ...C, id: 'v6888.s1.d2.the_same_stream_with_nothing_done_says_nothing_done', sourceRef: 'capabilities/actionTruth.ts NOTHING_DONE' }, async () => {
  resetDispatcherForTests();
  for (const stream of [true, false]) {
    const r = await run([CLAIM], [], { stream });
    assert.ok(r.text.startsWith(NOTHING_DONE), `streaming=${stream}: ${r.text}`); assert.equal(replaced(r), true, 'the replacement is noted');
    if (stream) assert.ok(r.shown.startsWith(NOTHING_DONE));
  }
  // something that is only asked, refused or recorded elsewhere is not something done
  for (const route of [{ kept: { outcome: 'not-kept' } }, { deepTool: { called: ['look_up'], ran: null } }, { deepTool: { called: ['remember'], ran: 'remember', outcome: 'done' } }, { macCommand: { outcome: 'asked' } }])
    assert.ok((await run([CLAIM], [route])).text.startsWith(NOTHING_DONE), JSON.stringify(route));
});

await provesAsync({ ...C, id: 'v6888.s1.d2.a_tool_that_ran_an_errand_or_a_hold_counts_as_something_done', sourceRef: 'scripts/tai-native/turn-done.mjs doneOnRoute via withActionTruth' }, async () => {
  resetDispatcherForTests();
  for (const route of [{ deepTool: { called: ['calculate'], ran: 'calculate', outcome: 'done' } }, { deepTool: { called: ['look_up'], ran: 'look_up' } }, { errand: { id: 'er-1', state: 'finding' } }, { booking: { id: 'bk-1', state: 'asking' } }, { request: 'hold' }, { hostAction: 'open' }, { macCommand: { outcome: 'done' } }]) {
    const r = await run([CLAIM], [route]); assert.equal(r.text, CLAIM, JSON.stringify(route)); assert.equal(replaced(r), false);
  }
});

await provesAsync({ ...C, id: 'v6888.s1.d2.nothing_is_said_after_a_claim_until_the_reply_resolves_then_the_text_comes_in_order', sourceRef: 'capabilities/actionTruth.ts withActionTruth (held)' }, async () => {
  resetDispatcherForTests();
  const pieces = ['Sure. ', "I've added that to ", 'your notes. ', 'Anything else? ', 'Just say.'];
  const done = await run(pieces, [{ kept: { outcome: 'kept' } }]);
  assert.equal(done.text, "Sure. I've added that to your notes. Anything else? Just say."); assert.equal(done.shown, done.text, 'shown in order, as one text');
  assert.equal(done.shownBeforeResolve, 'Sure. ', 'only what came before the claim was said while the reply was still running');
  const none = await run(pieces, []);
  assert.equal(none.text, `Sure. ${NOTHING_DONE} Anything else? Just say.`, 'the correction stands in the claim\'s place and the text after it follows in order'); assert.equal(none.shown, none.text);
  assert.equal(none.shownBeforeResolve, 'Sure. ');
  // the claim as the last sentence, with no end mark: still judged at the end
  assert.equal((await run(["Done, I've saved it"], [{ kept: { outcome: 'kept' } }])).text, "Done, I've saved it");
  // a reply with no claim is said as it comes
  const plain = await run(['Take ', 'your time. ', 'Ready when you are.'], []); assert.equal(plain.shownBeforeResolve, 'Take your time. Ready when you are.'); assert.equal(plain.routes.length, 0);
});

await provesAsync({ ...C, id: 'v6888.s1.d2.a_claim_with_a_dispatched_action_is_still_corrected_from_the_dispatcher', sourceRef: 'capabilities/actionTruth.ts (actionStatesFor), actionState.ts setActionState' }, async () => {
  resetDispatcherForTests();
  const turnId = 'd2-dispatched';
  setActionState({ turnId, capabilityId: 'calendar.create', title: 'Test event', state: 'refused', by: 'owner' });
  for (const routes of [[], [{ kept: { outcome: 'kept' } }]]) {
    const r = await run([CLAIM], routes, { turnId });
    assert.equal(r.text.trim(), `Correction: ${actionSentence(actionStatesFor(turnId)[0]!)}`, 'the canonical correction, whatever else was done');
    assert.ok(!r.text.includes(NOTHING_DONE) && !r.text.includes(CLAIM)); assert.equal(replaced(r), true);
  }
  resetActionStatesForTests();
  // something dispatched (not refused) on the turn lets her claim stand with no route at all
  resetDispatcherForTests();
  const d = await dispatchCapability({ id: 'mic.choose', requestedBy: 'owner-intent', turnId: 'd2-ran', exec: async () => ({ value: 'ok' }) });
  assert.equal(d.status, 'ran'); assert.equal((await run([CLAIM], [], { turnId: 'd2-ran' })).text, CLAIM, 'a capability ran on the turn: her sentence stands');
  resetDispatcherForTests();
});

await provesAsync({ ...C, id: 'v6888.s1.d2.a_promise_is_recorded_not_started_only_when_nothing_was_done_by_the_time_the_reply_resolved', sourceRef: 'capabilities/actionTruth.ts settle (promiseNotStarted)' }, async () => {
  resetDispatcherForTests();
  const PROMISE = "I'll add that to your notes.";
  const none = await run([PROMISE], []); assert.equal(none.text, PROMISE, 'her words unchanged'); assert.equal(none.routes.filter(x => x.promiseNotStarted).length, 1, 'nothing done: recorded');
  const late = await run([PROMISE], [{ kept: { outcome: 'kept' } }]); assert.equal(late.text, PROMISE); assert.equal(late.routes.some(x => x.promiseNotStarted), false, 'a keep that came after her words: not recorded');
  const unstreamed = await run([PROMISE], [{ deepTool: { called: ['calculate'], ran: 'calculate' } }], { stream: false }); assert.equal(unstreamed.routes.some(x => x.promiseNotStarted), false);
});

finishEvidenceSuite();
