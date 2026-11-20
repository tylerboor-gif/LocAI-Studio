// v6.8.7.4 Gate 1 D1.1 / D1.4 / D1.5 — the turn floor and routing that waits for nothing it doesn't need.
// The production hybrid brain over a scripted Qwen, a scripted Apple brain and a scripted typed router (each call
// recorded, each decision released by the test): LocAI's follow-up rule, Qwen's head start (held, adopted or dropped
// unheard), the early routing decision, and the floor's light/slow reading. Unit checks for floor/turnFloor.ts and
// floor/earlyStart.ts, and the `context.hold` contract of the real Qwen responder and conductor. $0, no model, no network.
import '../support/setup';
import assert from 'node:assert/strict';
import { createHybridBrain, type RouteDecision, type TurnRouter } from '../../src/utils/tai/brains/hybridBrain';
import { AppleGuardrailRefusal } from '../../src/utils/tai/brains/appleBrain';
import { deterministicIntent, FRESH_WORDS } from '../../src/utils/tai/router/router';
import { preScreen, followUpKind } from '../../src/utils/tai/router/conversation';
import { beginTurnFloor, noteTurnPath, noteTurnDoing, whileTurnDoing, turnFloor, endTurnFloor, subscribeTurnFloor, resetTurnFloorForTests, type TurnFloorState } from '../../src/utils/tai/floor/turnFloor';
import { earlyKey, registerEarlyWork, beginEarly, takeEarly, discardEarly, earlyStats, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createQwenConductor } from '../../src/utils/tai/qwenConductor';
import { setRepoTransport } from '../../src/utils/repoIntel';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import { governorContext } from '../support/governorFixtures';
import type { LocalBrainPolicy } from '../../src/utils/tai/localBrain';
import type { TaiTurnRoute, TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const AUTO27: LocalBrainPolicy = { preference: 'automatic', windowBasis: 'runtime-reported' };
const QUESTION = 'What makes a minor chord progression sound sad to the listener';
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const tick = () => sleep(5);
const abortError = () => new DOMException('Cancelled', 'AbortError');
const until = async (ok: () => boolean, ms = 1000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error('timed out waiting'); await sleep(2); } };
const deferred = () => { let resolve!: () => void; const promise = new Promise<void>(r => { resolve = r; }); return { promise, resolve }; };
const waitOr = (p: Promise<unknown>, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  if (signal?.aborted) { rej(abortError()); return; }
  signal?.addEventListener('abort', () => rej(abortError()), { once: true });
  p.then(() => res(), rej);
});

interface RigOpts {
  /** The typed decision for a turn (merged over an apple-model Qwen decision). */
  decide?: (text: string) => Partial<RouteDecision>;
  /** When set, each typed decision waits for this (or the call's abort) before it answers. */
  gate?: () => Promise<void>;
  headStart?: boolean; arrangement?: 'parallel' | 'prescreen';
  apple?: (text: string) => string | Error;
  /** What Qwen says to a turn (default: `Qwen: <text>`). */
  qwenSays?: (text: string) => string;
}
interface QwenCall { text: string; c: TaiResponderContext; startedAt: number }

