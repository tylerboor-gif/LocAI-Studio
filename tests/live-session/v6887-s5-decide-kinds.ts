// v6.8.8.7 session 5, Gate F2: every schema LocAI sends to LocAI Senses' `decide` uses only the field kinds Senses accepts
// (enum, boolean, string). A number field failed every command read on Ty's Mac (Senses refuses the whole call as `invalid`);
// the fixture broker took it, so no test saw it. Real scripts/tai-native/apple-decide-kinds.mjs, the real schemas (router,
// command read (every question it can send), errands, query writer, pointing, save, notes, clean-up, packet), the Swift source read as text, a source scan
// of every file that calls decide, and the fixture broker over its real socket. Made-up labels; no model, no network. $0.
// Proves: the Swift `case "decide":` guard names exactly the kinds (and the field count) of APPLE_DECIDE_KINDS; every schema
// above passes decideSchemaProblem, the turn facts with the errand's question stay within sixteen fields, and the command read's
// questions (every candidate: first, act, which, fewer, open, every kind's own, with and without shortcuts and browsers) are enum, boolean and string, four fields at most; every file that asks `appleModel decide` is one this test covers (a new caller fails
// here, named), and no covered file writes a field kind Senses refuses; the problem is reported in Senses' own words; the
// fixture broker refuses a number field as `invalid` and takes a string one.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { APPLE_DECIDE_KINDS, APPLE_DECIDE_MAX_FIELDS, decideSchemaProblem } from '../../scripts/tai-native/apple-decide-kinds.mjs';
import { createNativeSupervisor } from '../../scripts/tai-native/supervisor.mjs';
import { ROUTER_SCHEMA, DESK_ROUTER_SCHEMA, hubRouterSchema, turnFactsSchema, ACT_CALL } from '../../src/utils/tai/router/intents';
import { COMMAND_READ_CANDIDATES, COMMAND_READ_KINDS, firstQuestion, actQuestion, talkQuestion, fewerQuestion, openQuestion, detailQuestion, type CommandKindRead, type ReadChoices } from '../../src/utils/tai/router/commandRead';
import { turnFactsRequest, errandAnswerField } from '../../src/utils/tai/router/router';
import { QUERY_SCHEMA } from '../../src/utils/tai/browser/queryWriter';
import { POINTING_REPLY_SCHEMA, POINTING_ABOUT_SCHEMA } from '../../src/utils/tai/senses/pointingAsk';
import { SAVE_READ_SCHEMA } from '../../src/utils/tai/save/saveThis';
import { ERRAND_SCHEMA, REVISE_SCHEMA, BOOKING_REPLY_SCHEMA, bookingValuesSchema } from '../../src/utils/tai/errands/errand';
import { ADDRESSED_SCHEMA } from '../../src/utils/tai/analyst/cleanup';
import { packetSchema } from '../../src/utils/tai/analyst/packet';
import { NOTE_SCHEMA } from '../../src/utils/tai/memory/handoverNote';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NAMES = ['Yurt Lights On', 'Yurt Lights Off', 'Studio Fans Off', 'Morning Mode'];
type Schema = { name: string; fields: readonly unknown[] };

/* ── what LocAI Senses accepts ── */
proves({ ...C, id: 'v6887.s5.f2.the_swift_guard_names_exactly_the_kinds_and_the_field_count_of_the_shared_list', sourceRef: 'scripts/tai-native/Senses/AppleModelModule.swift case "decide" ↔ apple-decide-kinds.mjs' }, () => {
  const swift = readFileSync('scripts/tai-native/Senses/AppleModelModule.swift', 'utf8');
  const at = swift.indexOf('case "decide":'); assert.ok(at > 0, 'the decide case is there');
  const block = swift.slice(at, at + 2500);
  const kinds = /\[((?:\s*"[a-z]+"\s*,?)+)\]\.contains\(k\)/.exec(block)?.[1]; assert.ok(kinds, 'the guard lists the kinds it accepts');
  assert.deepEqual([...kinds!.matchAll(/"([a-z]+)"/g)].map(m => m[1]), [...APPLE_DECIDE_KINDS], 'the Swift guard and the shared list say the same kinds');
  const max = /rawFields\.count <= (\d+)/.exec(block)?.[1]; assert.equal(Number(max), APPLE_DECIDE_MAX_FIELDS, 'and the same field count');
  assert.deepEqual([...APPLE_DECIDE_KINDS], ['enum', 'boolean', 'string'], 'no number');
});

