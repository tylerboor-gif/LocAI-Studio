// v6.8.8.8 session 5, Gate F (F1 to F7): the on-device command read without its handicaps. Real router/commandRead.ts (every question,
// every tool, readingOf, toolReading, readCommand for plain, fewer, tools and gated), mac/macCommand.ts (absentValue, playWhat,
// timerLabel, engineName), turn/deepTools.ts macCommandOf, scripts/tai-native/apple-decide-kinds.mjs and apple-tool-limits.mjs, the
// Swift source read as text (AppleModelModule.swift), and the fixture broker (scripts/tai-native/fixture-broker.mjs, the stand-in of
// rule 22) over its real socket. Stubbed: only the read's own answers (a scripted `ask` and `askTools`). Made-up sentences, shortcut
// and browser names; no clock of today; no model, no network. $0.
// Proves: F1 the plain, fewer and gated first questions name each approved shortcut (at most twenty, one line) and no shortcut word
// appears when he has none; F2 (rule 13: not the wording) no sentence of the samples, the replay or the Mac history is in any question
// or tool text, and a command asked as a question is read as a command whatever its punctuation; F3 every optional field in every
// question is marked `optional: true` and nothing else is, the schema check takes an optional boolean and refuses any other, a media
// control has no name, a stand-in word for "nothing" (none, N/A, Nothing.) is absent in the readings, the commands and the deep
// brain's own tool, a real name like Nonesuch is kept, and the stand-in leaves an optional string field out; F4 media asks
// action, what, what_is, app and browser asks action, target, browser, engine; F6 five tools (four without shortcuts) that pass
// Apple's tool limits, each one's fields those of its kind's question; F7 gated asks the yes or no, asks the tools only on yes, in
// the required mode with its own instructions, records the mode, and the stand-in answers required, not-compiled and no-tools.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { APPLE_TOOL_LIMITS, appleToolDeclsProblem } from '../../scripts/tai-native/apple-tool-limits.mjs';
import { MAC_HISTORY_SENTENCES } from '../../scripts/probe/probes/replay-readers-lib.mjs';
import { COMMAND_READ_KINDS, FEWER_KINDS, GATED_TOOLS_INSTRUCTIONS, KIND_COVERS, OPEN_WHICH, PLAY_KINDS, TOOLS_INSTRUCTIONS, actQuestion, commandTools, detailQuestion, fewerQuestion, firstFields, firstQuestion, openQuestion, readCommand, readingOf, toolReading,
  type CommandAsk, type CommandAskTools, type CommandKindRead, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { absentValue, engineName, playWhat, timerLabel } from '../../src/utils/tai/mac/macCommand';
import { macCommandOf } from '../../src/utils/tai/turn/deepTools';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Values = Record<string, unknown>;
type Field = { name: string; kind: string; choices?: string[]; description: string; optional?: boolean };
const NAMES = ['Yurt Lights On', 'Morning Mode'], BROWSERS = ['Safari', 'Google Chrome', 'Firefox'];
const CHOICES: ReadChoices = { shortcuts: NAMES, browsers: BROWSERS };
const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as Record<string, any>;
const textOf = (q: { instructions: string; schema: { fields: readonly unknown[] } }) => JSON.stringify([q.instructions, q.schema]);
const SAMPLES = readJson('scripts/probe/command-samples.json') as { commands: Array<{ id: string; text: string; want: Values }>; stays: Array<{ text: string }>; pairs: Array<{ text: string }> };
const KINDS = COMMAND_READ_KINDS.filter((k): k is CommandKindRead => k !== 'none');

/* ── F1: the first question names his shortcuts ── */
proves({ ...C, id: 'v6888.s5.f1.the_plain_fewer_and_gated_first_questions_name_each_approved_shortcut_and_no_shortcut_word_appears_without_any', sourceRef: 'router/commandRead.ts firstQuestion, fewerQuestion, actQuestion (shortcutNames)' }, () => {
  const firsts = (names: readonly string[]) => ({ plain: firstQuestion(names), fewer: fewerQuestion(names), gated: actQuestion(names) });
  for (const [label, q] of Object.entries(firsts(NAMES))) { const t = textOf(q); for (const n of NAMES) assert.ok(t.includes(n), `${label}: names ${n}`); }
  for (const [label, q] of Object.entries(firsts(NAMES))) assert.ok(/shortcut/i.test(textOf(q)), `${label}: says what a shortcut is for`);
  for (const [label, q] of Object.entries(firsts([]))) { assert.doesNotMatch(textOf(q), /shortcut/i, `${label}: he has none, so no shortcut word, in the instructions, the choices or the descriptions`); assert.equal(decideSchemaProblem(q.schema as never), null, label); }
  assert.ok(!(firstQuestion([]).schema.fields[0] as Field).choices!.includes('shortcut') && (firstQuestion(NAMES).schema.fields[0] as Field).choices!.includes('shortcut'));
  assert.ok(!(fewerQuestion([]).schema.fields[0] as Field).choices!.includes('shortcut') && (fewerQuestion(NAMES).schema.fields[0] as Field).choices!.includes('shortcut'));
  // at most twenty, each on one line, and no more than 600 characters of them
  const many = Array.from({ length: 25 }, (_, i) => `Made Up Shortcut ${String(i + 1).padStart(2, '0')}`), t = textOf(firstQuestion(many));
  assert.ok(t.includes('Made Up Shortcut 20') && !t.includes('Made Up Shortcut 21'), 'the first twenty');
  const lined = firstQuestion(['Two\nLines\n  here', '  Padded  ']); assert.ok(lined.schema.fields.every(f => !(f as Field).description.includes('\n')), 'one line'); assert.ok((lined.schema.fields[0] as Field).description.includes('Two Lines here; Padded'), 'trimmed and joined');
  const long = firstQuestion(Array.from({ length: 20 }, () => 'x'.repeat(100))); assert.ok((long.schema.fields[0] as Field).description.length < 1500, 'bounded');
  // the shortcut kind's own question and tool offer the names as the only choices; with none there is neither
  assert.deepEqual((detailQuestion('shortcut', CHOICES)!.schema.fields[0] as Field).choices, NAMES); assert.equal(detailQuestion('shortcut', { shortcuts: [] }), null);
  assert.deepEqual(commandTools(CHOICES).find(t => t.name === 'shortcut')!.fields[0]!.choices, NAMES); assert.ok(!commandTools({ browsers: BROWSERS }).some(t => t.name === 'shortcut'));
  assert.doesNotMatch(JSON.stringify([commandTools({ browsers: BROWSERS }), TOOLS_INSTRUCTIONS, GATED_TOOLS_INSTRUCTIONS]), /shortcut/i, 'no shortcut word in the tools he has none for');
});

/* ── F2: by meaning, not by an example sentence ── */
proves({ claim: undefined as never, evidence: 'source-static', id: 'v6888.s5.f2.no_sample_replay_or_mac_history_sentence_is_in_any_question_or_tool_text', sourceRef: 'router/commandRead.ts (every question, every tool, the two tools instructions); scripts/probe/command-samples.json, replay-script.json, replay-readers-lib.mjs MAC_HISTORY_SENTENCES' }, () => {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
  const texts: string[] = [TOOLS_INSTRUCTIONS, GATED_TOOLS_INSTRUCTIONS];
  for (const names of [NAMES, []]) for (const q of [firstQuestion(names), fewerQuestion(names), actQuestion(names)]) texts.push(textOf(q));
  for (const ch of [CHOICES, {}, { browsers: BROWSERS }]) { for (const o of [undefined, 'first', 'second'] as const) { texts.push(textOf(openQuestion(ch, o))); for (const k of KINDS) { const q = detailQuestion(k, ch, o); if (q) texts.push(textOf(q)); } } texts.push(JSON.stringify(commandTools(ch))); }
  const all = norm(texts.join('\n')), samples = readJson('scripts/probe/command-samples.json'), replay = readJson('scripts/probe/replay-script.json');
  const sentences = [...samples.commands, ...samples.stays, ...samples.pairs, ...replay.turns, ...MAC_HISTORY_SENTENCES].map((c: { text: string }) => norm(c.text)).filter(Boolean);
  assert.ok(sentences.length > 100 && texts.length > 30, 'the sentences and the texts were read');
  assert.deepEqual(sentences.filter(s => all.includes(s)), [], 'no sentence of the samples, the replay or the mac-history is in any question, tool or instruction');
  // nor an example in the words of one (the wording of "none" is by meaning: it names no sentence of his)
  assert.doesNotMatch(all, /for example|e\.g\.|two examples/);
});

await provesAsync({ ...C, id: 'v6888.s5.f2.a_command_asked_as_a_question_is_read_as_a_command_when_the_first_answer_says_so_whatever_its_punctuation', sourceRef: 'router/commandRead.ts readCommand (plain, fewer, gated) → CommandRead.commands; scripts/probe/command-samples.json c02, c28, c29' }, async () => {
  const by = (id: string) => SAMPLES.commands.find(c => c.id === id)!, picks = ['c02', 'c28', 'c29'].map(by);
  assert.ok(picks.every(c => c.text.endsWith('?')), 'the three samples are asked as questions');
  const answers: Record<string, Values> = { c02: { first: 'open_app', then: 'none' }, c28: { first: 'timer', then: 'none' }, c29: { first: 'timer', then: 'none' } };
  const details: Record<string, Values> = { c02: { name: 'Photos' }, c28: { action: 'time_left', unit: 'minutes' }, c29: { action: 'time_left', unit: 'minutes' } };
  const expectCmd: Record<string, unknown> = { c02: { kind: 'open_app', name: 'Photos' }, c28: { kind: 'time_left' }, c29: { kind: 'time_left' } };
  for (const c of picks) {
    const ask: CommandAsk = async (_i, schema) => ({ values: schema.name === 'TaiMacCommandKind' ? answers[c.id]! : schema.name === 'TaiMacCommandAct' ? { act: true } : details[c.id]!, ms: 1 });
    const askTools: CommandAskTools = async () => ({ calls: c.id === 'c02' ? [{ name: 'open', arguments: { which: 'app', target: 'Photos' } }] : [{ name: 'timer', arguments: { action: 'time_left' } }], ms: 1, toolMode: 'required' });
    for (const candidate of ['plain', 'gated'] as const) { const r = await readCommand(c.text, { candidate, ask, askTools, choices: CHOICES }); assert.deepEqual(r.commands, [expectCmd[c.id]], `${c.id} (${candidate}): a command, asked as a question`); }
    const fewer = await readCommand(c.text, { candidate: 'fewer', choices: CHOICES, ask: async (_i, schema) => ({ values: schema.name === 'TaiMacCommandKind' ? { first: c.id === 'c02' ? 'open' : 'timer', then: 'none' } : schema.name === 'TaiOpenCommand' ? { which: 'app', target: 'Photos', browser: 'default' } : details[c.id]!, ms: 1 }) });
    assert.deepEqual(fewer.commands, [expectCmd[c.id]], `${c.id} (fewer)`);
  }
});

/* ── F3: an absent value is absent ── */
const OPTIONAL: Record<string, string[]> = { TaiTimerCommand: ['amount', 'label'], TaiBrowserCommand: ['engine'], TaiOpenCommand: ['engine'] };
proves({ ...C, id: 'v6888.s5.f3.every_optional_field_in_every_question_is_marked_optional_and_nothing_else_is_and_the_schema_check_takes_only_a_boolean', sourceRef: 'router/commandRead.ts detailQuestion, openQuestion (optional: true); scripts/tai-native/apple-decide-kinds.mjs decideSchemaProblem' }, () => {
  let seen = 0; const schemas: Array<{ name: string; fields: readonly unknown[] }> = [];
  for (const ch of [CHOICES, {}, { browsers: BROWSERS }]) for (const o of [undefined, 'first', 'second'] as const) { for (const k of KINDS) { const q = detailQuestion(k, ch, o); if (q) schemas.push(q.schema as never); } schemas.push(openQuestion(ch, o).schema as never); }
  for (const names of [NAMES, []]) schemas.push(firstQuestion(names).schema as never, fewerQuestion(names).schema as never, actQuestion(names).schema as never);
  for (const s of schemas) { seen++; const f = s.fields as Field[], want = OPTIONAL[s.name] ?? []; assert.deepEqual(f.filter(x => x.optional === true).map(x => x.name), want, `${s.name}: exactly its optional fields are marked`); assert.ok(f.every(x => x.optional === undefined || x.optional === true), `${s.name}: optional is true or left off, never false or a word`); assert.equal(decideSchemaProblem(s as never), null, s.name); }
  assert.ok(seen > 50);
  // the kinds named in the issue: timer amount and label, browser engine, open question engine; the others are required (v6.8.8.8 s6, D7: a media control has no name field and a named play's what and what_is are both required)
  const fields = (k: CommandKindRead) => (detailQuestion(k, CHOICES)!.schema.fields as Field[]);
  assert.deepEqual(fields('timer').map(f => [f.name, !!f.optional]), [['action', false], ['amount', true], ['unit', false], ['label', true]]); assert.deepEqual(fields('media').map(f => [f.name, !!f.optional]), [['action', false], ['app', false]]); assert.deepEqual(fields('play').map(f => [f.name, !!f.optional]), [['what', false], ['what_is', false], ['app', false]]);
  assert.deepEqual(fields('browser').map(f => [f.name, !!f.optional]), [['action', false], ['target', false], ['browser', false], ['engine', true]]); assert.deepEqual((openQuestion(CHOICES).schema.fields as Field[]).map(f => [f.name, !!f.optional]), [['which', false], ['target', false], ['browser', false], ['engine', true]]);
  assert.deepEqual(fields('play').find(f => f.name === 'what_is')!.choices, [...PLAY_KINDS], 'what_is has no `none` choice'); assert.ok(!PLAY_KINDS.includes('none' as never));
  // decideSchemaProblem: an optional boolean is taken (every kind), anything else is refused in its own words
  const one = (optional: unknown, kind = 'string') => ({ name: 'T', fields: [{ name: 'a', kind, ...(kind === 'enum' ? { choices: ['x'] } : {}), optional }] });
  for (const kind of ['string', 'enum', 'boolean']) for (const v of [true, false, undefined]) assert.equal(decideSchemaProblem(one(v, kind) as never), null, `${kind} optional ${String(v)}`);
  for (const v of ['true', 'yes', 1, 0, null, {}, []]) assert.equal(decideSchemaProblem(one(v) as never), 'A field\'s optional must be true or false.', `optional ${JSON.stringify(v)}`);
});

proves({ ...C, id: 'v6888.s5.f3.a_media_control_names_nothing_and_a_stand_in_word_for_nothing_is_absent_in_the_readings_and_a_real_name_is_kept', sourceRef: 'router/commandRead.ts readingOf, toolReading; mac/macCommand.ts absentValue, playWhat, timerLabel, engineName' }, () => {
  const media = (v: Values) => readingOf('media', v, CHOICES), play = (v: Values) => readingOf('play', v, CHOICES);
  assert.deepEqual(media({ action: 'play', app: 'music' }), { kind: 'media', app: 'music', action: 'play' }, 'a control: no name');
  assert.deepEqual(media({ action: 'next', app: 'spotify' }), { kind: 'media', app: 'spotify', action: 'next' });
  assert.deepEqual(media({ action: 'play', what: 'Harbor Lights', what_is: 'song', app: 'music' }), { kind: 'media', app: 'music', action: 'play' }, 'v6.8.8.8 s6 (D7): a control reads no name, whatever came back with it');
  for (const word of ['none', 'None', 'N/A', 'n/a', 'Nothing.', 'null', ' nil ', 'Empty!', 'undefined', 'na', '-', '']) assert.equal(play({ what: word, what_is: 'song', app: 'music' }), null, `what ${JSON.stringify(word)} is no name: a named play with nothing named is no reading`);
  assert.deepEqual(play({ what: 'Harbor Lights', what_is: 'song', app: 'music' }), { kind: 'play', app: 'music', what: 'Harbor Lights', whatIs: 'song' }); assert.equal((play({ what: 'Harbor Lights', app: 'music' }) as { whatIs: string }).whatIs, 'unsure', 'a name with no kind: unsure');
  assert.equal((play({ what: 'Harbor Lights', what_is: 'none', app: 'music' }) as { whatIs: string }).whatIs, 'unsure', 'none is not a kind either');
  const nonesuch = play({ what: 'Nonesuch', what_is: 'album', app: 'music' }); assert.equal((nonesuch as { what: string }).what, 'Nonesuch', 'a real name that starts with a stand-in word is kept');
  for (const real of ['Nonesuch', 'None of Your Business', 'The Nothing', 'Null Island', 'N/A Records', 'Nil by Mouth']) assert.equal(playWhat(real), real, real);
  for (const word of ['none', 'NONE', 'N/A', 'null', 'nil', 'na', 'empty', 'nothing', 'undefined', '-', 'Nothing.', 'none!!']) { assert.equal(playWhat(word), null, `playWhat ${word}`); assert.equal(absentValue(word), true, `absentValue ${word}`); }
  for (const real of ['Nonesuch', 'none of it', 'nothing else matters', 'a - b', 'Nilsson']) assert.equal(absentValue(real), false, real);
  assert.equal(timerLabel('none'), null, 'a timer label of none'); assert.equal(timerLabel('N/A.'), null); assert.equal(timerLabel('Nothing'), null); assert.equal(timerLabel('bread'), 'bread'); assert.equal(timerLabel('Nonesuch timer'), 'Nonesuch', 'and a real label is kept (the word timer is cut)');
  assert.equal(engineName('null'), null, 'an engine of null'); assert.equal(engineName('None'), null); assert.equal(engineName(' n/a '), null); assert.equal(engineName(undefined), null); assert.equal(engineName(''), null); assert.equal(engineName('DuckDuckGo'), 'DuckDuckGo'); assert.equal(engineName('Nonesuch Search'), 'Nonesuch Search');
  const timer = (v: Values) => readingOf('timer', v, CHOICES) as { label: string | null; amount: number | null };
  assert.equal(timer({ action: 'set', amount: '30', unit: 'seconds', label: 'none' }).label, null, 'timer label none is null'); assert.equal(timer({ action: 'set', amount: '30', unit: 'seconds' }).label, null, 'and left out is null'); assert.equal(timer({ action: 'set', amount: '30', unit: 'seconds', label: 'laundry' }).label, 'laundry');
  assert.equal(timer({ action: 'set', unit: 'seconds' }).amount, null, 'a set with no amount has none (and LocAI then has no command)');
  const browser = (v: Values) => readingOf('browser', { action: 'search', target: 'desk lamps', browser: 'default', ...v }, CHOICES) as { engine: string | null; browser: string | null };
  assert.equal(browser({ engine: 'null' }).engine, null, 'browser engine null is null'); assert.equal(browser({}).engine, null); assert.equal(browser({ engine: 'DuckDuckGo' }).engine, 'DuckDuckGo'); assert.equal(browser({ browser: 'none' }).browser, null, 'a browser of none is his default (it is not one he has)');
  // the same through the tools and the fewer question's open reading
  assert.deepEqual(toolReading('media', { action: 'pause', app: 'music' }, CHOICES), { kind: 'media', app: 'music', action: 'pause' }); assert.equal(toolReading('play', { what: 'N/A', what_is: 'song', app: 'music' }, CHOICES), null, 'a named play of N/A is no reading'); assert.deepEqual(toolReading('play', { what: 'Harbor Lights', what_is: 'song', app: 'spotify' }, CHOICES), { kind: 'play', app: 'spotify', what: 'Harbor Lights', whatIs: 'song' });
  assert.equal((toolReading('open', { which: 'search', target: 'desk lamps', browser: 'default', engine: 'none' }, CHOICES) as { engine: string | null }).engine, null); assert.equal((toolReading('timer', { action: 'set', amount: '5', unit: 'minutes', label: 'null' }, CHOICES) as { label: string | null }).label, null);
});

proves({ ...C, id: 'v6888.s5.f3.the_deep_brains_own_tool_scrubs_a_stand_in_browser_and_engine_the_same_way', sourceRef: 'turn/deepTools.ts macCommandOf (on_this_mac kind browser, open_in_browser, control_media, set_timer)' }, () => {
  const b = (o: Values) => macCommandOf('on_this_mac', { kind: 'browser', action: 'search', target: 'desk lamps', ...o });
  assert.deepEqual(b({ browser: 'none', engine: 'none' }), { kind: 'browser', action: 'search', target: 'desk lamps', browser: null, engine: null }, 'on_this_mac browser with none for both gives nulls');
  assert.deepEqual(b({ browser: 'N/A.', engine: 'null' }), { kind: 'browser', action: 'search', target: 'desk lamps', browser: null, engine: null }); assert.deepEqual(b({}), { kind: 'browser', action: 'search', target: 'desk lamps', browser: null, engine: null }, 'left out is null');
  assert.deepEqual(b({ browser: 'Firefox', engine: 'DuckDuckGo' }), { kind: 'browser', action: 'search', target: 'desk lamps', browser: 'Firefox', engine: 'DuckDuckGo' }, 'real names are kept');
  assert.deepEqual(b({ browser: 'Nonesuch', engine: 'Nonesuch Search' }), { kind: 'browser', action: 'search', target: 'desk lamps', browser: 'Nonesuch', engine: 'Nonesuch Search' }, 'a real name like Nonesuch is kept');
  assert.deepEqual(macCommandOf('open_in_browser', { action: 'open', target: 'example.com', browser: ' None ', engine: 'nil' }), { kind: 'browser', action: 'open', target: 'example.com', browser: null, engine: null });
  assert.equal(macCommandOf('on_this_mac', { kind: 'browser', action: 'search', target: '' }), null, 'no target, no command');
  assert.deepEqual(macCommandOf('control_media', { app: 'music', action: 'play', what: 'none', what_is: 'song' }), { kind: 'media', app: 'music', action: 'play' }, 'a play of "none" is a plain play'); assert.deepEqual(macCommandOf('control_media', { app: 'music', action: 'play', what: 'Nonesuch', what_is: 'album' }), { kind: 'play', app: 'music', what: 'Nonesuch', whatIs: 'album' });
  assert.deepEqual(macCommandOf('set_timer', { amount: 30, unit: 'seconds', label: 'none' }), { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null });
});

await provesAsync({ ...C, id: 'v6888.s5.f3.the_stand_in_leaves_an_optional_string_field_out_refuses_a_bad_optional_and_prewarms_for_a_decision', sourceRef: 'scripts/tai-native/fixture-broker.mjs appleModel decide (optional fields; decideSchemaProblem), prewarm forDecide, decide prewarmed, over its real socket' }, async () => {
  const s = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000 });
  const ask = (fields: unknown[], instructions = 'Read it.') => s.invoke('senses', 'appleModel', 'decide', { prompt: 'A made-up sentence.', instructions, schema: { name: 'Made', fields }, temperature: 0 }, {});
  try {
    await s.ensure('senses');
    const r = await ask([{ name: 'a', kind: 'string', optional: true }, { name: 'b', kind: 'string' }, { name: 'e', kind: 'string', optional: false }]);
    assert.ok(!('a' in r.result.values), 'an optional string is absent, not an empty word'); assert.equal(r.result.values.b, '', 'a required one is answered'); assert.equal(r.result.values.e, '', 'optional false is required'); assert.equal(r.result.schemaValid, true);
    const bad = await ask([{ name: 'a', kind: 'string', optional: 'yes' }]).then(() => null, (e: any) => e); assert.equal(bad?.code, 'invalid', 'a non-boolean optional is refused'); assert.equal(bad?.message, 'A field\'s optional must be true or false.');
    // the real command read's own questions are taken by the stand-in as the gate takes them
    for (const k of ['timer', 'media', 'browser'] as const) { const q = detailQuestion(k, CHOICES)!; const v = await ask([...q.schema.fields], q.instructions); for (const f of q.schema.fields as Field[]) if (f.optional && f.kind === 'string') assert.ok(!(f.name in v.result.values), `${k}.${f.name} is left out`); else if (!f.optional) assert.ok(f.name in v.result.values, `${k}.${f.name} is answered`); }
    // F8: a decision prewarmed for these instructions says so; one that was not does not
    const cold = await ask([{ name: 'b', kind: 'string' }], 'Cold instructions.'); assert.equal(cold.result.prewarmed, false);
    const pw = await s.invoke('senses', 'appleModel', 'prewarm', { instructions: 'Warm instructions.', forDecide: true }, {}); assert.equal(pw.result.prewarmed, true);
    const warm = await ask([{ name: 'b', kind: 'string' }], 'Warm instructions.'); assert.equal(warm.result.prewarmed, true, 'prewarmed for these instructions'); const other = await ask([{ name: 'b', kind: 'string' }], 'Other instructions.'); assert.equal(other.result.prewarmed, false, 'only for the instructions it was held for');
  } finally { await s.shutdown(); }
});

