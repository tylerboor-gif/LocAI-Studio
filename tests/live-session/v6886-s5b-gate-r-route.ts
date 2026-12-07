// v6.8.8.6 session 5B, Gate R — R7 and R5: the request wording is n1a with four candidates (n1c, n1d; 6B C3: n1k, n1s), and "act for me" is
// one of three arrangements (6B C4: own-call is live; the errand pill stays as the explicit start). 6B also: the identity routings (C2)
// and the needs-fresh wordings (C1) of intents.ts, router.ts's about-her. Real modules: router/intents.ts
// (requestFieldFor, intentFieldFor, actForMeOf, requestOf), router/router.ts createTypedRouter under each arrangement with stub
// decide / facts / act calls, appleActCall against a scripted native transport, errands/armed.ts with a stepped clock, and the
// hybrid brain taking the errand pill's mark once with stub errand hooks. The pill on Today and beside the composer is
// tests/mounted-ui/v6886-s5b-errand-pill.tsx. Made-up sentences; every time is passed in; nothing reads today's date. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  ABOUT_HER_INTENT, ABOUT_HER_LINE, IDENTITY_ROUTINGS, LIVE_IDENTITY_ROUTING, LOCAI_HELP_WIDE_LINE, NEEDS_FRESH_WORDINGS, LIVE_NEEDS_FRESH, needsFreshFieldFor, KEEP_REQUEST, REQUEST_WORDING_CHOICES, keepAsked, DEFAULT_FAST_SET,
  ACT_ARRANGEMENTS, ACT_CALL, ACT_FIELD_AS_MEASURED, ACT_FIELD_NAME, ACT_REQUEST_CHOICE, ACT_REQUEST_LINE, ERRAND_INTENT, ERRAND_INTENT_LINE, INTENTS, LIVE_ACT_ARRANGEMENT, LIVE_REQUEST_WORDING,
  REQUESTS, REQUEST_FIELD, REQUEST_WORDINGS, ROUTER_SCHEMA, actForMeOf, intentFieldFor, requestFieldFor, requestOf, turnFactsSchema, validateTypedRoute, type ActArrangement,
} from '../../src/utils/tai/router/intents';
import { appleActCall, createTypedRouter, keywordIntent, type ActAsk, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { ERRAND_ARMED_MS, armErrand, errandArmed, errandArmedRevision, errandMissed, subscribeErrandArmed, takeErrandArmed } from '../../src/utils/tai/errands/armed';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ARRANGEMENTS: ActArrangement[] = ['request-choice', 'own-call', 'intent'];
const fieldNames = (s: { fields: readonly unknown[] }) => s.fields.map(f => (f as { name: string }).name);
const sentence = (t: string, from: string, to?: string) => t.slice(t.indexOf(from), to ? t.indexOf(to) : undefined);

/* ── intents.ts: the request wordings (R7) ── */
proves({ ...C, id: 'v6886.s5b.r7_the_wordings_are_n1a_live_n1c_n1d_n1k_and_n1s_sharing_n1as_other_sentences', sourceRef: 'router/intents.ts REQUEST_WORDINGS, LIVE_REQUEST_WORDING' }, () => {
  assert.deepEqual(Object.keys(REQUEST_WORDINGS), ['n1a', 'n1c', 'n1d', 'n1k', 'n1s'], 'n1 and n1b are retired; 6B C3 adds n1k and n1s'); assert.equal(LIVE_REQUEST_WORDING, 'n1a', 'n1a stays live until Ty\'s route-1 picks');
  const a = REQUEST_WORDINGS.n1a, parts = (t: string) => ({ head: sentence(t, 'What', ' none:'), none: sentence(t, 'none:', ' hold:'), resume: sentence(t, 'resume:', ' deeper:'), deeper: sentence(t, 'deeper:', ' qwen:'), qwen: sentence(t, 'qwen:', ' waiting:'), save: sentence(t, 'save:') });
  for (const w of ['n1c', 'n1d'] as const) {
    const t = REQUEST_WORDINGS[w]; assert.notEqual(t, a, `${w} differs from n1a`);
    assert.deepEqual(parts(t), parts(a), `${w}: the opening, none, resume, deeper, qwen and save sentences are n1a's, word for word`);
    assert.notEqual(sentence(t, 'hold:', ' resume:'), sentence(a, 'hold:', ' resume:'), `${w} describes hold in its own words`);
  }
  assert.equal(sentence(REQUEST_WORDINGS.n1d, 'waiting:', ' save:'), sentence(a, 'waiting:', ' save:'), 'n1d keeps n1a\'s waiting sentence'); assert.notEqual(sentence(REQUEST_WORDINGS.n1c, 'waiting:', ' save:'), sentence(a, 'waiting:', ' save:'), 'n1c words waiting its own way');
  assert.notEqual(REQUEST_WORDINGS.n1c, REQUEST_WORDINGS.n1d); for (const w of Object.values(REQUEST_WORDINGS)) for (const k of ['none: ', 'hold: ', 'resume: ', 'deeper: ', 'qwen: ', 'waiting: ', 'save: ']) assert.ok(w.includes(k), `every wording names ${k.trim()}`);
  assert.ok(!(REQUESTS as readonly string[]).includes('act'), '`act` is never a request the turn can make; it is a choice only under request-choice');
  // 6B C3: n1k adds a keep sentence after n1a's whole text; n1s widens only n1a's save sentence; neither changes anything else
  const k = REQUEST_WORDINGS.n1k, sv = REQUEST_WORDINGS.n1s;
  assert.ok(k.startsWith(`${a} keep: `), 'n1k is n1a word for word, then its keep sentence'); assert.equal(k.slice(a.length + 1).split('keep: ').length, 2, 'one keep sentence'); assert.match(k.slice(a.length + 1), /^keep: he asks her to remember something, or tells her a lasting fact about himself or his life to keep/);
  assert.match(k, /a question, or something that matters only for now, is none\.$/, 'the keep sentence says what is not a keep');
  assert.ok(!a.includes('keep:') && !REQUEST_WORDINGS.n1c.includes('keep:') && !REQUEST_WORDINGS.n1d.includes('keep:') && !sv.includes('keep:'), 'only n1k has a keep choice');
  const outsideSave = (t: string) => t.slice(0, t.indexOf('save:')); assert.equal(outsideSave(sv), outsideSave(a), 'n1s matches n1a outside its save sentence');
  assert.equal(sentence(a, 'save:'), 'save: he asks her to save this conversation, notes, a plan or a write-up.'); assert.equal(sentence(sv, 'save:'), 'save: he asks her to save this conversation, notes, a plan or a write-up, or to remember something he tells her about himself.');
  assert.ok(sv.startsWith(outsideSave(a)) && sv.length > a.length, 'the widening only adds'); assert.equal(sentence(sv, 'save:').startsWith(sentence(a, 'save:').slice(0, -1)), true, 'n1s keeps n1a\'s words in its save sentence');
  assert.equal(REQUEST_FIELD.description, REQUEST_WORDINGS.n1a, 'the live wording is n1a'); assert.notEqual(REQUEST_FIELD.description, k);
});

proves({ ...C, id: 'v6886.s5b.r5_requestFieldFor_adds_the_act_choice_only_under_request_choice_and_requestOf_reads_it_as_none', sourceRef: 'router/intents.ts requestFieldFor, REQUEST_FIELD, requestOf' }, () => {
  for (const w of Object.keys(REQUEST_WORDINGS) as Array<keyof typeof REQUEST_WORDINGS>) {
    const plain = requestFieldFor(w, null), own = w === 'n1k' ? [...REQUESTS, 'keep'] : [...REQUESTS];   // 6B C3: only n1k adds a choice (keep)
    assert.deepEqual(plain, { name: 'request', kind: 'enum', choices: own, description: REQUEST_WORDINGS[w] }, `${w}: with no arrangement the field is the wording and the requests (n1k also keep)`);
    for (const a of ['own-call', 'intent'] as const) assert.deepEqual(requestFieldFor(w, a), plain, `${w} under ${a}: the request field does not change (its question is asked elsewhere)`);
    const choice = requestFieldFor(w, 'request-choice');
    assert.deepEqual([...choice.choices], [...own, ACT_REQUEST_CHOICE], `${w}: request-choice adds act after the real requests (and the wording's own choice)`); assert.equal(choice.description, `${REQUEST_WORDINGS[w]} ${ACT_REQUEST_LINE}`, 'and its sentence after the wording');
    assert.ok(Object.isFrozen(plain) && Object.isFrozen(choice), 'frozen'); assert.notEqual(plain.choices, choice.choices);
  }
  assert.equal(ACT_REQUEST_CHOICE, 'act'); assert.match(ACT_REQUEST_LINE, /^act: he asks her to carry out a task for him herself, on his behalf/); assert.match(ACT_REQUEST_LINE, /a question, telling her something, a story or thanks is not\.$/, 'the sentence says what is not an act');
  assert.deepEqual(REQUEST_FIELD, requestFieldFor(LIVE_REQUEST_WORDING, LIVE_ACT_ARRANGEMENT), 'REQUEST_FIELD is the live wording under the live arrangement');
  assert.equal(REQUEST_FIELD.description, REQUEST_WORDINGS.n1a); assert.ok(!(REQUEST_FIELD.choices as readonly string[]).includes('act'), 'with none live (6C K1) the facts call is never offered act');
  for (const r of REQUESTS) assert.equal(requestOf({ request: r }), r, `${r} is read as itself`);
  assert.equal(requestOf({ request: 'keep' }), 'keep', '6B C3: keep is read as itself (a choice only under n1k)'); assert.equal(requestOf({ request: 'Keep' }), 'none');
  assert.deepEqual(Object.keys(REQUEST_WORDING_CHOICES), ['n1k']); assert.deepEqual([...REQUEST_WORDING_CHOICES.n1k!], [KEEP_REQUEST]); assert.equal(KEEP_REQUEST, 'keep');
  for (const w of ['n1a', 'n1c', 'n1d', 'n1s'] as const) assert.ok(!(requestFieldFor(w, null).choices as readonly string[]).includes('keep'), `${w} has no keep choice: requestFieldFor('n1k') adds keep and no other wording does`);
  for (const v of [{ request: 'act' }, { request: 'sing' }, { request: 'ACT' }, { request: null }, {}, null, undefined, 'act', 7]) assert.equal(requestOf(v), 'none', `${JSON.stringify(v)} reads as none: act is no request`);
});

proves({ ...C, id: 'v6886.s5b.r5_intentFieldFor_adds_errand_only_under_intent_and_the_live_schema_is_unchanged', sourceRef: 'router/intents.ts intentFieldFor, ROUTER_SCHEMA, ERRAND_INTENT' }, () => {
  assert.equal(ERRAND_INTENT, 'errand'); assert.ok(!(INTENTS as readonly string[]).includes('errand'), 'errand is not a routing intent');
  const plain = intentFieldFor(null); assert.deepEqual(plain, { name: 'intent', kind: 'enum', choices: [...INTENTS], description: 'What Ty wants. Use unknown when unsure.' }, 'no arrangement: the field as it was before 5B');
  for (const a of ['request-choice', 'own-call'] as const) assert.deepEqual(intentFieldFor(a), plain, `${a} leaves the intent field as it was`);
  const errand = intentFieldFor('intent'); assert.deepEqual([...errand.choices], [...INTENTS, 'errand'], 'errand comes after the real intents'); assert.equal(errand.description, `What Ty wants. ${ERRAND_INTENT_LINE} Use unknown when unsure.`);
  assert.match(ERRAND_INTENT_LINE, /^errand: he asks her to carry out a task for him herself, on his behalf/);
  assert.equal(ERRAND_INTENT_LINE.slice('errand: '.length), ACT_REQUEST_LINE.slice('act: '.length), 'one definition of an errand, whichever way it is asked');
  assert.equal(ACT_CALL.schema.fields[0]!.description, `True when ${ACT_REQUEST_LINE.slice('act: '.length)}`, 'and in the own call too');
  assert.deepEqual(ROUTER_SCHEMA.fields[0], intentFieldFor(LIVE_ACT_ARRANGEMENT), 'the routing schema\'s intent field is the live arrangement\'s'); assert.deepEqual(ROUTER_SCHEMA.fields[0], plain, 'with none live (6C K1) the intent field is unchanged');
  // 6B C2: the identity routings. about-her adds an intent of its own after the real ones (and errand); locai-help-wide widens locai-help's sentence and adds none
  assert.deepEqual([...IDENTITY_ROUTINGS], ['about-her', 'locai-help-wide']); assert.equal(LIVE_IDENTITY_ROUTING, null, 'neither is live until Ty\'s route-1 picks'); assert.equal(ABOUT_HER_INTENT, 'about-her'); assert.ok(!(INTENTS as readonly string[]).includes('about-her'), 'about-her is not a routing intent of the fast set');
  assert.ok(!(DEFAULT_FAST_SET as readonly string[]).includes('about-her') && !(DEFAULT_FAST_SET as readonly string[]).includes('locai-help'), 'outside the fast set');
  assert.deepEqual(intentFieldFor(null, null), plain, 'none: the field as before');
  const her = intentFieldFor(null, 'about-her'); assert.deepEqual([...her.choices], [...INTENTS, 'about-her']); assert.equal(her.description, `What Ty wants. ${ABOUT_HER_LINE} Use unknown when unsure.`);
  const wide = intentFieldFor(null, 'locai-help-wide'); assert.deepEqual([...wide.choices], [...INTENTS], 'locai-help-wide adds no choice'); assert.equal(wide.description, `What Ty wants. ${LOCAI_HELP_WIDE_LINE} Use unknown when unsure.`);
  const herErrand = intentFieldFor('intent', 'about-her'); assert.deepEqual([...herErrand.choices], [...INTENTS, 'errand', 'about-her'], 'with the errand intent: errand first, then about-her'); assert.equal(herErrand.description, `What Ty wants. ${ERRAND_INTENT_LINE} ${ABOUT_HER_LINE} Use unknown when unsure.`);
  const wideErrand = intentFieldFor('intent', 'locai-help-wide'); assert.deepEqual([...wideErrand.choices], [...INTENTS, 'errand']); assert.equal(wideErrand.description, `What Ty wants. ${ERRAND_INTENT_LINE} ${LOCAI_HELP_WIDE_LINE} Use unknown when unsure.`);
  for (const a of ['request-choice', 'own-call'] as const) { assert.deepEqual(intentFieldFor(a, 'about-her'), her, `${a} with about-her is about-her alone`); assert.deepEqual(intentFieldFor(a, 'locai-help-wide'), wide); }
  assert.match(ABOUT_HER_LINE, /^about-her: a question about Tia herself: who or what she is, her name, who made her, what she can do\.$/); assert.match(LOCAI_HELP_WIDE_LINE, /^locai-help: questions about LocAI, how to use it, or about Tia herself/);
  assert.equal(validateTypedRoute({ intent: 'errand', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }).ok, false, 'a decision that says errand is not a valid routing decision: the router maps it to unknown first');
});

proves({ ...C, id: 'v6886.s5b.r5_the_turn_facts_have_no_act_field_and_the_own_call_and_the_field_as_measured_are_fixed', sourceRef: 'router/intents.ts turnFactsSchema, ACT_CALL, ACT_FIELD_AS_MEASURED, ACT_ARRANGEMENTS, LIVE_ACT_ARRANGEMENT (null, 6C K1; own-call in 6B C4)' }, () => {
  assert.deepEqual([...ACT_ARRANGEMENTS], ARRANGEMENTS); assert.equal(LIVE_ACT_ARRANGEMENT, null, '6C K1: none is live, errands start from the pill (own-call was live in 6B C4: it read a trip question as act-for-me, tai-mxdntxji)');
  assert.deepEqual(fieldNames(turnFactsSchema(false)), ['request']); assert.deepEqual(fieldNames(turnFactsSchema(true)), ['request', 'continues_topic']); assert.equal(turnFactsSchema(false).name, 'TaiTurnFacts');
  assert.equal(ACT_FIELD_NAME, 'act_for_me'); assert.equal(ACT_CALL.schema.name, 'TaiTurnAct'); assert.deepEqual(ACT_CALL.schema.fields.map(f => [f.name, f.kind]), [['act_for_me', 'boolean']]); assert.match(ACT_CALL.instructions, /Say whether he gives her a task to carry out for him\.$/);
  assert.ok(Object.isFrozen(ACT_CALL) && Object.isFrozen(ACT_CALL.schema) && Object.isFrozen(ACT_CALL.schema.fields));
  // the field as Ty's last route-1 measured it (a1), kept only for route-1's raw answers
  assert.deepEqual(ACT_FIELD_AS_MEASURED, { name: 'act_for_me', kind: 'boolean', description: 'True when Ty asks Tia to do a task for him herself, on his behalf, rather than to answer him. False when he asks how to do something, asks a question, tells her something or tells a story.' });
});

proves({ ...C, id: 'v6886.s5b.r5_actForMeOf_reads_only_the_arrangement_in_use', sourceRef: 'router/intents.ts actForMeOf' }, () => {
  const facts = { act: { request: 'act' }, none: { request: 'none' }, bool: { request: 'none', act_for_me: true } }, call = { yes: { act_for_me: true }, no: { act_for_me: false }, str: { act_for_me: 'true' }, one: { act_for_me: 1 } };
  const route = { errand: { intent: 'errand' }, other: { intent: 'small-talk' } };
  // request-choice: the facts' request is `act`; nothing else counts
  const rc = (o: Record<string, unknown>) => actForMeOf((o.facts ?? null) as never, { arrangement: 'request-choice', act: o.act, route: o.route });
  assert.equal(rc({ facts: facts.act }), true); assert.equal(rc({ facts: facts.none }), false); assert.equal(rc({ facts: facts.bool }), false, 'a boolean in the facts is no act'); assert.equal(rc({ facts: facts.none, act: call.yes, route: route.errand }), false, 'the own call and the errand intent do not count here');
  // own-call: the call's boolean is true
  const oc = (o: Record<string, unknown>) => actForMeOf((o.facts ?? null) as never, { arrangement: 'own-call', act: o.act, route: o.route });
  assert.equal(oc({ act: call.yes }), true); assert.equal(oc({ act: call.no }), false); assert.equal(oc({ act: call.str }), false, 'only a real true'); assert.equal(oc({ act: call.one }), false); assert.equal(oc({ act: null }), false, 'a failed call'); assert.equal(oc({ facts: facts.act, route: route.errand }), false, 'the request and the intent do not count here');
  // intent: the decision's intent is errand
  const ic = (o: Record<string, unknown>) => actForMeOf((o.facts ?? null) as never, { arrangement: 'intent', act: o.act, route: o.route });
  assert.equal(ic({ route: route.errand }), true); assert.equal(ic({ route: route.other }), false); assert.equal(ic({ route: null }), false); assert.equal(ic({ facts: facts.act, act: call.yes, route: route.other }), false, 'the request and the own call do not count here');
  // none live: nothing is an act, however the model answered
  assert.equal(actForMeOf(facts.act, { arrangement: null, act: call.yes, route: route.errand }), false, 'null: with no arrangement on no answer is an act');
  assert.equal(actForMeOf(facts.act, { arrangement: undefined, act: call.yes, route: route.errand }), false, '6C K1: undefined reads the live arrangement, none: no answer is an act');
  assert.equal(actForMeOf(facts.act), false, 'no options: the live arrangement (none), with no call answer'); assert.equal(actForMeOf(facts.act, {}), false); assert.equal(actForMeOf(facts.none, { act: call.yes }), false, 'options without an arrangement: the live one (none)'); assert.equal(actForMeOf(facts.none, { arrangement: 'own-call', act: call.yes }), true, 'an explicit own-call still reads the call\'s boolean');
  for (const junk of [null, undefined, 'act', 7, [], {}]) for (const a of ARRANGEMENTS) assert.equal(actForMeOf(junk, { arrangement: a, act: junk, route: junk }), false, `${JSON.stringify(junk)} under ${a} is not an act`);
});

/* ── router.ts: createTypedRouter under each arrangement ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const CTX = { turnIndex: 1, currentTurnId: 'r1' } as unknown as TaiResponderContext;
const TEXT = 'Find my Chicago trip';
type Values = Record<string, unknown>;
function rig(o: { arrangement?: ActArrangement | null; decide?: Values | Error; facts?: Values | Error; act?: Values | Error | null; actAsk?: ActAsk } = {}) {
  const calls = { decide: 0, facts: 0, act: 0 }, records: Array<Record<string, any>> = [], actArgs: Array<[string, AbortSignal | undefined]> = [];
  const decide: Decide = (async () => { calls.decide++; if (o.decide instanceof Error) throw o.decide; return { values: { ...BASE, ...(o.decide ?? {}) }, ms: 3 }; }) as Decide;
  const facts: Facts = (async () => { calls.facts++; if (o.facts instanceof Error) throw o.facts; return { values: { request: 'none', ...(o.facts ?? {}) }, ms: 2 }; }) as Facts;
  const act: ActAsk = o.actAsk ?? (async (prompt, signal) => { calls.act++; actArgs.push([prompt, signal]); if (o.act instanceof Error) throw o.act; return { values: (o.act ?? { act_for_me: false }) as Values, ms: 4 }; });
  const route = createTypedRouter({ ...(o.arrangement !== undefined ? { actArrangement: o.arrangement } : {}), decide, facts, act, rules: async () => ({ rules: [] }) as never, record: d => { records.push(d); } });
  return { calls, records, actArgs, ask: (text = TEXT, state: Record<string, unknown> = {}) => route(text, CTX, { appleReady: true, ...state } as never) };
}

await provesAsync({ ...C, id: 'v6886.s5b.r5_the_live_arrangement_is_own_call_and_none_on_makes_no_turn_an_act', sourceRef: 'router/router.ts createTypedRouter (actArrangement default LIVE_ACT_ARRANGEMENT = null, 6C K1; own-call is still built and asked for by name)' }, async () => {
  const live = rig({ arrangement: 'own-call', facts: { request: 'act' }, act: { act_for_me: true } }), d = await live.ask();   // own-call by name (it is no longer the default)
  assert.equal(d.actForMe, true, 'own-call by name: the own call decides, and its true is an act'); assert.equal(d.request, 'none', '`act` from the facts is read as none'); assert.equal(live.calls.act, 1, 'the own call is asked, beside the decision'); assert.equal(d.tier, 'apple-model'); assert.equal(live.records.at(-1)!.typed.actForMe, true);
  const stay = rig({ arrangement: 'own-call', facts: { request: 'act' }, decide: { intent: 'errand' }, act: { act_for_me: false } }), y = await stay.ask(); assert.equal(y.actForMe, undefined, 'the own call said false: no act, whatever the request or the intent said');
  const dflt = rig({ facts: { request: 'act' }, decide: { intent: 'errand' }, act: { act_for_me: true } }), df = await dflt.ask();
  assert.equal(df.actForMe, undefined, '6C K1: by default (none live) nothing the three calls say makes an act'); assert.equal(dflt.calls.act, 0, 'the own call is not asked by default'); assert.equal(df.schemaValid, true); assert.equal(df.tier, 'apple-model');
  const explicit = rig({ arrangement: null, facts: { request: 'act' }, decide: { intent: 'errand' }, act: { act_for_me: true } }), e = await explicit.ask();
  assert.equal(e.actForMe, undefined, 'nothing the three calls say makes an act when no arrangement is on'); assert.equal(explicit.calls.act, 0); assert.equal(e.schemaValid, true, 'an `errand` intent is still read, as unknown, and is no schema failure'); assert.equal(e.tier, 'apple-model');
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_request_choice_reads_act_from_the_facts_request_as_actForMe_and_the_request_stays_none', sourceRef: 'router/router.ts createTypedRouter (request-choice: facts request act → actForMe, requestOf none)' }, async () => {
  const yes = rig({ arrangement: 'request-choice', facts: { request: 'act' }, act: { act_for_me: true } }), d = await yes.ask();
  assert.equal(d.actForMe, true); assert.equal(d.request, 'none', 'request none: an act is no hold, no deeper seat, no save'); assert.equal(d.tier, 'apple-model'); assert.equal(d.answer, 'apple', 'the turn is routed as the decision says (a light quick-fact)');
  assert.equal(yes.records.at(-1)!.typed.actForMe, true, 'the decision record carries it'); assert.equal(yes.records.at(-1)!.typed.request, 'none'); assert.equal(yes.calls.act, 0, 'request-choice asks nothing beside the facts');
  assert.equal(yes.calls.decide, 1); assert.equal(yes.calls.facts, 1);
  for (const request of ['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume']) { const r = rig({ arrangement: 'request-choice', facts: { request } }), x = await r.ask(); assert.equal(x.actForMe, undefined, `${request} is no act`); assert.equal(x.request, request, `${request} is still read as itself`); }
  const failed = rig({ arrangement: 'request-choice', facts: new Error('facts failed') }), f = await failed.ask(); assert.equal(f.actForMe, undefined, 'a failed facts call is never an act'); assert.equal(f.tier, 'apple-model', 'the decision itself still stands');
  const junk = rig({ arrangement: 'request-choice', facts: { request: 'Act' } }), j = await junk.ask(); assert.equal(j.actForMe, undefined, 'only the exact choice counts');
  const gone = rig({ arrangement: 'request-choice', decide: new Error('decision failed'), facts: { request: 'act' } }), g = await gone.ask(); assert.equal(g.tier, 'keyword-fallback', 'without a typed decision the turn is not an apple-model turn (the hybrid starts no errand on it)');
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_own_call_asks_beside_the_decision_and_the_facts_and_reads_its_boolean', sourceRef: 'router/router.ts createTypedRouter (own-call: act asked in the same allSettled)' }, async () => {
  // the three calls start before any of them answers: the own call adds no wait of its own
  const order: string[] = []; let open: () => void = () => {}; const gate = new Promise<void>(r => { open = r; });
  const decide: Decide = (async () => { order.push('decide:start'); await gate; order.push('decide:end'); return { values: BASE, ms: 1 }; }) as Decide;
  const facts: Facts = (async () => { order.push('facts:start'); await gate; return { values: { request: 'none' }, ms: 1 }; }) as Facts;
  const act: ActAsk = async (prompt, signal) => { order.push(`act:start:${prompt}:${signal === CTX.signal}`); await gate; order.push('act:end'); return { values: { act_for_me: true }, ms: 1 }; };
  const route = createTypedRouter({ actArrangement: 'own-call', decide, facts, act, rules: async () => ({ rules: [] }) as never, record: () => {} });
  const pending = route(TEXT, CTX, { appleReady: true } as never); await new Promise(r => setTimeout(r, 20));
  assert.deepEqual(order.slice().sort(), [`act:start:${TEXT}:true`, 'decide:start', 'facts:start'].sort(), 'all three have started and none has answered: they overlap');
  open(); const d = await pending; assert.equal(d.actForMe, true); assert.ok(order.includes('act:end'));
  // the boolean
  const yes = rig({ arrangement: 'own-call', act: { act_for_me: true } }), y = await yes.ask(); assert.equal(y.actForMe, true); assert.deepEqual(yes.actArgs.map(a => a[0]), [TEXT], 'the call gets his words'); assert.equal(yes.records.at(-1)!.typed.actForMe, true);
  for (const [why, act] of [['false', { act_for_me: false }], ['a string', { act_for_me: 'true' }], ['a number', { act_for_me: 1 }], ['absent', {}], ['an act rejected', new Error('act failed')]] as const) { const r = rig({ arrangement: 'own-call', act: act as Values | Error }), x = await r.ask(); assert.equal(x.actForMe, undefined, `${why} is no act`); assert.equal(x.tier, 'apple-model', `${why}: the turn is still routed`); assert.equal(r.calls.act, 1); }
  const beside = rig({ arrangement: 'own-call', facts: { request: 'act' }, decide: { intent: 'errand' }, act: { act_for_me: false } }), b = await beside.ask(); assert.equal(b.actForMe, undefined, 'under own-call the request and the intent do not make an act'); assert.equal(b.request, 'none');
  // asked only where the typed decision is: not for Ty's explicit commands, nor when Apple is unavailable
  const qwen = rig({ arrangement: 'own-call', act: { act_for_me: true } }), q = await qwen.ask('Ask Qwen about the trip'); assert.equal(q.tier, 'rules'); assert.equal(qwen.calls.act, 0); assert.equal(q.actForMe, undefined);
  const down = rig({ arrangement: 'own-call', act: { act_for_me: true } }), n = await down.ask(TEXT, { appleReady: false }); assert.equal(n.tier, 'keyword-fallback'); assert.equal(down.calls.act, 0, 'no Apple, no own call'); assert.equal(n.actForMe, undefined);
  for (const a of ['request-choice', 'intent'] as const) { const r = rig({ arrangement: a, act: { act_for_me: true } }); await r.ask(); assert.equal(r.calls.act, 0, `${a} asks no own call`); }
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_intent_reads_errand_from_the_decision_as_actForMe_and_routes_the_turn_as_unknown', sourceRef: 'router/router.ts createTypedRouter (intent: errand → actForMe, validateTypedRoute sees unknown)' }, async () => {
  const kw = keywordIntent(TEXT), want = kw === 'unknown' ? 'unknown' : kw, from = kw === 'unknown' ? 'model' : 'fallback';
  const yes = rig({ arrangement: 'intent', decide: { intent: 'errand' }, act: { act_for_me: true }, facts: { request: 'act' } }), d = await yes.ask();
  assert.equal(d.actForMe, true); assert.equal(d.schemaValid, true, 'errand is not a schema failure'); assert.equal(d.tier, 'apple-model'); assert.equal(d.intent, want, 'routed as unknown (the keyword rules may stand in for an abstaining model, as for any unknown)'); assert.equal(d.intentFrom, from);
  assert.equal(d.request, 'none', 'the facts\' act is not read here'); assert.equal(yes.records.at(-1)!.typed.actForMe, true); assert.equal(yes.records.at(-1)!.typed.intent, want); assert.equal(yes.calls.act, 0, 'no own call');
  const no = rig({ arrangement: 'intent', decide: { intent: 'small-talk' } }), x = await no.ask(); assert.equal(x.actForMe, undefined); assert.equal(x.intent, 'small-talk', 'a real intent is routed as itself');
  // an errand intent under another arrangement is still routed as unknown and never an act
  for (const a of ['request-choice', 'own-call', null] as const) { const r = rig({ arrangement: a, decide: { intent: 'errand' }, act: { act_for_me: false } }), z = await r.ask(); assert.equal(z.actForMe, undefined, `${a}: not an act`); assert.equal(z.schemaValid, true, `${a}: not a schema failure`); assert.equal(z.intent, want); }
  // a value that is no intent at all is still a schema failure (Qwen answers)
  const bad = rig({ arrangement: 'intent', decide: { intent: 'sing' } }), s = await bad.ask(); assert.equal(s.schemaValid, false); assert.equal(s.actForMe, undefined); assert.equal(s.answer, 'qwen');
});

await provesAsync({ ...C, id: 'v6886.s6b.c2_about_her_is_routed_as_locai_help_goes_deep_whatever_the_fast_set_or_pin_and_says_why', sourceRef: 'router/router.ts createTypedRouter (aboutHer: validated as locai-help, deep, RouteDecision.aboutHer; 6B C2)' }, async () => {
  const rules = (rs: Array<{ intent: string; pin: 'apple' | 'qwen' | 'deep' | null; demoted: boolean }>) => (async () => ({ thresholds: { minSamples: 1, demoteRate: 1, windowTurns: 1 }, rules: rs.map(r => ({ ...r, updatedAt: 1, reason: null })), changes: [] }) as never);
  const make = (decideValues: Values, rs: Parameters<typeof rules>[0] = []) => {
    const records: Array<Record<string, any>> = [];
    const route = createTypedRouter({ actArrangement: null, decide: (async () => ({ values: { ...BASE, ...decideValues }, ms: 3 })) as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 2 })) as Facts, rules: rules(rs), record: d => { records.push(d); } });
    return { records, ask: (text = 'Who are you?') => route(text, CTX, { appleReady: true } as never) };
  };
  // a light, fast turn that would be Apple's: about-her still goes deep, is read as locai-help and is marked
  const her = make({ intent: 'about-her' }), d = await her.ask();
  assert.equal(d.answer, 'qwen', 'a question about her is the deep seat\'s, not the light seat\'s'); assert.equal(d.intent, 'locai-help', 'validated as locai-help'); assert.equal(d.aboutHer, true); assert.equal(d.schemaValid, true); assert.equal(d.tier, 'apple-model');
  assert.match(String(d.reason), /^A question about her \(the typed decision read it\): the deep seat answers, not the light seat\.$/); assert.equal(her.records.at(-1)!.typed.aboutHer, true, 'the decision record carries it'); assert.equal(her.records.at(-1)!.typed.intent, 'locai-help');
  // whatever the fast set: even with locai-help pinned to Apple, and with a rule that demotes nothing
  const pinned = make({ intent: 'about-her' }, [{ intent: 'locai-help', pin: 'apple', demoted: false }]), p = await pinned.ask(); assert.equal(p.answer, 'qwen', 'a pin to Apple does not hold it back'); assert.equal(p.aboutHer, true);
  const deepPin = make({ intent: 'about-her' }, [{ intent: 'locai-help', pin: 'deep', demoted: false }]), q = await deepPin.ask(); assert.equal(q.answer, 'qwen'); assert.match(String(q.reason), /A question about her/, 'her reason, not the pin\'s');
  // not about her: locai-help itself is unchanged and unmarked; a pin to Apple still holds for it
  const help = make({ intent: 'locai-help' }, [{ intent: 'locai-help', pin: 'apple', demoted: false }]), h = await help.ask('How do I start a Hub job in LocAI?'); assert.equal(h.aboutHer, undefined, 'locai-help is not marked'); assert.equal(h.answer, 'apple', 'a pin to Apple holds for an ordinary locai-help turn'); assert.equal('aboutHer' in help.records.at(-1)!.typed, false);
  const small = make({ intent: 'small-talk' }), sm = await small.ask('Good morning.'); assert.equal(sm.aboutHer, undefined); assert.equal(sm.answer, 'apple', 'must not change: an ordinary light turn is still Apple\'s');
  // a made-up value is still a schema failure
  const bad = make({ intent: 'about-hers' }), b = await bad.ask(); assert.equal(b.schemaValid, false); assert.equal(b.aboutHer, undefined);
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_appleActCall_asks_the_typed_call_alone_with_his_words', sourceRef: 'router/router.ts appleActCall (native transport stub)' }, async () => {
  const sent: Array<Record<string, any>> = [];
  setNativeTransportForTests((async (url: string, init?: { body?: string }) => {
    const body = JSON.parse(String(init?.body ?? '{}')); sent.push({ url, ...body });
    return new Response(`${JSON.stringify({ t: 'result', result: { values: { act_for_me: true }, ms: 77 }, receipt: { resultClass: 'ok', osBuild: 'fixture', ms: 77 } })}\n`, { status: 200 });
  }) as never);
  try {
    const r = await appleActCall(TEXT);
    assert.deepEqual(r, { values: { act_for_me: true }, ms: 77 }); assert.equal(sent.length, 1); assert.equal(sent[0]!.url, '/launcher/tai/native/invoke');
    assert.deepEqual([sent[0]!.app, sent[0]!.module, sent[0]!.op], ['senses', 'appleModel', 'decide']);
    assert.deepEqual(sent[0]!.args, { prompt: TEXT, instructions: ACT_CALL.instructions, schema: JSON.parse(JSON.stringify(ACT_CALL.schema)), temperature: 0 }, 'his words alone (no exchange), the own call\'s instructions and schema, temperature 0');
  } finally { setNativeTransportForTests(null); }
});

/* ── errands/armed.ts ── */
const T0 = 1_000_000;   // a made-up instant; every time below is T0 plus a step
proves({ ...C, id: 'v6886.s5b.r5_the_errand_mark_is_taken_once_and_expires_after_ten_minutes', sourceRef: 'errands/armed.ts armErrand, errandArmed, takeErrandArmed, ERRAND_ARMED_MS' }, () => {
  armErrand(false, T0); assert.equal(ERRAND_ARMED_MS, 10 * 60_000, 'ten minutes');
  assert.equal(errandArmed(T0), false, 'nothing pressed: not armed'); assert.equal(takeErrandArmed(T0), false);
  armErrand(true, T0);
  assert.equal(errandArmed(T0), true); assert.equal(errandArmed(T0 + 1), true); assert.equal(errandArmed(T0 + ERRAND_ARMED_MS - 1), true, 'one millisecond before the end');
  assert.equal(errandArmed(T0 + ERRAND_ARMED_MS), false, 'at ten minutes the mark is gone'); assert.equal(errandArmed(T0 + ERRAND_ARMED_MS + 60_000), false);
  assert.equal(errandArmed(T0 + 5_000), true, 'reading it does not take it'); assert.equal(errandArmed(T0 + 5_000), true);
  assert.equal(takeErrandArmed(T0 + 5_000), true, 'the next message takes it'); assert.equal(takeErrandArmed(T0 + 5_000), false, 'once: the second message is not an errand'); assert.equal(errandArmed(T0 + 5_000), false, 'taking clears it');
  // an expired mark is not taken, and taking it clears it
  armErrand(true, T0); assert.equal(takeErrandArmed(T0 + ERRAND_ARMED_MS), false, 'expired: the message is not an errand'); assert.equal(errandArmed(T0 + 1), false, 'and the stale mark is gone');
  // pressing again takes it back; pressing again later starts the ten minutes anew
  armErrand(true, T0); armErrand(false, T0 + 1); assert.equal(errandArmed(T0 + 2), false); assert.equal(takeErrandArmed(T0 + 2), false);
  armErrand(true, T0); armErrand(true, T0 + 6 * 60_000); assert.equal(errandArmed(T0 + 12 * 60_000), true, 'pressed again at six minutes: ten minutes from then'); assert.equal(errandArmed(T0 + 16 * 60_000), false);
  armErrand(false, T0);
});

proves({ ...C, id: 'v6886.s5b.r5_the_errand_mark_tells_its_subscribers_and_a_bad_listener_breaks_nothing', sourceRef: 'errands/armed.ts subscribeErrandArmed, errandArmedRevision' }, () => {
  armErrand(false, T0); const seen: string[] = []; const rev0 = errandArmedRevision();
  const off = subscribeErrandArmed(() => { seen.push(`a${errandArmed(T0) ? 1 : 0}`); }), off2 = subscribeErrandArmed(() => { throw new Error('a listener that throws'); }), off3 = subscribeErrandArmed(() => { seen.push('c'); });
  armErrand(true, T0); assert.deepEqual(seen, ['a1', 'c'], 'every listener is told, the throwing one in the middle included'); assert.equal(errandArmed(T0), true, 'a throwing listener never breaks the mark'); assert.equal(errandArmedRevision(), rev0 + 1);
  assert.equal(takeErrandArmed(T0), true); assert.deepEqual(seen, ['a1', 'c', 'a0', 'c'], 'taking it tells them too'); assert.equal(errandArmedRevision(), rev0 + 2);
  assert.equal(takeErrandArmed(T0), false); assert.deepEqual(seen, ['a1', 'c', 'a0', 'c'], 'taking nothing tells no one'); assert.equal(errandArmedRevision(), rev0 + 2, 'and does not change the revision');
  armErrand(true, T0); armErrand(false, T0); assert.deepEqual(seen.slice(4), ['a1', 'c', 'a0', 'c'], 'pressing and taking it back each tell them');
  off(); off3(); armErrand(true, T0); assert.deepEqual(seen.length, 8, 'an unsubscribed listener hears nothing more'); off2(); armErrand(false, T0);
});

/* ── hybridBrain.ts: the errand pill's mark, read once per turn ── */
const user = (id: string, text = 'x') => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text, status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;
type Hooks = NonNullable<Parameters<typeof createHybridBrain>[0]['errand']>;
function hooks(o: Partial<{ follows: boolean; revise: string | null; start: string | null | Error }> = {}) {
  const log = { follows: 0, revise: [] as string[], start: [] as string[] };
  const h: Hooks = { follows: () => { log.follows++; return o.follows === true; }, revise: async t => { log.revise.push(t); return o.revise ?? null; }, start: async t => { log.start.push(t); if (o.start instanceof Error) throw o.start; return o.start ?? null; } };
  return { h, log };
}
function brainRig(o: { errand?: Hooks | null; armed?: () => boolean; missed?: () => boolean; withArmed?: boolean } = {}) {
  const seen = { apple: 0, qwen: 0, decide: 0, lookups: 0 };
  const decide: Decide = (async () => { seen.decide++; return { values: BASE, ms: 2 }; }) as Decide;
  const facts: Facts = (async () => ({ values: { request: 'none' }, ms: 2 })) as Facts;
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => null, discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { seen.apple++; c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const qwen = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { seen.qwen++; return 'Qwen answers.'; } };
  const hybrid = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide, facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never,
    qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, ...(o.errand !== undefined ? { errand: o.errand } : {}), ...(o.armed ? { errandArmed: o.armed } : {}), ...(o.missed ? { errandMissed: o.missed } : {}) });
  return { seen, ready: () => hybrid.prepare!(new AbortController().signal), ask: async (text: string, history: TaiTurnV1[] = []) => { const routes: Array<Record<string, any>> = [], texts: string[] = []; const out = await (hybrid as unknown as TaiResponder).respond(text, { turnIndex: history.length + 1, history, currentTurnId: 'u2', sessionId: 'r-brain', origin: 'typed', onRoute: (r: never) => { routes.push(r); }, onText: (t: string) => { texts.push(t); }, freshLookup: async () => { seen.lookups++; return null; } } as never); return { out, routes, texts }; } };
}

