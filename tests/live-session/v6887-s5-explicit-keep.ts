// v6.8.8.7 session 5, Gates F9, F10 and F13 (app side): when Ty asks her to keep something her remember tool carries his ask to
// the keeper, a keep that did not happen is said in LocAI's own plain line at the end of the reply (host-marked, never hers),
// the same fact is carried once per conversation, and the wait tool always sets the hold. Real memory/keepTold.ts, turn/deepTools.ts
// runDeepTool, hostText.ts and sessionProtocol.ts's reducer, router/commandRead.ts; fake deps and a fake seat; made-up facts; no
// clock, no network, no model. $0.
// Proves: keepThisTurn sends `explicit` only with `asked`; remember sends explicit:true to the keep dep; a refused keep ends the reply
// with "Keeping that didn't happen: <why>." in plain words, routes host { kind: status, tailChars } equal to that line's length and
// says it through onText; the same fact again (case, spacing or punctuation aside) is not sent to the keeper again (kept: already;
// not kept: refused asked-before), while late and failed keeps are not noted; notKeptLine says one plain sentence per reason with
// no code words; two response.route events on one reply merge LocAI's marks, and the model is given only her words (heard text
// cut where the tail begins); the tools' rule says once for each thing; wait always routes hold by none, with or without her words, before it returns;
// the command read is off by default and his trial switch turns it on (R4).   v6.9.1 s1: off again by default (Gate C).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { keepThisTurn, notKeptLine, whyNotKept, askedBefore, noteAsked, resetKeepToldForTests, type KeptTurn } from '../../src/utils/tai/memory/keepTold';
import { runDeepTool, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): what remember is for stands in the memory tool; the rule beside the tools no longer names it.
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { modelTurn, withoutHost } from '../../src/utils/tai/hostText';
import { newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiSessionMode, type TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { commandReadNow } from '../../src/utils/tai/router/commandRead';
import { readCommandsFirst } from '../../src/utils/tai/router/router';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: JSON.stringify(args) });
const FACT = "Ty's brother's name is Oswin.";

/** One conversation's run of runDeepTool: the keep dep answers with `outcome` (and counts its calls). */
function rig(outcome: Partial<KeptTurn> & Pick<KeptTurn, 'outcome'> = { outcome: 'kept', memoryId: 'mem-1' }) {
  const keeps: Array<Record<string, unknown>> = [], routes: Array<Record<string, any>> = [], said: string[] = [], seatCtx: TaiResponderContext[] = [], log: string[] = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return 'Seat says.'; } } as unknown as TaiResponder;
  const deps: DeepToolDeps = {
    keep: (async (o: Record<string, unknown>) => { keeps.push(o); return { line: outcome.outcome === 'kept' ? 'Kept: Oswin.' : 'Not kept.', ...outcome }; }) as never,
    hold: (async () => { log.push('hold'); return { line: 'One moment.', outcome: 'said' }; }) as never,
  };
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t) } as unknown as TaiResponderContext;
  const run = (calls: DeepToolCall[], words = '', text = 'Remember that my brother is Oswin.') => runDeepTool({ text, words, calls, context, seat, deps });
  return { keeps, routes, said, seatCtx, log, run };
}
const reset = () => resetKeepToldForTests();

await provesAsync({ ...C, id: 'v6887.s5.f9.keepThisTurn_sends_explicit_only_with_asked', sourceRef: 'memory/keepTold.ts keepThisTurn (explicit && asked)' }, async () => {
  reset();
  const seen: Array<Record<string, unknown>> = [], call2 = (async (_t: unknown, o: Record<string, unknown>) => { seen.push(o); return { kept: null, refused: 'not-worth-keeping' }; }) as never;
  await keepThisTurn({ sessionId: 's', turnId: 't1', text: FACT, asked: true, explicit: true, prior: null, call: call2 });
  await keepThisTurn({ sessionId: 's', turnId: 't2', text: FACT, asked: true, prior: null, call: call2 });
  await keepThisTurn({ sessionId: 's', turnId: 't3', text: FACT, asked: false, explicit: true, prior: { id: 'm', text: 'Ty likes tea.' }, call: call2 });
  assert.equal(seen[0]!.explicit, true, 'asked and explicit: sent'); assert.equal('explicit' in seen[1]!, false, 'asked, not explicit: not sent');
  assert.equal('explicit' in seen[2]!, false, 'a correction read (not asked) never sends it'); assert.equal(seen[2]!.correctOnly, true);
});

