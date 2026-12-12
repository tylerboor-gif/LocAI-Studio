// v6.8.8.8 session 6, Gate D (D1, D3, D6, D7 and the rule-22 stand-ins). Real router/commandRead.ts (fieldWhy, elsewhere, openOutcome,
// readingOutcome, toolOutcome, commandOutcome, readCommand with its trace for plain, fewer, tools and gated, commandTools,
// detailQuestion), scripts/tai-native/apple-tool-limits.mjs (appleToolDeclsProblem, appleToolCallProblem), the Swift source read as
// text (AppleToolCalls.swift, AppleModelModule.swift), and the fixture broker (the stand-in of rule 22) over its real socket.
// Stubbed: only the read's own answers (a scripted `ask` and `askTools`). Made-up sentences, shortcut and browser names; no clock of
// today; no model, no network. $0.
// Proves: D7 a media control has action and app and no name, a named play is its own kind with what, what_is and app (all required),
// the six tools, five without shortcuts, and KIND_COVERS for play; D6 each tool field keeps its own optional mark (only open's engine and
// the timer's amount and label are optional), the one list refuses a non-boolean optional in Swift's words, appleToolCallProblem says
// what Apple's guided generation could not have returned, Swift reads `optional` and builds the argument with it, and the stand-in
// refuses a call Apple could not make (invalid-call) and asks on a fresh session when told useWarm false; D1/D3 every reader says why
// it gave nothing (which absent, target empty, text in another field, name refused, not a choice, no command and why), and the read's
// trace holds what was asked, every call as the route returned it, what was ignored, what was named with its reading and command,
// and why there was none, never a bare null.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { APPLE_TOOL_LIMITS, appleToolCallProblem, appleToolDeclsProblem } from '../../scripts/tai-native/apple-tool-limits.mjs';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { MAC_HISTORY_SENTENCES } from '../../scripts/probe/probes/replay-readers-lib.mjs';
import { COMMAND_READ_KINDS, FEWER_KINDS, KIND_COVERS, PLAY_KINDS, actQuestion, actQuestionLean, commandOutcome, commandTools, detailQuestion, elsewhere, fewerQuestion, fieldWhy, firstQuestion, firstQuestionLean, firstQuestionNoneFirst,
  openOutcome, readCommand, readingOutcome, toolOutcome, type CommandAsk, type CommandAskTools, type CommandReading, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Field = { name: string; kind: string; choices?: string[]; description: string; optional?: boolean };
const NAMES = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: NAMES, browsers: BROWSERS };
const swiftOf = (f: string) => readFileSync(`scripts/tai-native/Senses/${f}`, 'utf8');
const textOf = (q: { instructions: string; schema: { fields: readonly unknown[] } }) => JSON.stringify([q.instructions, q.schema]);

/* ── D7: media is two kinds ── */
proves({ ...C, id: 'v6888.s6.d7.a_media_control_has_no_name_field_a_named_play_has_what_what_is_and_app_all_required_and_the_tools_are_six', sourceRef: 'router/commandRead.ts detailQuestion (media, play), commandTools, KIND_COVERS, COMMAND_READ_KINDS, FEWER_KINDS' }, () => {
  const fields = (k: 'media' | 'play') => detailQuestion(k, CHOICES)!.schema.fields as Field[];
  assert.deepEqual(fields('media').map(f => [f.name, !!f.optional]), [['action', false], ['app', false]], 'a control: action and app, no field for a name');
  assert.deepEqual(fields('play').map(f => [f.name, !!f.optional]), [['what', false], ['what_is', false], ['app', false]], 'a named play: what, what it is and the app, all required');
  assert.equal(detailQuestion('media', CHOICES)!.schema.name, 'TaiMediaCommand'); assert.equal(detailQuestion('play', CHOICES)!.schema.name, 'TaiPlayCommand');
  assert.deepEqual(fields('play').find(f => f.name === 'what_is')!.choices, [...PLAY_KINDS]); assert.deepEqual(fields('play').find(f => f.name === 'app')!.choices, ['music', 'spotify'], 'a named play is in Music or Spotify');
  assert.deepEqual(fields('media').find(f => f.name === 'app')!.choices, ['music', 'tv', 'spotify'], 'a control may be in TV');
  for (const k of ['media', 'play'] as const) assert.equal(decideSchemaProblem(detailQuestion(k, CHOICES)!.schema as never), null, k);
  assert.ok(COMMAND_READ_KINDS.includes('play' as never) && FEWER_KINDS.includes('play' as never), 'both first questions can name play'); assert.deepEqual([...KIND_COVERS.play!], ['play']); assert.deepEqual([...KIND_COVERS.media!], ['media']);
  for (const q of [firstQuestion(NAMES), fewerQuestion(NAMES)]) for (const f of q.schema.fields as unknown as Field[]) assert.ok(f.choices!.includes('play') && f.choices!.includes('media'), `${q.schema.name}: ${f.name} offers media and play`);
  assert.deepEqual(commandTools(CHOICES).map(t => t.name), ['open', 'media', 'play', 'timer', 'shortcut', 'add']); assert.deepEqual(commandTools({ browsers: BROWSERS }).map(t => t.name), ['open', 'media', 'play', 'timer', 'add'], 'five without his shortcuts');
  assert.ok(commandTools(CHOICES).length <= APPLE_TOOL_LIMITS.maxTools);
  const by = (n: string) => commandTools(CHOICES).find(t => t.name === n)!;
  assert.deepEqual(by('media').fields.map(f => f.name), ['action', 'app'], 'the media tool has no what field'); assert.deepEqual(by('play').fields.map(f => f.name), ['what', 'what_is', 'app']);
});

