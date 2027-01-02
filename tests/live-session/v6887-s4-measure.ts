// v6.8.8.7 session 4, Gate M: measure truly, and let him try it. Real telemetry/replay.ts (replaySeat, replayRunLine, replayPlan,
// replayRow), router/intents.ts (the two per-brain records, deepSeatNow, turnArrangement, deepToolsOn, the run arrangement, the
// trial), the real hybrid brain with a fake typed router, fake Apple and fake deep seat (as v6887-s2-deep-first.ts) and the real
// deep seat with a fake private cloud and a fake paid responder. Made-up sentences and keys, no clock read of today's date, no
// network, no provider call. $0.
// Proves: M3 the replay's seat is the private cloud, or the paid model while its card is chosen, whose price comes from its own
// record (Gemini 4 Hydrogen) with no account call; the cost line says the brain and the cost; a paid seat's plan is allowed
// without asking the account and a private-cloud seat asks it for the arrangement's calls; the run's row says paidSeat only
// then; a held arrangement sends an ordinary turn to the deep seat even when deepFirstReady says no, and never asks it;
// M4 both records keep today's values per deep brain, deepSeatNow follows the paid choice, and turnArrangement / deepToolsOn
// read the run arrangement first, then the trial, then the brain's record; the deep seat reads the setting of its own brain;
// M5 the trial turns a turn deep-first with tools on, still asks deepFirstReady, changes no record and writes nothing.
// M2 host.ts deepFirstReadyOf, the pure rule deepFirstReady calls: blocked, paid choice, deep setting, the account (the 12-08 case).
// M5 an "As she is" run holds today's live settings, so the trial never colours it.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runConversationReplay, replayCalls, replayRunLine, replayPlan, replayRow, replaySeat, REPLAY_PAID_INPUT_CHARS, REPLAY_PAID_OUTPUT_TOKENS, REPLAY_TURNS, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import {
  LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, DEEP_SEAT_BRAINS, deepSeatNow, turnArrangement, deepToolsOn, setArrangementForRun, arrangementHeld,
} from '../../src/utils/tai/router/intents';
import { LIVE_COMMAND_KINDS, commandKindsNow, setCommandKind, subscribeCommandKinds, commandKindsRevision, resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { resetPaidBrainForTests, selectPaidCard, paidChoice, paidModelOf, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { priceFor } from '../../src/utils/pricing';
import type { PccPlan } from '../../src/utils/tai/brains/pccAccount';
import { deepFirstReadyOf } from '../../src/utils/tai/host';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const clean = () => { setArrangementForRun(null); resetCommandKindsForTests(); resetPaidBrainForTests(); localStorage.clear(); setPaidKeysForTests(() => 'made-up-key'); };
const storageDump = () => JSON.stringify(Object.fromEntries(Array.from({ length: localStorage.length }, (_, i) => [localStorage.key(i)!, localStorage.getItem(localStorage.key(i)!)])));

/* ── M3: who sits in the deep seat for the replay, and what it costs ── */
proves({ ...C, id: 'v6887.s4.m3.the_replays_seat_is_the_private_cloud_or_the_chosen_paid_model_priced_from_its_record', sourceRef: 'telemetry/replay.ts replaySeat' }, () => {
  clean();
  try {
    const pcc = replaySeat();
    assert.deepEqual(pcc, { brain: 'pcc', name: "Apple's private cloud", model: null, usdEach: null }, 'nothing chosen: the private cloud, no dollars');
    selectPaidCard(true);
    const h = paidModelOf('gemini-4-hydrogen')!, seat = replaySeat();
    assert.equal(paidChoice()!.model, 'gemini-4-hydrogen');
    assert.equal(seat.brain, 'paid'); assert.equal(seat.name, h.label); assert.equal(seat.model, 'gemini-4-hydrogen');
    const rate = priceFor(h.provider, h.id).rate; assert.ok(rate, 'Gemini 4 Hydrogen has a price in its record');
    const byHand = (Math.ceil(REPLAY_PAID_INPUT_CHARS / 4) / 1e6) * rate![0] + (REPLAY_PAID_OUTPUT_TOKENS / 1e6) * rate![1];
    assert.ok(seat.usdEach! > 0, 'dollars, never zero'); assert.ok(Math.abs(seat.usdEach! - byHand) < 1e-12, `one answer's dollars are its input and output at the record's rates (${byHand})`);
    selectPaidCard(false);
    assert.equal(replaySeat().brain, 'pcc', 'another card clears it: the private cloud again');
  } finally { clean(); }
});

proves({ ...C, id: 'v6887.s4.m3.the_cost_line_says_the_brain_and_the_cost', sourceRef: 'telemetry/replay.ts replayRunLine' }, () => {
  // rewritten in v6.8.8.8 s1 B4: replayCostLine was removed; the one line is replayRunLine ("This run: brain · arrangement · cost")
  clean();
  try {
    const pccSeat = replaySeat();
    assert.equal(replayRunLine('as-is', pccSeat), `This run: Apple's private cloud · As she is · silent · about ${replayCalls('as-is', pccSeat)} private-cloud calls`);
    assert.equal(replayRunLine('deep-first', pccSeat), `This run: Apple's private cloud · Deep brain first, with tools · silent · about ${REPLAY_TURNS.length} private-cloud calls`);
    selectPaidCard(true); const seat = replaySeat(), h = paidModelOf('gemini-4-hydrogen')!;
    const line = replayRunLine('deep-first', seat), dollars = (seat.usdEach! * replayCalls('deep-first', seat)).toFixed(2);
    assert.equal(line, `This run: ${h.label} · Deep brain first, with tools · silent · about $${dollars}`);
    assert.match(line, /about \$\d+\.\d\d$/, 'dollars, from the record'); assert.doesNotMatch(line, /private-cloud calls/, 'a paid run claims no private-cloud calls');
    assert.match(replayRunLine('as-is', { ...seat, usdEach: null }), /its price is not in its record$/, 'a model with no price says so and invents none');
  } finally { clean(); }
});

await provesAsync({ ...C, id: 'v6887.s4.m3.a_paid_seat_is_allowed_without_asking_the_account_and_a_private_cloud_seat_asks_it', sourceRef: 'telemetry/replay.ts replayPlan (seat)' }, async () => {
  clean();
  try {
    const asked: Array<{ purpose: string; planned: number }> = [];
    const plan = (async (o: { purpose: 'checkup' | 'probe'; planned: number }) => { asked.push(o); return { allowed: false, why: 'reserve', line: 'The account says no.' } as PccPlan; }) as never;
    const p = await replayPlan('deep-first', plan);
    assert.deepEqual(asked, [{ purpose: 'checkup', planned: replayCalls('deep-first') }], 'the private cloud seat asks the account for the arrangement\'s calls'); assert.equal(p.allowed, false);
    selectPaidCard(true); asked.length = 0;
    for (const a of ['as-is', 'deep-first'] as const) {
      const q = await replayPlan(a, (async () => { throw new Error('the account must not be asked for a paid seat'); }) as never);
      assert.equal(q.allowed, true, `${a}: a paid seat may start`); assert.equal(q.overridable, undefined, 'and has nothing to override'); assert.match(q.line, /your own key, not the private cloud's allowance/);
    }
    assert.deepEqual(asked, []);
    assert.equal((await replayPlan('as-is', plan, { brain: 'pcc', name: 'x', model: null, usdEach: null })).allowed, false, 'a seat passed in wins over the live choice');
  } finally { clean(); }
});

proves({ ...C, id: 'v6887.s4.m3.the_runs_row_says_paid_seat_only_when_a_paid_model_is_chosen', sourceRef: 'telemetry/replay.ts replayRow' }, () => {
  clean();
  try {
    const p = { state: 'finished', done: 3, total: 3 } as never;
    assert.equal('paidSeat' in replayRow(1, p, 2, 'deep-first').metrics, false); assert.equal((replayRow(1, p, 2, 'deep-first').metrics as Record<string, number>).deepFirst, 1);
    selectPaidCard(true);
    assert.equal((replayRow(1, p, 2, 'as-is').metrics as Record<string, number>).paidSeat, 1); const paidAsIs = replayRow(1, p, 2, 'as-is').metrics as Record<string, number>;
    assert.equal(paidAsIs.deepFirst, 1, 'v6.8.8.8 s3 A0: "As she is" holds the seat\'s live settings, deep brain first for the paid model'); assert.equal('shortList' in paidAsIs, false, 'the paid model holds the full list'); assert.equal('onDeviceFirst' in paidAsIs, false);
    assert.equal('paidSeat' in (replayRow(1, p, 2, 'on-device-first').metrics as Record<string, number>), true, 'the seat mark is independent of the arrangement mark');
    selectPaidCard(false);
    assert.equal('paidSeat' in replayRow(1, p, 2).metrics, false);
  } finally { clean(); }
});

/* ── the hybrid brain, as v6887-s2-deep-first.ts builds it ── */
async function build(ready: () => Promise<boolean>) {
  const seen = { decide: 0, facts: 0, apple: 0, qwen: 0 }, qwenCtx: TaiResponderContext[] = [];
  const decide: Decide = (async () => { seen.decide++; return { values: {}, ms: 1 }; }) as unknown as Decide, facts: Facts = (async () => { seen.facts++; return { values: { request: 'none' }, ms: 1 }; }) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.qwen++; qwenCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: ready } as never);
  await hybrid.prepare!(new AbortController().signal);
  let n = 0;
  const turn = async (text: string) => {
    n++; const routes: Array<Record<string, unknown>> = [];
    const out = await (hybrid as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'measure', origin: 'typed', onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext);
    return { out, routes };
  };
  return { seen, qwenCtx, turn };
}
const ASK = 'Why is my mix muddy in the low mids?';

await provesAsync({ ...C, id: 'v6887.s4.m3.a_held_arrangement_sends_a_turn_deep_first_even_when_deep_first_ready_says_no_and_never_asks_it', sourceRef: 'hybridBrain.ts respond (arrangementHeld), intents.ts arrangementHeld' }, async () => {
  clean();
  try {
    assert.equal(arrangementHeld(), false);
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    assert.equal(arrangementHeld(), true, 'a run holds it');
    let asked = 0; const h = await build(async () => { asked++; return false; });
    const t = await h.turn(ASK);
    assert.equal(t.out, 'Deep answers.'); assert.equal((h.qwenCtx[0] as { deepFirst?: boolean }).deepFirst, true, 'the deep seat is told');
    assert.deepEqual([h.seen.decide, h.seen.facts, h.seen.apple, h.seen.qwen], [0, 0, 0, 1], 'the router is never called, nor Apple');
    assert.equal(asked, 0, 'deepFirstReady is not asked while the run holds the arrangement');
    assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && r.answeredBy === 'qwen' && r.tier === 'rules'));
    const unreadable = await build(async () => { throw new Error('account unreadable'); });
    assert.equal((await unreadable.turn(ASK)).out, 'Deep answers.', 'a readiness that throws does not matter to a held run');
    setArrangementForRun(null); assert.equal(arrangementHeld(), false, 'released after the run');
  } finally { clean(); }
});