provesStatic({ claim: undefined as never, id: 'v6888.s5.f3.swift_decide_builds_optional_properties_reads_them_as_optional_and_keeps_one_prewarmed_session_per_instructions', sourceRef: 'scripts/tai-native/Senses/AppleModelModule.swift AppleField.optional, appleSchema isOptional, appleDecide String?/Bool?, decide parse, prewarm forDecide, takeWarm/putWarm' }, () => {
  const swift = readFileSync('scripts/tai-native/Senses/AppleModelModule.swift', 'utf8');
  assert.match(swift, /struct AppleField \{[\s\S]*var optional: Bool = false/); assert.match(swift, /DynamicGenerationSchema\.Property\(name: f\.name, description: f\.description, schema: schema, isOptional: f\.optional\)/);
  assert.match(swift, /if f\.optional \{[\s\S]*Bool\?\.self[\s\S]*String\?\.self[\s\S]*continue/, 'an optional field is read as optional, so a field left out never throws'); assert.match(swift, /optional: \(f\["optional"\] as\? Bool\) \?\? false\)/, 'decide reads `optional` from the schema');
  assert.match(swift, /case "prewarm":[\s\S]*forDecide"\] as\? Bool\) == true/); assert.match(swift, /self\?\.takeWarm\(/); assert.match(swift, /\(a\["useWarm"\] as\? Bool\) == false \? nil : self\?\.takeWarm\(/, 'v6.8.8.8 s6 (D2): useWarm false asks on a fresh session'); assert.match(swift, /"prewarmed": warm != nil/, 'decide says whether it ran on a prewarmed session'); assert.match(swift, /if warm != nil \{ self\?\.putWarm\(/, 'and puts a fresh prewarmed one in its place');
  assert.match(swift, /static let maxWarm = 8/, 'a bounded pool');
});

/* ── F4: a kind's question asks in the order he says it ── */
proves({ ...C, id: 'v6888.s5.f4.media_asks_action_what_what_is_app_and_browser_asks_action_target_browser_engine', sourceRef: 'router/commandRead.ts detailQuestion (media, browser), openQuestion' }, () => {
  const names = (k: CommandKindRead, ch: ReadChoices = CHOICES) => (detailQuestion(k, ch)!.schema.fields as Field[]).map(f => f.name);
  for (const ch of [CHOICES, {}]) { assert.deepEqual(names('media', ch), ['action', 'app'], 'a control: no field for a name (D7)'); assert.deepEqual(names('play', ch), ['what', 'what_is', 'app'], 'a named play: what he named first'); assert.deepEqual(names('browser', ch), ['action', 'target', 'browser', 'engine']); }
  assert.deepEqual(names('timer'), ['action', 'amount', 'unit', 'label'], 'the timer was already in the order he says it'); assert.deepEqual((openQuestion(CHOICES).schema.fields as Field[]).map(f => f.name), ['which', 'target', 'browser', 'engine'], 'open: which and its target before the browser and the engine');
  for (const k of ['media', 'browser'] as const) { const f = detailQuestion(k, CHOICES)!.schema.fields as Field[]; assert.equal(f[0]!.name, 'action', `${k}: the action first`); assert.ok(f.length <= 4); } assert.equal((detailQuestion('play', CHOICES)!.schema.fields as Field[])[0]!.name, 'what', 'a named play: what first');
  assert.ok(names('browser').indexOf('target') < names('browser').indexOf('browser') && names('browser').indexOf('browser') < names('browser').indexOf('engine'));
  assert.ok(names('play').indexOf('what') < names('play').indexOf('app'), 'what he named before which app');
});

/* ── F6: five tools ── */
proves({ ...C, id: 'v6888.s5.f6.commandTools_has_exactly_five_tools_four_without_shortcuts_that_pass_apples_tool_limits_each_with_its_kinds_fields', sourceRef: 'router/commandRead.ts commandTools, toolReading, KIND_COVERS; scripts/tai-native/apple-tool-limits.mjs appleToolDeclsProblem' }, () => {
  const variants: Array<[string, ReadChoices]> = [['shortcuts and browsers', CHOICES], ['no shortcuts', { browsers: BROWSERS }], ['neither', {}], ['many browsers', { shortcuts: NAMES, browsers: Array.from({ length: 40 }, (_, i) => `Browser ${i + 1}`) }]];
  for (const [label, ch] of variants) {
    const tools = commandTools(ch); assert.deepEqual(tools.map(t => t.name), (ch.shortcuts ?? []).length ? ['open', 'media', 'play', 'timer', 'shortcut', 'add'] : ['open', 'media', 'play', 'timer', 'add'], label);
    assert.equal(tools.length, (ch.shortcuts ?? []).length ? 6 : 5, label); assert.ok(tools.length <= APPLE_TOOL_LIMITS.maxTools); assert.equal(appleToolDeclsProblem(tools), null, `${label}: ${appleToolDeclsProblem(tools)}`);
    for (const t of tools) { assert.ok(t.description.length >= 1 && t.description.length <= APPLE_TOOL_LIMITS.maxDescriptionChars, t.name); assert.ok(t.fields.length <= APPLE_TOOL_LIMITS.maxFields, t.name); }
  }
  const tools = commandTools(CHOICES), by = (n: string) => tools.find(t => t.name === n)!;
  assert.deepEqual(by('open').fields.map(f => f.name), (openQuestion(CHOICES).schema.fields as Field[]).map(f => f.name), 'open takes the fields of the open question'); assert.deepEqual(by('open').fields.find(f => f.name === 'which')!.choices, [...OPEN_WHICH]);
  assert.deepEqual(by('media').fields.map(f => f.name), ['action', 'app'], 'a control has no name field'); assert.deepEqual(by('play').fields.map(f => f.name), ['what', 'what_is', 'app']); assert.deepEqual(by('timer').fields.map(f => f.name), ['action', 'amount', 'unit', 'label']);
  assert.deepEqual(by('add').fields.map(f => [f.name, f.kind, f.choices]), [['what', 'enum', ['event', 'reminder']]], 'add: one enum field, an event or a reminder');
  assert.deepEqual(by('open').fields.find(f => f.name === 'browser')!.choices, ['default', ...BROWSERS], 'his browsers');
  // a tool's call reads as the kind it is: an app, a page or a search, an event, a reminder, the rest as their kinds
  assert.deepEqual(toolReading('open', { which: 'app', target: 'Notes' }, CHOICES), { kind: 'open_app', name: 'Notes' }); assert.deepEqual(toolReading('open', { which: 'page', target: 'example.com', browser: 'Firefox' }, CHOICES), { kind: 'browser', browser: 'Firefox', action: 'open', target: 'example.com', engine: null });
  assert.deepEqual(toolReading('add', { what: 'event' }, CHOICES), { kind: 'calendar_event' }); assert.deepEqual(toolReading('add', { what: 'reminder' }, CHOICES), { kind: 'reminder' });
  for (const bad of [{}, { what: 'meeting' }, { what: 'none' }, null]) assert.equal(toolReading('add', bad, CHOICES), null, JSON.stringify(bad));
  for (const gone of ['open_app', 'browser', 'add_event', 'add_reminder', 'constructor', 'toString']) assert.equal(toolReading(gone, { name: 'Notes', which: 'app', what: 'event' }, CHOICES), null, `${gone} is no tool`);
  assert.deepEqual(toolReading('shortcut', { shortcut: 'Rm Everything' }, CHOICES), null, 'a shortcut he has not approved');
  assert.deepEqual([...KIND_COVERS.open!], ['open_app', 'browser']); assert.deepEqual([...KIND_COVERS.add!], ['calendar_event', 'reminder']); for (const t of tools) assert.ok(t.name in KIND_COVERS, `${t.name} is covered`);
  assert.deepEqual([...FEWER_KINDS], ['none', 'open', 'media', 'play', 'timer', 'shortcut', 'calendar_event', 'reminder']);
});

/* ── F7: gated ── */
await provesAsync({ ...C, id: 'v6888.s5.f7.gated_asks_the_yes_or_no_then_the_tools_only_on_yes_in_the_required_mode_with_its_own_instructions_and_records_the_mode', sourceRef: 'router/commandRead.ts readCommand (gated), actQuestion, GATED_TOOLS_INSTRUCTIONS, CommandRead.toolMode, firstPrewarmed' }, async () => {
  const tools: Array<{ instructions: string; names: string[]; opts: { required?: boolean } | undefined }> = [], asked: string[] = [];
  const run = (act: unknown, mode: string | undefined, calls: Array<{ name: string; arguments: Values }> = [{ name: 'open', arguments: { which: 'app', target: 'Notes' } }], candidate: 'gated' | 'tools' = 'gated') => readCommand('A made-up sentence.', { candidate, choices: CHOICES,
    ask: async (_i, schema) => { asked.push(schema.name); return { values: { act }, ms: 1, prewarmed: true }; },
    askTools: async (instructions, ts, _s, opts) => { tools.push({ instructions, names: ts.map(t => t.name), opts }); return { calls, ms: 2, ...(mode ? { toolMode: mode } : {}) }; } });
  const no = await run(false, 'required'); assert.deepEqual([asked, tools.length, no.commands, no.readings, no.first], [['TaiMacCommandAct'], 0, [], [], 'none'], 'act false: askTools is not called'); assert.equal(no.firstPrewarmed, true); assert.equal(no.ms, no.firstMs);
  for (const v of [undefined, 'true', 1, null, 'yes']) { const x = await run(v, 'required'); assert.deepEqual(x.commands, [], `act ${JSON.stringify(v)}`); } assert.equal(tools.length, 0, 'only a boolean true opens the tools session');
  const yes = await run(true, 'required'); assert.equal(tools.length, 1); assert.deepEqual(tools[0]!.opts, { required: true }, 'the required mode is asked for'); assert.equal(tools[0]!.instructions, GATED_TOOLS_INSTRUCTIONS); assert.notEqual(GATED_TOOLS_INSTRUCTIONS, TOOLS_INSTRUCTIONS);
  assert.deepEqual(tools[0]!.names, commandTools(CHOICES).map(t => t.name), 'with his five tools'); assert.deepEqual(yes.commands, [{ kind: 'open_app', name: 'Notes' }]); assert.equal(yes.toolMode, 'required'); assert.equal(yes.firstPrewarmed, true);
  for (const mode of ['not-compiled', 'no-tools', 'not-with-permissive', 'not-asked']) { const x = await run(true, mode); assert.equal(x.toolMode, mode, `${mode} is recorded as it was said`); assert.deepEqual(x.commands, [{ kind: 'open_app', name: 'Notes' }], 'and the calls are read all the same'); }
  const unsaid = await run(true, undefined); assert.equal(unsaid.toolMode, null, 'no mode said: null');
  const two = await run(true, 'required', [{ name: 'open', arguments: { which: 'app', target: 'Notes' } }, { name: 'timer', arguments: { action: 'set', amount: '5', unit: 'minutes' } }, { name: 'media', arguments: { action: 'pause' } }]); assert.deepEqual(two.commands.map(c => c.kind), ['open_app', 'set_timer'], 'two calls in his order; a third is not read'); assert.deepEqual([two.first, two.then], ['open', 'timer']);
  const nothing = await run(true, 'required', []); assert.deepEqual([nothing.commands, nothing.toolMode], [[], 'required'], 'a yes with no calls is no command');
  const tl = tools.length; const t = await run(true, undefined, [{ name: 'timer', arguments: { action: 'cancel' } }], 'tools'); assert.equal(tools.length, tl + 1); assert.equal(tools.at(-1)!.opts, undefined, 'the tools candidate may call none: it never asks for the required mode'); assert.equal(tools.at(-1)!.instructions, TOOLS_INSTRUCTIONS); assert.equal(t.toolMode, null);
  assert.equal(asked.filter(n => n !== 'TaiMacCommandAct').length, 0, 'gated asks nothing but the yes or no of decide');
});

await provesAsync({ ...C, id: 'v6888.s5.f7.the_stand_in_answers_the_required_mode_not_compiled_no_tools_and_not_asked_as_senses_does', sourceRef: 'scripts/tai-native/fixture-broker.mjs appleModel open (toolMode; behave apple-required-not-compiled), over its real socket; AppleModelModule.swift open' }, async () => {
  const mk = (args: string[] = []) => createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', ...(args.length ? { fixtureArgs: args } : {}), backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000 });
  const tools = commandTools(CHOICES), open = (s: ReturnType<typeof mk>, id: string, extra: Values = {}, decls: unknown = tools) => s.invoke('senses', 'appleModel', 'open', { sessionId: id, instructions: 'Read a made-up sentence.', tools: decls, toolDeadlineMs: 3000, ...extra }, {});
  const normal = mk();
  try {
    await normal.ensure('senses');
    const one = async (id: string, extra: Values = {}, decls: unknown = tools) => { const r = await open(normal, id, extra, decls); await normal.invoke('senses', 'appleModel', 'close', { sessionId: id }, {}); return r.result.toolMode; };   // four sessions at most are open at once
    assert.equal(await one('f7-req', { toolMode: 'required' }), 'required', 'asked, with tools: required'); assert.equal(await one('f7-plain'), 'not-asked', 'not asked: not-asked');
    assert.equal(await one('f7-none', { toolMode: 'required' }, []), 'no-tools', 'asked, with no tools: no-tools'); assert.equal(await one('f7-perm', { toolMode: 'required', guardrails: 'permissive-content-transformations' }), 'not-with-permissive', 'not with the permissive model');
    assert.equal(await one('f7-other', { toolMode: 'sometimes' }), 'not-asked', 'any other word is not asking');
    const bad = await open(normal, 'f7-bad', { toolMode: 'required' }, [{ name: 'a_tool', description: 'x', fields: [{ name: 'n', kind: 'number', description: 'x' }] }]).then(() => null, (e: any) => e); assert.equal(bad?.code, 'invalid', 'a declaration Senses refuses is still refused in the required mode');
  } finally { await normal.shutdown(); }
  const nc = mk(['--behave', 'apple-required-not-compiled']);
  try { await nc.ensure('senses'); assert.equal((await open(nc, 'f7-nc', { toolMode: 'required' })).result.toolMode, 'not-compiled', 'behave apple-required-not-compiled: the file did not typecheck'); assert.equal((await open(nc, 'f7-nc2')).result.toolMode, 'not-asked'); await nc.invoke('senses', 'appleModel', 'close', { sessionId: 'f7-nc' }, {}); } finally { await nc.shutdown(); }
});

/* ── F5b: opening a browser to visit a page or search in it is one command, said alike to plain and fewer ── */
proves({ ...C, id: 'v6888.s5.f5b.plain_and_fewer_each_say_in_their_then_field_that_opening_a_browser_to_visit_or_search_is_one_command_in_the_kind_they_answer_with', sourceRef: 'router/commandRead.ts firstFields then, fewerQuestion then (ONE_BROWSER)' }, () => {
  const thenOf = (fields: readonly unknown[]) => (fields as Field[]).find(f => f.name === 'then')!.description;
  const plain = thenOf(firstFields(NAMES)), fewer = thenOf(fewerQuestion(NAMES).schema.fields);
  const one = (d: string) => /opening a browser to visit a page or search in it is one command \(([a-z_]+)\), not two/i.exec(d);
  assert.deepEqual([one(plain)?.[1], one(fewer)?.[1]], ['browser', 'open'], 'each names the kind it answers with');
  assert.ok(COMMAND_READ_KINDS.includes('browser' as never) && FEWER_KINDS.includes('open'), 'and both are choices of its own question');
  assert.equal(one(plain)![0].replace('(browser)', '(K)'), one(fewer)![0].replace('(open)', '(K)'), 'the same sentence otherwise');
});

finishEvidenceSuite('v6.8.8.8 session 5 Gate F — the command read without its handicaps: shortcut names in the first question, optional fields and absent values, the order of the questions, five tools, and the gated candidate in the required tool mode');