await provesAsync({ ...C, id: 'v6886.s5b.r5_the_pill_makes_his_next_message_an_errand_once_before_routing', sourceRef: 'brains/hybridBrain.ts errand start on takeErrandArmed (the default), ahead of the decision' }, async () => {
  armErrand(false);
  const { h, log } = hooks({ start: 'I found your Chicago trip.' }), r = brainRig({ errand: h }); await r.ready();
  // not pressed: an ordinary turn
  const plain = await r.ask('What is the capital of France?'); assert.equal(plain.out, 'Apple answers.'); assert.deepEqual(log.start, [], 'without the pill no errand starts'); assert.equal(r.seen.decide, 1);
  // pressed: his next message is the errand, her line answers it, the router is never asked
  armErrand(true); assert.equal(errandArmed(), true);
  const t = await r.ask('Find my Chicago trip');
  assert.deepEqual(log.start, ['Find my Chicago trip'], 'the errand hook got his words'); assert.equal(t.out, 'I found your Chicago trip.'); assert.deepEqual(t.texts, ['I found your Chicago trip.']); assert.equal(r.seen.decide, 1, 'before routing: the router was not asked for this message'); assert.equal(r.seen.qwen, 0);
  assert.ok(t.routes.some(x => x.answeredBy === 'none' && x.tier === 'rules' && /errand pill/i.test(String(x.reason))), `the route says the pill started it: ${JSON.stringify(t.routes)}`);
  assert.equal(errandArmed(), false, 'the mark was taken');
  // the second message is not an errand
  const again = await r.ask('And how is the weather there?'); assert.equal(again.out, 'Apple answers.'); assert.deepEqual(log.start, ['Find my Chicago trip'], 'one errand, one mark'); assert.equal(r.seen.decide, 2);
  // while pressed, his errand comes ahead of "is this the answer to her errand question"
  const f = hooks({ follows: true, revise: 'Revised.', start: 'Started.' }), rf = brainRig({ errand: f.h }); await rf.ready(); armErrand(true);
  const s = await rf.ask('Book parking in Chicago', [user('u1')]); assert.equal(s.out, 'Started.'); assert.equal(f.log.follows, 0, 'the pill is read first'); assert.deepEqual(f.log.revise, []);
  armErrand(false);
});