/* ── M2: when the deep brain can answer ── */
const route = (o: Record<string, unknown> = {}) => ({ used: 97, reserve: 77, limit: { value: 140 }, limited: null, ...o });
const account = (o: { pcc?: Record<string, unknown>; down?: unknown } = {}) => ({ routes: { pcc: route(o.pcc) }, down: o.down ?? null });
const base = { blocked: false, paidChosen: false, paidReady: false, deepSetting: 'pcc' as const, account: account() };
proves({ ...C, id: 'v6887.s4.m2.deep_first_ready_truth_table', sourceRef: 'host.ts deepFirstReadyOf' }, () => {
  assert.equal(deepFirstReadyOf({ ...base, blocked: true }), false, 'blocked (zero egress): false');
  assert.equal(deepFirstReadyOf({ ...base, blocked: true, paidChosen: true, paidReady: true }), false, 'blocked beats a ready paid model');
  assert.equal(deepFirstReadyOf({ ...base, paidChosen: true, paidReady: true, account: null }), true, 'paid chosen and ready: true, whatever the account');
  assert.equal(deepFirstReadyOf({ ...base, paidChosen: true, paidReady: false, account: account() }), false, 'paid chosen, no key: false even with a healthy account');
  assert.equal(deepFirstReadyOf({ ...base, paidChosen: true, paidReady: true, deepSetting: 'qwen', account: account({ pcc: { limited: { until: 1 } } }) }), true, 'paid: neither the setting nor the account matter');
  assert.equal(deepFirstReadyOf({ ...base, deepSetting: 'qwen' }), false, 'deep setting Qwen: false');
  assert.equal(deepFirstReadyOf({ ...base, account: null }), false, 'private cloud with no account read: false');
  assert.equal(deepFirstReadyOf({ ...base, account: account({ pcc: { limited: { until: 1 } } }) }), false, 'limited: false');
  assert.equal(deepFirstReadyOf({ ...base, account: account({ down: { why: 'not-in-this-context' } }) }), false, 'down: false');
  assert.equal(deepFirstReadyOf({ ...base, account: account({ pcc: { used: 97, reserve: 77, limit: { value: 140 } } }) }), true, '97 of about 140, inside conversation\'s reserve, not limited, not down: true (the 12-08 case)');
  assert.equal(deepFirstReadyOf({ ...base, account: account({ pcc: { used: 139 } }) }), true, 'the reserve is not read at all');
});

