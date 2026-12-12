// v6.8.8.8 session 3, Gate R (R1, R2, R4): the on-device command read, as small questions. Real router/commandRead.ts (firstQuestion,
// detailQuestion, readingOf, commandOfReading, readCommand, the trial switch's reading), router/router.ts (readCommandsFirst,
// appleCommandAsk over a stub native transport) and the real createHybridBrain under deep brain first with a stub deep seat (the
// private cloud's stand-in, counted) and a stub Mac command runner. Made-up sentences, shortcut and browser names; an injected
// clock for the times; no model, no network, no clock of today. $0.
// Proves: R1 a turn that is not a command asks exactly one question (and the first question's time is recorded) and returns no
// command; a single command asks two (the first, then its kind's own); a pair asks three, in his order, with the order line only
// when both are the same kind; `first` none ignores `then`; a shortcut kind he cannot use is none; an event or a reminder asks no
// second question; a failed kind's question is no command and the turn goes on; an unusable reading is no command; a pair is all
// of what he named or none; the first question's failure reaches the caller (readCommandsFirst: null); the stopped turn's cancel
// is the turn's; the first question (`plain`) is two enum fields (s4 Gate R: four candidates, proved in v6888-s4-gate-r.ts; `examples` is gone). R2 each kind's question has at most four fields (enum
// and string only; an event and a reminder have none) and readingOf reads each kind as it was said: a timer's amount and unit
// become one length in his unit ("30" seconds stays 30 seconds, v6.8.8.8 s3 C1), a play he named is the play command (C2), a browser not on his Mac reads
// as his default, a shortcut not in his list is none. R4 the command read is off until the trial switch and then reads with
// `plain`; readCommandsFirst is null when off and the read's commands when on; appleCommandAsk sends the app's own text to the
// on-device `decide`; under deep brain first a turn the read named a command on runs it and the deep seat is never called (no
// private-cloud call), a turn it named none on goes to the deep seat once, a play he named (no command yet) goes on to the deep
// seat once, and the route carries commandFirst with its time, the first question's time and what the first question named.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { COMMAND_READ_CANDIDATES, COMMAND_READ_KINDS, READ_KINDS, LIVE_COMMAND_READ, TRIAL_COMMAND_READ, commandOfReading, commandReadNow, commandTrialApplies, detailQuestion, firstFields, firstQuestion, readCommand, readingOf,
  type CommandAsk, type CommandKindRead, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { appleCommandAsk, readCommandsFirst } from '../../src/utils/tai/router/router';
import { decisionPrompt, setArrangementForRun, setDeepTrial } from '../../src/utils/tai/router/intents';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { amountOf, type MacCommand } from '../../src/utils/tai/mac/macCommand';   // v6.8.8.8 s3 (Gate C): amountOf moved here with the timer's length
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
const SHORTCUTS = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: SHORTCUTS, browsers: BROWSERS };
// s6 (G4, G6): what the read checks a command against, and the kinds it may act on, given (the app's own are the Mac's and an empty list: proved in v6888-s6-gate-g.ts)
const GIVEN = { appFound: () => true, timersRunning: () => 1, kinds: () => READ_KINDS };
const KINDS = COMMAND_READ_KINDS.filter((k): k is CommandKindRead => k !== 'none');
const FIRST = 'TaiMacCommandKind';
/** A scripted asker: answers each question by its schema's name and logs the order, the instructions and the signal it was given. */
type Script = Record<string, Values | Error>;
function scripted(by: Script) {
  const log: Array<{ name: string; instructions: string; signal: AbortSignal | undefined }> = [];
  const ask: CommandAsk = async (instructions, schema, signal) => { log.push({ name: schema.name, instructions, signal }); const v = by[schema.name]; if (v instanceof Error) throw v; return { values: v ?? {}, ms: 3 }; };
  return { ask, log, names: () => log.map(x => x.name) };
}
const clock = () => { let t = 100; return () => (t += 7); };   // a made-up clock: every reading of it moves 7 ms (the read takes one at its start, one at each question's start and one when each question is back)
const read = (said: string, by: Script, o: { candidate?: 'plain' | 'fewer'; choices?: ReadChoices; signal?: AbortSignal } = {}) => { const s = scripted(by); return readCommand(said, { candidate: o.candidate ?? 'plain', ask: s.ask, choices: o.choices ?? CHOICES, now: clock(), ...(o.signal ? { signal: o.signal } : {}) }).then(r => ({ r, s })); };
const TIMER_30S: Values = { action: 'set', amount: '30', unit: 'seconds', label: '' };
const PLAIN_PAUSE: Values = { app: 'music', action: 'pause' };

/* ── R1: the first question, then each kind's own ── */
await provesAsync({ ...C, id: 'v6888.s3.r1.a_turn_that_is_not_a_command_asks_one_question_and_records_its_time', sourceRef: 'router/commandRead.ts readCommand (first none → stop)' }, async () => {
  const { r, s } = await read('A made-up remark about the weather.', { [FIRST]: { first: 'none', then: 'none' } });
  assert.deepEqual(s.names(), [FIRST], 'exactly one ask call'); assert.deepEqual(r.commands, []); assert.deepEqual(r.readings, []); assert.equal(r.first, 'none'); assert.equal(r.then, 'none');
  assert.equal(r.firstMs, 14, 'the first question\'s time is recorded (the made-up clock moved twice after the start: the question\'s own start and its end)'); assert.equal(r.ms, r.firstMs, 'a turn that is not a command pays for the first question only');
  const ignored = await read('Another made-up remark.', { [FIRST]: { first: 'none', then: 'timer' }, TaiTimerCommand: TIMER_30S }); assert.deepEqual(ignored.s.names(), [FIRST], '`first` none ignores `then`'); assert.deepEqual(ignored.r.commands, []); assert.equal(ignored.r.then, 'none', 'and reads then as none');
  for (const odd of [{}, { first: 'quit_app', then: 'none' }, { first: 7, then: null }, { first: '', then: '' }, null]) { const o = await read('Odd.', { [FIRST]: odd as never }); assert.equal(o.r.first, 'none', JSON.stringify(odd)); assert.deepEqual(o.s.names(), [FIRST]); assert.deepEqual(o.r.commands, []); }
});