proves({ ...C, id: 'v6888.s6.d7.a_control_reads_with_no_name_and_a_named_play_reads_with_its_name_or_not_at_all', sourceRef: 'router/commandRead.ts readingOutcome (media, play), toolOutcome, commandOutcome' }, () => {
  assert.deepEqual(readingOutcome('media', { action: 'pause', app: 'tv' }), { reading: { kind: 'media', app: 'tv', action: 'pause' }, why: null });
  assert.deepEqual(readingOutcome('media', { action: 'play' }).reading, { kind: 'media', app: 'music', action: 'play' }, 'no app: Music');
  assert.deepEqual(readingOutcome('media', { action: 'play', what: 'Made Up Tune', what_is: 'song' }).reading, { kind: 'media', app: 'music', action: 'play' }, 'a control carries no name');
  assert.deepEqual(readingOutcome('play', { what: 'Made Up Tune', what_is: 'song', app: 'spotify' }), { reading: { kind: 'play', app: 'spotify', what: 'Made Up Tune', whatIs: 'song' }, why: null });
  assert.deepEqual(readingOutcome('play', { what: 'Made Up Tune' }).reading, { kind: 'play', app: 'music', what: 'Made Up Tune', whatIs: 'unsure' }, 'no kind: unsure, no app: Music');
  for (const [v, why] of [[{ what_is: 'song', app: 'music' }, 'what absent'], [{ what: '', what_is: 'song' }, 'what empty'], [{ what: null }, 'what null'], [{ what: 7 }, 'what not text'], [{ what: 'none', what_is: 'song' }, 'what refused']] as Array<[Values, string]>) {
    const o = readingOutcome('play', v); assert.equal(o.reading, null, JSON.stringify(v)); assert.ok(o.why!.startsWith(why), `${JSON.stringify(v)}: ${o.why}`);
  }
  assert.equal(readingOutcome('media', { app: 'music' }).why, 'action absent'); assert.equal(readingOutcome('media', { action: 'stop' }).why, 'action not a choice');
  assert.deepEqual(toolOutcome('play', { what: 'Made Up Tune', what_is: 'album', app: 'music' }).reading, { kind: 'play', app: 'music', what: 'Made Up Tune', whatIs: 'album' }); assert.deepEqual(toolOutcome('media', { action: 'next', app: 'music' }).reading, { kind: 'media', app: 'music', action: 'next' });
  assert.deepEqual(commandOutcome({ kind: 'play', app: 'music', what: 'Made Up Tune', whatIs: 'album' }).command, { kind: 'play', app: 'music', what: 'Made Up Tune', whatIs: 'album' });
  assert.deepEqual(commandOutcome({ kind: 'media', app: 'tv', action: 'pause' }).command, { kind: 'media', app: 'tv', action: 'pause' });
});