/* ── M4: the two records, the seat, and what a turn reads ── */
proves({ ...C, id: 'v6887.s4.m4.the_two_records_keep_todays_values_per_deep_brain_and_cannot_be_changed', sourceRef: 'router/intents.ts LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, DEEP_SEAT_BRAINS' }, () => {
  assert.deepEqual([...DEEP_SEAT_BRAINS], ['pcc', 'paid', 'local']);   // v6.8.8.9 s1 (rule 19): the local seat joins
  assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true, local: false }); assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first', local: 'split' });   // v6.8.8.9 s1 (rule 19): plus the local seat   // v6.8.8.7 s5 L1: the paid model's are live; v6.8.8.8 s3 A0: the private cloud's too
  assert.ok(Object.isFrozen(LIVE_DEEP_TOOLS) && Object.isFrozen(LIVE_TURN_ARRANGEMENT), 'a setting is changed in the code, by a replay number, never at run time');
  for (const b of DEEP_SEAT_BRAINS) { clean(); assert.equal(deepToolsOn(b), LIVE_DEEP_TOOLS[b]); assert.equal(turnArrangement(b), LIVE_TURN_ARRANGEMENT[b], `${b}: with nothing set a turn reads its brain's record`); }
});

proves({ ...C, id: 'v6887.s4.m4.the_deep_seat_in_use_follows_the_paid_choice_and_a_turn_reads_run_then_the_record', sourceRef: 'router/intents.ts deepSeatNow, turnArrangement, deepToolsOn' }, () => {
  clean();
  try {
    assert.equal(deepSeatNow(), 'pcc'); selectPaidCard(true); assert.equal(deepSeatNow(), 'paid', 'the paid model while its card is chosen'); selectPaidCard(false); assert.equal(deepSeatNow(), 'pcc');
    // a run's arrangement beats the record, for either brain, with or without a choice
    setArrangementForRun({ arrangement: 'split', deepTools: false });
    for (const b of DEEP_SEAT_BRAINS) { assert.equal(turnArrangement(b), 'split', `${b}: the run first`); assert.equal(deepToolsOn(b), false); }
    assert.equal(turnArrangement(), 'split'); assert.equal(deepToolsOn(), false, 'no brain named: the seat in use, the run first');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); selectPaidCard(true);
    assert.equal(turnArrangement(), 'deep-first'); assert.equal(deepToolsOn(), true);
    setArrangementForRun(null);
    assert.equal(turnArrangement(), 'deep-first'); assert.equal(deepToolsOn(), true, 'back to the records with the run gone: the paid card is still chosen, so its live values (s5 L1)');
    selectPaidCard(false); assert.equal(turnArrangement(), 'deep-first'); assert.equal(deepToolsOn(), true, 'and the private cloud\'s with no paid choice (v6.8.8.8 s3 A0: live on deep brain first too)');
  } finally { clean(); }
});