function rig(o: RigOpts = {}) {
  const routeCalls: Array<{ text: string; turnIndex: number; signal?: AbortSignal; at: number }> = [], qwenCalls: QwenCall[] = [], appleCalls: string[] = [];
  let n = 0;
  const route: TurnRouter = async (text, c) => {
    routeCalls.push({ text, turnIndex: c.turnIndex, signal: c.signal, at: Date.now() });
    if (o.gate) await waitOr(o.gate(), c.signal);
    if (c.signal?.aborted) throw abortError();
    return { decisionId: `d${routeCalls.length}`, answer: 'qwen', tier: 'apple-model', intent: 'music-studio', reason: 'scripted decision', ...o.decide?.(text) };
  };
  const qwen: TaiResponder = { source: 'qwen-local', label: 'Qwen', streaming: true, model: { requested: 'qwen3.5-4b', resolved: 'qwen3.5-4b-mlx' },
    async respond(text, c) {
      qwenCalls.push({ text, c, startedAt: Date.now() });
      c.onRoute?.({ answeredBy: 'qwen', reason: 'QWEN-OWN-FACT' });
      c.onReceipt?.({ qwen: true } as never);
      const said = o.qwenSays ? o.qwenSays(text) : `Qwen: ${text}`;
      c.onText?.(said);
      await sleep(1);
      if (c.signal?.aborted) throw abortError();
      return said;
    } };
  const apple = {
    source: 'apple-intelligence', label: 'Apple', streaming: true, lastMetrics: null, lastCatchUp: null, readiness: null,
    async prepare() { /* ready */ }, async prewarm() { /* warm */ }, async close() { /* closed */ },
    async summarize() { return { summary: '', ms: 0 }; }, toolNames: () => [], offeredToolNames: () => [],
    async respond(text: string, c: TaiResponderContext) {
      appleCalls.push(text);
      const said = o.apple ? o.apple(text) : 'Apple: noted.';
      if (said instanceof Error) throw said;
      c.onRoute?.({ answeredBy: 'apple' }); c.onText?.(said); return said;
    },
  };
  const desk = { fact: () => null, look: async () => false, nameRequest: () => null, refusal: () => null };
  const hybrid = createHybridBrain({ qwen, apple: apple as never, route, assists: false, localBrain: () => AUTO27, arrangement: () => o.arrangement ?? 'prescreen',
    desk: desk as never, qwenHeadStart: () => o.headStart ?? true });
  const history: TaiTurnV1[] = [];
  const ask = async (text: string, extra: Partial<TaiResponderContext> = {}) => {
    const id = `v6874-u${++n}-${Math.random().toString(36).slice(2, 7)}`, at = Date.now();
    const routes: TaiTurnRoute[] = [], receipts: unknown[] = [], shown: string[] = [];
    let receipt = { answeredBy: 'none' } as TaiTurnRoute;
    const out = await hybrid.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's',
      onRoute: r => { routes.push(r); receipt = { ...receipt, ...r }; }, onReceipt: r => receipts.push(r), onText: d => shown.push(d), ...extra });
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 },
      { id: `a${n}`, role: 'assistant', responseId: `r${n}`, source: 'qwen-apple', generatedText: out, heardText: out, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at, route: receipt } as TaiTurnV1);
    return { id, out, receipt, routes, receipts, shown: shown.join('') };
  };
  /** A turn whose callbacks are visible while it runs (for "nothing surfaces before the decision"). */
  const start = (text: string, extra: Partial<TaiResponderContext> = {}) => {
    const id = `v6874-s${++n}-${Math.random().toString(36).slice(2, 7)}`;
    const routes: TaiTurnRoute[] = [], receipts: unknown[] = [], shown: string[] = [];
    const done = hybrid.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's',
      onRoute: r => routes.push(r), onReceipt: r => receipts.push(r), onText: d => shown.push(d), ...extra });
    done.catch(() => undefined);
    const receipt = () => routes.reduce((a, r) => ({ ...a, ...r }), { answeredBy: 'none' } as TaiTurnRoute);
    return { id, done, routes, receipts, shown, receipt };
  };
  return { ask, start, routeCalls, qwenCalls, appleCalls, hybrid, ready: () => hybrid.prepare!(new AbortController().signal), close: () => hybrid.close!() };
}