await provesAsync({ ...C, id: 'v6886.s5b.r5_the_pill_is_read_once_per_turn_and_a_hook_that_declines_or_fails_ends_the_turn_with_her_asking', sourceRef: 'brains/hybridBrain.ts opts.errandArmed (read once), errand start null or throwing (session 6B E4: no longer goes on as any turn)' }, async () => {
  // opts.errandArmed is read exactly once for a turn, whatever the hook answers
  const ASK = "I couldn't tell what errand you want from that. What would you like me to do?";
  for (const [why, start] of [['an errand line', 'Started.'], ['null', null], ['an error', new Error('store down')]] as const) {
    let reads = 0; const { h, log } = hooks({ start }), r = brainRig({ errand: h, armed: () => { reads++; return true; }, missed: () => true }); await r.ready();
    const t = await r.ask('Find my Chicago trip'); assert.equal(reads, 1, `${why}: the mark is read once`); assert.deepEqual(log.start, ['Find my Chicago trip']);
    // E4 (session 6B): a pressed pill whose message held no errand (null) or could not be read (an error) is never answered as any turn: she asks
    assert.equal(t.out, typeof start === 'string' ? start : ASK, `${why}: ${typeof start === 'string' ? 'her line answers' : 'she asks what he wants done'}`);
    assert.deepEqual([r.seen.decide, r.seen.apple, r.seen.qwen, r.seen.lookups], [0, 0, 0, 0], `${why}: no router decision, no model reply, no web lookup`);
    assert.equal(log.follows, 0, `${why}: the turn ended; it is not read against an open errand`);
    assert.ok(t.routes.every(x => x.answeredBy === 'none'), `${why}: answered by none: ${JSON.stringify(t.routes)}`);
  }
  // not armed: the hook is not asked
  let reads = 0; const n = hooks({ start: 'never' }), r2 = brainRig({ errand: n.h, armed: () => { reads++; return false; } }); await r2.ready();
  assert.equal((await r2.ask('Hello there')).out, 'Apple answers.'); assert.equal(reads, 1); assert.deepEqual(n.log.start, [], 'not armed: no errand');
  // errand hooks off: the mark is never an errand
  const off = brainRig({ errand: null, armed: () => true }); await off.ready(); assert.equal((await off.ask('Find my Chicago trip')).out, 'Apple answers.', 'null hooks: off even when pressed');
  armErrand(false);
});