await provesAsync({ ...C, id: 'v6887.s4.m4.the_deep_seat_reads_the_tools_setting_of_its_own_brain', sourceRef: 'brains/deepSeat.ts respond, askPaid (deepToolsOn(pcc), deepToolsOn(paid))' }, async () => {
  clean();
  try {
    const sawPcc: boolean[] = [], sawPaid: boolean[] = [];
    const other = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name }, async availability() { return { available: true }; }, async prepare() {}, async close() {}, async respond() { throw new Error(`${name} must not be asked`); } });
    const answering = (into: boolean[]): TaiResponder => ({ ...other('answers'), async respond(_t: string, c: TaiResponderContext) { into.push(!!c.turnTools); c.onText?.('Words.'); return 'Words.'; } });
    const seat = createDeepSeat({ pcc: answering(sawPcc), qwen: other('qwen'), cloudPro: other('pro'), apple: other('apple'), paid: answering(sawPaid),
      paidState: () => ({ chosen: !!paidChoice(), name: 'Gemini 4 Hydrogen', ready: true, withheld: null }), setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true,
      runTool: (async () => 'Tool reply.') as never } as never);
    await seat.prepare!(new AbortController().signal);
    const ask = () => seat.respond(ASK, { turnIndex: 1, sessionId: 'm4', onRoute: () => {}, onText: () => {}, signal: new AbortController().signal } as unknown as TaiResponderContext);
    await ask(); assert.deepEqual([sawPcc, sawPaid], [[true], []], 'the private cloud answers, its record says tools on (v6.8.8.8 s3 A0)');
    setArrangementForRun({ arrangement: 'split', deepTools: false }); await ask(); setArrangementForRun(null);
    assert.deepEqual([sawPcc, sawPaid], [[true, false], []], 'a run that holds the tools off (the replay\'s "On-device decision first") hands none');
    await ask(); assert.deepEqual([sawPcc, sawPaid], [[true, false, true], []], 'with the run gone: the private cloud\'s own record says tools on');
    selectPaidCard(true); await ask(); assert.deepEqual([sawPcc.length, sawPaid], [3, [true]], 'and the paid model, once it is in the seat');
    await ask(); assert.deepEqual(sawPaid, [true, true], 'the paid model\'s own record, tools on (s5 L1)');
  } finally { clean(); }
});