/* ── D3: every reader says why it gave nothing ── */
proves({ ...C, id: 'v6888.s6.d3.every_reader_says_why_it_gave_nothing_which_field_and_what_was_in_it_and_where_the_text_came_back_instead', sourceRef: 'router/commandRead.ts fieldWhy, elsewhere, openOutcome, readingOutcome, toolOutcome, commandOutcome' }, () => {
  assert.equal(fieldWhy({}, 'which'), 'which absent'); assert.equal(fieldWhy({ which: undefined }, 'which'), 'which absent'); assert.equal(fieldWhy({ target: null }, 'target'), 'target null'); assert.equal(fieldWhy({ target: '' }, 'target'), 'target empty'); assert.equal(fieldWhy({ target: '  ' }, 'target'), 'target empty');
  assert.equal(fieldWhy({ target: 4 }, 'target'), 'target not text'); assert.equal(fieldWhy({ which: 'tab' }, 'which', ['app', 'page']), 'which not a choice'); assert.equal(fieldWhy({ name: 'a/b' }, 'name'), 'name refused');
  assert.equal(elsewhere({ which: 'app', target: '', engine: 'Maps' }, ['which', 'target']), '; text in engine'); assert.equal(elsewhere({ which: 'app', target: '', browser: 'default' }, ['which', 'target']), '', 'an enum\'s default is not text that went elsewhere');
  assert.equal(elsewhere({ target: '', browser: 'Safari', engine: 'Maps' }, ['target']), '; text in browser, engine'); assert.equal(elsewhere({ a: 3, b: null, c: '  ' }, []), '');
  // `open`: every shape the tools route can return for an app
  const open = (v: unknown) => openOutcome(v, CHOICES);
  assert.deepEqual(open({ which: 'app', target: 'Notes', browser: 'default' }), { reading: { kind: 'open_app', name: 'Notes' }, why: null });
  const cases: Array<[unknown, string]> = [
    [{ which: 'app', target: '', browser: 'default' }, 'app: target empty'], [{ which: 'app', target: '', engine: 'Maps' }, 'app: target empty; text in engine'], [{ which: 'app', browser: 'default' }, 'app: target absent'], [{ which: 'app', target: null }, 'app: target null'], [{ which: 'app', target: 7 }, 'app: target not text'],
    [{ which: 'app', target: 'a/b' }, 'app: target refused'], [{ target: 'Notes', browser: 'default' }, 'which absent'], [{ which: null, target: 'Notes' }, 'which null'], [{ which: 'tab', target: 'Notes' }, 'which not a choice'], [{ which: '', target: 'Notes' }, 'which empty'], [null, 'which absent'], [[], 'which absent'], ['text', 'which absent'],
    [{ which: 'page', target: '' }, 'page: target empty'], [{ which: 'search', target: '', engine: 'Maps' }, 'search: target empty; text in engine'], [{ which: 'search' }, 'search: target absent'],
  ];
  for (const [v, why] of cases) { const o = open(v); assert.equal(o.reading, null, JSON.stringify(v)); assert.equal(o.why, why, JSON.stringify(v)); }
  assert.deepEqual(open({ which: 'page', target: 'example.org', browser: 'Safari' }).reading, { kind: 'browser', browser: 'Safari', action: 'open', target: 'example.org', engine: null });
  // the tools route: the same shapes, by tool name; `which` absent is the open tool's own
  assert.equal(toolOutcome('open', { target: 'Notes' }, CHOICES).why, 'which absent'); assert.equal(toolOutcome('open', { which: 'app', target: '' }, CHOICES).why, 'app: target empty'); assert.equal(toolOutcome('open', { which: 'app', target: '', engine: 'Maps' }, CHOICES).why, 'app: target empty; text in engine');
  assert.equal(toolOutcome('quit_app', {}, CHOICES).why, 'not one of the tools'); assert.equal(toolOutcome('constructor', {}, CHOICES).why, 'not one of the tools'); assert.equal(toolOutcome('add', {}, CHOICES).why, 'what absent'); assert.equal(toolOutcome('add', { what: 'meeting' }, CHOICES).why, 'what not a choice');
  assert.equal(toolOutcome('shortcut', { shortcut: 'Rm Everything' }, CHOICES).why, 'shortcut not a choice'); assert.equal(toolOutcome('shortcut', {}, CHOICES).why, 'shortcut absent'); assert.equal(toolOutcome('timer', {}, CHOICES).why, 'action absent');
  // the kinds of the first question's details
  assert.equal(readingOutcome('open_app', { name: '' }).why, 'name empty'); assert.equal(readingOutcome('open_app', { title: 'Notes' }).why, 'name absent; text in title'); assert.equal(readingOutcome('browser', { action: 'search', target: '' }).why, 'target empty');
  assert.equal(readingOutcome('browser', { target: 'x' }).why, 'action absent'); assert.equal(readingOutcome('calendar_event', {}).why, null); assert.equal(readingOutcome('reminder', {}).why, null);
  // a reading LocAI has no command for says why
  assert.equal(commandOutcome({ kind: 'timer', action: 'set', amount: null, unit: 'minutes', label: null }).why, 'timer amount not read'); assert.equal(commandOutcome({ kind: 'timer', action: 'set', amount: 2, unit: 'seconds', label: null }).why, 'timer length out of range'); assert.equal(commandOutcome({ kind: 'timer', action: 'set', amount: 99, unit: 'hours', label: null }).why, 'timer length out of range');
  assert.equal(commandOutcome({ kind: 'calendar_event' }, '  ').why, 'nothing said to draft from'); assert.equal(commandOutcome({ kind: 'reminder' }, '').why, 'nothing said to draft from'); assert.equal(commandOutcome({ kind: 'reminder' }, 'A made-up reminder.').why, null);
  for (const r of [{ kind: 'timer', action: 'cancel', amount: null, unit: 'minutes', label: null }, { kind: 'timer', action: 'time_left', amount: null, unit: 'minutes', label: null }, { kind: 'open_app', name: 'Notes' }] as CommandReading[]) assert.equal(commandOutcome(r).why, null, r.kind);
  // never a bare null: whenever there is no reading or no command there is a reason, over a spread of shapes
  const shapes: unknown[] = [null, undefined, 0, '', [], {}, { which: 3 }, { which: 'app' }, { which: 'app', target: ' ' }, { which: 'page', target: 7 }, { action: 'search' }];
  for (const v of shapes) { for (const k of ['open_app', 'media', 'play', 'timer', 'shortcut', 'browser'] as const) { const o = readingOutcome(k, v, CHOICES); assert.ok(o.reading || (typeof o.why === 'string' && o.why.length > 0), `${k} ${JSON.stringify(v)}`); } const o = openOutcome(v, CHOICES); assert.ok(o.reading || o.why!.length > 0); for (const n of ['open', 'media', 'play', 'timer', 'shortcut', 'add', 'nope']) { const t = toolOutcome(n, v, CHOICES); assert.ok(t.reading || (t.why ?? '').length > 0, `${n} ${JSON.stringify(v)}`); } }
});

/* ── D1: the read's trace ── */
const scripted = (values: (name: string, order?: string) => Values | Error | null, calls?: Array<{ name: string; arguments: Values; raw?: unknown; atMs?: number; afterAnswer?: boolean }>, toolMode = 'required') => {
  const log: string[] = [];
  const ask: CommandAsk = async (instructions, schema) => { const order = /second one/.test(instructions) ? 'second' : /first one/.test(instructions) ? 'first' : undefined; log.push(schema.name); const v = values(schema.name, order); if (v instanceof Error) throw v; return { values: v ?? {}, ms: 3, prewarmed: schema.name === 'TaiMacCommandKind' || schema.name === 'TaiMacCommandAct' };
  };
  const askTools: CommandAskTools = async () => ({ calls: calls ?? [], ms: 4, toolMode });
  return { ask, askTools, log };
};
const clock = () => { let t = 100; return () => (t += 5); };
const go = (candidate: 'plain' | 'fewer' | 'tools' | 'gated', said: string, s: ReturnType<typeof scripted>, choices: ReadChoices = CHOICES) => readCommand(said, { candidate, ask: s.ask, askTools: s.askTools, choices, now: clock() });