proves({ ...C, id: 'v6887.s5.f2.decideSchemaProblem_refuses_what_senses_refuses_in_its_own_words', sourceRef: 'scripts/tai-native/apple-decide-kinds.mjs decideSchemaProblem' }, () => {
  const ok = { name: 'T', fields: [{ name: 'a', kind: 'string' }, { name: 'b', kind: 'boolean' }, { name: 'c', kind: 'enum', choices: ['x'] }] };
  assert.equal(decideSchemaProblem(ok), null);
  const shape = 'decide needs a prompt and a schema {name, fields[1–16]}.', field = 'Every schema field needs a name and kind; enums need choices.';
  for (const bad of [null, undefined, {}, { name: 'T' }, { name: 'T', fields: [] }, { name: 7, fields: [{ name: 'a', kind: 'string' }] }, { name: 'T', fields: Array.from({ length: 17 }, (_, i) => ({ name: `f${i}`, kind: 'string' })) }]) assert.equal(decideSchemaProblem(bad as never), shape, JSON.stringify(bad));
  assert.equal(decideSchemaProblem({ name: 'T', fields: Array.from({ length: 16 }, (_, i) => ({ name: `f${i}`, kind: 'string' })) }), null, 'sixteen is allowed');
  for (const kind of ['number', 'integer', 'array', 'object', '', undefined]) assert.equal(decideSchemaProblem({ name: 'T', fields: [{ name: 'a', kind }] } as never), field, `${String(kind)} is refused`);
  assert.equal(decideSchemaProblem({ name: 'T', fields: [{ name: 'a', kind: 'enum' }] } as never), field, 'an enum with no choices'); assert.equal(decideSchemaProblem({ name: 'T', fields: [{ name: 'a', kind: 'enum', choices: [] }] }), field);
  assert.equal(decideSchemaProblem({ name: 'T', fields: [{ kind: 'string' }] } as never), field, 'a field with no name'); assert.equal(decideSchemaProblem({ name: 'T', fields: [null] } as never), field);
  // v6.8.8.8 s5 (F3): a field may say it is optional, and only with a true or a false
  const opt = (optional: unknown, kind = 'string') => ({ name: 'T', fields: [{ name: 'a', kind, ...(kind === 'enum' ? { choices: ['x'] } : {}), optional }] });
  for (const kind of ['string', 'enum', 'boolean']) for (const v of [true, false, undefined]) assert.equal(decideSchemaProblem(opt(v, kind) as never), null, `${kind} optional ${String(v)} is taken`);
  const optionalWord = 'A field\'s optional must be true or false.';
  for (const v of ['true', 'yes', 1, 0, null, {}, []]) assert.equal(decideSchemaProblem(opt(v) as never), optionalWord, `optional ${JSON.stringify(v)} is refused`);
  assert.equal(decideSchemaProblem({ name: 'T', fields: [{ name: 'a', kind: 'number', optional: 'x' }] } as never), field, 'a bad kind is still the first thing named');
});

/* ── every schema LocAI sends ── */
/** v6.8.8.8 s4 (Gate R), s5 (Gate F, rule 19: `three` and its which question are gone): every schema the four candidates can send:
 *  plain's first question, gated's act question, fewer's first and open questions, and each kind's own question (also the tools' field lists), with and without his
 *  shortcuts and his browsers (made-up shortcut and browser names). */