await provesAsync({ ...C, id: 'v6887.s5.f9.remember_sends_explicit_and_a_refused_keep_ends_with_locais_own_plain_line', sourceRef: 'turn/deepTools.ts runDeepTool remember; memory/keepTold.ts notKeptLine' }, async () => {
  reset();
  const r = rig({ outcome: 'not-kept', refused: 'not-in-the-owners-words' });
  const out = await r.run([call('remember', { fact: FACT })], 'Okay, noted.');
  assert.equal(r.keeps.length, 1); assert.equal(r.keeps[0]!.explicit, true, 'the keep dep is told he asked'); assert.equal(r.keeps[0]!.asked, true); assert.equal(r.keeps[0]!.text, FACT);
  const why = notKeptLine({ outcome: 'not-kept', refused: 'not-in-the-owners-words' })!;
  assert.match(why, /^Keeping that didn't happen: .+\.$/); assert.equal(out, `Okay, noted. ${why}`, 'her words, then LocAI\'s line');
  const host = r.routes.find(x => x.host?.tailChars)?.host; assert.deepEqual(host, { kind: 'status', tailChars: why.length }, 'the tail is marked as LocAI\'s, by its length');
  assert.deepEqual(r.said, [` ${why}`], 'onText got the line'); assert.equal(out.endsWith(why), true);
  assert.ok(r.routes.some(x => x.kept?.outcome === 'not-kept' && x.kept.refused === 'not-in-the-owners-words'));
  // no words from her: the seat is told it was not kept, and the line still follows
  reset(); const n = rig({ outcome: 'not-kept', refused: 'explicit-only:health' });
  const out2 = await n.run([call('remember', { fact: 'Ty has a checkup in spring.' })]);
  const why2 = notKeptLine({ outcome: 'not-kept', refused: 'explicit-only:health' })!;
  assert.equal(out2, `Seat says. ${why2}`); assert.equal(n.seatCtx.length, 1); assert.match(String(n.seatCtx[0]!.kept), /not kept|did not keep/i, 'the seat is told it was not kept');
  // kept: no line, no tail mark
  reset(); const k = rig(); assert.equal(await k.run([call('remember', { fact: FACT })], 'Got it.'), 'Got it.'); assert.ok(!k.routes.some(x => x.host)); assert.deepEqual(k.said, []);
});

await provesAsync({ ...C, id: 'v6887.s5.f9.the_same_fact_in_one_conversation_is_not_carried_to_the_keeper_again', sourceRef: 'memory/keepTold.ts askedBefore, noteAsked; turn/deepTools.ts runDeepTool remember (asked-before, already)' }, async () => {
  reset();
  const r = rig({ outcome: 'not-kept', refused: 'not-worth-keeping' });
  await r.run([call('remember', { fact: FACT })], 'Okay.');
  const again = await r.run([call('remember', { fact: "ty's brother's NAME is oswin" })], '');
  assert.equal(r.keeps.length, 1, 'case and punctuation aside, the keeper is not asked again');
  assert.ok(r.routes.some(x => x.kept?.outcome === 'not-kept' && x.kept.refused === 'asked-before'), 'reported as not kept, asked-before');
  assert.equal(again, 'Seat says.'); assert.match(String(r.seatCtx.at(-1)!.kept), /not kept/i, 'the seat is told');
  assert.equal(await r.run([call('remember', { fact: 'Ty’s brother’s name is Oswin' })], 'Fine.'), 'Fine.', 'with her words, hers');
  assert.equal(r.keeps.length, 1);
  // a kept fact repeated reports already, with the memory
  reset(); const k = rig({ outcome: 'kept', memoryId: 'mem-9' });
  await k.run([call('remember', { fact: FACT })], 'Got it.'); await k.run([call('remember', { fact: FACT })], 'Got it again.');
  assert.equal(k.keeps.length, 1); assert.ok(k.routes.some(x => x.kept?.outcome === 'already' && x.kept.memoryId === 'mem-9'));
  // another conversation, and another fact, still ask
  const other = rig(); (other.run as unknown as never); assert.equal(askedBefore('s-2', FACT), null); assert.equal(askedBefore('s-1', 'Ty likes tea.'), null);
  await k.run([call('remember', { fact: 'Ty likes green tea.' })], 'Ok.'); assert.equal(k.keeps.length, 2, 'a different fact asks the keeper');
});