await provesAsync({ ...C, id: 'v6888.s6.d1.the_plain_and_fewer_trace_holds_each_question_with_its_values_each_thing_named_with_its_reading_and_command_and_why_there_was_none', sourceRef: 'router/commandRead.ts readCommand (plain, fewer) → CommandRead.trace' }, async () => {
  const said = 'A made-up request to open Notes.';
  const ok = await go('plain', said, scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'open_app', then: 'none' } : { name: 'Notes' })));
  assert.deepEqual(ok.trace.asked.map(a => a.question), ['TaiMacCommandKind', 'TaiAppCommand']); assert.deepEqual(ok.trace.asked[0]!.values, { first: 'open_app', then: 'none' }); assert.deepEqual(ok.trace.asked[1]!.values, { name: 'Notes' }); assert.ok(ok.trace.asked.every(a => a.ms != null && Number.isFinite(a.ms)), 'each has its time');
  assert.equal(ok.trace.asked[0]!.prewarmed, true); assert.equal(ok.trace.calls, null, 'no tools session'); assert.deepEqual(ok.trace.ignored, []); assert.equal(ok.trace.why, null);
  assert.deepEqual(ok.trace.named, [{ named: 'open_app', reading: { kind: 'open_app', name: 'Notes' }, why: null, command: { kind: 'open_app', name: 'Notes' }, commandWhy: null }]);
  // a pair of one kind: each question says which, and the trace keeps it
  const two = await go('plain', 'A made-up pair.', scripted((n, o) => (n === 'TaiMacCommandKind' ? { first: 'open_app', then: 'open_app' } : { name: o === 'second' ? 'Maps' : 'Notes' })));
  assert.deepEqual(two.trace.asked.map(a => [a.question, a.order]), [['TaiMacCommandKind', undefined], ['TaiAppCommand', 'first'], ['TaiAppCommand', 'second']]); assert.equal(two.trace.named.length, 2);
  // a stay: why is first none
  const none = await go('plain', 'A made-up remark.', scripted(() => ({ first: 'none', then: 'none' }))); assert.equal(none.trace.why, 'first none'); assert.deepEqual(none.trace.named, []); assert.deepEqual(none.trace.asked.map(a => a.question), ['TaiMacCommandKind']);
  const odd = await go('plain', 'A made-up remark.', scripted(() => ({ first: 'quit_app', then: 'none' }))); assert.equal(odd.trace.why, 'first first not a choice', 'a first that is not one of the kinds says so ("first", then the field\'s own state)'); assert.equal(odd.first, 'none');
  const empty = await go('plain', 'A made-up remark.', scripted(() => ({}))); assert.equal(empty.trace.why, 'first first absent');
  // a kind named whose details were not read: its field is the reason; the command's reason is absent because there is no reading
  const bad = await go('plain', said, scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'open_app', then: 'none' } : { name: '' }))); assert.equal(bad.commands.length, 0); assert.equal(bad.trace.why, 'a kind named was not read'); assert.deepEqual(bad.trace.named[0], { named: 'open_app', reading: null, why: 'name empty', command: null, commandWhy: null });
  const failed = await go('plain', said, scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'open_app', then: 'none' } : new Error('detail failed')))); assert.equal(failed.trace.named[0]!.why, 'question failed'); assert.ok(failed.trace.asked[1]!.failed, 'the failed question is kept with its failure'); assert.equal(failed.trace.asked[1]!.values, null);
  // a reading LocAI has no command for
  const timer = await go('plain', said, scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'timer', then: 'none' } : { action: 'set', unit: 'minutes' }))); assert.equal(timer.trace.why, 'no command for a reading'); assert.equal(timer.trace.named[0]!.commandWhy, 'timer amount not read'); assert.equal(timer.trace.named[0]!.why, null); assert.ok(timer.trace.named[0]!.reading);
  const ev = await go('plain', '  ', scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'calendar_event', then: 'none' } : {}))); assert.equal(ev.trace.named[0]!.commandWhy, 'nothing said to draft from');
  // fewer: open's own question
  const fewer = await go('fewer', said, scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'open', then: 'none' } : { which: 'app', target: '', engine: 'Maps' }))); assert.equal(fewer.trace.why, 'a kind named was not read'); assert.equal(fewer.trace.named[0]!.why, 'app: target empty; text in engine'); assert.deepEqual(fewer.trace.asked.map(a => a.question), ['TaiMacCommandKind', 'TaiOpenCommand']);
  // a media control and a named play are two questions
  const media = await go('plain', 'A made-up pair.', scripted((n) => (n === 'TaiMacCommandKind' ? { first: 'media', then: 'play' } : n === 'TaiMediaCommand' ? { action: 'pause', app: 'music' } : { what: 'Made Up Tune', what_is: 'song', app: 'music' })));
  assert.deepEqual(media.trace.asked.map(a => a.question), ['TaiMacCommandKind', 'TaiMediaCommand', 'TaiPlayCommand']); assert.deepEqual(media.commands, [{ kind: 'media', app: 'music', action: 'pause' }, { kind: 'play', app: 'music', what: 'Made Up Tune', whatIs: 'song' }]); assert.deepEqual([media.first, media.then], ['media', 'play']);
  // a first question that throws carries what was asked so far on the error
  const thrown = await readCommand(said, { candidate: 'plain', ask: async () => { throw Object.assign(new Error('boom'), { code: 'timeout' }); }, choices: CHOICES }).then(() => null, (e: { readTrace?: { asked: Array<{ failed?: string; values: unknown }>; why: string } }) => e);
  assert.ok(thrown?.readTrace, 'the error carries readTrace'); assert.equal(thrown!.readTrace!.why, 'failed: timeout'); assert.equal(thrown!.readTrace!.asked.length, 1); assert.equal(thrown!.readTrace!.asked[0]!.failed, 'timeout'); assert.equal(thrown!.readTrace!.asked[0]!.values, null);
});