/* ── LocAI's follow-up rule: no typed decision after a Qwen answer, unless the turn needs fresh information ── */
const REMARK = 'Nice, I like that.';
const FRESH_FOLLOW = 'And the weather tomorrow?';
await provesAsync({ ...C, id: 'v6874.d1.follow_up_rule_skips_the_typed_decision', sourceRef: 'hybridBrain.respond → preScreen follow-up → followUpKind (question → Qwen, remark → Apple light); FRESH_WORDS keeps the decision' }, async () => {
  assert.equal(deterministicIntent(REMARK), null); assert.equal(followUpKind(REMARK), 'remark'); assert.equal(FRESH_WORDS.test(REMARK), false);
  assert.equal(followUpKind('Why is that?'), 'question'); assert.equal(FRESH_WORDS.test(FRESH_FOLLOW), true);
  const r = rig(); await r.ready();
  const one = await r.ask(QUESTION);
  assert.equal(one.receipt.answeredBy, 'qwen'); assert.equal(r.routeCalls.length, 1, 'the first question is decided');
  // A question after Qwen answered: Qwen keeps the thread by LocAI's rule.
  // v6.8.8 U2 (item 1b): asked without a question mark, so this rig's Qwen (which echoes the turn) does not reply with a
  // question: a turn after a reply that asks Ty something is his answer and stays with Qwen (asserted below).
  const q = await r.ask('Why is that, exactly');
  assert.equal(r.routeCalls.length, 1, 'no typed decision for a follow-up question');
  assert.equal(q.receipt.answeredBy, 'qwen'); assert.equal(q.receipt.tier, 'rules'); assert.equal(q.receipt.preScreen, 'follow-up'); assert.equal(q.receipt.path, 'slow');
  assert.equal(q.receipt.headStart, undefined, 'no head start without a decision to wait for');
  assert.match(q.out, /^Qwen: Why is that/);
  // A short remark after Qwen answered: Apple, light.
  const appleBefore = r.appleCalls.length;
  const rem = await r.ask(REMARK);
  assert.equal(r.routeCalls.length, 1, 'no typed decision for a remark');
  assert.equal(rem.receipt.answeredBy, 'apple'); assert.equal(rem.receipt.tier, 'rules'); assert.equal(rem.receipt.path, 'light');
  assert.equal(r.appleCalls.length, appleBefore + 1); assert.equal(turnFloor(rem.id)?.path, 'light');
  await r.close();
  // v6.8.8 U2 (item 1b): the same short words after a reply that asked Ty something are his answer, not a remark: Qwen keeps the thread.
  const k = rig({ qwenSays: t => t === QUESTION ? 'Do you mean in pop songs or in classical pieces?' : `Qwen: ${t}` }); await k.ready();
  await k.ask(QUESTION);
  const ans = await k.ask(REMARK);
  assert.equal(k.routeCalls.length, 1, 'still no typed decision'); assert.equal(ans.receipt.answeredBy, 'qwen'); assert.equal(ans.receipt.preScreen, 'follow-up');
  await k.close();
  // Fresh information after Qwen answered: the typed decision is still taken.
  const f = rig(); await f.ready();
  await f.ask(QUESTION);
  const fr = await f.ask(FRESH_FOLLOW);
  assert.equal(f.routeCalls.length, 2, 'a fresh-information follow-up takes the typed decision');
  assert.equal(fr.receipt.tier, 'apple-model'); assert.equal(fr.receipt.preScreen, 'follow-up');
  await f.close();
});

