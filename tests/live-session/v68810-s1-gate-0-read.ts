// v6.8.8.10 session 1, Gate 0 (0.1): an event or a reminder the on-device read drafts is a command only when he gave one. The real
// router/commandRead.ts (readCommand, commandOutcome, draftOf, addNamed, endsAsQuestion), senses/calendarDraft.ts and reminderDraft.ts
// over a scripted `ask` and `askTools` and a fixed made-up Monday morning; the real brains/hybridBrain.ts over a stand-in `commandFirst`
// that counts its calls. No model, no network, no clock read. $0.
// Proves: a question about a plan that the reader called an event, and a "type ... in notes" the reader called a reminder, are no
// command and leave `tried` null (nothing steers the deep brain); a sentence naming the kind, a question naming the calendar, a
// timed sentence and a whole timed question are still commands; both unclear drafts carry `when`; Ty's recorded fixture replays
// to the same right, false-start and pair counts as before; a turn with a document in play is not read (route commandFirstSkipped
// 'document-in-play', the read is never called, the deep brain answers) and the early yes or no is not begun for it; without a
// document the read is called as before.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCommand, commandOutcome, draftOf, addNamed, endsAsQuestion, ADD_OWN_WORDS, READ_KIND_OF, type ReadChoices, type CommandReading } from '../../src/utils/tai/router/commandRead';
import { playCandidates } from '../../src/utils/tai/mac/musicLibrary';
import { draftCalendarEvent } from '../../src/utils/tai/senses/calendarDraft';
import { draftReminder } from '../../src/utils/tai/senses/reminderDraft';
import { rereadAnswers, formMetrics, rowRight } from '../../scripts/probe/probes/replay-commands-lib.mjs';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, EARLY_COMMAND_GATE, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { attachDocument, clearAttachedDocument, documentHeld, resetDocumentsInPlayForTests, setDocumentTransportForTests } from '../../src/utils/tai/documents/inPlay';
import { beginEarly, takeEarly, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { resetCommandKindsForTests, ALONE_COMMAND_KINDS } from '../../src/utils/tai/router/commandRead';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2031, 0, 6, 9, 0, 0);   // a made-up fixed Monday morning
const CHOICES: ReadChoices = { shortcuts: [], browsers: ['Safari'], today: () => NOW };
type Call = { name: string; arguments: Record<string, unknown> };
const clock = () => { let t = 1000; return () => (t += 7); };
const read = (said: string, calls: Call[]) => readCommand(said, { candidate: 'simple', ask: async () => ({ values: { act: true }, ms: 1 }), askTools: async () => ({ calls, ms: 5, order: 'model' }), choices: CHOICES, now: clock() });
const addEvent: Call = { name: 'add', arguments: { what: 'event' } }, addReminder: Call = { name: 'add', arguments: { what: 'reminder' } };

/* ───────────── the read ───────────── */
await provesAsync({ ...C, id: 'v68810.s1.0_1.a_question_with_a_day_and_a_plain_sentence_with_no_day_called_an_event_or_reminder_are_no_command_and_tell_the_deep_brain_nothing', sourceRef: 'router/commandRead.ts commandOutcome, settle (quiet)' }, async () => {
  const q = await read('Should I bake bread tomorrow?', [addEvent]); assert.deepEqual(q.commands, []); assert.match(q.trace.why ?? '', /^draft:/); assert.equal(q.tried, null, 'a question with a day, no event named: nothing steers the deep brain');
  const m = await read('Add milk and eggs.', [addEvent]); assert.deepEqual(m.commands, []); assert.match(m.trace.why ?? '', /^draft:/); assert.equal(m.tried, null, 'no day or time and no event named: nothing steers the deep brain');
});