const CHOICES: ReadChoices = { shortcuts: NAMES, browsers: ['Safari', 'Google Chrome', 'Firefox'] };
const NO_CHOICES: ReadChoices = {};
const DETAIL_KINDS = COMMAND_READ_KINDS.filter((k): k is CommandKindRead => k !== 'none');
const READ_SCHEMAS: Array<[string, Schema]> = [
  ...[true, false].flatMap(sc => ([
    [`firstQuestion(${sc ? 'with' : 'without'} shortcuts)`, firstQuestion(sc ? NAMES : []).schema],
    [`fewerQuestion(${sc ? 'with' : 'without'} shortcuts)`, fewerQuestion(sc ? NAMES : []).schema],
    [`actQuestion(${sc ? 'with' : 'without'} shortcuts)`, actQuestion(sc ? NAMES : []).schema],
    [`talkQuestion(${sc ? 'with' : 'without'} shortcuts)`, talkQuestion(sc ? NAMES : []).schema],   // v6.8.8.8 s6 (G3): agreed's second opinion
  ] as Array<[string, Schema]>)),
  ...[CHOICES, NO_CHOICES].flatMap((ch, i) => (['none', 'first', 'second'] as const).flatMap((o): Array<[string, Schema]> => {
    const order = o === 'none' ? undefined : o, w = i === 0 ? 'with browsers' : 'without browsers';
    return [[`openQuestion(${o}, ${w})`, openQuestion(ch, order).schema as Schema]];
  })),
  ...[CHOICES, NO_CHOICES].flatMap((ch, i) => DETAIL_KINDS.flatMap(k => ([undefined, 'first', 'second'] as const).flatMap(o => { const q = detailQuestion(k, ch, o); return q ? [[`detailQuestion(${k}${o ? `, ${o}` : ''}, ${i === 0 ? 'with' : 'without'} shortcuts and browsers)`, q.schema as Schema] as [string, Schema]] : []; }))),
];
const SHARED: Array<[string, Schema]> = [
  ['ROUTER_SCHEMA', ROUTER_SCHEMA], ['DESK_ROUTER_SCHEMA', DESK_ROUTER_SCHEMA],
  ['hubRouterSchema({})', hubRouterSchema({})], ['hubRouterSchema({desk})', hubRouterSchema({ desk: true })], ['hubRouterSchema({jobs})', hubRouterSchema({ jobs: true })], ['hubRouterSchema({desk,jobs})', hubRouterSchema({ desk: true, jobs: true })],
  ['turnFactsSchema(false)', turnFactsSchema(false)], ['turnFactsSchema(true)', turnFactsSchema(true)],
  ['turnFactsRequest(true) with the errand answer', turnFactsRequest(true, null, [errandAnswerField('Which day do you leave?')]).schema], ['turnFactsRequest(false) with the errand answer alone', turnFactsRequest(false, null, [errandAnswerField('Shall I go ahead?')]).schema],
  ...READ_SCHEMAS, ['ACT_CALL.schema', ACT_CALL.schema],
  ['QUERY_SCHEMA', QUERY_SCHEMA], ['POINTING_REPLY_SCHEMA', POINTING_REPLY_SCHEMA], ['POINTING_ABOUT_SCHEMA', POINTING_ABOUT_SCHEMA], ['SAVE_READ_SCHEMA', SAVE_READ_SCHEMA],
  ['ERRAND_SCHEMA', ERRAND_SCHEMA], ['REVISE_SCHEMA', REVISE_SCHEMA], ['BOOKING_REPLY_SCHEMA', BOOKING_REPLY_SCHEMA],
  ['bookingValuesSchema(plate)', bookingValuesSchema(['plate'])], ['bookingValuesSchema(every need)', bookingValuesSchema(['plate', 'name', 'email', 'phone', 'card'] as never)],
  ['ADDRESSED_SCHEMA', ADDRESSED_SCHEMA], ['packetSchema(text)', packetSchema(['W1', 'W2'], 'text')], ['packetSchema(yes-no)', packetSchema(['W1'], 'yes-no')], ['NOTE_SCHEMA', NOTE_SCHEMA],
];