await provesAsync({ ...C, id: 'v6887.s5.f9.a_late_or_failed_keep_is_not_noted_and_a_retry_asks_the_keeper_again', sourceRef: 'memory/keepTold.ts noteAsked (late, failed, no-correction not noted)' }, async () => {
  for (const outcome of ['late', 'failed'] as const) {
    reset(); const r = rig({ outcome });
    const out = await r.run([call('remember', { fact: FACT })], 'On it.');
    assert.equal(out, `On it. ${notKeptLine({ outcome })}`, `${outcome}: LocAI says so in its line`);
    assert.equal(askedBefore('s-1', FACT), null, `${outcome} is not noted`);
    await r.run([call('remember', { fact: FACT })], 'Again.'); assert.equal(r.keeps.length, 2, `${outcome}: a retry calls the keeper again`);
  }
  reset(); noteAsked('s', FACT, { outcome: 'no-correction' }); assert.equal(askedBefore('s', FACT), null);
  noteAsked('s', FACT, { outcome: 'corrected', memoryId: 'm1' }); assert.deepEqual(askedBefore('s', FACT), { kept: true, memoryId: 'm1' });
  noteAsked(undefined, FACT, { outcome: 'kept' }); assert.equal(askedBefore(undefined, FACT), null, 'no conversation, nothing noted');
});