/* ── A follow-up Qwen answers by LocAI's rule still goes up when Qwen's reply is a non-answer ── */
await provesAsync({ ...C, id: 'v6874.d1.follow_up_non_answer_still_goes_to_the_private_cloud', sourceRef: "hybridBrain.respond follow-up rule (no typed decision) → createReplyGate → context.cloudAuto(decision, 'qwen-non-answer')" }, async () => {
  const FOLLOW = 'Why does that happen in a minor key?';
  const NON_ANSWER = "I'm not sure what you mean. Could you clarify?";
  assert.equal(followUpKind(FOLLOW), 'question'); assert.equal(FRESH_WORDS.test(FOLLOW), false);
  for (const cloudAnswers of [true, false]) {
    const r = rig({ qwenSays: t => t === FOLLOW ? NON_ANSWER : `Qwen: ${t}` }); await r.ready();
    await r.ask(QUESTION);
    const asked: Array<{ why: string; decisionId: string; tier?: string }> = [];
    const cloudAuto = async (d: RouteDecision, why: string) => { asked.push({ why, decisionId: d.decisionId, tier: d.tier }); return why === 'qwen-non-answer' && cloudAnswers ? 'Cloud: because the minor third is lower.' : null; };
    const f = await r.ask(FOLLOW, { cloudAuto: cloudAuto as never });
    assert.equal(r.routeCalls.length, 1, 'no typed decision for the follow-up'); assert.equal(f.receipt.preScreen, 'follow-up'); assert.equal(f.receipt.tier, 'rules');
    assert.equal(r.qwenCalls.length, 2, 'Qwen answered the follow-up'); assert.equal(r.qwenCalls[1]!.c.cloudAuto, undefined);
    assert.ok(f.routes.some(x => x.nonAnswer?.by === 'qwen' && x.nonAnswer.kind === 'wording'), "Qwen's reply was caught as a non-answer");
    if (cloudAnswers) {
      assert.deepEqual(asked.map(a => a.why), ['route', 'qwen-non-answer'], 'asked once on the route (declined), once after the catch');
      assert.match(asked[1]!.decisionId, /^follow-/); assert.equal(asked[1]!.tier, 'rules');
      assert.equal(f.out, 'Cloud: because the minor third is lower.'); assert.equal(f.receipt.answeredBy, 'cloud');
      assert.match(f.receipt.escalationReason!, /Qwen's reply was not an answer/);
      assert.equal(f.shown.includes('not sure'), false, "Qwen's words never reached the turn"); assert.equal(f.shown, '');
    } else {
      assert.deepEqual(asked.map(a => a.why), ['route', 'qwen-non-answer']);
      assert.equal(f.out, NON_ANSWER, "the cloud could not go: Qwen's answer stands"); assert.equal(f.shown, NON_ANSWER); assert.equal(f.receipt.answeredBy, 'qwen');
    }
    await r.close();
  }
});

/* ── Qwen's head start ── */
await provesAsync({ ...C, id: 'v6874.d1.head_start_runs_alongside_the_decision_and_surfaces_only_after_adoption', sourceRef: 'hybridBrain speculateQwen (context.hold, later()) → typedDecision → adopt' }, async () => {
  let gate = deferred();
  const r = rig({ gate: () => gate.promise }); await r.ready();
  const t = r.start(QUESTION);
  await until(() => r.qwenCalls.length === 1);
  assert.equal(r.routeCalls.length, 1, 'the decision is under way'); assert.ok(r.qwenCalls[0]!.startedAt >= r.routeCalls[0]!.at);
  assert.ok(r.qwenCalls[0]!.c.hold instanceof Promise, 'the head start is held'); assert.equal(r.qwenCalls[0]!.c.cloudAuto, undefined);
  await tick();
  assert.deepEqual([t.shown, t.receipts, t.routes.filter(x => x.reason === 'QWEN-OWN-FACT')], [[], [], []], "nothing of Qwen's reaches the turn before the decision");
  let held = true; void r.qwenCalls[0]!.c.hold!.then(() => { held = false; });
  await tick(); assert.equal(held, true);
  gate.resolve();
  const out = await t.done;
  assert.equal(held, false, 'the hold is released on adoption');
  assert.equal(out, `Qwen: ${QUESTION}`); assert.equal(t.shown.join(''), `Qwen: ${QUESTION}`);
  assert.equal(t.receipts.length, 1, "Qwen's receipt arrives after adoption");
  assert.equal(r.qwenCalls.length, 1, 'Qwen was asked once (the head start was kept)'); assert.equal(r.qwenCalls[0]!.c.signal?.aborted, false);
  const rc = t.receipt();
  assert.equal(rc.headStart, 'adopted'); assert.equal(rc.reason, 'QWEN-OWN-FACT'); assert.equal(rc.path, 'slow'); assert.equal(rc.preScreen, 'question-word');
  const decided = t.routes.findIndex(x => x.decisionId === 'd1'), qwenFact = t.routes.findIndex(x => x.reason === 'QWEN-OWN-FACT');
  assert.ok(decided >= 0 && qwenFact > decided, "Qwen's own route fact follows the decision");
  await r.close();
  // A decision for Apple drops the head start: cancelled, nothing of it shown or recorded.
  gate = deferred();
  const a = rig({ gate: () => gate.promise, decide: () => ({ answer: 'apple', intent: 'small-talk' }), apple: () => 'Apple: short answer.' }); await a.ready();
  const u = a.start(QUESTION);
  await until(() => a.qwenCalls.length === 1);
  gate.resolve();
  const said = await u.done;
  assert.equal(said, 'Apple: short answer.'); assert.equal(u.shown.join(''), 'Apple: short answer.');
  assert.equal(a.qwenCalls[0]!.c.signal?.aborted, true, 'the head start was aborted');
  assert.deepEqual([u.receipts.length, u.routes.some(x => x.reason === 'QWEN-OWN-FACT')], [0, false], 'nothing of the dropped head start surfaced');
  assert.equal(u.receipt().headStart, 'dropped'); assert.equal(u.receipt().answeredBy, 'apple');
  await a.close();
  // A calendar decision for Qwen also drops it (the calendar turn takes its own path).
  gate = deferred();
  const cal = rig({ gate: () => gate.promise, decide: () => ({ answer: 'qwen', intent: 'calendar' }) }); await cal.ready();
  const v = cal.start(QUESTION);
  await until(() => cal.qwenCalls.length === 1);
  gate.resolve(); await v.done;
  assert.equal(cal.qwenCalls[0]!.c.signal?.aborted, true); assert.equal(cal.qwenCalls.length, 2, 'Qwen answered afresh'); assert.equal(v.receipt().headStart, 'dropped');
  await cal.close();
});

await provesAsync({ ...C, id: 'v6874.d1.head_start_off_and_stop', sourceRef: 'createHybridBrain({ qwenHeadStart }) / loadQwenHeadStart; context.signal → speculateQwen abort' }, async () => {
  let gate = deferred();
  const off = rig({ gate: () => gate.promise, headStart: false }); await off.ready();
  const t = off.start(QUESTION);
  await until(() => off.routeCalls.length === 1); await tick(); await tick();
  assert.equal(off.qwenCalls.length, 0, 'with the head start off, Qwen waits for the decision');
  gate.resolve(); await t.done;
  assert.equal(off.qwenCalls.length, 1); assert.ok(off.qwenCalls[0]!.startedAt >= off.routeCalls[0]!.at); assert.equal(off.qwenCalls[0]!.c.hold, undefined);
  assert.equal(t.receipt().headStart, undefined);
  await off.close();
  // Stop while the decision is pending: the head start is aborted and the turn ends cancelled, silent.
  gate = deferred();
  const stop = rig({ gate: () => gate.promise }); await stop.ready();
  const ac = new AbortController();
  const s = stop.start(QUESTION, { signal: ac.signal });
  await until(() => stop.qwenCalls.length === 1);
  ac.abort();
  await assert.rejects(s.done, (e: Error) => e.name === 'AbortError');
  assert.equal(stop.qwenCalls[0]!.c.signal?.aborted, true, 'Stop aborts the head start');
  assert.deepEqual([s.shown, s.receipts], [[], []]);
  await stop.close();
});

/* ── The early routing decision (floor/earlyStart.ts) ── */
await provesAsync({ ...C, id: 'v6874.d1.early_decision_adopted_only_for_the_same_words', sourceRef: "registerEarlyWork('routing-decision') → beginEarly(partial) → typedDecision takeEarly(final) → earlyRoute" }, async () => {
  resetEarlyStartForTests();
  const r = rig({ headStart: false }); await r.ready();
  beginEarly('what makes a minor chord progression sound sad to the listener');
  await until(() => r.routeCalls.length === 1);
  assert.equal(r.routeCalls[0]!.turnIndex, -1, 'begun on the partial transcript');
  const t = await r.ask(`${QUESTION}.`);
  assert.equal(r.routeCalls.length, 1, 'the decision begun early is the one used'); assert.equal(t.receipt.earlyRoute, true); assert.equal(t.receipt.answeredBy, 'qwen');
  assert.equal(r.routeCalls[0]!.signal?.aborted, false);
  await r.close();
  resetEarlyStartForTests();
  const d = rig({ headStart: false }); await d.ready();
  beginEarly('What makes a minor chord progression sound sad');
  await until(() => d.routeCalls.length === 1);
  const u = await d.ask('What makes a major chord progression sound happy to the listener');
  assert.equal(d.routeCalls.length, 2, 'different words: decided afresh'); assert.equal(d.routeCalls[0]!.signal?.aborted, true, 'the early work is cancelled');
  assert.equal(u.receipt.earlyRoute, undefined);
  await d.close();
  // A light turn (not flagged) never begins a decision early.
  resetEarlyStartForTests();
  const l = rig(); await l.ready();
  beginEarly('I painted the fence blue'); await tick();
  assert.equal(l.routeCalls.length, 0);
  await l.close(); resetEarlyStartForTests();
});

/* ── The floor's reading of the turn ── */
await provesAsync({ ...C, id: 'v6874.d1.path_light_and_slow_and_the_floor_state', sourceRef: 'hybridBrain noteTurnPath / noteTurnDoing → floor/turnFloor.ts; route fact path' }, async () => {
  resetTurnFloorForTests();
  const LIGHT = 'I painted the fence blue';
  assert.equal(preScreen(LIGHT).flagged, false); assert.equal(deterministicIntent(LIGHT), null);
  const r = rig({ arrangement: 'prescreen' }); await r.ready();
  const seen: TurnFloorState[] = []; subscribeTurnFloor(s => seen.push(s));
  const light = await r.ask(LIGHT);
  assert.equal(light.receipt.answeredBy, 'apple'); assert.equal(light.receipt.path, 'light'); assert.equal(turnFloor(light.id)?.path, 'light');
  const slow = await r.ask(QUESTION);
  assert.equal(slow.receipt.path, 'slow'); assert.equal(turnFloor(slow.id)?.path, 'slow', 'a decided Qwen turn is slow');
  await r.close();
  // Apple's guardrail declines a light turn: the floor turns slow, and Qwen answers.
  const g = rig({ arrangement: 'prescreen', apple: () => new AppleGuardrailRefusal() }); await g.ready();
  const before = seen.length;
  const t = await g.ask(LIGHT);
  assert.equal(t.receipt.answeredBy, 'apple-then-qwen'); assert.match(t.receipt.escalationReason!, /guardrail/);
  assert.equal(turnFloor(t.id)?.path, 'slow', 'slow after the refusal');
  assert.deepEqual(seen.slice(before).filter(s => s.turnId === t.id).map(s => s.path), ['light', 'slow'], 'light, then handed up');
  await g.close();
  // An Apple decision taken by the router model (not LocAI's rule) is slow too; a look is "looking".
  const m = rig({ decide: () => ({ answer: 'apple', intent: 'small-talk' }) }); await m.ready();
  assert.equal((await m.ask(QUESTION)).receipt.path, 'slow');
  await m.close();
  const look = rig({ decide: () => ({ answer: 'qwen', intent: 'look' }), headStart: false }); await look.ready();
  const lk = await look.ask(QUESTION);
  assert.equal(turnFloor(lk.id)?.doing, 'looking');
  await look.close();
  resetTurnFloorForTests();
});

/* ── floor/turnFloor.ts ── */
await provesAsync({ ...C, id: 'v6874.d1.turn_floor_state', sourceRef: 'floor/turnFloor.ts' }, async () => {
  resetTurnFloorForTests();
  assert.equal(turnFloor(), null); noteTurnPath(null, 'light'); assert.equal(turnFloor(), null, 'no turn: nothing written, nothing thrown');
  const seen: Array<Pick<TurnFloorState, 'turnId' | 'path' | 'doing'>> = [];
  const unsub = subscribeTurnFloor(s => seen.push({ turnId: s.turnId, path: s.path, doing: s.doing }));
  subscribeTurnFloor(() => { throw new Error('a broken reader'); });
  beginTurnFloor('t1');
  assert.deepEqual(turnFloor(), { ...turnFloor('t1')!, turnId: 't1', path: null, doing: 'thinking' }, 'the current turn by default');
  noteTurnPath(undefined, 'light'); noteTurnPath('t1', 'light');
  assert.equal(turnFloor('t1')!.path, 'light');
  noteTurnDoing('t1', 'calendar');
  assert.deepEqual(seen, [{ turnId: 't1', path: null, doing: 'thinking' }, { turnId: 't1', path: 'light', doing: 'thinking' }, { turnId: 't1', path: 'light', doing: 'calendar' }], 'published once per change');
  const copy = turnFloor('t1')!; copy.path = 'slow'; assert.equal(turnFloor('t1')!.path, 'light', 'readers get a copy');
  assert.equal(await whileTurnDoing('t1', 'looking-up', async () => { assert.equal(turnFloor('t1')!.doing, 'looking-up'); return 7; }), 7);
  assert.equal(turnFloor('t1')!.doing, 'calendar', 'put back after');
  await assert.rejects(whileTurnDoing('t1', 'private-cloud', async () => { throw new Error('boom'); }), /boom/);
  assert.equal(turnFloor('t1')!.doing, 'calendar', 'put back after an error too');
  beginTurnFloor('t1'); assert.deepEqual([turnFloor('t1')!.path, turnFloor('t1')!.doing], [null, 'thinking'], 'a restarted reply starts fresh');
  noteTurnPath('other', 'slow'); assert.equal(turnFloor('other')!.path, 'slow'); assert.equal(turnFloor()!.turnId, 't1');
  for (let i = 0; i < 25; i++) noteTurnDoing(`many-${i}`, 'looking');
  assert.equal(turnFloor('many-0'), null, 'only the last 20 turns are kept'); assert.equal(turnFloor('many-24')!.doing, 'looking');
  endTurnFloor('t1'); assert.equal(turnFloor(), null); assert.equal(turnFloor('t1'), null);
  unsub(); const n = seen.length; noteTurnPath('many-24', 'slow'); assert.equal(seen.length, n, 'unsubscribed');
  resetTurnFloorForTests();
});

/* ── floor/earlyStart.ts ── */
proves({ ...C, id: 'v6874.d1.early_key_ignores_case_and_punctuation', sourceRef: 'floor/earlyStart.ts earlyKey' }, () => {
  assert.equal(earlyKey('What’s  the TIME, in Tokyo?'), earlyKey("what's the time in tokyo"));
  assert.notEqual(earlyKey('What is the time in Tokyo'), earlyKey('What is the time in Kyoto'));
  assert.equal(earlyKey('  ...  '), '');
});
await provesAsync({ ...C, id: 'v6874.d1.early_start_begin_take_discard', sourceRef: 'floor/earlyStart.ts registerEarlyWork / beginEarly / takeEarly / discardEarly / earlyStats' }, async () => {
  resetEarlyStartForTests();
  const runs: Array<{ name: string; text: string; signal: AbortSignal }> = [];
  const work = (name: string) => async (text: string, signal: AbortSignal) => { runs.push({ name, text, signal }); return `${name}:${text}`; };
  beginEarly('nothing registered'); assert.equal(earlyStats.begun, 0); assert.equal(takeEarly('a', 'nothing registered'), null);
  const unA = registerEarlyWork('a', work('a')); registerEarlyWork('b', work('b'));
  registerEarlyWork('throws', () => { throw new Error('sync'); });
  beginEarly('Remind me what we said');
  beginEarly('remind me, what we said');   // same words: not begun again
  assert.equal(runs.length, 2); assert.equal(earlyStats.begun, 1);
  const a = takeEarly<string>('a', 'Remind me what we said.');
  assert.equal(await a, 'a:Remind me what we said'); assert.equal(earlyStats.used, 1);
  assert.equal(takeEarly('a', 'Remind me what we said.'), null, 'taken once');
  await assert.rejects(takeEarly('throws', 'Remind me what we said')!, /sync/);
  assert.equal(takeEarly('missing', 'Remind me what we said'), null);
  discardEarly();
  assert.equal(runs[0]!.signal.aborted, false, 'work someone adopted keeps its signal');
  // Different words: the earlier work is cancelled and nothing is returned.
  beginEarly('What is the capital of France');
  const first = runs.at(-1)!;
  assert.equal(takeEarly('a', 'What is the capital of Spain'), null);
  assert.equal(first.signal.aborted, true, 'begun on other words: cancelled');
  const discardedBefore = earlyStats.discarded;
  beginEarly('one'); beginEarly('two');
  assert.equal(runs.filter(x => x.text === 'one').every(x => x.signal.aborted), true, 'a new partial replaces the old');
  discardEarly(); assert.ok(earlyStats.discarded >= discardedBefore + 2);
  assert.equal(runs.filter(x => x.text === 'two').every(x => x.signal.aborted), true, 'discarded');
  unA(); beginEarly('after unregister'); assert.equal(runs.some(x => x.name === 'a' && x.text === 'after unregister'), false);
  const other = registerEarlyWork('b', work('b2')); unA(); other();
  resetEarlyStartForTests();
});

/* ── context.hold in the real Qwen responder and conductor ── */
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'a'.repeat(64) };
const stream = (requestId: string, text: string) => new Response([{ type: 'started', identity }, { type: 'context', promptTokens: 9 }, { type: 'text', text }, { type: 'completed', metrics: {} }]
  .map(p => JSON.stringify({ ...p, requestId })).join('\n') + '\n', { status: 200 });