proves({ ...C, id: 'v6887.s5.f2.every_schema_locai_sends_to_decide_passes_what_senses_accepts', sourceRef: 'router/intents.ts, router/router.ts, router/commandRead.ts, errands/errand.ts, browser/queryWriter.ts, senses/pointingAsk.ts, save/saveThis.ts, analyst/cleanup.ts, analyst/packet.ts, memory/handoverNote.ts (every schema, decideSchemaProblem)' }, () => {
  assert.ok(SHARED.length >= 25);
  for (const [label, schema] of SHARED) assert.equal(decideSchemaProblem(schema), null, `${label}: ${decideSchemaProblem(schema)}`);
  for (const [label, schema] of SHARED) for (const f of schema.fields as Array<{ name: string; kind: string }>) assert.ok((APPLE_DECIDE_KINDS as readonly string[]).includes(f.kind), `${label}: field ${f.name} is a ${f.kind}`);
});

proves({ ...C, id: 'v6887.s5.f2.the_command_read_sends_small_questions_of_strings_booleans_and_enums_and_the_facts_stay_within_sixteen_fields', sourceRef: 'router/commandRead.ts firstQuestion, actQuestion, fewerQuestion, openQuestion, detailQuestion (amount as a string), router/router.ts turnFactsRequest, errandAnswerField' }, () => {
  assert.equal(COMMAND_READ_CANDIDATES.length, 5, 'five candidates (s6 G3: agreed)');
  // 2 shortcut variants x (first, fewer, act, talk) + openQuestion 3 orders x 2 choices + (six kinds with choices, five without: a shortcut has no question without shortcuts; v6.8.8.8 s6 D7: media and play are two) x 3 orders (an event and a reminder have none)
  assert.equal(READ_SCHEMAS.length, 2 * 4 + 3 * 2 + (6 + 5) * 3, 'every question each candidate sends is held here');
  for (const [label, schema] of READ_SCHEMAS) { assert.ok(schema.fields.length <= 4, `${label}: at most four fields`); assert.ok(schema.fields.every(f => ['enum', 'string', 'boolean'].includes((f as { kind: string }).kind)), `${label}: enum, boolean and string fields only`); }
  for (const sc of [[], NAMES]) assert.deepEqual((actQuestion(sc).schema.fields as Array<{ name: string; kind: string }>).map(f => [f.name, f.kind]), [['act', 'boolean']], 'the yes or no is one boolean');
  for (const sc of [[], NAMES]) assert.deepEqual((talkQuestion(sc).schema.fields as Array<{ name: string; kind: string }>).map(f => [f.name, f.kind]), [['talk', 'boolean']], 'the second opinion is one boolean');
  for (const sc of [false, true]) {
    for (const q of [firstQuestion(sc ? NAMES : []), fewerQuestion(sc ? NAMES : [])]) { const f = q.schema.fields as Array<{ name: string; kind: string; choices: string[] }>; assert.deepEqual(f.map(x => x.name), ['first', 'then']); assert.ok(f.every(x => x.kind === 'enum')); assert.equal(f[0]!.choices.includes('shortcut'), sc, 'shortcut is offered only with shortcuts'); assert.ok(f[0]!.choices.includes('none')); }
  }
  assert.equal((fewerQuestion(NAMES).schema.fields[0] as { choices: string[] }).choices.includes('open_app'), false, 'fewer has open, not open_app or browser');
  const timer = detailQuestion('timer')!.schema.fields as Array<{ name: string; kind: string }>;
  assert.equal(timer.find(f => f.name === 'amount')?.kind, 'string', 'a timer\'s amount is a string LocAI parses'); assert.equal(timer.some(f => (f.kind as string) === 'number'), false, 'no number field in the command read');
  // the read's questions are asked on their own: the turn facts only ever carry the errand's field beside them
  const combined = turnFactsRequest(true, null, [errandAnswerField('Which day do you leave?')]).schema.fields;
  assert.ok(combined.length <= APPLE_DECIDE_MAX_FIELDS, `the facts schema with the errand's field has ${combined.length} fields, at most ${APPLE_DECIDE_MAX_FIELDS}`);
  assert.ok((combined as Array<{ name: string }>).some(f => f.name === 'answers_errand'), 'it carries the errand\'s field'); assert.equal(new Set((combined as Array<{ name: string }>).map(f => f.name)).size, combined.length, 'no field name twice');
  assert.equal(combined.some(f => ['first', 'then', 'command'].includes((f as { name: string }).name)), false, 'no command field in the turn facts');
});