/* ── session 6B (E4): the pill's mark survives a missed read once ── */
proves({ ...C, id: 'v6886.s6b.e4_errandMissed_brings_the_mark_back_with_its_press_time_once', sourceRef: 'errands/armed.ts errandMissed, takeErrandArmed, armErrand' }, () => {
  const rev0 = errandArmedRevision();
  // nothing taken: nothing comes back
  armErrand(false, T0); assert.equal(errandMissed(T0), false, 'no mark was taken'); armErrand(true, T0); assert.equal(errandMissed(T0 + 1), false, 'a mark that is only pressed (not taken by a message) is not "missed"'); assert.equal(errandArmed(T0 + 1), true, 'and is left as it was');
  // first miss: the mark comes back, once, with the original press time
  armErrand(true, T0); assert.equal(takeErrandArmed(T0 + 5_000), true); assert.equal(errandArmed(T0 + 5_000), false, 'the message took it');
  assert.equal(errandMissed(T0 + 5_000), true, 'the first miss: it stays for his next message'); assert.equal(errandArmed(T0 + 5_001), true, 'the mark is back');
  assert.equal(errandArmed(T0 + ERRAND_ARMED_MS - 1), true, 'still on one millisecond before ten minutes after the PRESS'); assert.equal(errandArmed(T0 + ERRAND_ARMED_MS), false, 'it ends ERRAND_ARMED_MS after the press, not after the miss (the press time, not a fresh ten minutes)');
  assert.ok(errandArmedRevision() > rev0, 'subscribers (the pills) are told it came back');
  // the next message takes it again; a second miss ends it
  assert.equal(takeErrandArmed(T0 + 20_000), true); assert.equal(errandMissed(T0 + 20_000), false, 'a second miss ends it'); assert.equal(errandArmed(T0 + 20_001), false, 'and the mark is gone'); assert.equal(takeErrandArmed(T0 + 20_001), false, 'the third message is an ordinary turn');
  assert.equal(errandMissed(T0 + 20_002), false, 'and a miss with nothing taken stays false');
  // a miss after a take that came in past the time: nothing to bring back
  armErrand(true, T0); assert.equal(takeErrandArmed(T0 + ERRAND_ARMED_MS), false, 'expired'); assert.equal(errandMissed(T0 + ERRAND_ARMED_MS), false, 'an expired press is not brought back');
  // taken in time, missed only after the ten minutes since the press: ends
  armErrand(true, T0); assert.equal(takeErrandArmed(T0 + ERRAND_ARMED_MS - 1), true); assert.equal(errandMissed(T0 + ERRAND_ARMED_MS), false, 'the miss was read past ten minutes after the press: it ends'); assert.equal(errandArmed(T0 + ERRAND_ARMED_MS), false);
  // a message taken just before the end brings the mark back with so little left that the next message finds it gone
  armErrand(true, T0); assert.equal(takeErrandArmed(T0 + ERRAND_ARMED_MS - 10), true); assert.equal(errandMissed(T0 + ERRAND_ARMED_MS - 5), true); assert.equal(takeErrandArmed(T0 + ERRAND_ARMED_MS + 1), false, 'the next message past the end finds no mark');
  // armErrand resets: a fresh press has its own one retry; pressing it off takes the retry away
  armErrand(true, T0); takeErrandArmed(T0 + 1); errandMissed(T0 + 1); takeErrandArmed(T0 + 2); assert.equal(errandMissed(T0 + 2), false, 'used up');
  armErrand(true, T0 + 100); assert.equal(takeErrandArmed(T0 + 101), true); assert.equal(errandMissed(T0 + 101), true, 'pressed again: one retry again');
  armErrand(false, T0 + 102); assert.equal(errandArmed(T0 + 103), false, 'pressed off while it was back: gone'); assert.equal(errandMissed(T0 + 103), false, 'nothing left to miss');
  armErrand(true, T0 + 200); takeErrandArmed(T0 + 201); armErrand(false, T0 + 202); assert.equal(errandMissed(T0 + 203), false, 'taking it back after it was taken leaves no retry');
  armErrand(false, T0);
});

