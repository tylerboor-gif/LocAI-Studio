// v6.8.8.10 session 5, Gate Z0 (module tests): Z0.1, "Hub jobs, within your limits" no longer shuts deep brain first; Z0.2, the paid card
// may be chosen while his Paid brain switch is off (or Zero-egress is on) and it then does not answer.
// Real here: createHybridBrain, the typed router (createTypedRouter), the live arrangement (router/intents.ts turnArrangement over the real
// deep brain setting, paid card and local tools switch), paidBrain.ts paidReadiness, deepSeat.ts createDeepSeat. Stand-ins: the Hub (a HubSense
// in play, its run counted), the on-device decision and facts, Apple, the deep and paid responders, made-up keys and sentences. No network, no
// model, no date. $0.
// Proves: (Z0.1) hubOwnsDeepTurn's cases; with the Hub in play a plain, a document and a desktop turn under deep brain first go to the deep seat
// for the private cloud, the local seat and the paid brain, with no decision asked and nothing run in the Hub; words asking for a Hub job still
// reach the Hub; a plain partial begins no early decision while the Hub's words do. (Z0.2) readiness is 'switch-off' with its note (before the
// key is looked at), ready with the switch on and a key; the deep seat says one line once and the next brain answers.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { deepFirstReadyOf, paidAnswersOf } from '../../src/utils/tai/host';
import { createHybridBrain, hubOwnsDeepTurn } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { turnArrangement, deepSeatNow, setArrangementForRun } from '../../src/utils/tai/router/intents';
import { beginEarly, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { createDeepSeat, paidCannotLine, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { paidBrainAllowed, setPaidBrainAllowed, paidCardStandingNote, PAID_CARD_OFF_NOTE, PAID_CARD_ZERO_EGRESS_NOTE } from '../../src/utils/tai/brains/paidBrainPrefs';
import { paidChoice, paidName, paidReadiness, selectPaidCard, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { CLOUD_PREF_DEFAULTS, saveCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import type { HubFact } from '../../src/utils/tai/controls/seam';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const keys = (on = true) => setPaidKeysForTests(() => (on ? 'made-up-key' : ''));
const fresh = () => { localStorage.clear(); resetPaidBrainForTests(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS }); setArrangementForRun(null); resetEarlyStartForTests(); };
const tick = () => new Promise<void>(r => setTimeout(r, 20));

/* ── Z0.1: the pure rule ── */
proves({ ...C, id: 'v68810.z0.1.hub_owns_a_deep_turn_only_when_the_words_ask_for_it', sourceRef: 'brains/hybridBrain.ts hubOwnsDeepTurn' }, () => {
  const none = { jobs: false }, jobs = { jobs: true };
  for (const t of ['Start a Hub job to tidy my sample folders.', 'What is the hub doing?', 'Ask the Hub crew to draft it.', 'Any Hub jobs waiting?']) {
    assert.equal(hubOwnsDeepTurn(t, none), true, t); assert.equal(hubOwnsDeepTurn(t, jobs), true, t);
  }
  for (const t of ['How is the job going?', 'Did the crew finish?', 'Approve the plan.', 'Stop those jobs.']) {
    assert.equal(hubOwnsDeepTurn(t, jobs), true, `${t}: with a job listed`); assert.equal(hubOwnsDeepTurn(t, none), false, `${t}: with none listed`);
  }
  for (const t of ['Why is my mix muddy?', 'Make the second paragraph shorter.', 'Which app am I working in?', 'He did a good jobby thing with the hubcap.']) {
    assert.equal(hubOwnsDeepTurn(t, jobs), false, t); assert.equal(hubOwnsDeepTurn(t, none), false, t);
  }
  assert.equal(hubOwnsDeepTurn('Start a Hub job.', null), false, 'no Hub in play: never');
  // LocAI's Hub, not any hub
  for (const t of ['Is a good USB hub worth it?', 'What is a hub?', 'Where did I put the USB hub?']) { assert.equal(hubOwnsDeepTurn(t, none), false, t); assert.equal(hubOwnsDeepTurn(t, jobs), false, t); }
  for (const t of ['start a hub job for the folders', 'ask the hub to sort them', 'Hub: status', 'how is my hub job', 'open your hub', 'what is in LocAI\'s hub']) assert.equal(hubOwnsDeepTurn(t, none), true, t);
});

/* ── Z0.1: the turn in the hybrid brain ── */
async function build(o: { jobs?: boolean; local?: boolean; policy?: boolean } = {}) {
  const seen = { decide: 0, facts: 0, apple: 0, deep: 0, hubRun: 0 }, deepCtx: TaiResponderContext[] = [];
  const decide: Decide = (async () => { seen.decide++; return { values: { intent: 'quick-fact', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false, work_size: 'job', hub_request: 'none' }, ms: 1 }; }) as unknown as Decide;
  const facts: Facts = (async () => { seen.facts++; return { values: { request: 'none' }, ms: 1 }; }) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { seen.deep++; deepCtx.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const fact: HubFact = { fact: 'Ty also has the Hub.', jobs: !!o.jobs, listed: o.jobs ? ['job-1'] : [], inPlay: true };
  const hub = { fact: () => fact, mine: () => true, run: async () => { seen.hubRun++; return 'The Hub has it.'; } };
  const hybrid = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: hub as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    localBrain: (() => (o.policy === false ? null : { preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    commandFirst: (async () => null) as never, deepFirstReady: async () => true } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  await hybrid.prepare(new AbortController().signal);
  let n = 0;
  const turn = async (text: string, extra: Record<string, unknown> = {}) => {
    n++; const routes: Array<Record<string, unknown>> = [];
    const out = await hybrid.respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'z0-hub', origin: 'typed', onRoute: (r: Record<string, unknown>) => { routes.push(r); }, onText: () => {}, ...extra } as unknown as TaiResponderContext);
    return { out, routes };
  };
  return { seen, deepCtx, turn, close: () => hybrid.close() };
}
const SEATS: Array<[string, () => void]> = [
  ['pcc', () => {}],
  ['local Qwen', () => { saveDeepBrain('qwen3.5-4b'); setQwenTools(true, 'qwen3.5-4b'); }],
  ['local Gemma', () => { saveDeepBrain('gemma4-e4b'); setQwenTools(true, 'gemma4-e4b'); }],
  ['paid', () => { setPaidBrainAllowed(true); keys(); selectPaidCard(true); }],
];
const document = { name: 'made-up.docx', path: '/tmp/made-up.docx' };

await provesAsync({ ...C, id: 'v68810.z0.1.with_the_hub_in_play_plain_document_and_desktop_turns_stay_deep_first_for_every_seat', sourceRef: 'brains/hybridBrain.ts respond (deep-first, hubOwnsDeepTurn)' }, async () => {
  try {
    for (const [name, choose] of SEATS) for (const jobs of [false, true]) {
      fresh(); choose(); assert.equal(deepSeatNow(), name.startsWith('local') ? 'local' : name, `${name}: that brain holds the seat`); assert.equal(turnArrangement(), 'deep-first', `${name}: the live setting is deep brain first`);
      const h = await build({ jobs });
      for (const [text, extra] of [['Why is my mix muddy in the low mids?', {}], ['Make the second paragraph shorter.', { document }], ['Which app am I working in right now?', {}]] as const) {
        const before = h.seen.deep, t = await h.turn(text, extra);
        const what = `${name}, jobs ${jobs}: ${text}`;
        assert.equal(t.out, 'Deep answers.', what); assert.equal(h.seen.deep, before + 1, what);
        assert.equal((h.deepCtx.at(-1) as { deepFirst?: boolean }).deepFirst, true, what);
        assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && r.answeredBy === 'qwen'), `${what}: the route says deep-first`);
      }
      assert.deepEqual([h.seen.decide, h.seen.facts, h.seen.apple, h.seen.hubRun], [0, 0, 0, 0], `${name}: no on-device decision, no Apple, nothing run in the Hub`);
      await h.close();
    }
  } finally { fresh(); }
});

await provesAsync({ ...C, id: 'v68810.z0.1.words_that_ask_for_a_hub_job_still_reach_the_hub', sourceRef: 'brains/hybridBrain.ts respond (hubOwnsDeepTurn → decision → hub.run)' }, async () => {
  try {
    for (const [name, choose] of SEATS) {
      fresh(); choose(); const h = await build({});
      const t = await h.turn('Start a Hub job to tidy my made-up sample folders.');
      assert.equal(h.seen.hubRun, 1, `${name}: the Hub ran it`); assert.equal(h.seen.deep, 0, name); assert.ok(h.seen.decide >= 1, `${name}: the decision was asked`);
      assert.match(t.out, /The Hub has it\./); assert.ok(!t.routes.some(r => r.turnArrangement === 'deep-first'), name);
      await h.close();
    }
  } finally { fresh(); }
});

await provesAsync({ ...C, id: 'v68810.z0.1.the_early_decision_waits_for_the_hub_under_deep_first_only_when_asked_for', sourceRef: 'brains/hybridBrain.ts waitsOnDecision' }, async () => {
  try {
    for (const [text, asked] of [['Why is my mix muddy in the low mids', false], ['Start a Hub job to tidy the folders', true]] as const) {
      fresh(); const h = await build({ policy: false });   // no conversation routing: only the desk or the Hub can make a turn wait
      assert.equal(turnArrangement(), 'deep-first');
      beginEarly(text); await tick();
      assert.equal(h.seen.decide > 0, asked, text);
      await h.close();
    }
  } finally { fresh(); }
});

/* ── Z0.2: readiness and the deep seat ── */
proves({ ...C, id: 'v68810.z0.2.readiness_is_switch_off_with_its_note_and_ready_with_the_switch_on_and_a_key', sourceRef: 'brains/paidBrain.ts paidReadiness; paidBrainPrefs.ts paidCardStandingNote' }, () => {
  try {
    fresh(); keys();
    assert.equal(paidReadiness().ready, false); assert.equal((paidReadiness() as { why: string }).why, 'not-chosen', 'no card: not chosen, whatever the switch');
    selectPaidCard(true); assert.ok(paidChoice(), 'the card is chosen with the switch off'); assert.equal(paidBrainAllowed(), false);
    assert.equal(paidCardStandingNote(), PAID_CARD_OFF_NOTE);
    assert.deepEqual(paidReadiness(), { ready: false, why: 'switch-off', reason: PAID_CARD_OFF_NOTE });
    keys(false); assert.equal((paidReadiness() as { why: string }).why, 'switch-off', 'said before the key is looked at');
    keys(); setPaidBrainAllowed(true); assert.equal(paidCardStandingNote(), null); assert.equal(paidReadiness().ready, true);
    keys(false); assert.equal((paidReadiness() as { why: string }).why, 'no-key');
    keys(); saveCloudPrefs({ ...CLOUD_PREF_DEFAULTS, zeroEgress: true });
    assert.equal(paidCardStandingNote(), PAID_CARD_ZERO_EGRESS_NOTE);
    assert.deepEqual(paidReadiness(), { ready: false, why: 'switch-off', reason: PAID_CARD_ZERO_EGRESS_NOTE });
    setPaidBrainAllowed(false); assert.equal(paidCardStandingNote(), PAID_CARD_ZERO_EGRESS_NOTE, 'Zero-egress is named first');
  } finally { fresh(); }
});

await provesAsync({ ...C, id: 'v68810.z0.2.the_deep_seat_says_the_switch_line_once_and_the_next_brain_answers', sourceRef: 'brains/deepSeat.ts respond (paidCannotLine switch-off)' }, async () => {
  try {
    fresh(); keys(); selectPaidCard(true);
    const calls: string[] = [];
    const responder = (name: string): TaiResponder => ({ source: 'qwen-local', label: name, streaming: true, model: { requested: name, resolved: name },
      async availability() { return { available: true }; }, async prepare() {}, async close() {}, async respond(_t, c) { calls.push(name); c.onText?.(`${name} says hi`); return `${name} says hi`; } });
    const seat = createDeepSeat({ pcc: responder('pcc'), qwen: responder('qwen'), cloudPro: responder('pro'), apple: responder('apple'), paid: responder('paid'),
      paidState: () => { const r = paidReadiness(); return { chosen: !!paidChoice(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: null }; },
      setting: () => 'pcc', preference: () => 'automatic', fallback: () => 'cloud-pro-ask', limit: async () => null, cloudAllowed: () => true, offer: () => {} } as never);
    const ask = async (text: string) => { const said: string[] = []; const out = await seat.respond(text, { onText: (t: string) => said.push(t), onRoute: () => {} } as unknown as TaiResponderContext); return { out, said }; };
    const line = paidCannotLine(paidName()!, 'switch-off');
    assert.match(line, /Paid brain is off in Abilities › Overview/); assert.match(line, /next brain in line answers/);
    const a = await ask('Why does my mix sound muddy?');
    assert.equal(a.said[0]!.trim(), line); assert.ok(a.out.endsWith('pcc says hi')); assert.deepEqual(calls, ['pcc'], 'nothing is sent to the paid brain');
    const b = await ask('And the high end?'); assert.deepEqual(b.said, ['pcc says hi'], 'said once');
    setPaidBrainAllowed(true); const c = await ask('Once more?'); assert.ok(c.out.endsWith('paid says hi'), 'switch on: the paid brain answers');
  } finally { fresh(); }
});

/* host.ts hands deepFirstReadyOf paidChosen: paidAnswersOf(chosen, readiness); the closure that calls it (createTaiController's
   hybrid brain) is not reachable from a test, so the two pure parts are proved together. */
proves({ ...C, id: 'v68810.z0.2.a_switched_off_paid_card_is_judged_as_not_chosen_for_deep_first', sourceRef: 'host.ts deepFirstReadyOf' }, () => {
  const off = { blocked: false, paidChosen: false, paidReady: false };
  assert.equal(deepFirstReadyOf({ ...off, deepSetting: 'qwen', account: null, localTools: true, localReady: true }), true, 'the local seat goes first');
  assert.equal(deepFirstReadyOf({ ...off, deepSetting: 'pcc', account: { routes: { pcc: {} } } }), true, 'the private cloud goes first');
  assert.equal(deepFirstReadyOf({ ...off, deepSetting: 'pcc', account: { routes: { pcc: { limited: { until: 1 } } } } }), false, 'and is judged as with no paid card');
  assert.equal(deepFirstReadyOf({ ...off, paidChosen: true, deepSetting: 'pcc', account: { routes: { pcc: {} } } }), false, 'judged as chosen it would not be ready');
});

proves({ ...C, id: 'v68810.z0.2.a_paid_card_answers_only_when_it_can_and_otherwise_the_next_brain_is_judged', sourceRef: 'host.ts paidAnswersOf, deepFirstReadyOf' }, () => {
  const off = { ready: false, why: 'switch-off', reason: 'r' } as const, noKey = { ready: false, why: 'no-key', reason: 'r' } as const, ready = { ready: true } as never;
  // v6.8.8.11 s3 (Gate C, rule 19): a card with no key does not answer either, so the next brain is judged, as with the switch off.
  assert.equal(paidAnswersOf(true, off), false); assert.equal(paidAnswersOf(true, noKey), false); assert.equal(paidAnswersOf(true, ready), true);
  for (const r of [off, noKey, ready]) assert.equal(paidAnswersOf(false, r), false, 'not chosen');
  const judge = (r: typeof off | typeof noKey, limited: boolean) => deepFirstReadyOf({ blocked: false, paidChosen: paidAnswersOf(true, r), paidReady: false, deepSetting: 'pcc', account: { routes: { pcc: limited ? { limited: { until: 1 } } : {} } } });
  assert.equal(judge(off, false), true, 'switch off: the private cloud is ready'); assert.equal(judge(off, true), false, 'and is not when limited');
  assert.equal(judge(noKey, false), true, 'no key: the private cloud is next, and ready'); assert.equal(judge(noKey, true), false, 'and is not when limited');
});

finishEvidenceSuite('v68810-z0-hub-paid');
