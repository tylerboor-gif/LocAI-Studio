// v6.8.8.7 session 1, Gate T (T1): the candidate reader's tools (turn/tools.ts). Made-up data, no network, no clock (the date is passed in).
// Proves (v6.9.1 s1: of the one list): its tools have the shape `fm serve` takes and fit the launcher's limits; a tool call maps to its act; the reader's
// messages are in order; today's reading maps to an act in the hybrid brain's order. v6.8.8.7 s5 (F3, F5, F4): the rule and the
// descriptions say remember, wait and look_up and hold no sentence of the replay; v6.9 s6: answer_errand is never offered (start_errand carries a waiting question), and its act stays for old records.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import { proves, provesStatic, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.9 s9 (S9): model_advice is a tool of the seat only while his switch is on, so the list of every tool takes it with the switch on
import { governorAdviceTools } from '../../src/utils/tai/capabilities/governorAdvice';
// v6.9.1 s1 (rule 19): the five tools and the two named lists are one list (turn/tools.ts spineTools), one tool per domain with an `action`.
import { spineTools, spineRule, SPINE_RULE, TOOL_ACT, TURN_TOOLS_INSTRUCTION, LOOK_UP_RULE, TURN_ACTS, readerMessages, actOfToolCalls, todaysAct, type SpineInputs, type TurnTool } from '../../src/utils/tai/turn/tools';
import { SPINE, SPINE_SINGLE, operationOf } from '../../src/utils/tai/turn/spine';
import { ON_THIS_MAC_TOOL } from '../../src/utils/tai/brains/realtimeDeclarations';
import { buildCapabilityCard } from '../../src/utils/tai/capabilities/capabilityCard';

const C = { claim: undefined as never };
// the launcher's own limits (scripts/locai-pcc-service.mjs; raised in s4 Gate H, and to 13 in v6.8.8.8 s1 D3), past which it drops the tools: imported, so this stand-in refuses what the real call refuses

const FULL: SpineInputs = { vision: true, desktop: ['finder', 'browser_tab', 'clipboard'], shortcuts: [{ name: 'Morning' }], document: true, code: true, webErrands: true, extra: governorAdviceTools(true) };
const PLAIN = spineTools();
const actionsOf = (t: TurnTool): string[] => [...((t.function.parameters.properties as Record<string, { enum?: readonly string[] }>).action?.enum ?? [])];