/* ── the callers ── */
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'tests', 'fixtures', 'fixture']);
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    if (SKIP_DIRS.has(n)) continue; const p = join(dir, n), st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (/\.(ts|tsx|mjs)$/.test(n) && !/\.test\.(mjs|ts|tsx)$/.test(n)) out.push(p);
  }
  return out;
}
/** Every file that asks `appleModel` `decide`, and how this test holds what it sends. */
const COVERED: Record<string, string> = {
  'src/utils/governor/apple.ts': 'the governor\'s typed ask: its schema is the caller\'s (inline fields scanned)',
  'src/utils/tai/browser/queryWriter.ts': 'QUERY_SCHEMA',
  'src/utils/tai/scribe/minutesBrains.ts': 'inline fields scanned (the meeting note)',
  'src/utils/tai/controls/hostApp.ts': 'inline fields scanned',
  'src/utils/tai/router/router.ts': 'ROUTER_SCHEMA variants, turn facts, ACT_CALL, appleCommandAsk (the command read\'s questions: READ_SCHEMAS)',
  'src/utils/tai/senses/lookDirect.ts': 'inline fields scanned (the look choice)',
  'src/utils/tai/senses/pointingAsk.ts': 'POINTING_REPLY_SCHEMA, POINTING_ABOUT_SCHEMA',
  'src/utils/tai/senses/microbench.ts': 'inline fields scanned',
  'src/utils/tai/errands/errand.ts': 'ERRAND_SCHEMA, REVISE_SCHEMA, BOOKING_REPLY_SCHEMA, bookingValuesSchema',
  'src/utils/tai/analyst/live.ts': 'the analyst\'s typed asks: ADDRESSED_SCHEMA, packetSchema (inline fields scanned)',
  'src/utils/tai/brains/appleBrain.ts': 'inline fields scanned (the summary)',
  'src/utils/tai/save/saveThis.ts': 'SAVE_READ_SCHEMA',
  'src/utils/tai/memory/handoverNote.ts': 'NOTE_SCHEMA and the inline same-question schema',
  'src/utils/tai/bench/runner.ts': 'the router\'s schemas, run as a benchmark',
  'scripts/locai-tai-services.mjs': 'the services\' pass-through of the caller\'s schema',
  'scripts/probe/probes/pickup-routing-cost.mjs': 'the app\'s router schemas (probe)', 'scripts/probe/probes/route1.mjs': 'the app\'s router, facts, act, query schemas (probe)',
  'scripts/probe/probes/practice1.mjs': 'inline fields scanned (probe)', 'scripts/probe/probes/c1-decide-cost.mjs': 'the app\'s router schemas (probe)',
  'scripts/probe/probes/replay-commands-lib.mjs': 'the app\'s command read questions, every candidate (READ_SCHEMAS; probe)', 'scripts/probe/probes/afm3-steps.mjs': 'the app\'s router schemas (probe)',
  'scripts/probe/probes/replay-readers-lib.mjs': 'the app\'s router and facts schemas (probe)',
};
const KIND_WORDS = /\bkind:\s*['"](enum|boolean|string|number|integer|int|double|float|bool|array|object|date)['"]/g;

provesStatic({ claim: undefined as never, id: 'v6887.s5.f2.every_file_that_asks_decide_is_covered_and_writes_no_kind_senses_refuses', sourceRef: 'every non-test file under src/ and scripts/ that calls appleModel decide' }, () => {
  const callers = [...walk('src'), ...walk('scripts')].filter(f => /['"]appleModel['"],\s*['"]decide['"]/.test(readFileSync(f, 'utf8'))).map(f => relative('.', f).split('\\').join('/')).sort();
  const unknown = callers.filter(f => !(f in COVERED));
  assert.deepEqual(unknown, [], `${unknown.join(', ')} asks LocAI Senses' decide and this test does not cover it: add its schema to SHARED (or its inline fields to the scan) and the file to COVERED in tests/live-session/v6887-s5-decide-kinds.ts`);
  const gone = Object.keys(COVERED).filter(f => !callers.includes(f));
  assert.deepEqual(gone, [], `${gone.join(', ')} no longer asks decide: take it out of COVERED`);
  for (const f of callers) {
    const kinds = [...readFileSync(f, 'utf8').matchAll(KIND_WORDS)].map(m => m[1]!);
    const bad = kinds.filter(k => !(APPLE_DECIDE_KINDS as readonly string[]).includes(k));
    assert.deepEqual(bad, [], `${f} writes a field kind LocAI Senses refuses (${bad.join(', ')}): ask it as a string and parse it in LocAI`);
  }
});

/* ── the stand-in refuses what Senses refuses ── */
await provesAsync({ ...C, id: 'v6887.s5.f2.the_fixture_broker_refuses_a_number_field_as_invalid_and_takes_a_string_one', sourceRef: 'scripts/tai-native/fixture-broker.mjs appleModel decide (decideSchemaProblem), over its real socket' }, async () => {
  const s = createNativeSupervisor({ selfRoot: process.cwd(), mode: 'fixture', backoff: { initialMs: 50, maxMs: 200, resetAfterMs: 60000, maxRestarts: 3, windowMs: 60000 }, helloTimeoutMs: 4000 });
  const ask = (fields: unknown[], prompt = 'A made-up sentence.') => s.invoke('senses', 'appleModel', 'decide', { prompt, instructions: 'Read it.', schema: { name: 'Made', fields }, temperature: 0 }, {});
  try {
    await s.ensure('senses');
    const ok = await ask([{ name: 'minutes', kind: 'string', description: 'How long.' }, { name: 'go', kind: 'boolean', description: 'Go.' }]);
    assert.equal(ok.result.values.minutes, '', 'a string (and a boolean) field is answered'); assert.equal(ok.result.schemaValid, true);
    for (const kind of ['number', 'integer', 'array']) {
      const err = await ask([{ name: 'minutes', kind, description: 'How long.' }]).then(() => null, (e: any) => e);
      assert.ok(err, `${kind} is refused`); assert.equal(err.code, 'invalid'); assert.equal(err.message, 'Every schema field needs a name and kind; enums need choices.');
    }
    const empty = await ask([{ name: 'a', kind: 'enum', choices: [] }]).then(() => null, (e: any) => e); assert.equal(empty?.code, 'invalid', 'an enum with no choices');
    const none = await ask([]).then(() => null, (e: any) => e); assert.equal(none?.code, 'invalid', 'no fields'); assert.equal(none?.message, 'decide needs a prompt and a schema {name, fields[1–16]}.');
    const tooMany = await ask(Array.from({ length: 17 }, (_, i) => ({ name: `f${i}`, kind: 'string' }))).then(() => null, (e: any) => e); assert.equal(tooMany?.code, 'invalid', 'seventeen fields');
    const noPrompt = await ask([{ name: 'a', kind: 'string' }], '').then(() => null, (e: any) => e); assert.equal(noPrompt?.code, 'invalid', 'no prompt');
  } finally { await s.shutdown(); }
});

finishEvidenceSuite('v6887-s5-decide-kinds');