await provesAsync({ ...C, id: 'v6888.s6.d1.the_tools_and_gated_trace_holds_every_call_as_the_route_returned_it_what_was_ignored_and_why_each_stay_or_miss_has_a_reason', sourceRef: 'router/commandRead.ts readCommand (tools, gated) → CommandRead.trace (calls, ignored, named, why)' }, async () => {
  const said = 'A made-up request to open Notes.';
  const call = { name: 'open', arguments: { which: 'app', target: 'Notes', browser: 'default' }, raw: { which: 'app', target: 'Notes', browser: 'default' }, atMs: 12, afterAnswer: false };
  const ok = await go('tools', said, scripted(() => null, [call]));
  assert.deepEqual(ok.trace.calls, [call], 'every call, exactly as the route returned it (raw, atMs, afterAnswer kept)'); assert.deepEqual(ok.trace.asked, []); assert.equal(ok.trace.why, null); assert.deepEqual(ok.trace.named, [{ named: 'open', reading: { kind: 'open_app', name: 'Notes' }, why: null, command: { kind: 'open_app', name: 'Notes' }, commandWhy: null }]);
  // no call at all, and a call to nothing it was given
  const none = await go('tools', said, scripted(() => null, [])); assert.equal(none.trace.why, 'no tool called'); assert.deepEqual(none.trace.calls, []); assert.deepEqual(none.trace.named, []);
  const bogus = { name: 'quit_app', arguments: { name: 'Music' } }, only = await go('tools', said, scripted(() => null, [bogus])); assert.equal(only.trace.why, 'no call to its tools'); assert.deepEqual(only.trace.ignored, [{ name: 'quit_app', why: 'not one of the tools' }]); assert.deepEqual(only.trace.calls, [bogus], 'the call it could not read is kept');
  const noSc = await go('tools', said, scripted(() => null, [{ name: 'shortcut', arguments: { shortcut: 'Morning Mode' } }]), { browsers: BROWSERS }); assert.deepEqual(noSc.trace.ignored, [{ name: 'shortcut', why: 'no shortcuts offered' }]); assert.equal(noSc.trace.why, 'no call to its tools');
  const three = await go('tools', said, scripted(() => null, [call, { name: 'timer', arguments: { action: 'cancel' } }, { name: 'media', arguments: { action: 'pause' } }])); assert.deepEqual(three.trace.ignored, [{ name: 'media', why: 'a third call' }]); assert.equal(three.trace.calls!.length, 3, 'all three are kept'); assert.equal(three.trace.named.length, 2);
  // the open tool's shapes: each is its own reason on the named entry, and why for the turn
  for (const [args, why] of [[{ which: 'app', target: '' }, 'app: target empty'], [{ which: 'app', target: '', engine: 'Maps' }, 'app: target empty; text in engine'], [{ target: 'Notes' }, 'which absent']] as Array<[Values, string]>) {
    const r = await go('gated', said, scripted((n) => ({ act: true }[n === 'TaiMacCommandAct' ? 'act' : 'x'] as never) ? { act: true } : {}, [{ name: 'open', arguments: args, raw: args }]));
    assert.equal(r.commands.length, 0, JSON.stringify(args)); assert.equal(r.trace.why, 'a kind named was not read'); assert.equal(r.trace.named[0]!.why, why, JSON.stringify(args)); assert.equal(r.trace.named[0]!.reading, null); assert.deepEqual(r.trace.calls![0]!.raw, args, 'the arguments as Apple returned them'); assert.equal(r.toolMode, 'required');
  }
  // gated: a no, a failed yes or no, a yes with no call
  const no = await go('gated', said, scripted(() => ({ act: false }), [call])); assert.equal(no.trace.why, 'act false'); assert.equal(no.trace.calls, null, 'no tools session on a no'); assert.deepEqual(no.trace.asked.map(a => a.question), ['TaiMacCommandAct']);
  const odd = await go('gated', said, scripted(() => ({ act: 'yes' }), [call])); assert.equal(odd.trace.why, 'act refused', 'a yes that is text is refused, never read as a yes'); assert.equal(odd.commands.length, 0);
  const absent = await go('gated', said, scripted(() => ({}), [call])); assert.equal(absent.trace.why, 'act absent');
  const yesNone = await go('gated', said, scripted(() => ({ act: true }), [])); assert.equal(yesNone.trace.why, 'no tool called');
  // a reading with no command
  const t = await go('tools', said, scripted(() => null, [{ name: 'timer', arguments: { action: 'set', unit: 'minutes' } }])); assert.equal(t.trace.why, 'no command for a reading'); assert.equal(t.trace.named[0]!.commandWhy, 'timer amount not read');
  // a pair through the tools: both named, both with their own reading and command
  const pair = await go('tools', 'A made-up pair.', scripted(() => null, [call, { name: 'play', arguments: { what: 'Made Up Tune', what_is: 'song', app: 'music' } }])); assert.deepEqual(pair.trace.named.map(n => [n.named, n.command?.kind]), [['open', 'open_app'], ['play', 'play']]); assert.equal(pair.trace.why, null);
});

