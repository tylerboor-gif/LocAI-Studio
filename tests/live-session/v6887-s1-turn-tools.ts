// v6.8.8.7 session 1, Gate T (T1): the candidate reader's tools (turn/tools.ts). Made-up data, no network, no clock (the date is passed in).
// Proves: the five tools have the shape `fm serve` takes and fit the launcher's limits; a tool call maps to its act; the reader's
// messages are in order; today's reading maps to an act in the hybrid brain's order.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { TURN_TOOLS, turnToolsNow, TOOL_ACT, TURN_TOOLS_INSTRUCTION, TURN_ACTS, readerMessages, actOfToolCalls, todaysAct } from '../../src/utils/tai/turn/tools';

const C = { claim: undefined as never };
const MAX_TOOLS = 12, MAX_TOOLS_CHARS = 12288;   // the launcher's own limits (scripts/locai-pcc-service.mjs; raised in s4 Gate H for her Mac commands and shortcuts), past which it drops the tools

proves({ ...C, id: 'v6887.s1.t1_the_five_tools_have_the_function_shape_and_fit_the_launchers_limits', evidence: 'production-behavior', sourceRef: 'turn/tools.ts TURN_TOOLS' }, () => {
  assert.deepEqual(TURN_TOOLS.map((t) => t.function.name), ['look_up', 'read_calendar', 'remember', 'start_errand', 'wait'], 'five tools, in this order');
  for (const t of TURN_TOOLS) {
    assert.equal(t.type, 'function', `${t.function.name} is an OpenAI-format function tool`);
    assert.ok(t.function.description.trim().length > 0, `${t.function.name} says what it is for`);
    assert.equal(t.function.parameters.type, 'object', `${t.function.name} takes an object`);
  }
  const required = Object.fromEntries(TURN_TOOLS.map((t) => [t.function.name, [...t.function.parameters.required]]));
  assert.deepEqual(required, { look_up: ['query'], read_calendar: ['from', 'to'], remember: ['fact'], start_errand: ['request'], wait: [] }, 'each named parameter is required, and wait takes none');
  for (const t of TURN_TOOLS) assert.deepEqual([...t.function.parameters.required].sort(), Object.keys(t.function.parameters.properties).sort(), `${t.function.name}: every property is required, none is left out`);
  assert.ok(TURN_TOOLS.length <= MAX_TOOLS, 'no more tools than the launcher passes on');
  assert.ok(JSON.stringify(TURN_TOOLS).length <= MAX_TOOLS_CHARS, `under ${MAX_TOOLS_CHARS} characters, or the launcher drops every tool`);
  // v6.8.8.7 s4 (Gate H): her Mac commands and his shortcuts joined the five (MAC_TOOLS, shortcutTool), each mapped to the act 'command'.
  const everyTool = turnToolsNow({ shortcuts: [{ name: 'Morning', approval: 'free' }] }).map((t) => t.function.name);
  for (const [tool, act] of Object.entries(TOOL_ACT)) assert.ok(everyTool.includes(tool) && (TURN_ACTS.includes(act) || act === 'command'), `${tool} is one of her tools and maps to a known act`);
  assert.deepEqual(Object.keys(TOOL_ACT).sort(), [...everyTool].sort(), 'one act for each tool she can be given');
  assert.deepEqual(Object.entries(TOOL_ACT).filter(([, a]) => a === 'command').map(([t]) => t).sort(), ['cancel_timer', 'control_media', 'open_app', 'run_shortcut', 'set_timer', 'time_left'], 'the Mac commands, the timer\'s three and his shortcuts are the command act');
  assert.equal(Object.keys(TOOL_ACT).filter((t) => TURN_TOOLS.some((x) => x.function.name === t)).length, 5, 'one act for each of the five');
});

proves({ ...C, id: 'v6887.s1.t1_a_tool_call_is_its_act_and_no_call_is_an_answer', evidence: 'production-behavior', sourceRef: 'turn/tools.ts actOfToolCalls' }, () => {
  assert.equal(actOfToolCalls([]), 'answer', 'no tool called: he is answered directly');
  const each: Array<[string, string]> = [['look_up', 'look_up'], ['read_calendar', 'calendar'], ['remember', 'remember'], ['start_errand', 'errand'], ['wait', 'wait']];
  for (const [name, act] of each) assert.equal(actOfToolCalls([{ name }]), act, `${name} is ${act}`);
  assert.equal(actOfToolCalls([{ name: 'delete_everything' }]), 'answer', 'an unknown name is not an act');
  assert.equal(actOfToolCalls([{ name: 'delete_everything' }, { name: 'remember' }]), 'remember', 'an unknown name is skipped, the next known one counts');
  assert.equal(actOfToolCalls([{ name: 'wait' }, { name: 'look_up' }]), 'wait', 'the first known one wins');
  assert.equal(actOfToolCalls([{ name: 'toString' }, { name: 'constructor' }]), 'answer', 'an inherited object property name is not a tool');
});

