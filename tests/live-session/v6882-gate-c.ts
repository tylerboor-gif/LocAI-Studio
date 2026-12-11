// v6.8.8.2 Gate C (TypeScript): a late decision waited for (C1), today's date on every path (C1), host text never read back
// as history (C2), a reply that is only a bracketed note caught (C3), the settle cap (C6), a promise recorded not rewritten
// (C7), and the check-up's Qwen instructions (C8). Real modules; the models are stand-ins. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide } from '../../src/utils/tai/router/router';
import { lightDateLine, deliveredText } from '../../src/utils/tai/brains/appleBrain';
import { buildCloudPrompt } from '../../src/utils/tai/brains/cloudPrompt';
import { qwenHistory } from '../../src/utils/tai/qwenResponder';
import { carryThread } from '../../src/utils/tai/memory/thread';
import { withTriggerNotices } from '../../src/utils/tai/triggers/nextConversation';
import { isAside, nonAnswer, createReplyGate } from '../../src/utils/tai/router/conversation';
import { withJobs, jobStats, resetJobStatsForTests } from '../../src/utils/tai/jobs/conversation';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { evalsRun, setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
// v6.8.8.8 s3 (A0): the private cloud is live on deep brain first with its tools, so this test (about the on-device decision and the
// split arrangement, with the deep brain's tools off) holds that arrangement, the replay's "On-device decision first".
setArrangementForRun({ arrangement: 'split', deepTools: false });

const C = { claim: 'v6882.gate_c' as never, evidence: 'production-behavior' as const };
const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/* ── C1: a decision that missed the hold is waited for, up to the cap ── */
type Values = { intent: string; fast_lane_ok: boolean; needs_fresh_information: boolean; reasoning_depth: string; needs_frontier: boolean; about_ty?: boolean };
const BASE: Values = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const FRESH: Values = { ...BASE, needs_fresh_information: true };
const QWEN: Values = { intent: 'unknown', fast_lane_ok: false, needs_fresh_information: false, reasoning_depth: 'moderate', needs_frontier: false };
const APPLE_SAID = 'Apple guessed a date.', QWEN_SAID = 'Qwen answered it.', WEB = 'Looking that up. The Steelers play on Sunday [W1].';
function rig(o: { values: Values; decideMs: number; holdMs: number; capMs: number; appleMs?: number }) {
  const decide: Decide = async () => { await wait(o.decideMs); return { values: { ...o.values }, ms: o.decideMs } as never; };
  const asked = { apple: 0, qwen: 0 }, lookups: Array<Record<string, unknown>> = [];
  let lastRef: { sessionId: string; key: string } | null = null;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [] as string[], summarize: async () => ({ summary: '', ms: 0 }),
    lastReplyRef: () => lastRef, discardReply: () => {},
    respond: async (_t: string, c: TaiResponderContext) => { asked.apple++; await wait(o.appleMs ?? 10); c.onText?.(APPLE_SAID); lastRef = { sessionId: 's', key: APPLE_SAID }; return APPLE_SAID; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {},
    respond: async (_t: string, c: TaiResponderContext) => { asked.qwen++; c.onText?.(QWEN_SAID); return QWEN_SAID; } };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, rules: async () => ({ rules: [] }) as never, record: () => {} }),
    hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: o.holdMs, lateDecisionCapMs: o.capMs });
  const ask = async (text: string) => {
    const routes: Array<Record<string, any>> = [], heard: string[] = [];
    const freshLookup = async (d: Record<string, unknown>) => { lookups.push(d); return WEB; };
    const out = await brain.respond(text, { turnIndex: 1, history: [], currentTurnId: 'u1', sessionId: 's', onRoute: (r: never) => routes.push(r), onText: (d: string) => heard.push(d), freshLookup } as never);
    await wait(o.decideMs + 20);   // let a decision that never landed in time settle
    return { out, heard: heard.join(''), routes, route: Object.assign({}, ...routes) as Record<string, any> };
  };
  return { ask, asked, lookups, ready: () => brain.prepare!(new AbortController().signal) };
}
const LATE = { holdMs: 20, capMs: 200, decideMs: 80 };
await provesAsync({ ...C, id: 'v6882.c1.a_late_fresh_decision_runs_the_lookup_and_apples_guess_is_never_shown', sourceRef: 'hybridBrain.respond: late decision waited for (lateDecisionCapMs) → freshLookup' }, async () => {
  const r = rig({ ...LATE, values: FRESH }); await r.ready();
  const a = await r.ask('Who won the Pittsburgh Pirates game last night?');
  assert.equal(r.lookups.length, 1, 'the lookup ran'); assert.equal(r.lookups[0]!.needsFreshInformation, true);
  assert.equal(a.out, WEB, 'the lookup’s text is the answer');
  assert.ok(!a.heard.includes(APPLE_SAID), 'Apple’s speculative answer was never emitted');
  assert.ok(Number(a.route.decisionWaitedMs) > 0, 'the route says how long the decision was waited for');
  assert.notEqual(a.route.decisionLate, true); assert.equal(r.asked.qwen, 0);
});
await provesAsync({ ...C, id: 'v6882.c1.the_steelers_turn_runs_a_lookup_when_its_decision_is_late', sourceRef: 'hybridBrain.respond late decision (turn apple-r1-aa4rci)' }, async () => {
  const r = rig({ ...LATE, values: FRESH }); await r.ready();
  const a = await r.ask('When do the Pittsburgh Steelers play next?');
  assert.equal(r.lookups.length, 1, 'a lookup ran'); assert.equal(a.out, WEB); assert.ok(!a.heard.includes(APPLE_SAID));
  assert.ok(Number(a.route.decisionWaitedMs) > 0);
});
await provesAsync({ ...C, id: 'v6882.c1.a_late_qwen_decision_hands_over_to_qwen', sourceRef: 'hybridBrain.respond late decision → answer qwen' }, async () => {
  const r = rig({ ...LATE, values: QWEN }); await r.ready();
  const a = await r.ask('Explain how a heat pump moves heat.');
  assert.equal(a.out, QWEN_SAID); assert.equal(a.route.answeredBy, 'qwen'); assert.equal(r.asked.qwen, 1); assert.equal(r.lookups.length, 0);
  assert.ok(!a.heard.includes(APPLE_SAID), 'Apple’s answer was dropped unshown');
  assert.ok(Number(a.route.decisionWaitedMs) > 0); assert.notEqual(a.route.decisionLate, true);
});
await provesAsync({ ...C, id: 'v6882.c1.a_decision_slower_than_the_cap_leaves_apples_answer_standing', sourceRef: 'hybridBrain.respond: never lands within the cap → decisionLate' }, async () => {
  const r = rig({ holdMs: 20, capMs: 200, decideMs: 400, values: FRESH }); await r.ready();
  const a = await r.ask('When do the Pittsburgh Steelers play next?');
  assert.equal(a.out, APPLE_SAID); assert.equal(a.route.decisionLate, true); assert.equal(a.route.decisionWaitedMs, undefined);
  assert.equal(r.lookups.length, 0, 'no lookup on a decision that never landed in time');
  await wait(250);
});
await provesAsync({ ...C, id: 'v6883.g0.a_decision_that_lands_after_the_cap_records_its_intent_on_the_turn', sourceRef: 'hybridBrain.respond: decisionLate → the landed decision\'s intent via onRoute (v6.8.8.3 G0.2 item 3)' }, async () => {
  const intents = (a: { routes: Array<Record<string, any>> }) => a.routes.map((x, i) => ({ x, i })).filter(({ x }) => x.intent === 'quick-fact');
  // after the cap: the turn is answered from the held placeholder (no intent on it), then a route event carries the late intent
  const r = rig({ holdMs: 20, capMs: 200, decideMs: 400, values: { ...FRESH, intent: 'quick-fact' } }); await r.ready();
  const a = await r.ask('When do the Pittsburgh Steelers play next?');
  assert.equal(a.out, APPLE_SAID); assert.equal(a.route.decisionLate, true);
  const held = a.routes.findIndex(x => x.decisionLate === true);
  assert.ok(held >= 0); assert.equal(a.routes[held]!.intent, undefined, 'the held placeholder carries no intent');
  const late = intents(a);
  assert.equal(late.length, 1, 'the landed decision\'s intent is emitted once'); assert.ok(late[0]!.i > held, 'after the held decision');
  assert.deepEqual(Object.keys(late[0]!.x), ['intent'], 'only the intent: nothing else of the late decision rewrites the turn');
  assert.equal(a.route.answeredBy, 'apple'); assert.equal(r.lookups.length, 0, 'the answer already given is not redone');
  // a decision that lands inside the cap carries its own intent: no second event
  const inside = rig({ holdMs: 20, capMs: 200, decideMs: 80, values: { ...FRESH, intent: 'quick-fact' } }); await inside.ready();
  const b = await inside.ask('When do the Pittsburgh Steelers play next?');
  assert.equal(intents(b).length, 1); assert.notEqual(b.route.decisionLate, true);
  assert.ok(Object.keys(intents(b)[0]!.x).length > 1, 'that one is the whole decision\'s facts, not a lone intent');
});