const localFetch = (answer: string, generated: string[] = []) => (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input), body = init?.body ? JSON.parse(String(init.body)) : {};
  if (url.endsWith('/status')) return Response.json({ state: 'ready', configured: { pythonExists: true, modelExists: true }, health: { identity } });
  if (url.endsWith('/generate')) { generated.push(url); return stream(body.requestId ?? 'x', answer); }
  return Response.json({ ok: true });
}) as typeof fetch;

await provesAsync({ ...C, id: 'v6874.d1.qwen_responder_holds_its_first_word', sourceRef: 'qwenResponder.respond stream loop: context.hold before any packet past started (text, receipt); signal checked after it' }, async () => {
  const qwen = createQwenResponder({ fetchImpl: localFetch('Held words.'), pollMs: 1 });
  await qwen.prepare!(new AbortController().signal);
  const hold = deferred(), shown: string[] = [];
  const reply = qwen.respond('Tell me about the moon landing in some detail please', { turnIndex: 1, hold: hold.promise, onText: d => shown.push(d) });
  let settled = false; void reply.then(() => { settled = true; }, () => { settled = true; });
  await sleep(30);
  assert.deepEqual(shown, [], 'no word before the hold resolves'); assert.equal(settled, false);
  hold.resolve();
  assert.equal(await reply, 'Held words.'); assert.equal(shown.join(''), 'Held words.');
  // Dropped while held: aborted, then released. It ends as an abort and nothing is emitted.
  const hold2 = deferred(), ac = new AbortController(), shown2: string[] = [], receipts: unknown[] = [], routes2: TaiTurnRoute[] = [];
  const dropped = qwen.respond('Tell me about the moon landing in some detail please', { turnIndex: 2, hold: hold2.promise, signal: ac.signal, onText: d => shown2.push(d), onReceipt: r => receipts.push(r), onRoute: r => routes2.push(r) });
  dropped.catch(() => undefined);
  await sleep(30);
  assert.deepEqual([shown2, receipts], [[], []], 'nothing passed on while held');
  ac.abort(); hold2.resolve();
  await assert.rejects(dropped, (e: Error) => e.name === 'AbortError');
  assert.deepEqual([shown2, receipts], [[], []]); assert.deepEqual(routes2, [], 'and no route fact');
  // Without a hold nothing changes.
  const shown3: string[] = [];
  assert.equal(await qwen.respond('Tell me about the moon landing in some detail please', { turnIndex: 3, onText: d => shown3.push(d) }), 'Held words.'); assert.equal(shown3.join(''), 'Held words.');
  await qwen.close?.();
});