proves({ ...C, id: 'v6887.s1.t1_the_five_tools_have_the_function_shape_and_fit_the_launchers_limits', evidence: 'production-behavior', sourceRef: 'turn/tools.ts spineTools' }, () => {
  // v6.9.1 s1 (rule 19): the same promise on the one list.
  assert.deepEqual(PLAIN.map((t) => t.function.name), ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'], 'by default these, in this order');
  for (const inputs of [{}, FULL, { ...FULL, screen: false }] as SpineInputs[]) {
    const list = spineTools(inputs);
    for (const t of list) {
      assert.equal(t.type, 'function', `${t.function.name} is an OpenAI-format function tool`);
      assert.ok(t.function.description.trim().length > 0, `${t.function.name} says what it is for`);
      assert.equal(t.function.parameters.type, 'object', `${t.function.name} takes an object`);
    }
    for (const t of list.filter((x) => SPINE[x.function.name])) assert.deepEqual([...t.function.parameters.required], ['action'], `${t.function.name}: its action is required`);
    assert.ok(list.length <= MAX_TOOLS, 'no more tools than the launcher passes on');
    assert.ok(JSON.stringify(list).length <= MAX_TOOLS_CHARS, `under ${MAX_TOOLS_CHARS} characters, or the launcher drops every tool`);
  }
  const required = Object.fromEntries(PLAIN.filter((t) => !SPINE[t.function.name]).map((t) => [t.function.name, [...t.function.parameters.required]]));
  assert.deepEqual(required, { errand: ['request'], wait: [] }, 'errand names its request, and wait takes none');
  // v6.9 s6 (A1): one errand tool. `answer_errand` is not offered, waiting or not; TOOL_ACT keeps it for calls read from old records.
  const every = [...spineTools(FULL), ...spineTools({ ...FULL, screen: false })];
  assert.ok(!every.some((t) => t.function.name === 'answer_errand' || actionsOf(t).includes('answer_errand')), 'no answer_errand');
  const operations = every.flatMap((t) => (SPINE[t.function.name] ? actionsOf(t).map((a) => SPINE[t.function.name]![a]!) : [SPINE_SINGLE[t.function.name] ?? t.function.name])).filter((n, i, a) => a.indexOf(n) === i);
  for (const [op, act] of Object.entries(TOOL_ACT).filter(([t]) => t !== 'answer_errand' && t !== 'on_this_mac')) assert.ok(operations.includes(op) && (TURN_ACTS.includes(act) || act === 'command'), `${op} is one of the things she can call and maps to a known act`);
  assert.equal(ON_THIS_MAC_TOOL.function.name, 'on_this_mac', 'the realtime voices still declare it');
  assert.deepEqual(Object.keys(TOOL_ACT).sort(), [...operations, 'answer_errand', 'on_this_mac'].sort(), 'one act for each operation she can be given, one for the old record\'s answer_errand, one for the realtime voices\' on_this_mac');
  assert.deepEqual(Object.entries(TOOL_ACT).filter(([, a]) => a === 'command').map(([t]) => t).sort(), ['add_event', 'add_reminder', 'cancel_timer', 'control_media', 'document', 'on_this_mac', 'open_app', 'open_in_browser', 'press_in_app', 'run_shortcut', 'set_timer', 'time_left', 'type_in_app'], 'the Mac commands, typing, pressing, the timer, the browser, an event and a reminder, his shortcuts and the document are the command act');
  assert.equal(TOOL_ACT.answer_errand, 'errand', 'answering an errand\'s question is the errand act');
});

proves({ ...C, id: 'v6887.s1.t1_a_tool_call_is_its_act_and_no_call_is_an_answer', evidence: 'production-behavior', sourceRef: 'turn/tools.ts actOfToolCalls' }, () => {
  assert.equal(actOfToolCalls([]), 'answer', 'no tool called: he is answered directly');
  const each: Array<[string, string]> = [['look_up', 'look_up'], ['read_calendar', 'calendar'], ['remember', 'remember'], ['start_errand', 'errand'], ['wait', 'wait']];
  for (const [name, act] of each) assert.equal(actOfToolCalls([{ name }]), act, `${name} is ${act}`);
  assert.equal(actOfToolCalls([{ name: 'delete_everything' }]), 'answer', 'an unknown name is not an act');
  assert.equal(actOfToolCalls([{ name: 'delete_everything' }, { name: 'remember' }]), 'remember', 'an unknown name is skipped, the next known one counts');
  assert.equal(actOfToolCalls([{ name: 'wait' }, { name: 'look_up' }]), 'wait', 'the first known one wins');
  assert.equal(actOfToolCalls([{ name: 'toString' }, { name: 'constructor' }]), 'answer', 'an inherited object property name is not a tool');
  // v6.9.1 s1: a call by a tool of the list is the act of its operation.
  const listed: Array<[string, Record<string, unknown>, string]> = [['web', { action: 'search', query: 'q' }, 'look_up'], ['calendar', { action: 'read' }, 'calendar'], ['memory', { action: 'remember', fact: 'f' }, 'remember'], ['errand', { request: 'r' }, 'errand'], ['wait', {}, 'wait'], ['mac_hands', { action: 'open_app', app: 'Notes' }, 'command']];
  for (const [name, args, act] of listed) assert.equal(actOfToolCalls([{ name, arguments: JSON.stringify(args) }]), act, `${name} ${String(args.action ?? '')} is ${act}`);
  assert.equal(operationOf('web', {}).operation, null, 'a call that names no act is not guessed at');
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
proves({ ...C, id: 'v6887.s5.f3.no_sentence_of_the_replay_is_in_a_tool_description_or_the_rule_and_the_rule_names_the_three', evidence: 'production-behavior', sourceRef: 'turn/tools.ts spineTools, errandTool, SPINE_RULE, TURN_TOOLS_INSTRUCTION' }, () => {
  const script = JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')).turns as Array<{ text: string; expect?: Record<string, unknown> }>;
  assert.ok(script.length >= 20, 'the replay script is the one the probe plays');
  // v6.9.1 s1 (rule 19): the words beside the tools are the one list with everything on, SPINE_RULE, the Capability Card and the paragraph.
  const list = spineTools({ ...FULL, shortcuts: [{ name: 'Morning' }, { name: 'Lights' }] });
  const card = buildCapabilityCard({ entries: [] } as never, { tools: list });
  const words = [...list.flatMap((t) => [t.function.name, t.function.description, ...Object.values(t.function.parameters.properties ?? {}).map((p) => (p as { description?: string }).description ?? '')]), spineRule(card), TURN_TOOLS_INSTRUCTION].map((w) => String(w).toLowerCase());
  const sentences = script.flatMap((t) => t.text.split(/(?<=[.?!])\s+/)).map((x) => x.trim().toLowerCase()).filter((x) => x.length >= 8);
  assert.ok(sentences.length >= 20, 'there are sentences to look for');
  for (const sentence of sentences) for (const w of words) assert.ok(!w.includes(sentence), `a tool description or the rule says the replay's own sentence "${sentence}": a model given it would be told its answer`);
  for (const t of script) assert.ok(!words.some((w) => w.includes(t.text.toLowerCase())), `the whole turn "${t.text}" is not in the words either`);
  // v6.9.1 s1 (rule 19): what a tool is for stands once, in the tool; the rule holds only what no single tool can say.
  const d = Object.fromEntries(PLAIN.map((t) => [t.function.name, t.function.description]));
  assert.match(d.memory!, /remember: keep something .* only when .+ asks you to keep or remember it, about anyone or anything/, 'remember is called when he asks her to keep something, about anyone (v6.8.8.8 s3 A4: only then)');
  assert.match(d.memory!, /Never for a question, and never on your own/, 'and never for a question, nor on her own');
  assert.match(d.wait!, /hold on, wait or give him a moment/); assert.match(d.wait!, /call this and say nothing/, 'wait is called, not answered in words'); assert.match(d.wait!, /Never for a question, a correction or a change/);
  assert.match(SPINE_RULE, /call both, in his order/, 'two commands at once: both, in his order');
  assert.match(SPINE_RULE, /Use a tool only when it is needed; otherwise answer .+ in words/);
  assert.match(card, /- web: search current facts, exact math \| limit: answer general knowledge directly/, 'general knowledge is not looked up: the card says where web stops');
  assert.match(TURN_TOOLS_INSTRUCTION, /Answer what you already know yourself; look up only what may have changed or what you cannot know/, 'the reader\'s paragraph says it too');
  for (const re of [/may have changed since you were trained/, /news/, /releases/, /prices/, /scores/, /schedules/, /weather/]) assert.match(d.web!, re, `the web description names ${re}`);
  assert.ok(d.web!.includes(`search: ${LOOK_UP_RULE}`), 'the description is the rule, said once');
});

provesStatic({ ...C, id: 'v6887.s5.f3.the_replay_script_marks_the_five_general_knowledge_turns_noLookup', sourceRef: 'scripts/probe/replay-script.json (expect.noLookup)' }, () => {
  const turns = JSON.parse(readFileSync('scripts/probe/replay-script.json', 'utf8')).turns as Array<{ id: string; text: string; expect?: { noLookup?: boolean } }>;
  const marked = turns.filter((t) => t.expect?.noLookup).map((t) => t.id);
  for (const id of ['b1', 'b2', 'b3', 'f1', 'g1', 'h1']) assert.ok(marked.includes(id), `${id} expects no look-up`);
  assert.equal(new Set(marked).size, marked.length);
  for (const t of turns.filter((x) => ['b1', 'b2', 'b3', 'f1', 'g1'].includes(x.id))) assert.ok(t.text.length > 10, `${t.id} is a real sentence`);
});

finishEvidenceSuite('v6887-s1-turn-tools');