/* ── C1: today's date on every answering path ── */
proves({ ...C, id: 'v6882.c1.every_light_and_cloud_prompt_carries_the_date_line', sourceRef: 'appleBrain.lightDateLine; cloudPrompt.buildCloudPrompt dateLine' }, () => {
  const line = lightDateLine('What is 12 plus 30?');
  assert.ok(line.length > 0, 'a sum still gets the date line'); assert.match(line, /by Ty's Mac clock/);
  const p = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T' });
  assert.match(p.text, /by Ty's Mac clock/);
  assert.match(buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', dateLine: 'TODAY-LINE' }).text, /TODAY-LINE/, 'a given line is used');
});

/* ── C2: host text is never given back to a model as history ── */
const at = 1_700_000_000_000;
const REMINDER = 'Time to water the ficus.';
const user = (id: string, text: string): TaiTurnV1 => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: at, updatedAt: at, revisions: 0 });
const reply = (id: string, text: string, route?: Record<string, unknown>): TaiTurnV1 => ({ id, role: 'assistant', responseId: id, source: 'qwen-apple', generatedText: text, heardText: text, heardMs: 0, delivery: 'heard', startedAt: at, updatedAt: at, ...(route ? { route } : {}) } as unknown as TaiTurnV1);
const modelOf = (text: string, host: { leadChars?: number }) => text.slice(host.leadChars ?? 0).trimStart();
const ANSWER = 'The kick sits two dB too loud.';
const withReminder = reply('a1', `${REMINDER}\n\n${ANSWER}`, { answeredBy: 'qwen', host: { kind: 'reminder', leadChars: `${REMINDER}\n\n`.length } });
const hostOnly = reply('a2', 'Your brief: three meetings today.', { answeredBy: 'none', host: { kind: 'status', whole: true } });
await provesAsync({ ...C, id: 'v6882.c2.a_reminder_before_her_answer_is_not_carried_into_the_next_conversation', sourceRef: 'memory/thread.ts carryThread → hostText.modelTurn' }, async () => {
  const prior = { sessionId: 'prev', mode: 'qwen-apple', endedAt: at, restrictionsKnown: true,
    turns: [user('u1', 'Is the kick too loud?'), withReminder, user('u2', 'Any updates?'), hostOnly] };
  const t = carryThread(prior, null, at + 60_000)!;
  const all = t.turns.map(x => x.role === 'user' ? x.text : x.generatedText).join('\n');
  assert.ok(!all.includes(REMINDER), 'the reminder is not carried'); assert.ok(all.includes(ANSWER), 'her answer is');
  assert.ok(!all.includes('three meetings'), 'a host-only reply is not carried at all');
  assert.ok(!t.turns.some(x => x.id === 'carried:a2'));
  assert.ok(t.turns.some(x => x.id === 'carried:a1'));
});
proves({ ...C, id: 'v6882.c2.apple_qwen_and_the_cloud_prompt_leave_the_reminder_out', sourceRef: 'appleBrain.deliveredText; qwenResponder.qwenHistory; cloudPrompt.buildCloudPrompt' }, () => {
  assert.equal(deliveredText(withReminder), ANSWER); assert.equal(deliveredText(hostOnly), '');
  const history = [user('u1', 'Is the kick too loud?'), withReminder, user('u2', 'Any updates?'), hostOnly, user('u3', 'And the snare?')];
  const q = qwenHistory(history, 'u3', null).messages.map(m => String(m.content)).join('\n');
  assert.ok(!q.includes(REMINDER) && !q.includes('three meetings'), 'Qwen’s history'); assert.ok(q.includes(ANSWER));
  const cloud = buildCloudPrompt({ lane: 'apple-cloud', persona: 'P', turn: 'T', history }).text;
  assert.ok(!cloud.includes(REMINDER) && !cloud.includes('three meetings'), 'the cloud prompt'); assert.ok(cloud.includes(ANSWER));
});
await provesAsync({ ...C, id: 'v6882.c2.the_trigger_wrapper_reports_the_host_fact', sourceRef: 'triggers/nextConversation.ts withTriggerNotices → onRoute host' }, async () => {
  const brain = { source: 'qwen-local', label: 'q', respond: async () => 'It is sunny.' } as unknown as TaiResponder;
  const notice = (id: string, kind: string, text: string) => ({ id, triggerId: `t-${id}`, name: id, at: 1, headline: text, text, kind });
  const run = async (n: ReturnType<typeof notice>, say: string) => {
    const routes: Array<Record<string, any>> = [];
    const out = await withTriggerNotices(brain, { notices: async () => [n], consume: async () => undefined, present: async () => undefined, waitMs: 500 }).respond(say, { turnIndex: 1, onRoute: (r: never) => routes.push(r), onText: () => {} } as TaiResponderContext);
    return { out, host: routes.map(r => r.host).filter(Boolean) };
  };
  // A reminder before an unrelated answer: the first leadChars characters are LocAI's.
  const lead = await run(notice('n1', 'reminder', 'Please rotate the laundry.'), 'What is the weather?');
  assert.equal(lead.out, 'Reminder: Please rotate the laundry.\n\nIt is sunny.', 'v6.8.8.6 B5: LocAI\'s block is "Reminder: …" (old: the bare text)');
  assert.deepEqual(lead.host, [{ kind: 'reminder', leadChars: 'Reminder: Please rotate the laundry.\n\n'.length }]);
  assert.equal(modelOf(lead.out, lead.host[0]), 'It is sunny.');
  // A notice-only reply (a greeting): the whole reply is LocAI's.
  const whole = await run(notice('n2', 'reminder', 'Please rotate the laundry.'), 'Hello TAI');
  assert.equal(whole.out, 'Please rotate the laundry.');
  assert.deepEqual(whole.host, [{ kind: 'reminder', whole: true }]);
});

/* ── C3: a reply that is only a bracketed note ── */
proves({ ...C, id: 'v6882.c3.isAside_and_nonAnswer_judge_the_form', sourceRef: 'router/conversation.ts isAside, nonAnswer' }, () => {
  assert.equal(isAside('(No information available at the moment. Please check later.)'), true);
  assert.equal(isAside('[Looking this up.]'), true);
  assert.equal(isAside('(Sure.) Here it is.'), false);
  assert.equal(nonAnswer('Give me a second.', '(No information available.)', { sentinel: true, currentFacts: true })?.kind, 'aside');
  assert.equal(nonAnswer('Give me a second.', '(No information available.)', { sentinel: true, currentFacts: true, only: 'hand-ups' }), null);
});
proves({ ...C, id: 'v6882.c3.the_reply_gate_holds_an_opening_bracket_and_catches_an_aside', sourceRef: 'router/conversation.ts createReplyGate' }, () => {
  const out: string[] = [];
  const g = createReplyGate({ question: 'Give me a second.', sentinel: true, currentFacts: true, emit: d => out.push(d) });
  g.push('(No info'); g.push('rmation.)');
  assert.deepEqual(out, [], 'nothing was emitted'); assert.equal(g.end('')?.kind, 'aside');
  const out2: string[] = [];
  const g2 = createReplyGate({ question: 'Give me a second.', sentinel: true, currentFacts: true, emit: d => out2.push(d) });
  g2.push('(Sure.) Here it is.'); g2.end('');
  assert.equal(out2.join(''), '(Sure.) Here it is.', 'a reply with more than the bracket is released');
});

/* ── C6: retired in v6.8.8.4 Gate A (the page's 1,400 ms provisional cap is gone; LocAI Voice settles: v6884-turn-native tt5, v6884-turn-taking p1) ── */

/* ── C7: a promise is recorded, never rewritten ── */
await provesAsync({ ...C, id: 'v6882.c7.an_unbacked_promise_streams_unchanged_and_is_recorded', sourceRef: 'jobs/conversation.withJobs → promiseUnbacked' }, async () => {
  resetJobStatsForTests();
  const q = createJobQueue({ now: () => 1, set: () => 1, clear: () => {}, persist: () => {} });
  const WORDS = "The ferry leaves at nine. I'll let you know if that changes.";
  const inner = { source: 'qwen-apple', label: 'x', streaming: true, respond: async (_t: string, c: TaiResponderContext) => { for (const d of WORDS.match(/.{1,6}/g) ?? []) c.onText?.(d); return WORDS; } } as unknown as TaiResponder;
  const shown: string[] = [], routes: Array<Record<string, unknown>> = [];
  const out = await withJobs(inner, { queue: q }).respond('When is the ferry?', { turnIndex: 1, currentTurnId: 'c7-none', sessionId: 's', onText: d => { shown.push(d); }, onRoute: (r: never) => routes.push(r) } as TaiResponderContext);
  assert.equal(out, WORDS); assert.equal(shown.join(''), WORDS);
  assert.ok(routes.some(r => r.promiseUnbacked === true), 'the route records it'); assert.equal(jobStats.promisesCaught, 1);
});

/* ── C8 (TS side): a check-up with Qwen carries Qwen's real instructions ── */
await provesAsync({ ...C, id: 'v6882.c8.evalsRun_sends_qwen_instructions_when_qwen_is_a_subject', sourceRef: 'insights/client.ts evalsRun' }, async () => {
  const bodies: Array<Record<string, any>> = [];
  setInsightsTransportForTests((async (_u: RequestInfo | URL, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body ?? '{}'))); return new Response(JSON.stringify({ runId: 'r1', state: 'running', size: 'quick', engine: 'fixture', done: 0 }), { status: 200 }); }) as typeof fetch);
  try {
    await evalsRun({ size: 'quick', subjects: ['apple', 'qwen'] });
    assert.equal(bodies[0]!.qwenInstructions?.label, 'production-new');
    assert.ok(String(bodies[0]!.qwenInstructions?.text ?? '').length > 0);
    await evalsRun({ size: 'quick', subjects: ['apple'] });
    assert.equal(bodies[1]!.qwenInstructions, undefined, 'not sent when Qwen is not a subject');
  } finally { setInsightsTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8.2 Gate C (TypeScript) — a late decision waited for, today’s date everywhere, host text never history, bracketed asides caught, promises recorded not rewritten · stand-in models');