/* ── D6: a tool field keeps its own optional mark ── */
proves({ ...C, id: 'v6888.s6.d6.each_tool_field_keeps_its_own_optional_mark_only_opens_engine_and_the_timers_amount_and_label_are_optional', sourceRef: 'router/commandRead.ts toolFields, commandTools; scripts/tai-native/apple-tool-limits.mjs appleToolDeclsProblem' }, () => {
  for (const choices of [CHOICES, { browsers: BROWSERS }, {}]) {
    const tools = commandTools(choices); assert.equal(appleToolDeclsProblem(tools), null);
    const marks = Object.fromEntries(tools.map(t => [t.name, t.fields.filter(f => f.optional === true).map(f => f.name)]));
    assert.deepEqual(marks, { open: ['engine'], media: [], play: [], timer: ['amount', 'label'], ...(choices.shortcuts ? { shortcut: [] } : {}), add: [] }, 'only open\'s engine and the timer\'s amount and label are optional');
    for (const t of tools) for (const f of t.fields) assert.ok(f.optional === undefined || f.optional === true, `${t.name}.${f.name}: optional is true or left off, never false`);
    const open = tools.find(t => t.name === 'open')!; for (const n of ['which', 'target', 'browser']) assert.ok(!('optional' in open.fields.find(f => f.name === n)!), `open.${n} carries no optional (required)`);
    const play = tools.find(t => t.name === 'play')!; for (const f of play.fields) assert.ok(!('optional' in f), `play.${f.name} is required`);
    const timer = tools.find(t => t.name === 'timer')!; for (const n of ['action', 'unit']) assert.ok(!('optional' in timer.fields.find(f => f.name === n)!), `timer.${n} is required`);
  }
  // each tool's fields are its question's, with the same marks
  const q = detailQuestion('timer', CHOICES)!.schema.fields as Field[], t = commandTools(CHOICES).find(x => x.name === 'timer')!.fields; assert.deepEqual(t.map(f => [f.name, !!f.optional]), q.map(f => [f.name, !!f.optional]));
});

proves({ ...C, id: 'v6888.s6.d6.the_one_list_refuses_a_non_boolean_optional_in_swifts_words_and_says_what_apples_model_could_not_have_called', sourceRef: 'scripts/tai-native/apple-tool-limits.mjs appleToolDeclsProblem, appleToolCallProblem' }, () => {
  const one = (fields: unknown[]) => [{ name: 'a_tool', description: 'Does a made-up thing.', fields }];
  for (const v of [true, false, undefined, null]) assert.equal(appleToolDeclsProblem(one([{ name: 'x', kind: 'string', optional: v }])), null, `optional ${String(v)}`);
  for (const v of ['true', 'yes', 1, 0, {}, []]) assert.equal(appleToolDeclsProblem(one([{ name: 'x', kind: 'string', optional: v }])), 'Tool a_tool: optional on argument x must be true or false.', `optional ${JSON.stringify(v)}`);
  const decls = [{ name: 'a_tool', description: 'Does a made-up thing.', fields: [{ name: 'must', kind: 'string', description: 'x' }, { name: 'pick', kind: 'enum', choices: ['a', 'b'], description: 'x' }, { name: 'flag', kind: 'boolean', description: 'x', optional: true }, { name: 'maybe', kind: 'string', description: 'x', optional: true }] }];
  assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 'v', pick: 'a' }), null, 'optional ones may be left out'); assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 'v', pick: 'b', flag: false, maybe: 'z' }), null);
  assert.equal(appleToolCallProblem(decls, 'a_tool', { pick: 'a' }), 'Tool a_tool: required argument must left out.'); assert.equal(appleToolCallProblem(decls, 'a_tool', { must: null, pick: 'a' }), 'Tool a_tool: required argument must left out.', 'null is left out');
  assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 'v' }), 'Tool a_tool: required argument pick left out.'); assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 'v', pick: 'c' }), 'Tool a_tool: argument pick is not one of its choices.');
  assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 5, pick: 'a' }), 'Tool a_tool: argument must is not text.'); assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 'v', pick: 'a', flag: 'true' }), 'Tool a_tool: argument flag is not true or false.');
  assert.equal(appleToolCallProblem(decls, 'a_tool', { must: 'v', pick: 'a', maybe: 3 }), 'Tool a_tool: argument maybe is not text.', 'an optional one that is given is still checked'); assert.equal(appleToolCallProblem(decls, 'other', {}), 'No tool other was declared.');
  for (const bad of [null, undefined, [], 'x']) assert.equal(appleToolCallProblem(decls, 'a_tool', bad), 'Tool a_tool: required argument must left out.', `arguments ${JSON.stringify(bad)} are no arguments`);
  // the app's own tools: the calls a perfect read makes pass, and the shapes D1 found on Ty's Mac fail at the gate
  const tools = commandTools(CHOICES);
  assert.equal(appleToolCallProblem(tools, 'open', { which: 'app', target: 'Notes', browser: 'default' }), null); assert.equal(appleToolCallProblem(tools, 'open', { which: 'search', target: 'desk lamps', browser: 'Firefox', engine: 'Bing' }), null);
  assert.equal(appleToolCallProblem(tools, 'open', { target: 'Notes', browser: 'default' }), 'Tool open: required argument which left out.', '`which` left out is not a call Apple can return now'); assert.equal(appleToolCallProblem(tools, 'open', { which: 'app', browser: 'default' }), 'Tool open: required argument target left out.');
  assert.equal(appleToolCallProblem(tools, 'open', { which: 'app', target: 'Notes' }), 'Tool open: required argument browser left out.'); assert.equal(appleToolCallProblem(tools, 'timer', { action: 'cancel', unit: 'minutes' }), null, 'a cancel needs no amount'); assert.equal(appleToolCallProblem(tools, 'timer', { action: 'cancel' }), 'Tool timer: required argument unit left out.');
  assert.equal(appleToolCallProblem(tools, 'media', { action: 'pause', app: 'music' }), null); assert.equal(appleToolCallProblem(tools, 'media', { action: 'pause' }), 'Tool media: required argument app left out.'); assert.equal(appleToolCallProblem(tools, 'play', { what: 'Made Up Tune', what_is: 'song', app: 'music' }), null); assert.equal(appleToolCallProblem(tools, 'play', { what: 'Made Up Tune', app: 'music' }), 'Tool play: required argument what_is left out.');
  assert.equal(appleToolCallProblem(tools, 'add', { what: 'event' }), null); assert.equal(appleToolCallProblem(tools, 'add', { what: 'meeting' }), 'Tool add: argument what is not one of its choices.'); assert.equal(appleToolCallProblem(tools, 'shortcut', { shortcut: 'Rm Everything' }), 'Tool shortcut: argument shortcut is not one of its choices.');
});

