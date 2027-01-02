// v6.8.8.8 session 1, Gate D3: arithmetic is LocAI's. Real turn/calculate.ts (calculate, numberText), its source file, turn/tools.ts
// (CALCULATE_TOOL, CALCULATE_RULE, TURN_TOOLS_RULE, turnToolsNow, TOOL_ACT, readerMessages), the real turn/deepTools.ts runDeepTool with
// a stub seat that captures its context, brains/deepSeat.ts's default tool list over stub brains, and qwenResponder.ts qwenTurnNote.
// Made-up sums; no network, no model. $0.
// Proves: the sums (precedence, the sign words, percent, thousands commas, powers right to left, a unary minus under a power, binary
// noise hidden) and each refusal by its reason; no eval or Function in calculate.ts; the tool, its rule and the tools' rule; the host
// list and each deep seat's default list carry calculate right after the five (v6.9 s6: and nothing more while an errand waits); calculate is
// the `answer` act; readerMessages appends the rule to the system line; runDeepTool hands the result (or NOT_CALCULATED_LINE) back to
// the seat in the context, records deepTool called/ran/outcome, and says her words first; qwenTurnNote carries the line.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calculate, numberText, CALCULATE_MAX_CHARS } from '../../src/utils/tai/turn/calculate';
import { CALCULATE_TOOL, CALCULATE_RULE, TURN_TOOLS, TURN_TOOLS_RULE, turnToolsNow, TOOL_ACT, readerMessages, TURN_TOOLS_INSTRUCTION, actOfToolCalls } from '../../src/utils/tai/turn/tools';
import { runDeepTool, calculatedLine, NOT_CALCULATED_LINE, firstKnownCall, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ok = (e: string) => { const r = calculate(e); assert.ok(r.ok, `${e}: ${JSON.stringify(r)}`); return r as Extract<typeof r, { ok: true }>; };
const why = (e: unknown) => { const r = calculate(e); assert.equal(r.ok, false, `${JSON.stringify(e)} should be refused`); return (r as { why: string }).why; };

proves({ ...C, id: 'v6888.s1.d3.calculate_works_out_each_sum_exactly', sourceRef: 'turn/calculate.ts calculate' }, () => {
  const r = ok('17*23+9'); assert.equal(r.value, 400); assert.equal(r.text, '400'); assert.equal(r.expression, '17*23+9');
  for (const [e, v] of [['17 × 23 + 9', 400], ['17 x 23', 391], ['17 X 23', 391], ['15% * 80', 12], ['12.5% * 2,400', 300], ['2^10', 1024], ['2**3**2', 512], ['-2^2', -4], ['2^-1', 0.5], ['0.1+0.2', 0.3], ['7 ÷ 2', 3.5], ['100 − 7', 93],
    ['(1+2)*(3+4)', 21], ['((2+3)*(4+(1+1)))', 30], ['1,250 - 380 - 145', 725], ['15% * 240', 36], ['10/4', 2.5], ['.5 + .25', 0.75], ['2 * -3', -6], ['100 / 8 / 5', 2.5], ['10 - 4 - 3', 3], ['7 / 2 = ?', 3.5], ['3 + 4 =', 7]] as Array<[string, number]>)
    assert.equal(ok(e).value, v, e);
  assert.equal(ok('2**3**2').value, ok('2^(3^2)').value, 'powers go right to left'); assert.notEqual(ok('2^3^2').value, 64);
  assert.equal(ok('-2^2').value, ok('-(2^2)').value, 'a minus before a power applies after it');
  assert.equal(ok('0.1+0.2').text, '0.3'); assert.equal(ok('1/3').text, '0.3333333333', 'ten decimal places at most');
  assert.equal(numberText(400), '400'); assert.equal(numberText(-0), '0'); assert.equal(numberText(2.5), '2.5'); assert.equal(numberText(1 / 4), '0.25'); assert.equal(numberText(-7.5), '-7.5');
});

proves({ ...C, id: 'v6888.s1.d3.calculate_refuses_what_is_not_arithmetic_and_says_why', sourceRef: 'turn/calculate.ts calculate (refusals)' }, () => {
  assert.equal(why(''), 'empty'); assert.equal(why('   '), 'empty'); assert.equal(why(undefined), 'empty'); assert.equal(why(12), 'empty', 'not a string');
  assert.equal(why('abc'), 'not-arithmetic'); assert.equal(why('2+'), 'not-arithmetic'); assert.equal(why('Math.max(1)'), 'not-arithmetic'); assert.equal(why('1e5'), 'not-arithmetic'); assert.equal(why('2 + three'), 'not-arithmetic'); assert.equal(why('1 2'), 'not-arithmetic');
  assert.equal(why('(1+2'), 'unbalanced'); assert.equal(why('1+2)'), 'unbalanced'); assert.equal(why('()'), 'unbalanced');
  assert.equal(why('10/0'), 'divide-by-zero'); assert.equal(why('1/(2-2)'), 'divide-by-zero');
  assert.equal(why('1'.repeat(CALCULATE_MAX_CHARS + 1)), 'too-long'); assert.equal(calculate('1'.repeat(CALCULATE_MAX_CHARS)).ok, true, 'exactly the cap is fine');
  assert.equal(why('('.repeat(40) + '1' + ')'.repeat(40)), 'too-deep'); assert.equal(calculate('('.repeat(8) + '1' + ')'.repeat(8)).ok, true, 'ordinary nesting is fine');
  assert.equal(why('9^9^9^9'), 'not-finite'); assert.equal(why('-'.repeat(40) + '1'), 'too-deep', 'a long run of minus signs is deep, not a crash');
  for (const bad of ['process.exit()', 'constructor', '__proto__', 'alert(1)', 'this', '`1`', '1;2', '1,,2']) assert.equal(calculate(bad).ok, false, bad);
  const r = calculate('abc'); assert.deepEqual(r, { ok: false, expression: 'abc', why: 'not-arithmetic' });
});

proves({ ...C, evidence: 'source-static' as const, id: 'v6888.s1.d3.calculate_ts_has_no_eval_and_no_function_constructor', sourceRef: 'src/utils/tai/turn/calculate.ts (source scan)' }, () => {
  const src = readFileSync(join(process.cwd(), 'src', 'utils', 'tai', 'turn', 'calculate.ts'), 'utf8');
  const code = src.split('\n').filter(l => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.ok(!/\beval\s*\(/.test(code), 'no eval('); assert.ok(!/new\s+Function\b/.test(code), 'no new Function'); assert.ok(!/\bFunction\s*\(/.test(code), 'no Function(');
  assert.ok(!/\bimport\b/.test(code), 'it imports nothing');
});

proves({ ...C, id: 'v6888.s1.d3.the_calculate_tool_its_rule_and_the_lists_that_carry_it', sourceRef: 'turn/tools.ts CALCULATE_TOOL, CALCULATE_RULE, TURN_TOOLS_RULE, turnToolsNow, TOOL_ACT' }, () => {
  assert.equal(CALCULATE_TOOL.function.name, 'calculate'); assert.deepEqual([...CALCULATE_TOOL.function.parameters.required], ['expression']); assert.equal((CALCULATE_TOOL.function.parameters.properties as Record<string, { type: string }>).expression.type, 'string');
  assert.deepEqual(Object.keys(CALCULATE_TOOL.function.parameters.properties), ['expression']);
  assert.equal(CALCULATE_RULE, 'For arithmetic, calculate; do not work it out yourself.'); assert.ok(TURN_TOOLS_RULE.endsWith(CALCULATE_RULE), 'the tools\' rule ends with it');
  assert.equal(TURN_TOOLS.length, 5, 'the five are still five'); assert.ok(!TURN_TOOLS.some(t => t.function.name === 'calculate'));
  const names = turnToolsNow().map(t => t.function.name); assert.deepEqual(names.slice(0, 6), ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait', 'calculate'], 'calculate right after the five');
  assert.deepEqual(names.slice(6), ['open_app', 'control_media', 'open_in_browser', 'add_event', 'add_reminder', 'set_timer', 'cancel_timer', 'time_left', 'read_window', 'type_in_app', 'press_in_app']);
  // v6.9 s6 (A1): a waiting errand adds no tool.
  assert.deepEqual(turnToolsNow({ errandQuestion: 'Which day?' }).map(t => t.function.name), names);
  assert.equal(TOOL_ACT.calculate, 'answer'); assert.equal(actOfToolCalls([{ name: 'calculate' }]), 'answer', 'calculating is answering him');
  assert.equal(firstKnownCall([{ id: 'c', name: 'calculate', arguments: '{}' }])?.name, 'calculate', 'a known call for runDeepTool');
});

proves({ ...C, id: 'v6888.s1.d3.readerMessages_appends_the_rule_to_the_system_line_only_when_given', sourceRef: 'turn/tools.ts readerMessages (rule)' }, () => {
  const plain = readerMessages('Hello.', [], '2026-03-04')[0]!.content, ruled = readerMessages('Hello.', [], '2026-03-04', CALCULATE_RULE)[0]!.content;
  assert.equal(plain, `${TURN_TOOLS_INSTRUCTION} Today is 2026-03-04.`, 'no rule: as before');
  assert.equal(ruled, `${TURN_TOOLS_INSTRUCTION} ${CALCULATE_RULE} Today is 2026-03-04.`); assert.equal(readerMessages('x', [], '2026-03-04', '')[0]!.content, plain);
});

// ── the deep seat's default list (both seats) ──
await provesAsync({ ...C, id: 'v6888.s1.d3.both_deep_seats_default_list_is_the_five_calculate_with_or_without_a_waiting_errand', sourceRef: 'brains/deepSeat.ts defaultTools' }, async () => {
  const listFor = async (setting: 'pcc' | 'paid', c: Record<string, unknown>) => {
    const got: string[][] = [];
    const brain = (label: string) => ({ source: 'qwen-local', label, streaming: true, model: { requested: label, resolved: label }, prepare: async () => {}, availability: async () => ({ available: true }), close: async () => {},
      respond: async (_t: string, x: TaiResponderContext) => { got.push((x.turnTools?.tools ?? []).map(t => (t as { function: { name: string } }).function.name)); return 'ok'; } }) as unknown as TaiResponder;
    const other = brain('o');
    const seat = createDeepSeat({ pcc: brain('pcc'), paid: brain('paid'), qwen: other, apple: other, setting: () => setting, fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, runTool: (async () => 'x') as never } as never);
    await seat.respond('What is 2 plus 2?', { onText: () => {}, onRoute: () => {}, signal: new AbortController().signal, ...c } as unknown as TaiResponderContext);
    return got[0];
  };
  const SIX = ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait', 'calculate'];
  assert.deepEqual(await listFor('pcc', {}), SIX, 'the private cloud: the five and calculate');
  assert.deepEqual(await listFor('pcc', { errandQuestion: 'Which day do you leave?' }), SIX, 'v6.9 s6: a question waits here and no tool is added');
  assert.deepEqual(await listFor('pcc', { errandQuestion: undefined }), SIX, 'a new session: the same six');
  const paid = await listFor('paid', {}); if (paid) assert.deepEqual(paid, SIX, 'the paid seat as well');
});

// ── runDeepTool ──
const call = (name: string, args: Record<string, unknown> | string = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: typeof args === 'string' ? args : JSON.stringify(args) });
function rig() {
  const routes: Array<Record<string, any>> = [], said: string[] = [], seatCtx: TaiResponderContext[] = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return c.calculated ? `Told: ${c.calculated.slice(0, 20)}` : 'seat says'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t), turnTools: { tools: [], rule: 'R', onCall: () => {} } } as unknown as TaiResponderContext;
  return { routes, said, seatCtx, run: (calls: DeepToolCall[], words = '') => runDeepTool({ text: 'What is 17 times 23, plus 9?', words, calls, context, seat, deps: {} }) };
}
await provesAsync({ ...C, id: 'v6888.s1.d3.runDeepTool_calculate_hands_the_result_back_to_the_seat_and_records_it', sourceRef: 'turn/deepTools.ts runDeepTool calculate, calculatedLine' }, async () => {
  const r = rig();
  const out = await r.run([call('calculate', { expression: '17 * 23 + 9' })]);
  assert.equal(r.seatCtx.length, 1, 'one second call to the seat'); const c = r.seatCtx[0]!;
  assert.equal(c.calculated, calculatedLine('17 * 23 + 9', '400')); assert.match(c.calculated!, /it is 400/); assert.match(c.calculated!, /17 \* 23 \+ 9/); assert.ok(!/399/.test(c.calculated!));
  assert.equal(c.turnTools, undefined, 'the second call takes no tools'); assert.ok(out.startsWith('Told: LocAI worked out'));
  const last = r.routes.filter(x => x.deepTool).at(-1)!.deepTool; assert.deepEqual([last.called, last.ran, last.outcome], [['calculate'], 'calculate', 'done']); assert.equal(r.routes[0]!.deepTool.ran, 'calculate');
  // a bad expression: the not-calculated line and a refused-<why> outcome
  for (const [expr, why] of [['seventeen times twenty-three', 'not-arithmetic'], ['10/0', 'divide-by-zero'], ['(1+2', 'unbalanced'], ['', 'empty']] as const) {
    const b = rig(); await b.run([call('calculate', { expression: expr })]);
    assert.equal(b.seatCtx[0]!.calculated, NOT_CALCULATED_LINE, expr); assert.equal(b.routes.filter(x => x.deepTool).at(-1)!.deepTool.outcome, `refused-${why}`, expr);
  }
  const broken = rig(); await broken.run([call('calculate', '{broken')]); assert.equal(broken.seatCtx[0]!.calculated, NOT_CALCULATED_LINE, 'unreadable arguments: not calculated'); assert.match(NOT_CALCULATED_LINE, /Do not give a number you worked out yourself/);
  // words before the call come first
  const w = rig(); assert.equal(await w.run([call('calculate', { expression: '2+2' })], 'Let me see.'), 'Let me see. Told: LocAI worked out 2+2');
  // another call beside it is recorded and not run
  const n = rig(); await n.run([call('calculate', { expression: '1+1' }), call('look_up', { query: 'x' })]); assert.deepEqual(n.routes[0]!.deepTool.notRun, ['look_up']); assert.equal(n.seatCtx.length, 1);
});

proves({ ...C, id: 'v6888.s1.d3.qwenTurnNote_carries_the_calculated_line_as_a_line_of_the_note', sourceRef: 'qwenResponder.ts qwenTurnNote (calculated)' }, () => {
  const line = calculatedLine('17 * 23 + 9', '400');
  const note = qwenTurnNote({ now: 'It is a made-up time.', calculated: line }); assert.ok(note.includes(line)); assert.ok(note.endsWith(line), 'last in the note, as its own paragraph');
  assert.ok(note.split('\n\n').includes(line), 'a line of its own');
  assert.ok(!qwenTurnNote({ now: 'It is a made-up time.' }).includes('LocAI worked out'), 'absent when not given'); assert.ok(qwenTurnNote({ now: 'x', calculated: NOT_CALCULATED_LINE }).includes(NOT_CALCULATED_LINE));
});

finishEvidenceSuite();