await provesAsync({ ...C, id: 'v6888.s3.r1.a_single_command_asks_two_questions_the_first_then_its_kinds', sourceRef: 'router/commandRead.ts readCommand (one detail question for the named kind)' }, async () => {
  const { r, s } = await read('A made-up request for a timer.', { [FIRST]: { first: 'timer', then: 'none' }, TaiTimerCommand: TIMER_30S });
  assert.deepEqual(s.names(), [FIRST, 'TaiTimerCommand'], 'the first question, then the timer\'s'); assert.deepEqual(r.commands, [{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]); assert.equal(r.first, 'timer'); assert.equal(r.then, 'none');
  assert.equal(r.firstMs, 14); assert.equal(r.ms, 28, 'the whole read\'s time follows the first question\'s'); assert.ok(r.ms > r.firstMs);
  for (const k of KINDS.filter(k => detailQuestion(k, CHOICES))) { const one = await read('A made-up sentence.', { [FIRST]: { first: k, then: 'none' } }); assert.equal(one.s.names().length, 2, `${k}: two questions`); assert.equal(one.s.names()[1], detailQuestion(k, CHOICES)!.schema.name, `${k}: its own question`); }
  const text = s.log[1]!.instructions; assert.match(text, /timer/i, 'the kind\'s question is about a timer'); assert.doesNotMatch(text, /second one|first one/, 'no order line for one command');
});

await provesAsync({ ...C, id: 'v6888.s3.r1.a_pair_asks_three_in_his_order_and_says_which_only_when_both_are_one_kind', sourceRef: 'router/commandRead.ts readCommand (a, b in parallel; ORDER_LINE for the same kind)' }, async () => {
  const mixed = await read('A made-up pair.', { [FIRST]: { first: 'media', then: 'timer' }, TaiMediaCommand: PLAIN_PAUSE, TaiTimerCommand: TIMER_30S });
  assert.deepEqual(mixed.s.names(), [FIRST, 'TaiMediaCommand', 'TaiTimerCommand'], 'three questions, the first thing\'s own before the second\'s'); assert.deepEqual(mixed.r.commands, [{ kind: 'media', app: 'music', action: 'pause' }, { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }], 'his order');
  assert.deepEqual(mixed.r.readings.map(x => x.kind), ['media', 'timer']); assert.equal(mixed.r.first, 'media'); assert.equal(mixed.r.then, 'timer');
  for (const x of mixed.s.log.slice(1)) assert.doesNotMatch(x.instructions, /He asks for two of these/, 'two different kinds: no order line');
  const reverse = await read('A made-up pair.', { [FIRST]: { first: 'timer', then: 'media' }, TaiMediaCommand: PLAIN_PAUSE, TaiTimerCommand: TIMER_30S }); assert.deepEqual(reverse.r.commands.map(c => c.kind), ['set_timer', 'media'], 'the other order');
  const same = await read('A made-up pair of one kind.', { [FIRST]: { first: 'open_app', then: 'open_app' }, TaiAppCommand: { name: 'Maps' } });
  assert.deepEqual(same.s.names(), [FIRST, 'TaiAppCommand', 'TaiAppCommand']); assert.match(same.s.log[1]!.instructions, /answer about the first one\./); assert.match(same.s.log[2]!.instructions, /answer about the second one\./); assert.notEqual(same.s.log[1]!.instructions, same.s.log[2]!.instructions);
  assert.deepEqual(same.r.commands, [{ kind: 'open_app', name: 'Maps' }, { kind: 'open_app', name: 'Maps' }]);
  // a pair read with different answers for the same kind keeps his order
  let n = 0; const two: CommandAsk = async (_i, schema) => ({ values: schema.name === FIRST ? { first: 'open_app', then: 'open_app' } : { name: ['Maps', 'Photos'][n++] }, ms: 1 });
  const ordered = await readCommand('A made-up pair of one kind.', { candidate: 'plain', ask: two, choices: CHOICES, now: clock() }); assert.deepEqual(ordered.commands, [{ kind: 'open_app', name: 'Maps' }, { kind: 'open_app', name: 'Photos' }]);
  // an event and a reminder have no question of their own: one question for a pair of them
  const draft = await read('A made-up pair of drafts.', { [FIRST]: { first: 'calendar_event', then: 'reminder' } }); assert.deepEqual(draft.s.names(), [FIRST], 'no second question for an event or a reminder');
  assert.deepEqual(draft.r.readings, [{ kind: 'calendar_event' }, { kind: 'reminder' }]); assert.deepEqual(draft.r.commands, [{ kind: 'add_event', said: 'A made-up pair of drafts.' }, { kind: 'add_reminder', said: 'A made-up pair of drafts.' }], 'v6.8.8.8 s3 (C5): each is a command with his words, drafted by the exact drafts');
  assert.equal(draft.r.first, 'calendar_event'); assert.equal(draft.r.then, 'reminder');
  const mixedDraft = await read('A made-up pair.', { [FIRST]: { first: 'open_app', then: 'reminder' }, TaiAppCommand: { name: 'Maps' } }); assert.deepEqual(mixedDraft.s.names(), [FIRST, 'TaiAppCommand'], 'only the app has a question'); assert.deepEqual(mixedDraft.r.commands, [{ kind: 'open_app', name: 'Maps' }, { kind: 'add_reminder', said: 'A made-up pair.' }], 'all of what he named, in his order');
});

await provesAsync({ ...C, id: 'v6888.s3.r1.a_failed_kind_question_or_an_unusable_reading_is_no_command_and_the_turn_goes_on', sourceRef: 'router/commandRead.ts readCommand (a detail failure → null reading → commands [])' }, async () => {
  const failed = await read('A made-up request.', { [FIRST]: { first: 'timer', then: 'none' }, TaiTimerCommand: new Error('the kind\'s question failed') });
  assert.deepEqual(failed.r.commands, [], 'a failed detail question gives no command'); assert.deepEqual(failed.r.readings, []); assert.equal(failed.r.first, 'timer', 'what the first question named is still said');
  const second = await read('A made-up pair.', { [FIRST]: { first: 'open_app', then: 'timer' }, TaiAppCommand: { name: 'Maps' }, TaiTimerCommand: new Error('failed') }); assert.deepEqual(second.r.commands, [], 'one of two read is none: a pair is all of what he named or none'); assert.deepEqual(second.r.readings, [{ kind: 'open_app', name: 'Maps' }], 'the one that was read is kept for the numbers');
  for (const [why, v] of [['no amount', { action: 'set', amount: '', unit: 'minutes' }], ['an amount in words', { action: 'set', amount: 'soon', unit: 'minutes' }], ['a day and a minute', { action: 'set', amount: '1441', unit: 'minutes' }], ['under five seconds', { action: 'set', amount: '2', unit: 'seconds' }], ['no action', { amount: '5', unit: 'minutes' }]] as const) { const o = await read('A made-up request.', { [FIRST]: { first: 'timer', then: 'none' }, TaiTimerCommand: v as never }); assert.deepEqual(o.r.commands, [], `a timer with ${why}: no command`); }
  const nameless = await read('A made-up request.', { [FIRST]: { first: 'open_app', then: 'none' }, TaiAppCommand: { name: '   ' } }); assert.deepEqual(nameless.r.commands, [], 'an app with no name');
  const noShortcuts = await read('A made-up request.', { [FIRST]: { first: 'shortcut', then: 'none' }, TaiShortcutCommand: { shortcut: 'Morning Mode' } }, { choices: { shortcuts: [], browsers: BROWSERS } }); assert.deepEqual(noShortcuts.s.names(), [FIRST], 'no shortcuts: the kind is not offered, so it reads as none and nothing more is asked'); assert.equal(noShortcuts.r.first, 'none');
  // the first question's failure is the caller's: the router and readCommandsFirst turn it into "the turn goes on"
  await assert.rejects(() => read('A made-up request.', { [FIRST]: new Error('first failed') }), /first failed/);
  assert.equal(await readCommandsFirst('A made-up request.', undefined, { commandRead: () => 'plain', ask: () => scripted({ [FIRST]: new Error('first failed') }).ask, shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS }), null, 'readCommandsFirst: null');
  // a stopped turn: the cancel is the turn's, from the first question and from a kind's own
  const stop = new AbortController(); stop.abort();
  await assert.rejects(() => read('A made-up request.', { [FIRST]: new Error('whatever') }, { signal: stop.signal }), /whatever/);
  const gate = new AbortController(); const late = readCommand('A made-up request.', { candidate: 'plain', choices: CHOICES, signal: gate.signal, ask: (async (_i: string, schema: { name: string }) => { if (schema.name === FIRST) return { values: { first: 'timer', then: 'none' } }; gate.abort(); throw Object.assign(new Error('Cancelled'), { code: 'cancelled' }); }) as CommandAsk });
  await assert.rejects(() => late, /Cancelled/, 'a kind\'s question stopped with the turn is not swallowed as "no command"');
  // the stopped turn's signal reaches every question
  const sig = new AbortController(), s = scripted({ [FIRST]: { first: 'media', then: 'timer' }, TaiMediaCommand: PLAIN_PAUSE, TaiTimerCommand: TIMER_30S }); await readCommand('A made-up pair.', { candidate: 'plain', ask: s.ask, choices: CHOICES, signal: sig.signal }); assert.ok(s.log.length === 3 && s.log.every(x => x.signal === sig.signal), 'the turn\'s signal goes to each question');
});

proves({ ...C, id: 'v6888.s3.r1.the_first_question_is_two_enum_fields_and_offers_a_shortcut_only_when_he_has_one', sourceRef: 'router/commandRead.ts COMMAND_READ_CANDIDATES, firstFields, firstQuestion (s4 Gate R, rule 19: examples and FIRST_QUESTION_INSTRUCTIONS are gone)' }, () => {
  assert.deepEqual([...COMMAND_READ_CANDIDATES], ['plain', 'fewer', 'tools', 'gated', 'agreed']);   // s6 G3: agreed
  for (const sc of [false, true]) { const f = firstFields(sc ? SHORTCUTS : []) as Array<{ name: string; kind: string; choices: string[] }>; assert.deepEqual(f.map(x => x.name), ['first', 'then']); assert.ok(f.every(x => x.kind === 'enum')); assert.deepEqual(f[0]!.choices, f[1]!.choices, 'both fields choose from the same kinds'); assert.equal(f[0]!.choices[0], 'none'); assert.equal(f[0]!.choices.includes('shortcut'), sc, 'a shortcut only when he has one'); assert.deepEqual(f[0]!.choices.filter(k => k !== 'shortcut'), ['none', 'open_app', 'media', 'play', 'timer', 'browser', 'calendar_event', 'reminder']); assert.equal(decideSchemaProblem(firstQuestion(sc ? SHORTCUTS : []).schema as never), null, `with${sc ? '' : 'out'} shortcuts is a schema Senses accepts`); assert.deepEqual(firstQuestion(sc ? SHORTCUTS : []).schema.fields, f); }
  assert.deepEqual([...COMMAND_READ_KINDS], ['none', 'open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder']);   // v6.8.8.8 s6 (D7): a named play is its own kind
  assert.doesNotMatch(firstQuestion().instructions, /Two examples/, 'no worked examples');   // v6.8.8.8 s5 (F2): the wording of "none" is by meaning, proved on behaviour in v6888-s5-gate-f.ts
});

/* ── R2: each kind's details, at most four fields ── */
proves({ ...C, id: 'v6888.s3.r2.each_kinds_question_has_at_most_four_fields_of_enum_and_string_and_an_event_or_reminder_has_none', sourceRef: 'router/commandRead.ts detailQuestion' }, () => {
  for (const k of KINDS) {
    const q = detailQuestion(k, CHOICES);
    if (k === 'calendar_event' || k === 'reminder') { assert.equal(q, null, `${k}: no question; the exact draft reads his words`); continue; }
    assert.ok(q, `${k} has a question`); const f = q.schema.fields as Array<{ name: string; kind: string; choices?: string[]; description: string }>;
    assert.ok(f.length >= 1 && f.length <= 4, `${k}: ${f.length} fields`); assert.ok(f.every(x => ['enum', 'string'].includes(x.kind)), `${k}: enum and string only`); assert.ok(f.every(x => x.kind !== 'enum' || (x.choices ?? []).length > 0 && x.description), `${k}: enums have choices`); assert.equal(decideSchemaProblem(q.schema as never), null);
    assert.match(q.instructions, /Fill in each field from his words only\./); assert.equal(new Set(f.map(x => x.name)).size, f.length);
  }
  const names = (k: CommandKindRead) => (detailQuestion(k, CHOICES)!.schema.fields as Array<{ name: string }>).map(x => x.name);
  assert.deepEqual(names('timer'), ['action', 'amount', 'unit', 'label']); assert.deepEqual(names('media'), ['action', 'app'], 'v6.8.8.8 s6 (D7): a control has no field for a name'); assert.deepEqual(names('play'), ['what', 'what_is', 'app'], 'a named play: what, what it is, the app (F4: what first)'); assert.deepEqual(names('open_app'), ['name']); assert.deepEqual(names('shortcut'), ['shortcut']); assert.deepEqual(names('browser'), ['action', 'target', 'browser', 'engine']);
  const ch = (k: CommandKindRead, n: string) => (detailQuestion(k, CHOICES)!.schema.fields as Array<{ name: string; choices?: string[] }>).find(x => x.name === n)!.choices;
  assert.deepEqual(ch('timer', 'action'), ['set', 'cancel', 'time_left']); assert.deepEqual(ch('timer', 'unit'), ['seconds', 'minutes', 'hours']); assert.deepEqual(ch('media', 'app'), ['music', 'tv', 'spotify']); assert.deepEqual(ch('media', 'action'), ['play', 'pause', 'next', 'previous']); assert.deepEqual(ch('play', 'what_is'), ['artist', 'album', 'song', 'playlist', 'unsure'], 'v6.8.8.8 s6 (D7): what it is, required, with unsure for a name he does not class'); assert.deepEqual(ch('play', 'app'), ['music', 'spotify'], 'TV is not offered for a named play');
  assert.deepEqual(ch('shortcut', 'shortcut'), SHORTCUTS, 'his approved shortcuts, by name'); assert.deepEqual(ch('browser', 'browser'), ['default', ...BROWSERS], 'his default, or one installed'); assert.deepEqual(ch('browser', 'action'), ['open', 'search']);
  assert.equal(detailQuestion('shortcut', { shortcuts: [] }), null, 'no shortcuts, no question'); assert.deepEqual((detailQuestion('browser')!.schema.fields as Array<{ name: string; choices?: string[] }>).find(x => x.name === 'browser')!.choices, ['default'], 'no browsers named: only his default');
  assert.match(detailQuestion('timer')!.instructions, /He asks her about a timer\./); assert.match(detailQuestion('open_app', {}, 'first')!.instructions, /answer about the first one\.$/); assert.match(detailQuestion('open_app', {}, 'second')!.instructions, /answer about the second one\.$/); assert.doesNotMatch(detailQuestion('open_app')!.instructions, /He asks for two/);
});

proves({ ...C, id: 'v6888.s3.r2.readingOf_reads_each_kind_as_it_was_said_and_commandOfReading_gives_the_command_or_none', sourceRef: 'router/commandRead.ts readingOf, commandOfReading, amountOf' }, () => {
  const cmd = (kind: CommandKindRead, v: unknown, choices = CHOICES) => { const r = readingOf(kind, v, choices); return r ? commandOfReading(r, 'A made-up sentence.') : null; };
  // timer: the amount (a string) and the unit he said become one length (ms, with the amount and unit)
  assert.deepEqual(readingOf('timer', { action: 'set', amount: '30', unit: 'seconds', label: '' }, CHOICES), { kind: 'timer', action: 'set', amount: 30, unit: 'seconds', label: null }); assert.deepEqual(cmd('timer', TIMER_30S), { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, 'v6.8.8.8 s3 (C1): 30 seconds is 30 seconds (one length in ms, with the unit he said), never 30 minutes');
  assert.deepEqual(cmd('timer', { action: 'set', amount: '90', unit: 'seconds' }), { kind: 'set_timer', ms: 90_000, amount: 90, unit: 'seconds', label: null }); assert.deepEqual(cmd('timer', { action: 'set', amount: '1.5', unit: 'minutes' }), { kind: 'set_timer', ms: 90_000, amount: 1.5, unit: 'minutes', label: null }); assert.deepEqual(cmd('timer', { action: 'set', amount: '3', unit: 'hours', label: 'laundry' }), { kind: 'set_timer', ms: 10_800_000, amount: 3, unit: 'hours', label: 'laundry' });
  assert.deepEqual(cmd('timer', { action: 'set', amount: '10', unit: 'sometimes' }), { kind: 'set_timer', ms: 600_000, amount: 10, unit: 'minutes', label: null }, 'a unit that is none of the three: minutes'); assert.deepEqual(cmd('timer', { action: 'set', amount: '5' }), { kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null });
  assert.deepEqual(cmd('timer', { action: 'cancel', amount: '5', unit: 'minutes', label: 'tea timer' }), { kind: 'cancel_timer', label: 'tea' }, 'a cancel takes no length, and the word "timer" is not the label'); assert.deepEqual(cmd('timer', { action: 'time_left', amount: '9' }), { kind: 'time_left' });
  assert.equal((readingOf('timer', { action: 'cancel', amount: '5' }, CHOICES) as { amount: number | null }).amount, null, 'an amount is read only for a set'); assert.equal(readingOf('timer', { action: 'stop' }, CHOICES), null);
  for (const [said, want] of [['30', 30], ['1.5', 1.5], ['.5', 0.5], [' 12 minutes', 12], [7, 7]] as const) assert.equal(amountOf(said), want, String(said)); for (const said of ['', 'soon', '-3', '0', null, undefined, 'minutes 3', NaN]) assert.equal(amountOf(said), null, String(said));
  // media: a plain press is a command; a play he named is read (what, what it is) and is the `play` command (v6.8.8.8 s3 C2)
  assert.deepEqual(cmd('media', PLAIN_PAUSE), { kind: 'media', app: 'music', action: 'pause' }); assert.deepEqual(cmd('media', { app: 'spotify', action: 'play' }), { kind: 'media', app: 'spotify', action: 'play' });
  const named = readingOf('play', { app: 'music', what: 'Juniper Vale', what_is: 'artist' }, CHOICES); assert.deepEqual(named, { kind: 'play', app: 'music', what: 'Juniper Vale', whatIs: 'artist' }); assert.deepEqual(commandOfReading(named!, 'Play something by Juniper Vale.'), { kind: 'play', app: 'music', what: 'Juniper Vale', whatIs: 'artist' }, 'v6.8.8.8 s3 (C2): a named play is the play command'); assert.equal((readingOf('play', { app: 'tv', what: 'A Made-Up Show', what_is: 'unsure' }, CHOICES) as { app: string }).app, 'music', 'TV is not offered for a named play: an app that is not one of the two reads as Music');
  assert.deepEqual(readingOf('play', { app: 'music', what: 'Harbor Lights', what_is: 'none' }, CHOICES), { kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'unsure' }, 'a name with no kind is unsure'); assert.equal((readingOf('play', { app: 'music', what: 'x', what_is: 'podcast' }, CHOICES) as { whatIs: string }).whatIs, 'unsure'); assert.equal(readingOf('play', { app: 'music', what_is: 'song' }, CHOICES), null, 'a named play with no name is no reading');
  assert.deepEqual(readingOf('media', { app: 'music', action: 'pause', what: 'Harbor Lights', what_is: 'song' }, CHOICES), { kind: 'media', app: 'music', action: 'pause' }, 'a control carries no name, whatever came back'); assert.deepEqual(readingOf('media', { action: 'next' }, CHOICES), { kind: 'media', app: 'music', action: 'next' }, 'no app: Music');
  // browser: his default or an installed one; a browser not on his Mac reads as his default
  assert.deepEqual(readingOf('browser', { browser: 'Firefox', action: 'open', target: ' apple.com ', engine: '' }, CHOICES), { kind: 'browser', browser: 'Firefox', action: 'open', target: 'apple.com', engine: null });
  assert.equal((readingOf('browser', { browser: 'Netscape', action: 'search', target: 'desk lamps', engine: '' }, CHOICES) as { browser: string | null }).browser, null, 'a browser not in the choices reads default'); assert.equal((readingOf('browser', { browser: 'default', action: 'search', target: 'desk lamps' }, CHOICES) as { browser: string | null }).browser, null); assert.equal((readingOf('browser', { browser: 'Safari', action: 'search', target: 'desk lamps' }, { shortcuts: [], browsers: [] }) as { browser: string | null }).browser, null, 'no browsers known: default');
  assert.equal((readingOf('browser', { browser: 'default', action: 'search', target: 'desk lamps', engine: 'DuckDuckGo' }, CHOICES) as { engine: string | null }).engine, 'DuckDuckGo', 'the engine he named'); assert.equal(readingOf('browser', { browser: 'default', action: 'open', target: '' }, CHOICES), null, 'no address or words: no reading'); assert.equal(readingOf('browser', { browser: 'default', action: 'visit', target: 'x.com' }, CHOICES), null);
  assert.deepEqual(commandOfReading(readingOf('browser', { browser: 'default', action: 'open', target: 'apple.com' }, CHOICES)!, 'x'), { kind: 'browser', browser: null, action: 'open', target: 'apple.com', engine: null }, 'v6.8.8.8 s3 (C3): a page or a search is the browser command');
  // shortcut: one of his approved, exact
  assert.deepEqual(cmd('shortcut', { shortcut: 'Morning Mode' }), { kind: 'shortcut', name: 'Morning Mode' }); assert.equal(cmd('shortcut', { shortcut: 'Evening Mode' }), null, 'a shortcut not in his list is none'); assert.equal(cmd('shortcut', { shortcut: 'Morning Mode' }, { shortcuts: [], browsers: [] }), null);
  // an app, an event, a reminder
  assert.deepEqual(cmd('open_app', { name: ' Maps.app ' }), { kind: 'open_app', name: 'Maps' }); assert.deepEqual(readingOf('calendar_event', {}, CHOICES), { kind: 'calendar_event' }); assert.deepEqual(readingOf('reminder', null, CHOICES), { kind: 'reminder' });
  assert.deepEqual(commandOfReading({ kind: 'calendar_event' }, 'Add a dentist visit on Thursday at 3.'), { kind: 'add_event', said: 'Add a dentist visit on Thursday at 3.' }, 'v6.8.8.8 s3 (C5): an event is a command with his words; the exact draft reads the day and time'); assert.deepEqual(commandOfReading({ kind: 'reminder' }, 'Remind me to water the ferns.'), { kind: 'add_reminder', said: 'Remind me to water the ferns.' }); assert.equal(commandOfReading({ kind: 'reminder' }, '  '), null, 'no words, no draft');
});

/* ── R4: the trial switch, readCommandsFirst, and the hybrid brain under deep brain first ── */
proves({ ...C, id: 'v6888.s3.r4.the_read_is_off_with_the_trial_off_and_plain_with_it_on', sourceRef: 'router/commandRead.ts LIVE_COMMAND_READ, TRIAL_COMMAND_READ, commandReadNow, commandTrialApplies; router/intents.ts setDeepTrial' }, () => {
  try {
    setDeepTrial(false); assert.equal(LIVE_COMMAND_READ, null, 'not live until Ty\'s run'); assert.equal(TRIAL_COMMAND_READ, 'plain'); assert.equal(commandReadNow(), null, 'trial off: not read'); assert.equal(commandTrialApplies(), false);
    setDeepTrial(true); assert.equal(commandReadNow(), 'plain', 'trial on: read with plain'); assert.equal(commandTrialApplies(), true, 'and the chip and line may say so');
    setDeepTrial(false); assert.equal(commandReadNow(), null); assert.equal(commandTrialApplies(), false);
  } finally { setDeepTrial(false); }
});

proves({ ...C, id: 'v6888.s3.r4.a_replay_holding_its_arrangement_is_not_coloured_by_the_trial_switch', sourceRef: 'router/commandRead.ts commandReadNow; router/intents.ts arrangementHeld, setArrangementForRun' }, () => {
  try {
    setDeepTrial(true); assert.equal(commandReadNow(), 'plain', 'trial on, no replay: read with plain');
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true, toolList: 'short' }); assert.equal(commandReadNow(), null, 'trial on while a replay holds its arrangement: LIVE_COMMAND_READ (null) stands');
    setArrangementForRun(null); assert.equal(commandReadNow(), 'plain', 'the replay ended: the trial reads again');
  } finally { setArrangementForRun(null); setDeepTrial(false); }
});