proves({ ...C, id: 'v6887.s1.t1_the_readers_messages_are_the_paragraph_the_turns_before_and_his_sentence_last', evidence: 'production-behavior', sourceRef: 'turn/tools.ts readerMessages' }, () => {
  const m = readerMessages('And the iPad?', [{ said: 'Is the plum tree ready?', reply: 'Not yet.' }, { said: 'Thanks.', reply: '' }, { said: 'One more thing.', reply: '   ' }, { said: 'Right.' }], '2026-03-04');
  assert.equal(m[0]!.role, 'system', 'the paragraph comes first');
  assert.ok(m[0]!.content.startsWith(TURN_TOOLS_INSTRUCTION), 'it is the tools paragraph');
  assert.ok(m[0]!.content.includes('2026-03-04'), 'it carries the date it was given, for the calendar');
  assert.deepEqual(m.slice(1).map((x) => [x.role, x.content]), [['user', 'Is the plum tree ready?'], ['assistant', 'Not yet.'], ['user', 'Thanks.'], ['user', 'One more thing.'], ['user', 'Right.'], ['user', 'And the iPad?']],
    'his words and her replies in order; an empty, blank or missing reply is skipped; his sentence is last');
  assert.deepEqual(readerMessages('Hello.', [], '2026-03-04').map((x) => x.role), ['system', 'user'], 'with nothing before: the paragraph and his sentence');
});

proves({ ...C, id: 'v6887.s1.t1_the_paragraph_says_answer_directly_no_look_up_for_talk_and_no_errand_for_a_question', evidence: 'production-behavior', sourceRef: 'turn/tools.ts TURN_TOOLS_INSTRUCTION' }, () => {
  assert.ok(!TURN_TOOLS_INSTRUCTION.includes('\n'), 'one paragraph');
  assert.match(TURN_TOOLS_INSTRUCTION, /Answer \w+ directly unless a tool is needed/, 'answers directly unless a tool is needed');
  assert.match(TURN_TOOLS_INSTRUCTION, /Never look something up that he only wants to talk about/, 'never looks up what he only wants to talk about');
  assert.match(TURN_TOOLS_INSTRUCTION, /Never start an errand for a question/, 'never an errand for a question');
});

proves({ ...C, id: 'v6887.s1.t1_todays_reading_maps_to_an_act_in_the_hybrid_brains_order', evidence: 'production-behavior', sourceRef: 'turn/tools.ts todaysAct' }, () => {
  const none = { calendarRule: false, decision: null, facts: null };
  assert.equal(todaysAct(none), 'answer', 'nothing read: an answer');
  assert.equal(todaysAct({ ...none, decision: { intent: 'chat', needs_fresh_information: false } }), 'answer', 'a plain decision is an answer');
  assert.equal(todaysAct({ ...none, calendarRule: true }), 'calendar', "LocAI's calendar rule");
  assert.equal(todaysAct({ ...none, decision: { intent: 'calendar' } }), 'calendar', "the decision's calendar intent");
  assert.equal(todaysAct({ ...none, facts: { request: 'hold' } }), 'wait', 'a hold is a wait');
  assert.equal(todaysAct({ ...none, decision: { needs_fresh_information: true } }), 'look_up', 'fresh information is a look-up');
  assert.equal(todaysAct({ ...none, decision: { needs_fresh_information: 'true' } }), 'answer', 'only the boolean true counts');
  // The order.
  assert.equal(todaysAct({ calendarRule: true, decision: { needs_fresh_information: true }, facts: { request: 'hold' } }), 'calendar', "the calendar rule beats a hold (it runs before any model)");
  assert.equal(todaysAct({ calendarRule: false, decision: { needs_fresh_information: true, intent: 'calendar' }, facts: { request: 'hold' } }), 'wait', 'a hold beats the calendar intent and a look-up');
  assert.equal(todaysAct({ ...none, decision: { needs_fresh_information: true }, facts: { request: 'none' } }), 'look_up', 'with no hold, the look-up stands');
  assert.equal(todaysAct({ ...none, decision: { intent: 'calendar', needs_fresh_information: true } }), 'calendar', 'the calendar intent beats a look-up');
  // The live wording never remembers; the live arrangement never starts an errand.
  assert.equal(todaysAct({ ...none, facts: { request: 'keep' } }), 'answer', 'the live request wording reads no keep: it is not a remember');
  assert.equal(todaysAct({ ...none, facts: { request: 'save' } }), 'answer', 'save is not a remember under the live wording');
  assert.equal(todaysAct({ ...none, decision: { intent: 'errand' } }), 'answer', 'under the live arrangement (none) an errand intent starts nothing');
  assert.equal(todaysAct({ ...none, arrangement: null, decision: { intent: 'errand' } }), 'answer', 'arrangement null: never an errand');
  // Arrangements, passed in.
  assert.equal(todaysAct({ ...none, arrangement: 'own-call', decision: { intent: 'errand' }, facts: {} }), 'answer', "own-call with no act value is not an errand (the intent is not what it reads)");
  assert.equal(todaysAct({ ...none, arrangement: 'intent', decision: { intent: 'errand' } }), 'errand', 'arrangement intent with decision intent errand is an errand');
  assert.equal(todaysAct({ ...none, arrangement: 'intent', decision: { intent: 'chat' } }), 'answer', 'arrangement intent without the errand intent is an answer');
  assert.equal(todaysAct({ ...none, arrangement: 'request-choice', facts: { request: 'act' } }), 'errand', 'request-choice with request act is an errand');
  assert.equal(todaysAct({ ...none, arrangement: 'intent', decision: { intent: 'errand', needs_fresh_information: true } }), 'errand', 'an errand beats a look-up');
  assert.equal(todaysAct({ ...none, arrangement: 'intent', decision: { intent: 'errand' }, facts: { request: 'hold' } }), 'wait', 'a hold beats an errand');
});

finishEvidenceSuite('v6887-s1-turn-tools');
