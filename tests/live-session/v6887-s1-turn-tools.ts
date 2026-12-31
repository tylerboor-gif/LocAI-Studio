// v6.8.8.7 session 1, Gate T (T1): the candidate reader's tools (turn/tools.ts). Made-up data, no network, no clock (the date is passed in).
// Proves: the five tools have the shape `fm serve` takes and fit the launcher's limits; a tool call maps to its act; the reader's
// messages are in order; today's reading maps to an act in the hybrid brain's order. v6.8.8.7 s5 (F3, F5, F4): the rule and the
// descriptions say remember, wait and look_up and hold no sentence of the replay; v6.9 s6: answer_errand is never offered (start_errand carries a waiting question), and its act stays for old records.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.9 s9 (S9): model_advice is a tool of the seat only while his switch is on, so the list of every tool takes it with the switch on
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
import { TURN_TOOLS, turnToolsNow, turnToolsFor, TOOL_ACT, DOCUMENT_TOOL, LOOK_TOOLS, RECALL_PAST_TOOL, LOCAI_CODE_TOOL, TURN_TOOLS_INSTRUCTION, TURN_TOOLS_RULE, LOOK_UP_RULE, TURN_ACTS, readerMessages, actOfToolCalls, todaysAct, desktopContextTool } from '../../src/utils/tai/turn/tools';

const C = { claim: undefined as never };
// the launcher's own limits (scripts/locai-pcc-service.mjs; raised in s4 Gate H, and to 13 in v6.8.8.8 s1 D3), past which it drops the tools: imported, so this stand-in refuses what the real call refuses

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
  // v6.9 s6 (A1): one errand tool. `answer_errand` is no longer offered, waiting or not; TOOL_ACT keeps it for calls read from old records.
  const everyList = turnToolsNow({ shortcuts: [{ name: 'Morning', approval: 'free' }], errandQuestion: 'Which day do you leave?' }), everyTool = [...everyList, ...turnToolsFor('full', { screen: false }), ...turnToolsFor('short', { shortcuts: [{ name: 'Morning', approval: 'free' }], errandQuestion: 'Which day do you leave?' }), DOCUMENT_TOOL, ...LOOK_TOOLS, RECALL_PAST_TOOL, /* v6.8.8.13 s5 (Gate A, rule 19) */ LOCAI_CODE_TOOL, ...governorAdviceTools(true), ...[desktopContextTool(['finder', 'browser_tab', 'clipboard'])!]].map((t) => t.function.name).filter((n, i, a) => a.indexOf(n) === i);   // v6.8.8.8 s2 (P1): the tools of both named lists (the short list's on_this_mac is in none but it)
  assert.ok(everyList.length <= MAX_TOOLS && JSON.stringify(everyList).length <= MAX_TOOLS_CHARS, 'the whole list, every tool at once, still fits the launcher\'s limits');
  for (const q of [undefined, '   ', 'Which day do you leave?']) assert.ok(!turnToolsNow({ errandQuestion: q }).some((t) => t.function.name === 'answer_errand'), 'no answer_errand');
  assert.equal(turnToolsNow({ errandQuestion: 'Which day do you leave?' }).length, turnToolsNow().length, 'the list keeps its length while one waits');
  for (const [tool, act] of Object.entries(TOOL_ACT).filter(([t]) => t !== 'answer_errand')) assert.ok(everyTool.includes(tool) && (TURN_ACTS.includes(act) || act === 'command'), `${tool} is one of her tools and maps to a known act`);
  assert.deepEqual(Object.keys(TOOL_ACT).sort(), [...everyTool, 'answer_errand'].sort(), 'one act for each tool she can be given, and one for the old record\'s answer_errand');
  assert.deepEqual(Object.entries(TOOL_ACT).filter(([, a]) => a === 'command').map(([t]) => t).sort(), ['add_event', 'add_reminder', 'cancel_timer', 'control_media', 'document', 'on_this_mac', 'open_app', 'open_in_browser', 'press_in_app', 'run_shortcut', 'set_timer', 'time_left', 'type_in_app'], 'the Mac commands, type_in_app (v6.8.8.8 s9 H2), press_in_app (s10 H1), the timer\'s three, on_this_mac (v6.8.8.8 s2 P2), the browser, an event and a reminder (v6.8.8.8 s3 Gate C) his shortcuts and the document tool (v6.8.8.9 s3 D3) are the command act');
  assert.equal(Object.keys(TOOL_ACT).filter((t) => TURN_TOOLS.some((x) => x.function.name === t)).length, 5, 'one act for each of the five'); assert.equal(TOOL_ACT.answer_errand, 'errand', 'answering an errand\'s question is the errand act');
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