proves({ ...C, id: 'v6887.s5.f9.notKeptLine_is_one_plain_sentence_per_reason_with_no_code_words', sourceRef: 'memory/keepTold.ts whyNotKept, notKeptLine' }, () => {
  const reasons = ['explicit-only:health', 'explicit-only:money', 'explicit-only:other-person', 'explicit-only:mail', 'not-worth-keeping', 'category:small-talk', 'text-length', 'not-in-the-owners-words', 'invented-specific', 'not-distilled', 'fragment', 'wordless', 'model-unavailable', 'interrupted', 'scripted-run', 'asked-before', 'something-new'];
  const seen = new Set<string>();
  for (const refused of reasons) {
    const line = notKeptLine({ outcome: 'not-kept', refused })!;
    assert.match(line, /^Keeping that didn't happen: [^.]+\.$/, `${refused}: one sentence`);
    assert.doesNotMatch(line, /explicit-only|not-worth|category:|text-length|owners-words|invented-specific|not-distilled|model-unavailable|scripted-run|[a-z]+-[a-z]+-[a-z]+/, `${refused}: no code words`);
    seen.add(whyNotKept('not-kept', refused));
  }
  assert.ok(seen.size >= 12, 'the reasons are told apart');
  assert.match(whyNotKept('not-kept', 'explicit-only:other-person'), /someone else/); assert.match(whyNotKept('late'), /may still have been kept/); assert.match(whyNotKept('failed'), /could not reach/);
  assert.match(notKeptLine({ outcome: 'late' })!, /^Keeping that didn't happen: /);
  for (const o of ['kept', 'already', 'corrected', 'removed', 'no-correction'] as const) assert.equal(notKeptLine({ outcome: o }), null, `${o}: no line`);
});

proves({ ...C, id: 'v6887.s5.f9.two_route_events_merge_locais_marks_and_the_model_is_given_only_her_words', sourceRef: 'sessionProtocol.ts response.route (host merge); hostText.ts withoutHost, modelTurn (tailChars)' }, () => {
  const lead = 'LocAI note. ', her = 'Okay, noted.', tail = " Keeping that didn't happen: it is about someone else, and LocAI keeps that only when you ask.";
  const whole = `${lead}${her}${tail}`;
  let s = newTaiSession({ sessionId: 's-tail', mode: 'qwen-apple' as TaiSessionMode, at: 0 }); let t = 10;
  const evs = [{ type: 'session.connected' }, { type: 'user.final', turnId: 'u1', text: 'Remember my brother is Oswin.', source: 'typed' }, { type: 'response.started', responseId: 'r1', source: 'qwen-local' },
    { type: 'response.route', responseId: 'r1', route: { answeredBy: 'qwen', host: { kind: 'status', leadChars: lead.length } } },
    { type: 'response.route', responseId: 'r1', route: { host: { kind: 'status', tailChars: tail.length } } },
    { type: 'response.generated', responseId: 'r1', text: whole, cumulative: true }, { type: 'response.completed', responseId: 'r1' }];
  for (const e of evs) { t += 10; s = reduceTaiSession(s, { epoch: s.epoch, at: t, ...e } as TaiSessionEvent); }
  const a = s.turns.find(x => x.role === 'assistant') as TaiTurnV1 & { route?: { host?: Record<string, unknown>; answeredBy?: string } };
  assert.deepEqual(a.route!.host, { kind: 'status', leadChars: lead.length, tailChars: tail.length }, 'lead and tail add up'); assert.equal(a.route!.answeredBy, 'qwen', 'the rest of the route stands');
  assert.equal((a as unknown as { generatedText: string }).generatedText, whole);
  const m = modelTurn(a) as unknown as { generatedText: string; heardText: string };
  assert.equal(m.generatedText, her, 'the model reads only her words'); assert.equal(withoutHost(whole, a.route!.host as never), her);
  // heard text: a range that stopped inside her words, one that heard all of it, one that heard into LocAI's line
  const heard = (h: string) => (modelTurn({ ...a, heardText: h } as never) as unknown as { heardText: string }).heardText;
  assert.equal(heard(whole), her, 'all heard: her words only'); assert.equal(heard(`${lead}${her}${tail.slice(0, 20)}`), her, 'heard into LocAI\'s line: cut where the tail begins');
  assert.equal(heard(`${lead}Okay`), 'Okay', 'heard part of her words: just those');
  // a tail with no lead, and a tail alone
  assert.equal(withoutHost(`Okay.${tail}`, { kind: 'status', tailChars: tail.length }), 'Okay.'); assert.equal(withoutHost(tail.trim(), { kind: 'status', whole: true }), '');
});

// v6.9.1 s1 (rule 19): the words "once for each thing" went with the long rule. That a thing is kept once is LocAI's own check
// (keepTold.ts askedBefore, above); what is left for the model is that a keep is only on his ask.
proves({ ...C, id: 'v6887.s5.f9.the_tools_rule_says_to_call_remember_once_for_each_thing', sourceRef: 'turn/tools.ts spineTools (memory), SPINE_RULE' }, () => {
  const memory = spineTools().find(t => t.function.name === 'memory')!.function.description;
  assert.match(memory, /remember: keep something \(fact\) for later, only when .+ asks you to keep or remember it/); assert.match(memory, /never on your own/);
  assert.match(SPINE_RULE, /A question never sets, opens, plays, keeps or books anything/);
});

await provesAsync({ ...C, id: 'v6887.s5.f10.wait_always_sets_the_hold_before_returning_her_words_or_the_hold_line', sourceRef: 'turn/deepTools.ts runDeepTool wait (route answeredBy none, request hold)' }, async () => {
  const w = rig(); const out = await w.run([call('wait')], 'Sure, take your time.');
  assert.equal(out, 'Sure, take your time.', 'her words are returned'); assert.deepEqual(w.log, [], 'no hold line when she spoke');
  const hold = (x: ReturnType<typeof rig>) => x.routes.find(r => r.request === 'hold'); assert.equal(hold(w)?.answeredBy, 'none', 'the hold is routed even with her words');
  const h = rig(); const line = await h.run([call('wait')]);
  assert.equal(line, 'One moment.'); assert.deepEqual(h.log, ['hold']); assert.equal(hold(h)?.answeredBy, 'none');
});

await provesAsync({ ...C, id: 'v6887.s5.f13.the_command_read_is_on_by_default_with_simple_and_his_switch_turns_it_off', sourceRef: 'router/commandRead.ts commandReadNow; router/commandRead.ts commandKindsNow, resetCommandKindsForTests (his pills, s8 R5); router/router.ts readCommandsFirst default deps (v6.8.8.8 s7B Gate L)' }, async () => {
  const asked: string[] = [], ask = (() => async (_i: string, schema: { name: string }) => { asked.push(schema.name); return { values: { act: false } }; }) as never;
  try {
    // v6.9.1 s1 (rule 19, Gate C): no kind is on this Mac by default; the read is on once his pills put one there.
    resetCommandKindsForTests(); assert.equal(commandReadNow(), null, 'off by default');
    resetCommandKindsForTests(['open_app']);
    assert.equal(commandReadNow(), 'simple', 'on with his pill, with the one live form');
    const r = await readCommandsFirst('A made-up sentence.', undefined, { ask, shortcutNames: () => [], browserNames: () => [], prewarm: () => undefined }); assert.equal(r?.way, 'simple'); assert.deepEqual(r?.commands, []); assert.deepEqual(asked, ['TaiMacCommandAct'], 'a turn that is not a command asks the one yes or no');
    asked.length = 0; resetCommandKindsForTests([]);
    assert.equal(commandReadNow(), null, 'his switch turns it off'); assert.equal(await readCommandsFirst('Open Music.', undefined, { ask }), null, 'off: the default read asks nothing'); assert.deepEqual(asked, []);
  } finally { resetCommandKindsForTests(); }
  assert.equal(commandReadNow(), null, 'and back to the default');
});

finishEvidenceSuite('v6887-s5-explicit-keep');