await provesAsync({ ...C, id: 'v6888.s3.r4.readCommandsFirst_is_null_when_off_and_returns_the_reads_commands_when_on', sourceRef: 'router/router.ts readCommandsFirst (commandReadNow; {commands, ms, firstMs, way, first})' }, async () => {
  const dep = (by: Script, log?: string[]) => ({ ask: (said: string) => { log?.push(`said:${said}`); const s = scripted(by); return (async (i, sc, sg) => { log?.push(sc.name); return s.ask(i, sc, sg); }) as CommandAsk; }, shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, ...GIVEN, now: clock() });
  const asked: string[] = [];
  try {
    setDeepTrial(false);
    assert.equal(await readCommandsFirst('A made-up request for a timer.', undefined, dep({ [FIRST]: { first: 'timer', then: 'none' }, TaiTimerCommand: TIMER_30S }, asked)), null, 'off (no trial, nothing live): null'); assert.deepEqual(asked, [], 'and nothing is asked');
    setDeepTrial(true);
    const on = await readCommandsFirst('A made-up request for a timer.', undefined, dep({ [FIRST]: { first: 'timer', then: 'none' }, TaiTimerCommand: TIMER_30S }, asked));
    assert.deepEqual(on, { commands: [{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }], ms: 28, firstMs: 14, way: 'plain', first: 'timer', tried: null, named: ['timer'], heldBack: false }); assert.deepEqual(asked, ['said:A made-up request for a timer.', FIRST, 'TaiTimerCommand'], 'his words, then the first question, then the timer\'s');
    const none = await readCommandsFirst('A made-up remark.', undefined, dep({ [FIRST]: { first: 'none', then: 'none' } })); assert.deepEqual(none, { commands: [], ms: 14, firstMs: 14, way: 'plain', first: 'none', tried: null, named: [], heldBack: false }, 'a turn that is not a command: no command, one question\'s time');
    const named = await readCommandsFirst('A made-up named play.', undefined, dep({ [FIRST]: { first: 'play', then: 'none' }, TaiPlayCommand: { app: 'music', what: 'Paper Lanterns', what_is: 'album' } })); assert.deepEqual(named?.commands, [{ kind: 'play', app: 'music', what: 'Paper Lanterns', whatIs: 'album' }], 'v6.8.8.8 s3 (C2), s6 (D7): a named play is the play command, from the play kind'); assert.equal(named?.first, 'play');
  } finally { setDeepTrial(false); }
  const viaDep = await readCommandsFirst('A made-up request.', undefined, { ...dep({ [FIRST]: { first: 'open', then: 'none' }, TaiOpenCommand: { which: 'app', target: 'Maps', browser: 'default', engine: '' } }), commandRead: () => 'fewer' }); assert.equal(viaDep?.way, 'fewer'); assert.deepEqual(viaDep?.commands, [{ kind: 'open_app', name: 'Maps' }]);
});