await provesAsync({ ...C, id: 'v68810.s1.0_1.his_two_replayed_sentences_g1_and_type_milk_and_eggs_are_no_command_and_tried_is_null', sourceRef: 'router/commandRead.ts commandOutcome, settle (quiet)' }, async () => {
  const g1 = await read('I want to bake bread this weekend. What flour should I buy?', [addEvent]);
  assert.deepEqual(g1.commands, [], 'no event'); assert.match(g1.trace.why ?? '', /^draft:/, 'the reason is a draft one'); assert.equal(g1.tried, null, 'nothing steers the deep brain');
  for (const said of ['Type milk and eggs in notes.', 'Write milk and eggs in notes.']) {
    const r = await read(said, [addReminder]);
    assert.deepEqual(r.commands, [], `${said}: no reminder`); assert.match(r.trace.why ?? '', /^draft:/); assert.equal(r.tried, null, `${said}: tried is null`);
  }
});

await provesAsync({ ...C, id: 'v68810.s1.0_1.sentences_that_ask_for_an_event_or_a_reminder_are_still_commands', sourceRef: 'router/commandRead.ts commandOutcome (addNamed, a day or time, a whole timed question)' }, async () => {
  const cases: Array<[string, Call, string]> = [
    ['Remind me to buy milk.', addReminder, 'add_reminder'],
    ['Add a reminder to renew the library card.', addReminder, 'add_reminder'],
    ['Remind me to water the ferns tomorrow at 7 p.m.', addReminder, 'add_reminder'],
    ['Can you add pottery night to the calendar, Wednesday at seven?', addEvent, 'add_event'],
    ['Add lunch with Sam tomorrow at noon.', addEvent, 'add_event'],
    ['Can you put dentist on Friday at 3 PM?', addEvent, 'add_event'],
  ];
  for (const [said, call, kind] of cases) { const r = await read(said, [call]); assert.deepEqual(r.commands.map(c => c.kind), [kind], `${said}: the command`); assert.equal(r.trace.why, null, `${said}: no refusal`); }
});

proves({ ...C, id: 'v68810.s1.0_1.draftOf_says_whether_a_day_or_time_was_read_and_both_unclear_drafts_carry_when', sourceRef: 'router/commandRead.ts draftOf; senses/calendarDraft.ts, reminderDraft.ts (when)' }, () => {
  const today = NOW;
  const cal = draftCalendarEvent('Bake bread tomorrow', today); assert.equal(cal.kind, 'unclear'); assert.equal((cal as { when?: boolean }).when, true, 'a day word was read');
  const calNone = draftCalendarEvent('bake bread', today); assert.equal(calNone.kind, 'unclear'); assert.equal((calNone as { when?: boolean }).when, false, 'no day, no time');
  const rem = draftReminder('Type milk and eggs in notes.', today); assert.ok(rem.kind === 'draft' || rem.kind === 'unclear');
  const remNone = draftReminder('', today); if (remNone.kind === 'unclear') assert.equal(remNone.when, false);
  assert.equal(draftOf('calendar_event', 'bake bread', today).when, false); assert.equal(draftOf('calendar_event', 'Add dentist on Friday at 3 PM.', today).when, true); assert.equal(draftOf('calendar_event', 'Add dentist on Friday at 3 PM.', today).whole, true);
  assert.equal(draftOf('reminder', 'Remind me to buy milk.', today).whole, true); assert.equal(draftOf('reminder', 'Remind me to buy milk.', today).when, false, 'a whole reminder may be a title alone');
  assert.equal(draftOf('reminder', 'Remind me to call Sam tomorrow at 3 PM.', today).when, true);
  assert.equal(draftOf('reminder', 'Remind me to stretch in ten minutes.', today).when, true, 'a length from now is a when');
});