/* ── M5: his command-read pills (v6.8.8.8 s8 R5: the one switch became one pill per kind; each is kept on this Mac and changes no record) ── */
proves({ ...C, id: 'v6887.s4.m5.the_command_read_pills_notify_are_kept_on_this_mac_and_change_no_arrangement_record', sourceRef: 'router/commandRead.ts setCommandKind, commandKindsNow, subscribeCommandKinds, commandKindsRevision' }, () => {
  clean();
  try {
    const seen: number[] = []; const off = subscribeCommandKinds(() => seen.push(commandKindsRevision()));
    assert.deepEqual([...commandKindsNow()].sort(), [...LIVE_COMMAND_KINDS].sort(), 'the live kinds to begin with');
    // v6.9.1 s1 (rule 19): no kind is live by default now (Gate C), and his pills are kept under the v2 key; he lights one, then puts it out.
    assert.deepEqual([...LIVE_COMMAND_KINDS], []); setCommandKind('timer', true); assert.equal(commandKindsNow().includes('timer'), true);
    setCommandKind('timer', false);
    assert.equal(commandKindsNow().includes('timer'), false); assert.ok(!JSON.parse(localStorage.getItem('locai.tai.commandReadKinds.v2')!).includes('timer'), 'kept on this Mac');
    assert.equal(turnArrangement('pcc'), 'deep-first'); assert.equal(turnArrangement('paid'), 'deep-first'); assert.equal(deepToolsOn('pcc'), true); assert.equal(deepToolsOn('paid'), true, 'no arrangement record moves with it');
    assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true, local: false }, 'no record changed'); assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first', local: 'split' });   // v6.8.8.9 s1 (rule 19): plus the local seat
     assert.equal(arrangementHeld(), false, 'it is not a held arrangement');
    setCommandKind('timer', true); assert.equal(commandKindsNow().includes('timer'), true); assert.ok(JSON.parse(localStorage.getItem('locai.tai.commandReadKinds.v2')!).includes('timer'));
    assert.equal(seen.length, 3, 'each change notifies once'); assert.ok(seen[1]! > seen[0]! && seen[2]! > seen[1]!, 'with a new revision');
    off(); setCommandKind('timer', false); assert.equal(seen.length, 3, 'a reader that left is not told');
  } finally { clean(); }
});