await provesAsync({ ...C, id: 'v6888.s3.r4.appleCommandAsk_sends_the_apps_own_text_and_schema_to_the_on_device_decide', sourceRef: 'router/router.ts appleCommandAsk (nativeInvoke senses appleModel decide; decisionPrompt)' }, async () => {
  const seen: Array<{ module: string; op: string; args: Record<string, any>; deadlineMs?: number }> = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    seen.push({ module: body.module, op: body.op, args: body.args, deadlineMs: body.deadlineMs });
    const values = body.args.schema.name === FIRST ? { first: 'open_app', then: 'none' } : { name: 'Maps' };
    return new Response(`${JSON.stringify({ t: 'result', result: { values, ms: 4 }, receipt: { callId: 'c-1', ms: 1 } })}\n`);
  }) as typeof fetch);
  try {
    const said = 'A made-up request to open Maps.', ask = appleCommandAsk(said), q = firstQuestion(SHORTCUTS);
    const r = await ask(q.instructions, q.schema as never); assert.deepEqual(r, { values: { first: 'open_app', then: 'none' }, ms: 4 });
    assert.equal(seen.length, 1); assert.equal(seen[0]!.module, 'appleModel'); assert.equal(seen[0]!.op, 'decide'); assert.equal(seen[0]!.args.prompt, decisionPrompt(said, null), 'the prompt is his words, as the decision reads them'); assert.equal(seen[0]!.args.instructions, q.instructions, 'the instruction is the app\'s own'); assert.equal(seen[0]!.args.temperature, 0); assert.equal(seen[0]!.args.schema.name, FIRST); assert.equal(decideSchemaProblem(seen[0]!.args.schema), null); assert.equal(seen[0]!.deadlineMs, 8000);
    const whole = await readCommand(said, { candidate: 'plain', ask: appleCommandAsk(said), choices: CHOICES }); assert.deepEqual(whole.commands, [{ kind: 'open_app', name: 'Maps' }]); assert.deepEqual(seen.slice(1).map(x => x.args.schema.name), [FIRST, 'TaiAppCommand']);
  } finally { setNativeTransportForTests(null); }
});