proves({ ...C, id: 'v68810.s1.0_1.addNamed_and_endsAsQuestion_read_the_tools_own_words_and_the_last_mark', sourceRef: 'router/commandRead.ts addNamed, endsAsQuestion, ADD_OWN_WORDS' }, () => {
  assert.equal(addNamed('calendar_event', 'Put pottery night on the calendar.'), true); assert.equal(addNamed('calendar_event', 'Add an event for Friday.'), true); assert.equal(addNamed('calendar_event', 'Add lunch with Sam.'), false);
  assert.equal(addNamed('reminder', 'Remind me to stretch.'), true); assert.equal(addNamed('reminder', 'Set a reminder.'), true); assert.equal(addNamed('reminder', 'Type milk in notes.'), false);
  assert.equal(addNamed('reminder', 'Set two reminders.'), true, 'plural');
  assert.deepEqual(Object.keys(ADD_OWN_WORDS).sort(), ['calendar_event', 'reminder']);
  assert.equal(endsAsQuestion('What flour should I buy?'), true); assert.equal(endsAsQuestion('What flour should I buy? '), true); assert.equal(endsAsQuestion('He asked, "Can you?"'), true); assert.equal(endsAsQuestion('Add lunch.'), false); assert.equal(endsAsQuestion('Why? Add lunch.'), false); assert.equal(endsAsQuestion(''), false);
});

proves({ ...C, id: 'v68810.s1.0_1.commandOutcome_keeps_what_he_asked_and_says_nothing_of_what_he_did_not', sourceRef: 'router/commandRead.ts commandOutcome' }, () => {
  const ev: CommandReading = { kind: 'calendar_event' } as CommandReading, rem: CommandReading = { kind: 'reminder' } as CommandReading;
  const q = commandOutcome(rem, 'Should I bake bread tomorrow?', NOW); assert.equal(q.command, null); assert.equal((q as { quiet?: boolean }).quiet, true, 'a question that names no reminder and whose draft is not whole is quiet');
  const qEv = commandOutcome(ev, 'Should I bake bread tomorrow?', NOW); assert.equal(qEv.command, null); assert.equal((qEv as { quiet?: boolean }).quiet, true);
  const noWhen = commandOutcome(ev, 'Add milk and eggs.', NOW); assert.equal(noWhen.command, null); assert.equal((noWhen as { quiet?: boolean }).quiet, true);
  const kept = commandOutcome(rem, 'Remind me to buy milk.', NOW); assert.equal(kept.command?.kind, 'add_reminder');
  const timed = commandOutcome(ev, 'Add bread tomorrow', NOW); assert.equal(timed.command?.kind, 'add_event', 'a day read in a sentence that is no question stays a command');
  const nothing = commandOutcome(ev, '', NOW); assert.equal(nothing.command, null); assert.equal((nothing as { quiet?: boolean }).quiet, undefined, 'a refusal that is not a draft one is not quiet');
});