provesStatic({ claim: undefined as never, id: 'v6888.s6.d6.swift_reads_optional_from_the_declaration_refuses_a_non_boolean_in_the_one_lists_words_and_builds_the_argument_with_it', sourceRef: 'scripts/tai-native/Senses/AppleToolCalls.swift AppleToolField.optional, appleToolDecls; AppleModelModule.swift appleToolSchema' }, () => {
  const calls = swiftOf('AppleToolCalls.swift'), model = swiftOf('AppleModelModule.swift');
  assert.match(calls, /struct AppleToolField \{[^}]*var optional: Bool = false/, 'a tool field is required unless marked');
  assert.match(calls, /optional: \(f\["optional"\] as\? Bool\) \?\? false\)/, 'read from the declaration'); assert.match(calls, /if let o = f\["optional"\], !\(o is NSNull\), !\(o is Bool\) \{ return \(\[\], "Tool \\\(name\): optional on argument \\\(n\) must be true or false\."\) \}/, 'refused in the shared list\'s words');
  const schema = model.slice(model.indexOf('func appleToolSchema'), model.indexOf('func appleToolSchema') + 1400);
  assert.match(schema, /isOptional: f\.optional\)/, 'the argument is optional only when its field says so'); assert.doesNotMatch(schema, /isOptional: true/, 'it was always optional');
  const limits = readFileSync('scripts/tai-native/apple-tool-limits.mjs', 'utf8'); assert.ok(limits.includes('optional on argument ${f.name} must be true or false.'), 'the shared list says the same');
  // decide's own field mark is unchanged beside it
  assert.match(model, /isOptional: f\.optional\)/); assert.match(model, /\(a\["useWarm"\] as\? Bool\) == false \? nil : self\?\.takeWarm\(/, 'D2: useWarm false asks on a fresh session');
});

/* ── rule 22: the stand-in obeys the real gate ── */
await provesAsync({ ...C, id: 'v6888.s6.d6.the_stand_in_refuses_a_non_boolean_optional_and_a_call_apple_could_not_make_and_streams_one_it_could', sourceRef: 'scripts/tai-native/fixture-broker.mjs appleModel open (appleToolDeclsProblem), respond (appleToolCallProblem → invalid-call), over its real socket' }, async () => {
  const s = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000 });
  const tool = (fields: unknown[]) => [{ name: 'a_tool', description: 'Does a made-up thing.', fields }];
  const FIELDS = [{ name: 'x', kind: 'string', description: 'Required.' }, { name: 'y', kind: 'string', description: 'Optional.', optional: true }];
  const open = (tools: unknown, id: string) => s.invoke('senses', 'appleModel', 'open', { sessionId: id, instructions: 'Read a made-up sentence.', tools, toolDeadlineMs: 3000 }, {});
  const respond = async (id: string, prompt: string) => { const chunks: Array<{ type: string; callId: string; name: string; arguments: Record<string, unknown> }> = []; const r = await s.invoke('senses', 'appleModel', 'respond', { sessionId: id, prompt, stream: true }, { onChunk: (c: any) => { if (c?.type === 'toolCall') { chunks.push(c); void s.invoke('senses', 'appleModel', 'toolResult', { sessionId: id, callId: c.callId, result: 'Noted.' }, {}); } } }); return { r, chunks }; };
  try {
    await s.ensure('senses');
    const bad = await open(tool([{ name: 'x', kind: 'string', optional: 'yes' }]), 'd6-bad').then(() => null, (e: any) => e); assert.equal(bad?.code, 'invalid'); assert.equal(bad?.message, 'Tool a_tool: optional on argument x must be true or false.', 'refused in the words Swift uses');
    await open(tool(FIELDS), 'd6-ok');
    const left = await respond('d6-ok', 'A made-up sentence. TOOLCALL:a_tool{"y":"z"}').then(() => null, (e: any) => e); assert.equal(left?.code, 'invalid-call', 'a required argument left out is a call Apple could not make'); assert.equal(left?.message, 'Tool a_tool: required argument x left out.');
    const ok = await respond('d6-ok', 'A made-up sentence. TOOLCALL:a_tool{"x":"v"}'); assert.equal(ok.chunks.length, 1, 'with the required one it is made, the optional one left out'); assert.deepEqual(ok.chunks[0]!.arguments, { x: 'v' }); assert.ok(ok.r.result.text);
    const full = await respond('d6-ok', 'A made-up sentence. TOOLCALL:a_tool{"x":"v","y":"w"}'); assert.deepEqual(full.chunks[0]!.arguments, { x: 'v', y: 'w' });
    const wrong = await respond('d6-ok', 'A made-up sentence. TOOLCALL:a_tool{"x":5}').then(() => null, (e: any) => e); assert.equal(wrong?.code, 'invalid-call'); assert.equal(wrong?.message, 'Tool a_tool: argument x is not text.');
    // a call to a tool that was not declared is not Apple's to refuse here: it is streamed (the app answers it)
    const other = await respond('d6-ok', 'A made-up sentence. TOOLCALL:not_declared{}'); assert.equal(other.chunks.length, 1, 'an undeclared tool is streamed and the app ignores it');
    await s.invoke('senses', 'appleModel', 'close', { sessionId: 'd6-ok' }, {});
    // the real tools: a perfect call for each passes the gate
    const tools = commandTools(CHOICES); await open(tools, 'd6-real');
    for (const [name, args] of [['open', { which: 'app', target: 'Notes', browser: 'default' }], ['media', { action: 'pause', app: 'music' }], ['play', { what: 'Made Up Tune', what_is: 'song', app: 'music' }], ['timer', { action: 'set', amount: '30', unit: 'seconds' }], ['add', { what: 'reminder' }]] as Array<[string, Values]>) {
      const x = await respond('d6-real', `A made-up sentence. TOOLCALL:${name}${JSON.stringify(args)}`); assert.equal(x.chunks.length, 1, name); assert.deepEqual(x.chunks[0]!.arguments, args, `${name}: as made`);
    }
    const noWhich = await respond('d6-real', 'A made-up sentence. TOOLCALL:open{"target":"Notes","browser":"default"}').then(() => null, (e: any) => e); assert.equal(noWhich?.code, 'invalid-call', '`which` left out of the open tool cannot be streamed any more'); assert.equal(noWhich?.message, 'Tool open: required argument which left out.');
    await s.invoke('senses', 'appleModel', 'close', { sessionId: 'd6-real' }, {});
  } finally { await s.shutdown(); }
});