/** The hybrid brain under deep brain first with a stub deep seat (the private cloud, counted) and a stub Mac command runner. */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
function deepFirstRig(first?: (text: string, signal: AbortSignal | undefined) => Promise<Awaited<ReturnType<typeof readCommandsFirst>>>) {
  const order: string[] = [], batches: MacCommand[][] = [], privateCloud = { calls: 0 };
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async (_t: string, c: TaiResponderContext) => { order.push('apple'); c.onText?.('Apple answers.'); return 'Apple answers.'; } };
  const deepSeat = { source: 'qwen-local', label: 'private cloud', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { privateCloud.calls++; order.push('deep'); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deepSeat as never, apple: apple as never, route: createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0, deepFirstReady: async () => true,
    ...(first ? { commandFirst: (async (text: string, signal: AbortSignal | undefined) => { order.push('read-start'); try { return await first(text, signal); } finally { order.push('read-end'); } }) as never } : {}),
    macCommand: (async (cmds: readonly MacCommand[], c: TaiResponderContext) => { order.push(`mac:${cmds.map(x => x.kind).join('+')}:owner-intent`); batches.push([...cmds]); const line = `Ran ${cmds.map(x => x.kind).join(' then ')}.`; c.onText?.(line); return { said: line, tried: null }; }) as never } as never);
  let n = 0;
  return { order, batches, privateCloud, ready: () => (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal),
    turn: async (text: string, extra: Record<string, unknown> = {}) => { n++; const routes: Array<Record<string, any>> = []; const out = await (brain as unknown as TaiResponder).respond(text, { turnIndex: n, history: [], currentTurnId: `t-${n}`, sessionId: 'gate-r', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {}, ...extra } as unknown as TaiResponderContext); return { out, routes }; } };
}
/** The read's record as the turn ends with it: the last commandFirst the turn reported (s6 G6: the route is told once when the read ends and again when no deep brain was asked). */
const cfOf = (routes: Array<Record<string, any>>) => routes.filter(r => r.commandFirst).at(-1)!.commandFirst;
const through = (by: Script) => (text: string, signal: AbortSignal | undefined) => readCommandsFirst(text, signal, { commandRead: () => 'plain', ask: () => scripted(by).ask, shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, ...GIVEN, now: clock() });