const TURN1 = 'my Chicago trip on the practice site, central lot.', TURN2 = 'Book parking for my Chicago trip on the practice site central lot';
await provesAsync({ ...C, id: 'v6886.s6b.e4_a_marked_message_with_no_errand_asks_and_the_next_message_is_read_as_the_errand', sourceRef: 'brains/hybridBrain.ts errandMissed (session 6B E4), errands/armed.ts' }, async () => {
  // Ty's 12-06 session: the clipped first message, then the full sentence. The clock is stepped; the real armed.ts runs.
  let clock = T0 + 1_000; const answers: Array<string | null> = [null, 'Started the Chicago errand.'];
  const { h, log } = hooks(); h.start = async t => { log.start.push(t); return answers.shift() ?? null; };
  const r = brainRig({ errand: h, armed: () => takeErrandArmed(clock), missed: () => errandMissed(clock) }); await r.ready();
  armErrand(true, T0);
  const first = await r.ask(TURN1);
  assert.deepEqual(log.start, [TURN1], 'his words went to the errand read'); assert.equal(first.out, "I couldn't tell what errand you want from that. What would you like me to do?"); assert.deepEqual(first.texts, [first.out]);
  assert.ok(first.routes.some(x => x.answeredBy === 'none'), `answeredBy none: ${JSON.stringify(first.routes)}`); assert.ok(first.routes.every(x => x.answeredBy === 'none'), 'and by nothing else');
  assert.deepEqual([r.seen.decide, r.seen.apple, r.seen.qwen, r.seen.lookups], [0, 0, 0, 0], 'no web lookup, no model reply, no router decision for the clipped message');
  assert.equal(errandArmed(clock), true, 'the mark is back for the next message');
  clock += 30_000;
  const second = await r.ask(TURN2, [user('u1', TURN1)]);
  assert.deepEqual(log.start, [TURN1, TURN2], 'the next message is passed to the errand read'); assert.equal(second.out, 'Started the Chicago errand.'); assert.equal(r.seen.decide, 0); assert.equal(errandArmed(clock), false, 'the errand started: the mark is gone');
  // a second miss ends the mark: "I still couldn't tell", then an ordinary turn
  armErrand(true, T0); answers.push(null, null); clock = T0 + 2_000;
  const m1 = await r.ask(TURN1), m2 = await r.ask(TURN1);
  assert.match(m1.out, /^I couldn't tell what errand you want/); assert.equal(m2.out, "I still couldn't tell what errand you want, so I've left it. Press Start an errand when you want me to take one on.");
  assert.equal(errandArmed(clock), false, 'ended'); assert.deepEqual([r.seen.decide, r.seen.lookups], [0, 0]);
  const plain = await r.ask('What is the capital of France?'); assert.equal(plain.out, 'Apple answers.', 'the third message is an ordinary turn'); assert.equal(r.seen.decide, 1);
  // pressed more than ten minutes before the second message: the mark is gone and that message is an ordinary turn
  armErrand(true, T0); answers.push(null); clock = T0 + 1_000; await r.ask(TURN1); clock = T0 + ERRAND_ARMED_MS;
  const late = await r.ask(TURN2); assert.equal(late.out, 'Apple answers.', 'ten minutes after the press the mark has ended'); assert.deepEqual(log.start.slice(-1), [TURN1], 'the errand read was not asked again');
  armErrand(false);
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate R: request wordings n1a, n1c, n1d; act for me by arrangement (request-choice, own-call, intent), none live; the errand pill\'s mark taken once');