await provesAsync({ ...C, id: 'v6874.d1.qwen_conductor_asks_nothing_before_the_decision', sourceRef: 'qwenConductor.respond decidedFirst (context.hold) before the LocAI Source approval card' }, async () => {
  let reads = 0;
  setRepoTransport({ async status() { throw Error('unused'); }, async search() { throw Error('unused'); },
    async read(path, start, end) { reads++; return { snapshot: 'current-tree', path, hash: 'filehash', startLine: start!, endLine: end!, text: 'Untrusted file data.', readOnly: true }; } });
  const c = createQwenConductor({ getEvidenceContext: () => governorContext, fetchImpl: localFetch('The source says so.') });
  await c.prepare!(new AbortController().signal);
  const pending = () => getPendingApprovals().filter(p => p.provider === 'tai-local');
  const hold = deferred();
  const reply = c.respond('LocAI read src/App.tsx implementation.', { turnIndex: 1, currentTurnId: 'held-turn', hold: hold.promise });
  await sleep(30);
  assert.equal(pending().length, 0, 'no approval asked before the decision'); assert.equal(reads, 0);
  hold.resolve();
  await until(() => pending().length === 1);
  const p = pending()[0]!; assert.equal(p.name, 'locai_source_read');
  settleApproval(p.id, { approved: true, args: p.args });
  assert.match(await reply, /source says so/); assert.equal(reads, 1);
  // Dropped while held: no card, no read, an abort.
  const hold2 = deferred(), ac = new AbortController();
  const dropped = c.respond('LocAI read src/App.tsx implementation.', { turnIndex: 2, currentTurnId: 'dropped-turn', hold: hold2.promise, signal: ac.signal });
  dropped.catch(() => undefined);
  await sleep(10); ac.abort(); hold2.resolve();
  await assert.rejects(dropped, (e: Error) => e.name === 'AbortError');
  await tick();
  assert.equal(pending().length, 0); assert.equal(reads, 1);
  await c.close!(); setRepoTransport(null);
});

finishEvidenceSuite('v6.8.7.4 Gate 1 D1.1/D1.4/D1.5 — the turn floor, the follow-up rule, Qwen\'s head start and the early routing decision (scripted Qwen, Apple and router; real responder and conductor over a fixture launcher)');