await provesAsync({ ...C, id: 'v6888.s3.r4.under_deep_first_a_command_the_read_named_is_run_by_locai_and_no_private_cloud_call_is_made', sourceRef: 'brains/hybridBrain.ts deep-first branch (opts.commandFirst → macCommand); router/router.ts readCommandsFirst' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const h = deepFirstRig(through({ [FIRST]: { first: 'timer', then: 'none' }, TaiTimerCommand: TIMER_30S })); await h.ready();
    const t = await h.turn('A made-up request for a timer.');
    assert.equal(t.out, 'Ran set_timer.'); assert.deepEqual(h.batches, [[{ kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]], 'the macCommand stub ran the command');
    assert.deepEqual(h.order, ['read-start', 'read-end', 'mac:set_timer:owner-intent'], 'the read, then the command; nothing else'); assert.equal(h.privateCloud.calls, 0, 'no private-cloud call on a turn the read ran'); assert.ok(!h.order.includes('deep') && !h.order.includes('apple'));
    const cf = cfOf(t.routes); assert.deepEqual(cf, { way: 'plain', ms: 28, firstMs: 14, first: 'timer', command: 'set_timer', named: ['timer'], deepAsked: false }, 'the route carries the read, its time, the first question\'s time, what it named, and that no deep brain was asked');
    assert.ok(t.routes.some(r => r.turnArrangement === 'deep-first' && /no deep brain was asked/.test(r.reason)), 'and says no deep brain was asked');
    // a pair is run in his order, still no private-cloud call
    const p = deepFirstRig(through({ [FIRST]: { first: 'media', then: 'timer' }, TaiMediaCommand: PLAIN_PAUSE, TaiTimerCommand: TIMER_30S })); await p.ready(); const pt = await p.turn('A made-up pair.');
    assert.deepEqual(p.batches, [[{ kind: 'media', app: 'music', action: 'pause' }, { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]]); assert.equal(p.privateCloud.calls, 0); assert.equal(cfOf(pt.routes).command, 'media'); assert.equal(cfOf(pt.routes).firstMs, 14);
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6888.s3.r4.under_deep_first_a_turn_the_read_named_none_on_goes_to_the_deep_seat_once_after_the_first_question', sourceRef: 'brains/hybridBrain.ts deep-first branch (command-first none → qwen.respond once)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    const s = scripted({ [FIRST]: { first: 'none', then: 'none' } });
    const h = deepFirstRig((text, signal) => readCommandsFirst(text, signal, { commandRead: () => 'plain', ask: () => s.ask, shortcutNames: () => SHORTCUTS, browserNames: () => BROWSERS, ...GIVEN, now: clock() })); await h.ready();
    const t = await h.turn('Why is a made-up mix muddy in the low mids?');
    assert.equal(t.out, 'Deep answers.'); assert.deepEqual(h.order, ['read-start', 'read-end', 'deep'], 'the deep seat only after the read ended'); assert.equal(h.privateCloud.calls, 1, 'the deep seat is asked once'); assert.deepEqual(h.batches, [], 'no command ran'); assert.deepEqual(s.names(), [FIRST], 'a turn that is not a command paid one question');
    assert.deepEqual(cfOf(t.routes), { way: 'plain', ms: 14, firstMs: 14, first: 'none', command: 'none', named: [], deepAsked: true }, 'the read is recorded, naming none, with the first question\'s time');
    // v6.8.8.8 s3 (C2): a play he named is the play command: LocAI runs it and the deep seat is never called. A TV named has none: the deep seat answers once
    const n = deepFirstRig(through({ [FIRST]: { first: 'play', then: 'none' }, TaiPlayCommand: { app: 'music', what: 'Paper Lanterns', what_is: 'album' } })); await n.ready(); const nt = await n.turn('A made-up named play.');
    assert.equal(nt.out, 'Ran play.'); assert.equal(n.privateCloud.calls, 0); assert.deepEqual(n.batches, [[{ kind: 'play', app: 'music', what: 'Paper Lanterns', whatIs: 'album' }]]); assert.deepEqual(cfOf(nt.routes), { way: 'plain', ms: 28, firstMs: 14, first: 'play', command: 'play', named: ['play'], deepAsked: false }, 'it named a play, and LocAI ran the play');
    const tv = deepFirstRig(through({ [FIRST]: { first: 'play', then: 'none' }, TaiPlayCommand: { app: 'music', what: '', what_is: 'unsure' } })); await tv.ready(); const tvt = await tv.turn('A made-up named show.');
    assert.equal(tvt.out, 'Deep answers.'); assert.equal(tv.privateCloud.calls, 1); assert.deepEqual(tv.batches, []); assert.deepEqual(cfOf(tvt.routes), { way: 'plain', ms: 28, firstMs: 14, first: 'play', command: 'none', named: [], deepAsked: true }, 'it named a play with no name to play, and ran none (v6.8.8.8 s6, D7: TV is not offered for a named play, so the case that was a TV named is a play with no name)');
    // a read that fails goes on to the deep seat with no mark
    const f = deepFirstRig(async () => null); await f.ready(); const ft = await f.turn('A made-up question.'); assert.equal(ft.out, 'Deep answers.'); assert.equal(f.privateCloud.calls, 1); assert.ok(!ft.routes.some(r => r.commandFirst));
  } finally { setArrangementForRun(null); }
});

await provesAsync({ ...C, id: 'v6888.s3.r4.with_the_trial_on_the_default_read_asks_apple_on_this_mac_and_with_it_off_the_deep_seat_gets_the_turn_at_once', sourceRef: 'brains/hybridBrain.ts default opts.commandFirst = readCommandsFirst; router/router.ts appleCommandAsk; router/commandRead.ts commandReadNow' }, async () => {
  const asked: Array<{ name: string; prompt: string }> = [];
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^\/launcher/, ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path !== '/tai/native/invoke') return new Response('{}', { status: 404 });
    asked.push({ name: body.args.schema.name, prompt: body.args.prompt }); const text = String(body.args.prompt);
    const values = body.args.schema.name === FIRST ? (/timer/.test(text) ? { first: 'timer', then: 'none' } : { first: 'none', then: 'none' }) : TIMER_30S;
    return new Response(`${JSON.stringify({ t: 'result', result: { values, ms: 4 }, receipt: { callId: 'c-1', ms: 1 } })}\n`);
  }) as typeof fetch);
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    setDeepTrial(false); const off = deepFirstRig(); await off.ready(); const o = await off.turn('A made-up request for a timer.');
    assert.equal(o.out, 'Deep answers.'); assert.deepEqual(off.order, ['deep'], 'trial off: no read; the deep seat gets the turn at once'); assert.deepEqual(asked, [], 'nothing asked on this Mac'); assert.ok(!o.routes.some(r => r.commandFirst));
    setArrangementForRun(null);   // a replay holding its arrangement is not coloured by the trial; his own conversations run deep-first by the trial alone
    setDeepTrial(true); const on = deepFirstRig(); await on.ready(); const t = await on.turn('A made-up request for a timer.');
    // s6 (G6): his switch reads, but TRIAL_COMMAND_KINDS is empty until his Mac measures it, so the read's timer is held back and the deep seat answers
    assert.equal(t.out, 'Deep answers.'); assert.deepEqual(on.batches, [], 'no command ran: no kind is allowed yet'); assert.equal(on.privateCloud.calls, 1, 'trial on, no kind allowed: the turn goes on to the deep seat'); assert.deepEqual(asked.map(x => x.name), [FIRST, 'TaiTimerCommand'], 'two questions to Apple on this Mac');
    const cf = cfOf(t.routes); assert.equal(cf.way, 'plain'); assert.equal(cf.first, 'timer'); assert.equal(cf.command, 'none'); assert.deepEqual(cf.named, ['timer']); assert.equal(cf.heldBack, true); assert.equal(cf.deepAsked, true); assert.ok(Number.isFinite(cf.ms) && Number.isFinite(cf.firstMs) && cf.firstMs >= 0 && cf.ms >= cf.firstMs, 'the times are numbers');
    asked.length = 0; const other = deepFirstRig(); await other.ready(); const ot = await other.turn('A made-up question about gardens.');
    assert.equal(ot.out, 'Deep answers.'); assert.equal(other.privateCloud.calls, 1); assert.deepEqual(asked.map(x => x.name), [FIRST], 'a turn that is not a command asks one question');
  } finally { setArrangementForRun(null); setDeepTrial(false); setNativeTransportForTests(null); }
});

finishEvidenceSuite('v6.8.8.8 s3 Gate R: the command read as small questions (R1, R2, R4)');