await provesAsync({ ...C, id: 'v6887.s4.m5.an_ordinary_turn_goes_deep_first_and_still_asks_whether_the_deep_brain_is_ready', sourceRef: 'hybridBrain.ts respond (turnArrangement, deepFirstReady), intents.ts turnArrangement' }, async () => {
  /* v6.8.8.8 s3 (A0): the private cloud is live on deep brain first, so an ordinary turn goes there with no trial, readiness is
     still asked, a deep brain that is not ready is never forced; the held split (the replay's
     "On-device decision first") never asks readiness. */
  clean();
  try {
    let asked = 0; const live = await build(async () => { asked++; return true; });
    const t = await live.turn(ASK);
    assert.equal(asked, 1, 'the live arrangement asks whether the deep brain is ready'); assert.equal(t.out, 'Deep answers.'); assert.equal((live.qwenCtx[0] as { deepFirst?: boolean }).deepFirst, true);
    assert.deepEqual([live.seen.decide, live.seen.facts, live.seen.apple, live.seen.qwen], [0, 0, 0, 1]); assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && r.tier === 'rules'));
    const notReady = await build(async () => false); await notReady.turn(ASK);
    assert.ok(notReady.seen.decide + notReady.seen.facts >= 1, 'not ready: the router is asked as before (deep brain first never forces a deep brain that cannot answer)');
    assert.ok(notReady.qwenCtx.every(c => (c as { deepFirst?: boolean }).deepFirst === undefined));
    setArrangementForRun({ arrangement: 'split', deepTools: false });
    let askedSplit = 0; const split = await build(async () => { askedSplit++; return true; }); await split.turn(ASK);
    assert.equal(askedSplit, 0, 'a held split never asks readiness'); assert.ok(split.seen.decide + split.seen.facts >= 1, 'the router is called as before');
  } finally { clean(); }
});

await provesAsync({ ...C, id: 'v6887.s4.m5.an_as_is_run_sees_the_live_values_of_its_seat_and_his_command_read_pills_survive_it', sourceRef: 'telemetry/replay.ts runConversationReplay (as-is holds the live settings)' }, async () => {
  clean();
  try {
    const seen: Array<[string, boolean, boolean]> = [];
    const deps = (): ReplayDeps => ({ now: () => 1_000_000, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
      run: (async () => { seen.push([turnArrangement(), deepToolsOn(), arrangementHeld()]); return { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never });
    resetCommandKindsForTests(['timer', 'play']);
    await runConversationReplay({ arrangement: 'as-is', deps: deps() });
    await runConversationReplay({ deps: deps() });
    selectPaidCard(true); await runConversationReplay({ arrangement: 'as-is', deps: deps() }); selectPaidCard(false);
    assert.deepEqual(seen, [['deep-first', true, true], ['deep-first', true, true], ['deep-first', true, true]], 'as she is: the live values of the seat in use (s5 L1 and v6.8.8.8 s3 A0: both deep brains deep-first with tools), whatever his command-read pills say');
    await runConversationReplay({ arrangement: 'deep-first', deps: deps() }); assert.deepEqual(seen[3], ['deep-first', true, true]);
    await runConversationReplay({ arrangement: 'on-device-first', deps: deps() }); assert.deepEqual(seen[4], ['split', false, true], 'the older arrangement, held for the run');
    assert.deepEqual([...commandKindsNow()], ['timer', 'play'], 'his command-read pills are still as he left them after the runs'); assert.equal(arrangementHeld(), false, 'and nothing is held after them'); assert.equal(turnArrangement(), 'deep-first', 'his own conversations are on the live record again');
  } finally { clean(); }
});

finishEvidenceSuite('v6.8.8.7 s4 Gate M: measure truly (the replay seat and its cost, held arrangement, the two records, the command-read switch)');