/* ───────────── Ty's recorded answers, replayed ───────────── */
await provesAsync({ ...C, id: 'v68810.s1.0_1.his_fixture_replayed_gives_the_same_47_and_53_with_no_new_false_starts', sourceRef: 'router/commandRead.ts readCommand over command-read-28c70b47.jsonl' }, async () => {
  const root = process.cwd(), json = (f: string) => JSON.parse(readFileSync(join(root, 'scripts', 'probe', f), 'utf8'));
  const first = json('command-samples.json'), held = json('command-samples-held.json');
  const records = readFileSync(join(root, 'scripts', 'probe', 'fixtures', 'command-read-28c70b47.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const m = { readCommand, READ_KIND_OF, playCandidates };
  const a = formMetrics((await rereadAnswers(m, records, 'first', first)) as never, 'cmd'), b = formMetrics((await rereadAnswers(m, records, 'held', held)) as never, 'cmd');
  assert.equal(a.cmdRight, 47, 'first set right'); assert.equal(b.cmdRight, 53, 'held set right');
  assert.equal(a.cmdFalseStarts, 0, 'first false starts'); assert.equal(b.cmdFalseStarts, 2, 'held false starts');
  assert.equal(a.cmdPairsRight, 11); assert.equal(b.cmdPairsRight, 9);
  void rowRight;
});

/* ───────────── the hybrid brain ───────────── */
function brainWith(read: (text: string) => Promise<unknown>) {
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
  const deepSeen: TaiResponderContext[] = [];
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { deepSeen.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) } as never),
    deepFirstReady: async () => true, commandFirst: ((text: string) => read(text)) as never } as never);
  return { brain: brain as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void> }, deepSeen };
}
async function turnOf(b: ReturnType<typeof brainWith>, said: string, extra: Record<string, unknown> = {}) {
  await b.brain.prepare(new AbortController().signal); const routes: Array<Record<string, any>> = [];
  await b.brain.respond(said, { turnIndex: 1, history: [], currentTurnId: 't-now', sessionId: 's10', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {}, ...extra } as unknown as TaiResponderContext);
  return routes;
}
await provesAsync({ ...C, id: 'v68810.s1.0_1.a_turn_with_a_document_in_play_is_not_read_for_a_command_and_the_deep_brain_answers', sourceRef: 'brains/hybridBrain.ts (docInPlay, commandFirstSkipped)' }, async () => {
  const doc = { inPlay: { path: '/tmp/made-up.docx', name: 'made-up.docx', source: 'attached' }, page: null, why: 'made-up' };
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    let reads = 0; const withDoc = brainWith(async () => { reads++; return null; });
    const routes = await turnOf(withDoc, 'Make the second paragraph shorter.', { document: doc });
    assert.equal(reads, 0, 'the read is never called'); assert.ok(routes.some(r => r.commandFirstSkipped === 'document-in-play'), 'the route says why: ' + JSON.stringify(routes.map(r => Object.keys(r))));
    assert.ok(!routes.some(r => r.commandFirst), 'no read record'); assert.equal(withDoc.deepSeen.length, 1, 'the deep brain answers');
    let readsPlain = 0; const plain = brainWith(async () => { readsPlain++; return null; });
    const routes2 = await turnOf(plain, 'Make the second paragraph shorter.');
    assert.equal(readsPlain, 1, 'with no document the read is called as before'); assert.ok(!routes2.some(r => r.commandFirstSkipped));
  } finally { setArrangementForRun(null as never); }
});

await provesAsync({ ...C, id: 'v68810.s1.0_1.the_early_yes_or_no_is_not_begun_while_a_document_is_held_and_is_when_none_is', sourceRef: 'brains/hybridBrain.ts earlyGateWhen (!documentHeld); documents/inPlay.ts documentHeld' }, async () => {
  setNativeTransportForTests((async () => { return new Response('{}', { status: 503 }); }) as never);
  setDocumentTransportForTests((async (url: string) => String(url).endsWith('/attach') ? new Response(JSON.stringify({ ok: true, path: '/tmp/made-up.docx', name: 'made-up.docx' }), { status: 200 }) : new Response(JSON.stringify({ ok: true }), { status: 200 })) as never);
  const tick = (ms = 20) => new Promise<void>(r => setTimeout(r, ms));
  const build = () => {
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => 'Deep answers.' };
    return createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      deepFirstReady: async () => true } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  };
  try {
    for (const held of [true, false]) {
      resetEarlyStartForTests(); resetCommandKindsForTests(ALONE_COMMAND_KINDS) /* v6.9.1 s1 (rule 19): the read is off by default; lit here */; resetDocumentsInPlayForTests(); setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
      if (held) { const r = await attachDocument({ name: 'made-up.docx', arrayBuffer: async () => new ArrayBuffer(4) }); assert.ok(!('error' in r)); assert.equal(documentHeld(), true); } else assert.equal(documentHeld(), false);
      const b = build(); await b.prepare(new AbortController().signal);
      beginEarly('Open made up studio'); await tick();
      const gate = takeEarly(EARLY_COMMAND_GATE, 'Open made up studio');
      if (held) assert.equal(gate ? await gate : null, null, 'document held: the command gate began nothing'); else assert.ok(gate, 'no document: the command gate was begun');
      await b.close();
    }
  } finally { clearAttachedDocument(); resetDocumentsInPlayForTests(); setDocumentTransportForTests(null); setArrangementForRun(null as never); setNativeTransportForTests(null); resetCommandKindsForTests(); resetEarlyStartForTests(); }
});

finishEvidenceSuite('v68810-s1-gate-0-read');
