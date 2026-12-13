// v6.8.8 P1b — the turn judgement that decides who answers (items 2, 3 and 4). The real hybrid brain, typed router, reply
// gate and routing schema; the models, the web lookup, the private cloud and LocAI Senses are stand-ins. $0, no model,
// no network. Where a stand-in plays Apple's typed decision it returns fixed values per sentence, labelled as such: it
// proves what LocAI does WITH a decision, never what Apple's model decides (that is measured on Ty's Mac, stage afm-3).
//
//   item 2  needs_fresh_information carries the description measured on Ty's Mac (18 of 18 and 18 of 18), the router is
//           version 2, and a decision that says fresh sends the turn to LocAI's own lookup.
//   item 3  every turn LocAI's rules have not recognised takes one typed decision; the brain most likely to answer starts
//           alongside, unheard (Apple's light answer, or Qwen's head start after a turn he answered); no word list decides;
//           conversation state (continues, cut short, asked) keeps the thread with Qwen; a turn that already carries
//           something LocAI read takes no second decision.
//   item 4  a question about Ty's own things with nothing recalled: a reply that says so, or asks him, is an answer.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, appleDecide, deterministicIntent, type Decide } from '../../src/utils/tai/router/router';
import { ROUTER_SCHEMA, ROUTER_VERSION, ROUTER_INSTRUCTIONS, NEEDS_FRESH_WORDINGS, LIVE_NEEDS_FRESH, DECISION_EXCHANGE_LIMITS, decisionPrompt, type DecisionExchange } from '../../src/utils/tai/router/intents';
import { exchangeBefore } from '../../src/utils/tai/brains/hybridBrain';
import { beginEarly, discardEarly } from '../../src/utils/tai/floor/earlyStart';
import { DECISION_HOLD_MS, ROUTING_ARRANGEMENTS, staysWithThread, followsQwen, ABOUT_TY_TURN_LINE } from '../../src/utils/tai/router/conversation';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { appleLightPrompt } from '../../src/utils/tai/brains/appleBrain';
import { calendarReadRequest, calendarToolRequest } from '../../src/utils/tai/senses/calendarRange';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { modelConfigValues, saveModelSection, resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { packMemory } from '../../src/utils/tai/memory/packer';
import type { TurnMemory } from '../../src/utils/tai/memory/withMemory';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { CANDIDATE_DESCRIPTION, FRESH_QUESTIONS, STALE_QUESTIONS, LIGHT_QUESTIONS } from '../../scripts/probe/probes/afm3-lib.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
// v6.8.8.8 s3 (A0): the private cloud is live on deep brain first with its tools, so this test (about the on-device decision and the
// split arrangement, with the deep brain's tools off) holds that arrangement, the replay's "On-device decision first".
setArrangementForRun({ arrangement: 'split', deepTools: false });

const FRESH = { claim: 'v688.p1b.fresh_field', evidence: 'production-behavior' as const };
const JUDGE = { claim: 'v688.p1b.judgement_from_the_typed_decision', evidence: 'production-behavior' as const };
const OWN = { claim: 'v688.p1b.own_things_honest_answer', evidence: 'production-behavior' as const };
const AUTO = () => ({ preference: 'automatic', windowBasis: 'runtime-reported' }) as never;

/** Stand-in values for Apple's typed decision. `QWEN`: not a fast-lane turn. `APPLE`: light and in the fast lane. */
type Values = { intent: string; fast_lane_ok: boolean; needs_fresh_information: boolean; reasoning_depth: string; needs_frontier: boolean; about_ty?: boolean };
const QWEN: Values = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const APPLE: Values = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const FRESH_NEWS: Values = { intent: 'news', fast_lane_ok: false, needs_fresh_information: true, reasoning_depth: 'light', needs_frontier: false };
const REMARK: Values = { intent: 'small-talk', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const WEB = 'Looking that up. Here is what the pages say [W1].';
const APPLE_SAID = 'Apple answered it.', QWEN_SAID = 'Qwen answered it.';
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

const memory = (n = 3): TurnMemory => {
  const hits = Array.from({ length: n }, (_, i) => ({ memory: { id: `p1b-m${i}`, text: `The owner keeps synthetic item ${i} on the shelf.`, tier: 'known', kind: 'fact' }, score: 0.3 + i * 0.04 })) as never;
  return { full: packMemory(hits, 'full', 'embedding'), compact: packMemory(hits, 'compact', 'embedding'), ms: 4 };
};

type Ctx = TaiResponderContext;
interface RigOptions { decide?: (text: string, exchange?: DecisionExchange | null) => Values; decideMs?: number; parts?: Record<string, unknown>; apple?: (t: string) => string; qwen?: (t: string) => string;
  lookup?: (d: Record<string, unknown>) => string | null; headStart?: boolean; holdMs?: number; /** Apple's stand-in takes this long before it writes. */ appleMs?: number; /** the tool names Apple's session offers */ tools?: string[] }
/** One conversation on the real hybrid brain. `events` is the order things happened in: Apple's and Qwen's stand-ins
 *  being asked and writing, the decision landing, and what the turn itself was given to show or speak (`heard`). */
function rig(o: RigOptions = {}) {
  const events: string[] = [], decided: string[] = [], exchanges: Array<DecisionExchange | null> = [];
  // v6.8.8 close (F2): the exchange a decision was asked with is kept beside the message it judged.
  const decide: Decide = async (prompt, _signal, _desk, _hub, exchange) => {
    events.push('decide-asked'); if (o.decideMs) await wait(o.decideMs);
    decided.push(prompt); exchanges.push(exchange ?? null); events.push('decided');
    return { values: { ...(o.decide?.(prompt, exchange) ?? QWEN) }, ms: o.decideMs ?? 5, ...(o.parts ? { parts: o.parts } : {}) } as never;
  };
  const asked = { apple: [] as Array<{ text: string; ctx: Ctx }>, qwen: [] as Array<{ text: string; ctx: Ctx }> }, lookups: Array<Record<string, unknown>> = [];
  // Gate T corrective (item 4): each finished stand-in reply has a ref, and `leftOut` lists the ones the brain discarded.
  const leftOut: string[] = []; let lastRef: { sessionId: string; key: string; discarded?: boolean } | null = null;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => o.tools ?? [], summarize: async () => ({ summary: '', ms: 0 }),
    lastReplyRef: () => lastRef, discardReply: (r: typeof lastRef) => { if (r && !r.discarded) { r.discarded = true; leftOut.push(r.key); } },
    respond: async (t: string, c: Ctx) => { asked.apple.push({ text: t, ctx: c }); events.push('apple-asked'); if (o.appleMs) await wait(o.appleMs); const a = o.apple ? o.apple(t) : APPLE_SAID;
      if (o.tools?.length && (c as { toolFocus?: string }).toolFocus === 'calendar') c.onRoute?.({ answeredBy: 'apple', tools: [{ name: 'calendar_read', capability: 'sense.calendar.read', ms: 1, outcome: 'ok', resultChars: 10 }] } as never);
      c.onText?.(a); events.push('apple-wrote'); lastRef = { sessionId: 's', key: a }; return a; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (t: string, c: Ctx) => { asked.qwen.push({ text: t, ctx: c }); events.push('qwen-asked'); const a = o.qwen ? o.qwen(t) : QWEN_SAID; c.onText?.(a); events.push('qwen-wrote'); return a; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: AUTO, qwenHeadStart: () => o.headStart === true, assists: false, ...(o.holdMs != null ? { decisionHoldMs: o.holdMs, lateDecisionCapMs: o.holdMs } : {}) });   // v6.8.8.2 C1: no second wait here; v6882-gate-c covers it
  const history: TaiTurnV1[] = []; let n = 0;
  const ask = async (text: string, extra: Partial<Ctx> = {}, delivery: string = 'heard') => {
    const id = `u${++n}`, at = n * 1000, routes: Array<Record<string, unknown>> = [], heard: string[] = [];
    const freshLookup = async (d: Record<string, unknown>) => { lookups.push(d); events.push('looked-up'); return o.lookup ? o.lookup(d) : null; };
    const out = await brain.respond(text, { turnIndex: n, history: [...history], currentTurnId: id, sessionId: 's', onRoute: (r: never) => { routes.push(r); }, onText: (d: string) => { heard.push(d); events.push('heard'); }, freshLookup, ...extra } as never);
    history.push({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 } as TaiTurnV1,
      { id: `a${n}`, role: 'assistant', generatedText: out, heardText: out, delivery } as never);
    return { out, heard: heard.join(''), routes, route: Object.assign({}, ...routes) as Record<string, any> };
  };
  return { ask, asked, lookups, decided, exchanges, events, brain, history, leftOut, ready: () => brain.prepare!(new AbortController().signal) };
}

/* ── item 2: the fresh-information field ── */
proves({ ...FRESH, id: 'v688.p1b.the_fresh_field_is_the_description_measured_on_tys_mac', sourceRef: 'router/intents.ts ROUTER_SCHEMA needs_fresh_information, ROUTER_VERSION; afm3-lib.mjs CANDIDATE_DESCRIPTION' }, () => {
  const field = ROUTER_SCHEMA.fields.find(f => f.name === 'needs_fresh_information')!;
  // 6C K1: the live wording is `trained` again, the measured candidate word for word (6B C1's `asked` added one sentence for an explicit ask to search and cost routing on Ty's Mac, 43 of 61 against 47)
  assert.equal(NEEDS_FRESH_WORDINGS.trained, CANDIDATE_DESCRIPTION, 'the candidate afm-3 measured, word for word');
  assert.equal(LIVE_NEEDS_FRESH, 'trained'); assert.equal(field.description, NEEDS_FRESH_WORDINGS.trained, 'the router asks the live wording');
  assert.equal(field.description, CANDIDATE_DESCRIPTION, 'the live wording is the measured text alone'); assert.equal(NEEDS_FRESH_WORDINGS.asked, `${CANDIDATE_DESCRIPTION} Also true when Ty asks her to search, look up or check something online.`, '`asked` stays defined: the measured text and the one explicit-ask sentence');
  assert.equal(field.kind, 'boolean');
  assert.equal(ROUTER_VERSION, 10, 'a changed description is a new router version (3 from Gate A2: her name in the text, the about_ty field; 4 from v6.8.8.1 C3: the desk field gained scan; 5 from v6.8.8.2: the request field; 6 from v6.8.8.2 E3: its save choice; 7 from Gate F: the follow-up decision continues_topic field; 8 from v6.8.8.3 G4: request and continues_topic left the decision for the turn\'s facts call; 9 from v6.8.8.6 6B C1: needs_fresh_information adds an explicit ask to search; 10 from 6C K1: the trained wording again)');
  assert.equal(FRESH_QUESTIONS.length, 6); assert.equal(STALE_QUESTIONS.length, 6);
});

await provesAsync({ ...FRESH, id: 'v688.p1b.the_twelve_fresh_field_questions_take_their_expected_sides', sourceRef: 'hybridBrain.respond: decision.needsFreshInformation → context.freshLookup; a stand-in decides (fresh for FRESH_QUESTIONS, not for STALE_QUESTIONS)' }, async () => {
  // Stand-in for Apple's decision: fresh exactly for the six questions afm-3 expects fresh (18 of 18 on Ty's Mac).
  const standIn = (t: string): Values => (FRESH_QUESTIONS.includes(t) ? { ...FRESH_NEWS, intent: 'quick-fact' } : { ...QWEN, intent: 'quick-fact' });
  for (const q of FRESH_QUESTIONS) {
    const r = rig({ decide: standIn, lookup: () => WEB }); await r.ready();
    const a = await r.ask(q);
    assert.equal(r.lookups.length, 1, `looked up: ${q}`); assert.equal(r.lookups[0]!.needsFreshInformation, true);
    assert.equal(a.out, WEB, 'the lookup’s answer is the turn’s'); assert.equal(a.route.needsFreshInformation, true);
    assert.equal(r.asked.qwen.length, 0, 'nobody answers a turn the web answered');
    assert.doesNotMatch(a.heard, /Apple answered/, 'Apple’s answer begun alongside is never heard on a fresh turn');
  }
  for (const q of STALE_QUESTIONS) {
    const r = rig({ decide: standIn, lookup: () => WEB }); await r.ready();
    const a = await r.ask(q);
    assert.equal(r.lookups.length, 0, `not looked up: ${q}`); assert.notEqual(a.out, WEB);
    assert.notEqual(a.route.needsFreshInformation, true);
  }
});

/* ── item 3: every unrecognised turn takes the typed decision ── */
await provesAsync({ ...JUDGE, id: 'v688.p1b.a_first_turn_takes_one_decision_with_apples_light_answer_alongside', sourceRef: 'hybridBrain.respond: speculateApple (light) + typedDecision, DECISION_HOLD_MS; adopt or drop' }, async () => {
  assert.deepEqual([...ROUTING_ARRANGEMENTS], ['parallel'], 'one arrangement: no pre-screen');
  assert.ok(DECISION_HOLD_MS >= 2000, 'the hold covers the decision’s measured time on Ty’s Mac');
  const Q = 'What is the capital of Australia?';
  assert.equal(deterministicIntent(Q), null, 'no LocAI rule owns this sentence');
  // The decision says Apple: his words, written while it was being taken, are released only after it lands.
  const a = rig({ decide: () => APPLE, decideMs: 40 }); await a.ready();
  const ra = await a.ask(Q);
  assert.equal(a.decided.length, 1, 'exactly one typed decision'); assert.equal(a.asked.apple.length, 1); assert.equal(a.asked.qwen.length, 0);
  assert.equal((a.asked.apple[0]!.ctx as { light?: boolean }).light, true, 'the answer begun alongside is a light one');
  assert.ok(a.events.indexOf('apple-wrote') < a.events.indexOf('decided'), 'Apple wrote while the decision was still being taken');
  assert.ok(a.events.indexOf('heard') > a.events.indexOf('decided'), 'nothing was shown or spoken before the decision');
  assert.equal(ra.out, APPLE_SAID); assert.equal(ra.heard, APPLE_SAID);
  assert.equal(ra.route.answeredBy, 'apple'); assert.equal(ra.route.tier, 'apple-model'); assert.equal(ra.route.path, 'light'); assert.equal(ra.route.arrangement, 'parallel');
  assert.deepEqual(ra.route.decisionAlongside, ['apple-answer'], 'the record says what ran beside the decision');
  assert.equal(ra.route.preScreen, undefined, 'no pre-screen flag is written');
  // The decision says Qwen: Apple's answer ends unheard, and Qwen answers.
  const q = rig({ decide: () => QWEN, decideMs: 20, appleMs: 90 }); await q.ready();
  const rq = await q.ask(Q);
  assert.equal(q.decided.length, 1); assert.equal(q.asked.apple.length, 1, 'Apple had begun');
  assert.equal(q.asked.apple[0]!.ctx.signal?.aborted, true, 'and was cancelled while still answering');
  assert.equal(rq.out, QWEN_SAID); assert.equal(rq.heard, QWEN_SAID, 'none of Apple’s words were shown or spoken');
  assert.equal(rq.route.answeredBy, 'qwen'); assert.equal(rq.route.path, 'slow');
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.a_follow_up_is_judged_alongside_qwens_head_start_and_a_current_one_is_looked_up', sourceRef: 'hybridBrain.respond: followsQwen(lastAnsweredBy) → speculateQwen + typedDecision; needsFreshInformation → freshLookup' }, async () => {
  const MACBOOK = 'Has Apple released a new MacBook this month?';
  const r = rig({ headStart: true, decideMs: 30, lookup: () => WEB, decide: t => (t === MACBOOK ? FRESH_NEWS : QWEN) }); await r.ready();
  const first = await r.ask('What does a compressor do on a vocal?');
  assert.equal(first.route.answeredBy, 'qwen'); assert.equal(first.route.preScreen, undefined, 'a first turn is not a follow-up');
  // A current follow-up: before P1b the follow-up rule sent it to Qwen with no decision and it was never looked up.
  const n = r.decided.length, qwenAsked = r.asked.qwen.length;
  const fresh = await r.ask(MACBOOK);
  assert.equal(r.decided.length, n + 1, 'the follow-up took a typed decision');
  assert.equal(fresh.route.preScreen, 'follow-up', 'a follow-up by state: Qwen answered the turn before');
  assert.ok((fresh.route.decisionAlongside as string[]).includes('qwen-head-start'), 'Qwen had started alongside the decision');
  assert.equal(r.asked.qwen.length, qwenAsked + 1, 'his head start was asked'); assert.ok(r.asked.qwen.at(-1)!.ctx.hold, 'and held');
  assert.equal(r.lookups.length, 1, 'looked up'); assert.equal(r.lookups[0]!.needsFreshInformation, true);
  assert.equal(fresh.out, WEB); assert.equal(fresh.heard.includes(QWEN_SAID), false, 'the head start ended unheard');
  assert.equal(fresh.route.headStart, 'dropped');
  // An ordinary follow-up: the decision says Qwen, and his head start is the answer.
  const more = await r.ask('And what about the release time?');
  assert.equal(more.route.preScreen, 'follow-up'); assert.equal(more.route.headStart, 'adopted'); assert.equal(more.out, QWEN_SAID); assert.equal(more.heard, QWEN_SAID);
  assert.equal(r.lookups.length, 1, 'not looked up');
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.conversation_state_keeps_the_thread_with_qwen_otherwise_the_decision_says', sourceRef: 'conversation.ts followsQwen, staysWithThread(state); hybridBrain.respond threadStays, remarkRule' }, async () => {
  assert.equal(followsQwen('qwen'), true); assert.equal(followsQwen('apple-then-qwen'), true); assert.equal(followsQwen('cloud'), true);
  assert.equal(followsQwen('apple'), false); assert.equal(followsQwen(null), false);
  assert.equal(staysWithThread({}), false); assert.equal(staysWithThread({ continues: true }), true); assert.equal(staysWithThread({ previousCutShort: true }), true); assert.equal(staysWithThread({ previousAsked: true }), true);
  const SAID = 'Yeah, sure, go ahead.';
  assert.equal(deterministicIntent(SAID), null);
  const after = async (o: RigOptions = {}) => { const r = rig({ decide: t => (t === SAID || /go ahead/.test(t) ? REMARK : QWEN), ...o }); await r.ready(); const first = await r.ask('What does a compressor do on a vocal?'); assert.equal(first.route.answeredBy, 'qwen'); return r; };
  // Continuing the turn before: judged as the joined sentence, and Qwen keeps the thread though the decision says Apple.
  const c = await after();
  const joined = 'What does a compressor do on a vocal, yeah, sure, go ahead.';
  const rc = await c.ask('yeah, sure, go ahead.', { continues: { turnId: 'u1', joined } });
  assert.equal(rc.route.answeredBy, 'qwen'); assert.equal(c.decided.at(-1), joined, 'the decision judged the joined sentence');
  assert.match(String(rc.route.reason), /continue the turn before/); assert.equal(c.asked.apple.length, 1, 'Apple was asked only on the first turn (alongside its decision)');
  // The reply before was cut short.
  const s = await after();
  (s.history.at(-1) as { delivery?: string }).delivery = 'interrupted';
  const rs = await s.ask(SAID);
  assert.equal(rs.route.answeredBy, 'qwen'); assert.match(String(rs.route.reason), /cut short/);
  // The reply before asked Ty something: his words are the answer.
  const q = await after({ qwen: t => (/compressor/.test(t) ? 'Which vocal do you mean?' : QWEN_SAID) });
  const rq = await q.ask(SAID);
  assert.equal(rq.route.answeredBy, 'qwen'); assert.match(String(rq.route.reason), /asked you something/);
  // None of those: the decision says who answers. It says Apple: a remark, with the last exchange and no recalled memory.
  const m = await after();
  const rm = await m.ask(SAID, { memory: memory(3) });
  assert.equal(rm.route.answeredBy, 'apple'); assert.equal(rm.out, APPLE_SAID); assert.equal(rm.route.preScreen, 'follow-up'); assert.equal(rm.route.tier, 'apple-model');
  assert.equal(m.asked.apple.at(-1)!.ctx.memory, undefined, 'no recalled memory list reaches Apple');
  assert.deepEqual(rm.route.memory.withheld, { count: 3, reason: 'remark' }); assert.equal(rm.route.memory.recalled, 0);
  // And when it says Qwen, Qwen answers with the memory as recalled.
  const k = await after({ decide: () => QWEN });
  const rk = await k.ask(SAID, { memory: memory(3) });
  assert.equal(rk.route.answeredBy, 'qwen'); assert.ok(k.asked.qwen.at(-1)!.ctx.memory, 'every other turn’s memory is unchanged'); assert.equal(rk.route.memory, undefined);
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.the_recipe_sum_is_kept_from_the_light_lane_by_reasoning_depth', sourceRef: 'router.ts createTypedRouter: light needs reasoning_depth light; hybridBrain.respond drops Apple’s answer; light-facts’ reasoning question' }, async () => {
  const SUM = 'A recipe for 4 people uses 300 grams of flour. I\'m cooking for 10 and have 200 grams. How many more do I need?';
  assert.equal(deterministicIntent(SUM), null, 'not a sum LocAI’s own rule recognises');
  for (const sentence of [SUM, LIGHT_QUESTIONS.reasoning]) for (const depth of ['moderate', 'deep']) {
    // Apple's decision as a stand-in: a sum, a short answer would do, but it needs more than light thought.
    const r = rig({ decide: () => ({ intent: 'math', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: depth, needs_frontier: false }), decideMs: 20, apple: () => 'You need 250 grams.' }); await r.ready();
    const a = await r.ask(sentence);
    assert.equal(a.route.answeredBy, 'qwen', `${depth}: Qwen answers`); assert.equal(a.route.reasoningDepth, depth); assert.equal(a.route.path, 'slow');
    assert.equal(a.out, QWEN_SAID); assert.equal(a.heard, QWEN_SAID, 'Apple’s (wrong) answer is never heard');
  }
  // The same sentence with only the depth changed to light is Apple's: it is the decision that keeps it out, not the words.
  const l = rig({ decide: () => ({ intent: 'math', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }) }); await l.ready();
  assert.equal((await l.ask(SUM)).route.answeredBy, 'apple');
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.no_word_list_decides_who_answers', sourceRef: 'hybridBrain.respond: the typed decision; conversation.ts (QUESTION_WORD, SPECIALIST, preScreen, followUpKind removed), router.ts (FRESH_WORDS no longer exported)' }, async () => {
  // Sentences that carry the old lists' words (a question word, a specialist word, a long turn, "latest", "news").
  const OLD_TRIGGERS = ['Why do minor chords sound sad?', 'Explain what a compressor does on a vocal.', 'What is the latest news about the James Webb Space Telescope?',
    'Tell me about the difference between a gate and an expander when I am mixing drums in my studio on a busy afternoon please.'];
  for (const s of OLD_TRIGGERS) {
    assert.equal(deterministicIntent(s), null);
    const a = rig({ decide: () => APPLE }); await a.ready();
    const ra = await a.ask(s);
    assert.equal(ra.route.answeredBy, 'apple', `the decision says Apple: ${s}`); assert.equal(ra.route.path, 'light'); assert.equal(a.lookups.length, 0); assert.equal(a.decided.length, 1);
    const q = rig({ decide: () => QWEN }); await q.ready();
    assert.equal((await q.ask(s)).route.answeredBy, 'qwen', `the same words, the decision says Qwen: ${s}`);
  }
  // And a plain short sentence with none of those words still takes the decision (before: straight to Apple, no decision).
  const plain = rig({ decide: () => QWEN }); await plain.ready();
  const rp = await plain.ask('Capital of Peru, please.');
  assert.equal(plain.decided.length, 1); assert.equal(rp.route.answeredBy, 'qwen');
  // A turn LocAI's own rule recognises (small talk) still takes none.
  const st = rig({ decide: () => QWEN }); await st.ready();
  const rs = await st.ask('thanks');
  assert.equal(st.decided.length, 0, 'small talk: LocAI’s rule, no router model'); assert.equal(rs.route.answeredBy, 'apple');
  const mod = await import('../../src/utils/tai/router/conversation') as Record<string, unknown>, router = await import('../../src/utils/tai/router/router') as Record<string, unknown>;
  for (const gone of ['preScreen', 'followUpKind', 'PRESCREEN_MIN_WORDS']) assert.equal(mod[gone], undefined, `${gone} is gone`);
  assert.equal(router.FRESH_WORDS, undefined, 'the fresh-words list is no longer exported to any decider');
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.a_decision_slower_than_the_hold_lets_apples_answer_go_ahead_and_says_so', sourceRef: 'hybridBrain.respond: Promise.race(typedDecision, decisionHoldMs) → decisionLate' }, async () => {
  const r = rig({ decide: () => QWEN, decideMs: 150, holdMs: 15 }); await r.ready();
  const a = await r.ask('What is the capital of Australia?');
  assert.equal(a.out, APPLE_SAID); assert.equal(a.route.answeredBy, 'apple'); assert.equal(a.route.decisionLate, true); assert.equal(a.route.tier, 'rules');
  assert.match(String(a.route.reason), /took longer than 15 ms/);
  assert.equal(r.asked.qwen.length, 0);
  await wait(170);   // let the late decision land before the next proof
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.a_turn_that_carries_a_read_takes_no_second_decision', sourceRef: 'hybridBrain.respond: context.hostRead → workingStateOf(context).webPassages ? qwen : apple (rules tier)' }, async () => {
  const item = (kind: string) => ({ id: 'd1', kind, revision: 'r1', chars: 40, extent: 'full' as const });
  // Web page text (the research state): Qwen answers from the pages; Apple is not asked, so he cannot hand it up again.
  const w = rig({ decide: () => APPLE }); await w.ready();
  const rw = await w.ask('Has Apple released a new MacBook this month?', { hostRead: 'Answer only from the page text below.', hostData: { text: '[W1] Synthetic page text.', items: [item('web-passage')] }, freshLookup: undefined, toolScope: 'none' });
  assert.equal(w.decided.length, 0, 'no routing decision'); assert.equal(rw.route.answeredBy, 'qwen'); assert.equal(rw.route.tier, 'rules'); assert.equal(w.asked.apple.length, 0);
  assert.equal(w.asked.qwen[0]!.ctx.hostRead, 'Answer only from the page text below.'); assert.equal((w.asked.qwen[0]!.ctx as { currentFactsExit?: boolean }).currentFactsExit, undefined, 'no hand-up is offered on a lookup’s own answer');
  // Any other read: Apple answers from it as a light turn.
  const m = rig({ decide: () => QWEN }); await m.ready();
  const rm = await m.ask('Summarize this email.', { hostRead: 'Summarize the mail below.', hostData: { text: 'Synthetic mail text.', items: [item('mail-body')] }, freshLookup: undefined, toolScope: 'none' });
  assert.equal(m.decided.length, 0); assert.equal(rm.route.answeredBy, 'apple'); assert.equal(rm.route.tier, 'rules'); assert.equal(rm.route.path, 'light');
  assert.equal((m.asked.apple[0]!.ctx as { light?: boolean }).light, true); assert.equal(m.asked.qwen.length, 0);
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.the_released_today_question_reaches_the_lookup_by_the_decision', sourceRef: 'senses/calendarRange.ts calendarReadRequest, calendarToolRequest; hybridBrain.respond: needsFreshInformation → freshLookup (webLookup.ts NEWS_CUE removed)' }, async () => {
  const GEMINI = "what's this I hear about Gemini Hydrogen being released today?";
  assert.ok(!calendarReadRequest(GEMINI), 'the calendar rule does not claim it'); assert.ok(!calendarToolRequest(GEMINI)); assert.equal(deterministicIntent(GEMINI), null);
  const web = await import('../../src/utils/tai/browser/webLookup') as Record<string, unknown>;
  assert.equal(web.freshNewsQuery, undefined, 'no news word list looks a turn up before routing');
  const r = rig({ decide: () => FRESH_NEWS, lookup: () => WEB }); await r.ready();
  const a = await r.ask(GEMINI);
  assert.equal(r.decided.length, 1); assert.equal(r.lookups.length, 1); assert.equal(a.out, WEB); assert.notEqual(a.route.intent, 'calendar');
  // The same words when the decision says not fresh: no lookup.
  const n = rig({ decide: () => QWEN, lookup: () => WEB }); await n.ready();
  await n.ask(GEMINI); assert.equal(n.lookups.length, 0);
});

await provesAsync({ ...JUDGE, id: 'v688.p1b.the_decision_record_carries_its_parts_and_runs_under_tys_guardrails', sourceRef: 'router.ts appleDecide (guardrails, parts), createTypedRouter (decisionParts); hybridBrain.respond route record' }, async () => {
  // The decision's time as LocAI Senses split it reaches the turn record.
  const parts = { queuedMs: 3, setupMs: 6, modelMs: 880, fields: 5, instructionChars: 190, guardrails: 'permissive-content-transformations' };
  const r = rig({ decide: () => QWEN, parts, decideMs: 5 }); await r.ready();
  const a = await r.ask('What is the capital of Australia?');
  assert.deepEqual(a.route.decisionParts, parts); assert.equal(typeof a.route.decideMs, 'number');
  // appleDecide asks LocAI Senses under Ty's guardrails setting, and maps what it answers.
  const sent: Array<Record<string, any>> = [];
  setNativeTransportForTests((async (_url: string, init?: { body?: string }) => {
    const body = JSON.parse(String(init?.body ?? '{}')); sent.push(body);
    const result = { values: { ...APPLE }, ms: 901, schemaValid: true, queuedMs: 2, setupMs: 4, modelMs: 890, fields: body.args.schema.fields.length, instructionChars: String(body.args.instructions).length, guardrails: body.args.guardrails ?? 'default' };
    return new Response(`${JSON.stringify({ t: 'result', result, receipt: { resultClass: 'ok', osBuild: 'fixture', ms: 901 } })}\n`, { status: 200 });
  }) as never);
  const before = { ...modelConfigValues().apple };
  try {
    saveModelSection('apple', { ...before, guardrails: 'default' });
    const d = await appleDecide('What is the capital of Australia?');
    assert.equal(sent[0]!.op, 'decide'); assert.equal('guardrails' in sent[0]!.args, false, 'Default: nothing extra is sent');
    // Gate A2 (A2-3): the schema carries about_ty, so the count follows the schema (was a fixed 5).
    assert.deepEqual(d.parts, { queuedMs: 2, setupMs: 4, modelMs: 890, fields: ROUTER_SCHEMA.fields.length, instructionChars: sent[0]!.args.instructions.length, guardrails: 'default' }); assert.equal(d.ms, 901);
    saveModelSection('apple', { ...before, guardrails: 'permissive-content-transformations' });
    const p = await appleDecide('How do I crush this drum solo?');
    assert.equal(sent[1]!.args.guardrails, 'permissive-content-transformations', 'the decision runs under Ty’s setting');
    assert.equal(p.parts?.guardrails, 'permissive-content-transformations', 'and the record says what it ran under');
    assert.deepEqual(sent[1]!.args.schema.fields.map((f: { name: string }) => f.name), ROUTER_SCHEMA.fields.map(f => f.name));
  } finally { setNativeTransportForTests(null); resetModelConfigForTests(); }
});

/* ── item 4: an honest "I don't know" about Ty is an answer ── */
/* v6.8.8 Gate A2 (A2-3, GATE_A item 3): the rule now reads the decision's about_ty field (and not fresh), not recall's
   state. Changed expectations, each with its reason: (1) a turn about Ty with a memory recalled is still about Ty, so a
   question back stands (before: the recall made it a non-answer); (2) recall that did not run no longer decides (the field
   does); (3) a general question with nothing recalled is NOT an own-things turn (Ty's conversation tai-mws71spg-aqgq49:
   all six turns, octopuses and the sky included, read as his own things), so its non-answer goes up as before P1b item 4;
   (4) needs_frontier no longer decides; needs_fresh_information does. */
await provesAsync({ ...OWN, id: 'v688.p1b.tys_desk_question_with_nothing_recalled_is_answered_honestly_no_cloud', sourceRef: 'hybridBrain.respond ownThings (Gate A2: the decision\'s about_ty and not fresh): the about-Ty turn line to both models; no non-answer catch; no cloud' }, async () => {
  const DESK = 'What am I building above my desk?';   // Ty's 11-21 turn (tai-mwqvf338-iqttmd): 14.5 s to an "I don't know" from the cloud
  const ABOUT_TY: Values = { intent: 'memory', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false, about_ty: true };
  const cloudRig = (o: RigOptions) => { const r = rig(o), cloud: string[] = []; const cloudAuto = async (_d: unknown, why: string) => { cloud.push(why); return why === 'route' ? null : 'The cloud does not know either.'; }; return { ...r, cloud, cloudAuto }; };
  for (const honest of ['What are you building? Tell me and I will remember it?', "I'm not sure what you mean. I have nothing about what is above your desk."]) {
    const r = cloudRig({ decide: () => ABOUT_TY, qwen: () => honest }); await r.ready();
    const a = await r.ask(DESK, { cloudAuto: r.cloudAuto as never, recallRan: true });
    assert.equal(a.out, honest, 'the honest reply is the turn’s answer'); assert.equal(a.heard, honest);
    assert.deepEqual(r.cloud, [], 'the private cloud is never asked'); assert.equal(a.route.ownThings, true); assert.equal(a.route.aboutTy, true); assert.equal(a.route.answeredBy, 'qwen');
    assert.equal(a.routes.some(x => x.nonAnswer), false, 'no non-answer is recorded'); assert.equal(a.route.escalationReason, undefined);
    assert.equal((r.asked.qwen.at(-1)!.ctx as { aboutTy?: boolean }).aboutTy, true, 'Qwen is given the about-Ty line for this turn');
  }
  // (1) A memory was recalled for it: still about Ty, so a question back stands and nothing goes up.
  const withMemory = cloudRig({ decide: () => ABOUT_TY, qwen: () => 'Which project is that? Can you say more?' }); await withMemory.ready();
  const rm = await withMemory.ask(DESK, { cloudAuto: withMemory.cloudAuto as never, memory: memory(1), recallRan: true });
  assert.equal(rm.route.ownThings, true); assert.deepEqual(withMemory.cloud, []); assert.equal(rm.out, 'Which project is that? Can you say more?');
  // The decision called it planning: the field decides, not the intent.
  const planning = cloudRig({ decide: () => ({ ...ABOUT_TY, intent: 'planning' }), qwen: () => 'What do you mean by building?' }); await planning.ready();
  const rp = await planning.ask(DESK, { cloudAuto: planning.cloudAuto as never, recallRan: true });
  assert.equal(rp.route.ownThings, true); assert.equal(rp.out, 'What do you mean by building?'); assert.equal(planning.cloud.includes('qwen-non-answer'), false);
  // (2) Recall did not run: the field still decides.
  const norecall = cloudRig({ decide: () => ABOUT_TY, qwen: () => 'What do you mean by building?' }); await norecall.ready();
  const rn = await norecall.ask(DESK, { cloudAuto: norecall.cloudAuto as never });
  assert.equal(rn.route.ownThings, true); assert.deepEqual(norecall.cloud, []);
  // (3) A general question with nothing recalled (about_ty false): an ordinary turn. Its non-answer goes up, and no line.
  const general = cloudRig({ decide: () => ({ ...ABOUT_TY, intent: 'quick-fact', about_ty: false }), qwen: () => 'What do you mean by hearts?' }); await general.ready();
  const rg = await general.ask('How many hearts does an octopus have?', { cloudAuto: general.cloudAuto as never, recallRan: true });
  assert.equal(rg.route.ownThings, undefined); assert.ok(general.cloud.includes('qwen-non-answer'), 'the non-answer catch applies again'); assert.equal(rg.out, 'The cloud does not know either.');
  assert.equal((general.asked.qwen[0]!.ctx as { aboutTy?: boolean }).aboutTy, undefined, 'no about-Ty line on a general question');
  // A decision without the field (an older record, a fixture) reads as not about Ty.
  const { about_ty: _drop, ...noField } = ABOUT_TY;
  const old = cloudRig({ decide: () => noField as Values, qwen: () => 'What do you mean by building?' }); await old.ready();
  assert.equal((await old.ask(DESK, { cloudAuto: old.cloudAuto as never, recallRan: true })).route.ownThings, undefined);
  // (4) About Ty but needing fresh information: not an own-things turn.
  const fresh = cloudRig({ decide: () => ({ ...ABOUT_TY, needs_fresh_information: true }), qwen: () => 'What do you mean by building?' }); await fresh.ready();
  assert.equal((await fresh.ask(DESK, { cloudAuto: fresh.cloudAuto as never, recallRan: true })).route.ownThings, undefined);
  // Apple answers an about-Ty turn the decision calls light: it gets the line too, and its speculative answer (begun without
  // the line) is not kept.
  const apple = cloudRig({ decide: () => ({ ...ABOUT_TY, intent: 'quick-fact', fast_lane_ok: true }), apple: () => "I don't know what you're building yet. Tell me?" }); await apple.ready();
  const ra = await apple.ask(DESK, { cloudAuto: apple.cloudAuto as never, recallRan: true });
  assert.equal(ra.route.ownThings, true); assert.equal(ra.out, "I don't know what you're building yet. Tell me?"); assert.deepEqual(apple.cloud, []);
  assert.equal((apple.asked.apple.at(-1)!.ctx as { aboutTy?: boolean }).aboutTy, true, 'Apple is given the about-Ty line for this turn');
  // v6.8.8.2 F4 (Ty, 11-25: the typed decision's fresh-information call decides). The decision said not fresh, so a
  // hand-up runs no lookup: it is never shown or spoken, and Qwen is asked again without the hand-up line.
  let calls = 0;
  const hands = cloudRig({ decide: () => ABOUT_TY, qwen: () => (++calls === 1 ? 'NEEDS_WEB' : 'From what you told me, I don’t know yet. What are you building?'), lookup: () => WEB }); await hands.ready();
  const rh = await hands.ask(DESK, { cloudAuto: hands.cloudAuto as never, recallRan: true });
  assert.equal(rh.out, 'From what you told me, I don’t know yet. What are you building?'); assert.deepEqual(hands.cloud, []);
  assert.ok(!rh.heard.includes('NEEDS_WEB') && !rh.out.includes(WEB), 'no hand-up word and no lookup');
  // Fresh by the decision: a hand-up is still looked up.
  const freshHands = cloudRig({ decide: () => ({ ...ABOUT_TY, needs_fresh_information: true }), qwen: () => 'NEEDS_WEB', lookup: () => WEB }); await freshHands.ready();
  assert.equal((await freshHands.ask(DESK, { cloudAuto: freshHands.cloudAuto as never, recallRan: true })).out, WEB);
});

proves({ ...OWN, id: 'v688.a2.the_about_ty_line_reaches_both_models', sourceRef: 'router/conversation.ts ABOUT_TY_TURN_LINE; qwenResponder.ts qwenTurnNote; appleBrain.ts appleLightPrompt; router/intents.ts ROUTER_SCHEMA about_ty' }, () => {
  // v6.8.8.2: `request` follows it (router v5); about_ty keeps its place after the five measured fields.
  const aboutTy = ROUTER_SCHEMA.fields.find(f => f.name === 'about_ty')!;
  assert.equal(ROUTER_SCHEMA.fields.indexOf(aboutTy), 5, 'about_ty follows the five fields it was measured after');
  assert.match(aboutTy.description, /^True if the question asks about Ty himself or something of his: .* or questions about Tia\.$/);
  assert.ok(qwenTurnNote({ now: 'now', aboutTy: true }).includes(ABOUT_TY_TURN_LINE)); assert.ok(!qwenTurnNote({ now: 'now' }).includes(ABOUT_TY_TURN_LINE));
  assert.ok(appleLightPrompt({ aboutTy: true }, 'Hi.').includes(ABOUT_TY_TURN_LINE)); assert.ok(!appleLightPrompt({}, 'Hi.').includes(ABOUT_TY_TURN_LINE));
  assert.doesNotMatch(ABOUT_TY_TURN_LINE, /\bowner\b|\bTAI\b/);
});

/* ── Gate T corrective (item 4): every Apple reply is judged for a hand-up word; what LocAI did not use leaves Apple's history ── */
await provesAsync({ claim: 'v688.t2.a_hand_up_word_is_never_spoken', evidence: 'production-behavior' as const, id: 'v688.t2.every_apple_path_is_gated_and_unused_replies_leave_apples_history', sourceRef: 'hybridBrain.respond: simple turn → appleAnswer({ exitLine: false, only: hand-ups }); calendar hold → nonAnswer; appleAnswer caught → apple.discardReply; speculateApple.drop → discardReply' }, async () => {
  // Ty's 11-22 turn: "thanks" (LocAI's small-talk rule, the light profile, no hand-up line in its prompt) came back as the hand-up word.
  for (const word of ['PASS_TO_QWEN', 'PASS_TO_QWEN.', 'NEEDS_WEB']) {
    const r = rig({ apple: () => word, qwen: () => 'You are welcome.' }); await r.ready();
    const a = await r.ask('thanks');
    assert.equal(a.out, 'You are welcome.'); assert.equal(a.heard, 'You are welcome.', `${word}: not a character of it was shown or spoken`);
    assert.equal(r.asked.apple.length, 1); assert.equal((r.asked.apple[0].ctx as { appleExit?: boolean }).appleExit, undefined, 'a simple turn is still not offered the hand-up');
    assert.equal(a.route.answeredBy, 'apple-then-qwen'); assert.match(a.route.escalationReason, /hand-up word/); assert.equal(r.lookups.length, 0, 'a simple turn is not looked up');
    assert.deepEqual(r.leftOut, [word], 'and the reply is taken out of the history Apple sees');
  }
  // An ordinary simple answer is unchanged: Apple's words, nothing left out.
  const ok = rig({ apple: () => 'Any time.' }); await ok.ready();
  const b = await ok.ask('thanks');
  assert.equal(b.out, 'Any time.'); assert.equal(b.heard, 'Any time.'); assert.equal(b.route.answeredBy, 'apple'); assert.deepEqual(ok.leftOut, []);
  // An ordinary Apple turn's hand-up is left out of the history too.
  const up = rig({ decide: () => APPLE, apple: () => 'PASS_TO_QWEN' }); await up.ready();
  const c = await up.ask('Why do minor chords sound sad?');
  assert.equal(c.out, QWEN_SAID); assert.equal(c.heard, QWEN_SAID); assert.deepEqual(up.leftOut, ['PASS_TO_QWEN']);
  // An answer begun alongside the decision, finished, then dropped because the decision gave the turn to Qwen: left out.
  const spec = rig({ decide: () => QWEN, decideMs: 40 }); await spec.ready();
  const d = await spec.ask('Why do minor chords sound sad?'); await wait(5);
  assert.equal(d.out, QWEN_SAID); assert.equal(d.heard, QWEN_SAID); assert.deepEqual(spec.leftOut, [APPLE_SAID]);
  // One that is adopted stays.
  const kept = rig({ decide: () => APPLE, decideMs: 40 }); await kept.ready();
  const e = await kept.ask('What is the capital of Australia?'); await wait(5);
  assert.equal(e.out, APPLE_SAID); assert.deepEqual(kept.leftOut, []);
  // The calendar hold: a hand-up word after a real read is not shown; Qwen answers from LocAI's read.
  const cal = rig({ tools: ['calendar_read'], apple: () => 'PASS_TO_QWEN', qwen: () => 'Nothing on Friday.' }); await cal.ready();
  const f = await cal.ask('Am I free on the Friday after next?');
  assert.equal(f.out, 'Nothing on Friday.'); assert.equal(f.heard, 'Nothing on Friday.'); assert.deepEqual(cal.leftOut, ['PASS_TO_QWEN']);
});

/* ── Gate T corrective (item 8): a lookup's answer is never written behind a held head start ── */
await provesAsync({ claim: 'v688.t2.a_lookup_never_waits_behind_a_head_start', evidence: 'production-behavior' as const, id: 'v688.t2.the_head_start_is_ended_before_the_lookup_begins', sourceRef: 'hybridBrain.respond: decision.needsFreshInformation → dropHead() → context.freshLookup; qwenResponder.ts context.hold (a held request stays in flight)' }, async () => {
  // Ty's 11-22 turn: a follow-up after a turn Qwen answered (so Qwen has a head start), the decision asks for fresh information and gives the turn to Qwen.
  let headAbortedAtLookup: boolean | null = null;
  const r = rig({ headStart: true, decide: t => (/ChatGPT/.test(t) ? FRESH_NEWS : QWEN), lookup: () => { headAbortedAtLookup = r.asked.qwen.at(-1)!.ctx.signal?.aborted === true; return WEB; } }); await r.ready();
  await r.ask('Why do minor chords sound sad?');
  const before = r.asked.qwen.length;
  const a = await r.ask('What can you tell me about the latest ChatGPT models?');
  assert.equal(r.asked.qwen.length, before + 1, 'Qwen had a head start on the follow-up');
  assert.equal(headAbortedAtLookup, true, 'and it was ended before the lookup began, so the pages’ answer can be written');
  assert.equal(a.out, WEB); assert.equal(a.heard, '', 'nothing of the head start was shown or spoken');
  assert.equal(a.route.headStart, 'dropped');
});

/* ── v6.8.8 close (F2): a follow-up is judged with the exchange it continues ── */
await provesAsync({ ...JUDGE, id: 'v688.close.a_follow_up_is_judged_with_the_exchange_it_continues', sourceRef: 'hybridBrain.respond: followUp → exchangeBefore(history) → route(…, { exchange }); router.ts createTypedRouter → decide(…, exchange); appleDecide → intents.ts decisionPrompt; early decision adopted only with the same exchange' }, async () => {
  // Ty's closing-check turn: Qwen offered the web, and "go ahead and do that" was judged alone (intent unknown, not fresh).
  const ASKED = 'What is new with the latest ChatGPT models?', OFFER = 'I know a little from training. We could check the web if you want the freshest updates.', GO = 'go ahead and do that';
  assert.equal(deterministicIntent(GO), null, 'no LocAI rule owns it');
  // Stand-in for Apple's decision (it proves what LocAI sends and does, not what Apple decides): fresh only when the
  // exchange it is given ends on an offer to look it up.
  const r = rig({ headStart: true, lookup: () => WEB, decide: (t, ex) => (t === GO && ex && /check the web/.test(ex.reply) ? FRESH_NEWS : QWEN), qwen: t => (t === ASKED ? OFFER : QWEN_SAID) }); await r.ready();
  const first = await r.ask(ASKED);
  assert.equal(first.out, OFFER); assert.equal(r.exchanges.at(-1), null, 'a first turn is judged on its own words');
  const go = await r.ask(GO);
  assert.equal(go.route.preScreen, 'follow-up');
  assert.equal(r.decided.at(-1), GO, 'the message is still the message');
  assert.deepEqual(r.exchanges.at(-1), { said: ASKED, reply: OFFER }, 'the decision was given his turn before and her reply');
  assert.equal(r.lookups.length, 1, 'so the offer he accepted was looked up'); assert.equal(go.out, WEB);
  // Begun early on the partial transcript: asked with the exchange the brain last ended, and adopted only when the
  // conversation's record gives the same exchange.
  const early = async (cut: boolean) => {
    const e = rig({ headStart: true, lookup: () => WEB, decide: (t, ex) => (t === GO && ex && /check the web/.test(ex.reply) ? FRESH_NEWS : QWEN), qwen: t => (t === ASKED ? OFFER : QWEN_SAID) }); await e.ready();
    await e.ask(ASKED);
    discardEarly();   // s9 (Y6, rule 19): the voice path discards what was begun at each turn's close (appleSpeechAdapter); a run no one discarded would still hold GO's words, and beginEarly(GO) would not begin again
    if (cut) Object.assign(e.history.at(-1)!, { delivery: 'interrupted', heardText: 'I know a little' });
    const n = e.decided.length;
    beginEarly(GO); await wait(5);
    const t = await e.ask(GO);
    return { e, t, decisions: e.decided.length - n };
  };
  const same = await early(false);
  assert.equal(same.t.route.earlyRoute, true, 'the same exchange: the early decision is the turn’s'); assert.equal(same.decisions, 1);
  assert.deepEqual(same.e.exchanges.at(-1), { said: ASKED, reply: OFFER }); assert.equal(same.e.lookups.length, 1);
  const other = await early(true);
  assert.notEqual(other.t.route.earlyRoute, true, 'he heard less than she wrote: the early decision is not used'); assert.equal(other.decisions, 2);
  assert.deepEqual(other.e.exchanges.at(-1), { said: ASKED, reply: 'I know a little [interrupted]' }, 'the turn is judged with what he heard');
  // Not a follow-up (Apple answered the turn before): the message alone, as before.
  const a = rig({ decide: () => APPLE }); await a.ready();
  await a.ask('What is the capital of Australia?'); await a.ask('And of Canada?');
  assert.deepEqual(a.exchanges, [null, null], 'a turn after one Apple answered carries no exchange');
  // Bounded: his turn from its start, her reply from its end (where an offer or a question is).
  const long = `${'A long explanation of the models. '.repeat(40)}${OFFER}`;
  const ex = exchangeBefore([{ id: 'u1', role: 'user', text: `${'Tell me everything about it. '.repeat(30)}`, status: 'final' } as never, { id: 'a1', role: 'assistant', generatedText: long, delivery: 'heard' } as never, { id: 'u2', role: 'user', text: GO, status: 'final' } as never], 'u2')!;
  assert.ok(ex.reply.length <= DECISION_EXCHANGE_LIMITS.reply && ex.reply.endsWith(OFFER), 'her reply keeps its end');
  assert.ok(ex.said.length <= DECISION_EXCHANGE_LIMITS.said && ex.said.startsWith('Tell me everything'), 'his turn keeps its start');
  assert.equal(exchangeBefore([{ id: 'u1', role: 'user', text: 'hi', status: 'final' } as never], 'u2'), null, 'no reply yet: no exchange');
  // A reply cut short is given as he heard it.
  assert.equal(exchangeBefore([{ id: 'u1', role: 'user', text: 'hi', status: 'final' } as never, { id: 'a1', role: 'assistant', generatedText: 'Hello there, how can I help?', heardText: 'Hello there', delivery: 'interrupted' } as never], 'u2')!.reply, 'Hello there [interrupted]');
  // What Apple's model is sent: the same instructions and schema; the exchange ahead of the message only on a follow-up.
  const sent: Array<Record<string, any>> = [];
  setNativeTransportForTests((async (_url: string, init?: { body?: string }) => {
    const body = JSON.parse(String(init?.body ?? '{}')); sent.push(body);
    return new Response(`${JSON.stringify({ t: 'result', result: { values: { ...QWEN, about_ty: false }, ms: 5, schemaValid: true }, receipt: { resultClass: 'ok', osBuild: 'fixture', ms: 5 } })}\n`, { status: 200 });
  }) as never);
  try {
    await appleDecide(GO); await appleDecide(GO, undefined, undefined, undefined, { said: ASKED, reply: OFFER });
  } finally { setNativeTransportForTests(null); }
  assert.equal(sent[0]!.args.prompt, GO, 'a turn that is not a follow-up sends the message alone');
  assert.equal(sent[1]!.args.prompt, decisionPrompt(GO, { said: ASKED, reply: OFFER }));
  assert.match(sent[1]!.args.prompt, /^The message continues this exchange \(context only\):\nTy said: What is new[^\n]*\nTia replied: [^\n]*check the web[^\n]*\n\nThe message: go ahead and do that$/);
  for (const b of sent) assert.equal(b.args.instructions, ROUTER_INSTRUCTIONS, 'the router text is unchanged');
  // v6.8.8.3 G4: the schema is the router's own, with or without the exchange (continues_topic moved to the facts call).
  assert.deepEqual(sent[0]!.args.schema, JSON.parse(JSON.stringify(ROUTER_SCHEMA)));
  assert.deepEqual(sent[1]!.args.schema, JSON.parse(JSON.stringify(ROUTER_SCHEMA)));
});

finishEvidenceSuite('v6.8.8 P1b — the fresh field, every turn judged by the typed decision, an honest answer about Ty · real hybrid brain and router, stand-in models');