/* ── v6.8.8.7 session 5 (F3, F5): the words beside the tools never hold a sentence of the replay ── */
proves({ ...C, id: 'v6887.s5.f3.no_sentence_of_the_replay_is_in_a_tool_description_or_the_rule_and_the_rule_names_the_three', evidence: 'production-behavior', sourceRef: 'turn/tools.ts TURN_TOOLS, MAC_TOOLS, TIMER_TOOLS, shortcutTool, errandTool, TURN_TOOLS_RULE, TURN_TOOLS_INSTRUCTION' }, () => {
  const script = JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')).turns as Array<{ text: string; expect?: Record<string, unknown> }>;
  assert.ok(script.length >= 20, 'the replay script is the one the probe plays');
  const list = turnToolsNow({ shortcuts: [{ name: 'Morning', approval: 'free' }, { name: 'Lights', approval: 'ask' }], errandQuestion: 'Which day do you leave?' });
  const words = [...list.flatMap((t) => [t.function.name, t.function.description, ...Object.values(t.function.parameters.properties ?? {}).map((p) => (p as { description?: string }).description ?? '')]), TURN_TOOLS_RULE, TURN_TOOLS_INSTRUCTION].map((w) => String(w).toLowerCase());
  const sentences = script.flatMap((t) => t.text.split(/(?<=[.?!])\s+/)).map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 8);
  assert.ok(sentences.length >= 20, 'there are sentences to look for');
  for (const sentence of sentences) for (const w of words) assert.ok(!w.includes(sentence), `a tool description or the rule says the replay's own sentence "${sentence}": a model given it would be told its answer`);
  for (const t of script) assert.ok(!words.some((w) => w.includes(t.text.toLowerCase())), `the whole turn "${t.text}" is not in the words either`);
  for (const re of [/remember/, /wait/, /look[ _]up/]) assert.match(TURN_TOOLS_RULE, re, `the rule names ${re}`);   // it says "look up" in words (the tool is look_up)
  assert.match(TURN_TOOLS_RULE, /Call remember only when he asks you to keep or remember something for later, about anyone or anything/, 'remember is called when he asks her to keep something, about anyone (v6.8.8.8 s3 A4: only then)'); assert.match(TURN_TOOLS_RULE, /never for a request about what you are doing now, and never on your own/, 'and never for a request about what she is doing, nor on her own'); assert.match(TURN_TOOLS_RULE, /call wait and answer nothing in words/, 'wait is called, not answered in words');
  assert.match(TURN_TOOLS_RULE, /call both, in his order/, 'two commands at once: both, in his order');
  assert.match(TURN_TOOLS_RULE, /Answer what you already know yourself; look up only what may have changed or what you cannot know/); assert.match(TURN_TOOLS_INSTRUCTION, /Answer what you already know yourself; look up only what may have changed or what you cannot know/, 'the paragraph says it too');
  const d = Object.fromEntries(TURN_TOOLS.map((t) => [t.function.name, t.function.description]));
  for (const re of [/may have changed since you were trained/, /news/, /releases/, /prices/, /scores/, /schedules/, /weather/]) assert.match(d.look_up!, re, `the look_up description names ${re}`); assert.equal(d.look_up, LOOK_UP_RULE, 'the description is the rule, said once'); assert.match(d.look_up!, /general knowledge.+directly without calling look_up/); assert.match(d.remember!, /anyone or anything/); assert.match(d.remember!, /only when .+ asks you to keep or remember it/); assert.match(d.remember!, /never on your own/); assert.match(d.remember!, /instead of only saying/); assert.match(d.wait!, /hold on, wait or give him a moment/);
});

provesStatic({ ...C, id: 'v6887.s5.f3.the_replay_script_marks_the_five_general_knowledge_turns_noLookup', sourceRef: 'scripts/probe/replay-script.json (expect.noLookup)' }, () => {
  const turns = JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')).turns as Array<{ id: string; text: string; expect?: { noLookup?: boolean } }>;
  const marked = turns.filter((t) => t.expect?.noLookup).map((t) => t.id);
  for (const id of ['b1', 'b2', 'b3', 'f1', 'g1', 'h1']) assert.ok(marked.includes(id), `${id} expects no look-up`);
  assert.equal(new Set(marked).size, marked.length);
  for (const t of turns.filter((x) => ['b1', 'b2', 'b3', 'f1', 'g1'].includes(x.id))) assert.ok(t.text.length > 10, `${t.id} is a real sentence`);
});

finishEvidenceSuite('v6887-s1-turn-tools');