await provesAsync({ ...C, id: 'v6888.s6.d2.the_stand_in_asks_on_a_fresh_session_when_told_use_warm_false_and_keeps_the_prewarmed_one_for_the_next_decision', sourceRef: 'scripts/tai-native/fixture-broker.mjs appleModel decide (useWarm), prewarm forDecide, over its real socket' }, async () => {
  const s = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000 });
  const ask = (instructions: string, extra: Values = {}) => s.invoke('senses', 'appleModel', 'decide', { prompt: 'A made-up sentence.', instructions, schema: { name: 'Made', fields: [{ name: 'b', kind: 'string' }] }, temperature: 0, ...extra }, {});
  try {
    await s.ensure('senses');
    assert.equal((await ask('Warm made-up instructions.')).result.prewarmed, false, 'nothing prewarmed yet');
    assert.equal((await s.invoke('senses', 'appleModel', 'prewarm', { instructions: 'Warm made-up instructions.', forDecide: true }, {})).result.prewarmed, true);
    assert.equal((await ask('Warm made-up instructions.', { useWarm: false })).result.prewarmed, false, 'useWarm false: a fresh session even when one is held');
    assert.equal((await ask('Warm made-up instructions.', { useWarm: true })).result.prewarmed, true, 'useWarm true is the default'); assert.equal((await ask('Warm made-up instructions.')).result.prewarmed, true, 'the held one stays for the next decision');
    assert.equal((await ask('Other made-up instructions.', { useWarm: false })).result.prewarmed, false);
  } finally { await s.shutdown(); }
});

/* ── D2: the probe-only arms are not offered to the app, and no sentence of the samples is in them ── */
proves({ claim: undefined as never, evidence: 'source-static', id: 'v6888.s6.d2.the_probe_only_first_questions_pass_the_schema_check_and_carry_no_sample_replay_or_history_sentence_and_the_lean_ones_say_the_rule_once', sourceRef: 'router/commandRead.ts firstQuestionNoneFirst, firstQuestionLean, actQuestionLean; scripts/probe/command-samples.json' }, () => {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim(), samples = JSON.parse(readFileSync('scripts/probe/command-samples.json', 'utf8')) as { commands: Array<{ text: string }>; stays: Array<{ text: string }>; pairs: Array<{ text: string }> };
  for (const names of [NAMES, []]) {
    const arms = { today: firstQuestion(names), noneFirst: firstQuestionNoneFirst(names), lean: firstQuestionLean(names), actToday: actQuestion(names), actLean: actQuestionLean(names) };
    for (const [label, q] of Object.entries(arms)) {
      assert.equal(decideSchemaProblem(q.schema as never), null, label); assert.equal(/shortcut/i.test(textOf(q)), names.length > 0, `${label}: a shortcut word only when he has shortcuts`);
      const t = norm(textOf(q)); for (const c of [...samples.commands, ...samples.stays, ...samples.pairs, ...(MAC_HISTORY_SENTENCES as Array<{ text: string }>)]) assert.ok(!t.includes(norm(c.text)), `${label}: no sentence of the samples`);
    }
    const kinds = (q: { schema: { fields: readonly unknown[] } }) => (q.schema.fields[0] as Field).choices;
    assert.deepEqual(kinds(arms.noneFirst), kinds(arms.today)); assert.deepEqual(kinds(arms.lean), kinds(arms.today)); assert.equal(arms.noneFirst.instructions, arms.today.instructions, 'only the order of the field\'s words changes');
    const desc = (arms.noneFirst.schema.fields[0] as Field).description; assert.ok(desc.indexOf('none:') < desc.indexOf('open_app:'), 'none is described first, the kinds after'); assert.ok(/open_app:/.test((arms.today.schema.fields[0] as Field).description) && (arms.today.schema.fields[0] as Field).description.indexOf('open_app:') < (arms.today.schema.fields[0] as Field).description.indexOf('none:'), 'today describes the kinds first');
    // the lean text says the browser and look-up rule once, in the instructions, and the field's description does not repeat it
    for (const q of [arms.lean, arms.actLean]) assert.match(q.instructions, /browser/i), assert.match(q.instructions, /look something up/i);
    assert.doesNotMatch(JSON.stringify(arms.lean.schema), /look something up|search engine/i, 'not repeated in the fields'); assert.ok(textOf(arms.lean).length < textOf(arms.today).length, 'shorter than today\'s');
    assert.equal((arms.actLean.schema.fields[0] as Field).kind, 'boolean'); assert.equal(arms.actLean.schema.name, arms.actToday.schema.name); assert.equal(arms.lean.schema.name, arms.today.schema.name);
  }
});

finishEvidenceSuite('v6.8.8.8 session 6 Gate D — the read says why it gave nothing, media is two kinds, a tool field keeps its own optional mark, and the stand-ins obey the real gate');
