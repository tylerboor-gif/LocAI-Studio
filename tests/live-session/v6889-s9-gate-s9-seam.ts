// v6.8.8.9 session 9, Gate S (S9) at the seam: the Governor's model advice is a tool of the seat only while his switch is on, and runDeepTool runs
// it. [Ty, 12-18: it returns behind a switch, off by default; session 7 (Q2) took it out because a word match started it on any turn.]
// Proves, on the live builders (turn/liveRequest.ts liveSeatTools and liveLocalRequest: host.ts toolsFor's list, the real qwenResponder.ts stopped at
// its engine seam) and on turn/deepTools.ts runDeepTool with a stand-in Governor runner:
//   - switch off (the default): the local seat's tools carry no `model_advice`, and the default request body's tools are the seat's list without it
//     (the body is what it was before S9);
//   - switch on (setCapabilitySwitch('retrieval.governor-advice', true)): `model_advice` is offered in the seat's tools and in the request body;
//   - a `model_advice` call whose run says a line: that line is the reply (LocAI's advisory answer); a run that did not happen: the seat answers, told
//     the note as `tried`;
//   - never a word match: a sentence about models with no call runs nothing.
// Made-up text and a stand-in runner; no clock, no Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { liveSeatTools, liveLocalRequest, liveGenerateBody, type LiveAsk } from '../../src/utils/tai/turn/liveRequest';
import { turnToolsFor, wordedTools, RECALL_PAST_TOOL } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { GOVERNOR_ADVICE_ID, GOVERNOR_ADVICE_TOOL_NAME, governorAdviceOn, type GovernorAdviceOutcome } from '../../src/utils/tai/capabilities/governorAdvice';
import { resetShortcutPrefsForTests, setCapabilitySwitch } from '../../src/utils/tai/shortcutPrefs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Tool = { function?: { name?: string } };
const names = (tools: readonly unknown[] | undefined) => (tools ?? []).map(t => (t as Tool).function?.name ?? '');
const ASK: LiveAsk = { text: 'Which made-up model would suit a small coding task?', toolsOn: true, sampling: { temperature: 0.6, topP: 0.95, topK: null, maxTokens: 512 } };
/** The seat's list as it was before S9: no extra tool (no document in play, no Governor). */
const baseList = () => wordedTools(turnToolsFor(deepToolList('local'), { shortcuts: [], screen: true, extra: [RECALL_PAST_TOOL] }), toolWordingNow('local')) as readonly unknown[];

await provesAsync({ ...C, id: 'v6889.s9.s9_seam.off_by_default_the_local_seats_tools_and_the_default_request_body_carry_no_model_advice', sourceRef: 'turn/liveRequest.ts liveSeatTools (extraOf → governorAdviceTools), liveLocalRequest; host.ts toolsFor' }, async () => {
  resetShortcutPrefsForTests();
  assert.equal(governorAdviceOn(), false, 'his switch is off by default');
  const seat = liveSeatTools(false);
  assert.ok(!names(seat.tools).includes(GOVERNOR_ADVICE_TOOL_NAME), 'off: the seat offers no model_advice');
  assert.deepEqual(seat.tools, baseList(), 'off: the seat\'s tools are its list as before, nothing added');
  const body = liveGenerateBody(await liveLocalRequest(ASK), 'r');
  assert.ok(!names(body.tools as readonly unknown[]).includes(GOVERNOR_ADVICE_TOOL_NAME), 'off: the request body carries no model_advice');
  assert.deepEqual(body.tools, baseList(), 'off: the default request body\'s tools are unchanged');
  const withDoc = liveSeatTools(true);
  assert.deepEqual(names(withDoc.tools).filter(n => !names(baseList()).includes(n)), ['document'], 'off, with a file in play: only the document tool is added');
});

await provesAsync({ ...C, id: 'v6889.s9.s9_seam.with_his_switch_on_model_advice_is_offered_in_the_seats_tools_and_the_request_body', sourceRef: "shortcutPrefs.ts setCapabilitySwitch('retrieval.governor-advice'); liveRequest.ts liveSeatTools, liveLocalRequest" }, async () => {
  resetShortcutPrefsForTests();
  setCapabilitySwitch(GOVERNOR_ADVICE_ID, true);
  try {
    assert.equal(governorAdviceOn(), true);
    const seat = liveSeatTools(false);
    assert.deepEqual(names(seat.tools).filter(n => !names(baseList()).includes(n)), [GOVERNOR_ADVICE_TOOL_NAME], 'on: the one tool is added to the seat\'s list');
    const body = liveGenerateBody(await liveLocalRequest(ASK), 'r');
    assert.ok(names(body.tools as readonly unknown[]).includes(GOVERNOR_ADVICE_TOOL_NAME), 'on: the request body offers model_advice');
    assert.deepEqual(names(liveSeatTools(true).tools).filter(n => !names(baseList()).includes(n)).sort(), ['document', GOVERNOR_ADVICE_TOOL_NAME].sort(), 'on, with a file in play: both');
    setCapabilitySwitch(GOVERNOR_ADVICE_ID, false);
    assert.ok(!names(liveSeatTools(false).tools).includes(GOVERNOR_ADVICE_TOOL_NAME), 'turned off again: gone again');
  } finally { resetShortcutPrefsForTests(); }
});

/** A seat stand-in that records what it was asked again with. */
function standIn(reply = 'Seat answers.') {
  const asked: TaiResponderContext[] = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { asked.push(c); return reply; } } as unknown as TaiResponder;
  const lines: string[] = [], routes: Array<Record<string, unknown>> = [];
  const context = { turnIndex: 1, history: [], currentTurnId: 'gov-t1', sessionId: 's9-gov', onText: (t: string) => { lines.push(t); }, onRoute: (r: Record<string, unknown>) => { routes.push(r); } } as unknown as TaiResponderContext;
  return { seat, asked, lines, routes, context };
}
const SENTENCE = 'Which model should I use to build a made-up recipe app?';
const callOf = (args: Record<string, unknown>) => [{ id: 'c1', name: GOVERNOR_ADVICE_TOOL_NAME, arguments: JSON.stringify(args) }];
const evidence = () => ({}) as never;

await provesAsync({ ...C, id: 'v6889.s9.s9_seam.a_model_advice_call_that_ran_says_the_governors_line', sourceRef: 'turn/deepTools.ts runDeepTool case GOVERNOR_ADVICE_TOOL_NAME (deps.governorAdvice, deps.evidence)' }, async () => {
  const s = standIn(), runs: Array<{ task: string; kind?: string }> = [];
  const SAID = 'Made-up model A suits it.\nAdvisory only. No Hub execution or provider call was started.';
  const governorAdvice = (async (i: { task: string; kind?: string }): Promise<GovernorAdviceOutcome> => { runs.push({ task: i.task, kind: i.kind }); return { ran: true, said: SAID }; }) as never;
  const out = await runDeepTool({ text: SENTENCE, words: '', calls: callOf({ task: 'Build a made-up recipe app', kind: 'build' }), context: s.context, seat: s.seat, deps: { evidence, governorAdvice } });
  assert.deepEqual(runs, [{ task: 'Build a made-up recipe app', kind: 'build' }], 'the runner is given her task and kind');
  assert.equal(out, SAID, 'the reply is the Governor\'s advisory line');
  assert.deepEqual(s.lines, [SAID], 'said once'); assert.equal(s.asked.length, 0, 'the seat is not asked again');
  assert.ok(s.routes.some(r => (r.deepTool as { ran?: string; outcome?: string } | undefined)?.ran === GOVERNOR_ADVICE_TOOL_NAME && (r.deepTool as { outcome?: string }).outcome === 'done'), 'the route records the call as done');
});

await provesAsync({ ...C, id: 'v6889.s9.s9_seam.a_model_advice_call_that_did_not_run_has_the_seat_answer_told_the_note_as_tried', sourceRef: 'turn/deepTools.ts runDeepTool case GOVERNOR_ADVICE_TOOL_NAME (r.ran false → seat.respond tried: r.note)' }, async () => {
  const s = standIn('I could not ask the Governor: you declined the evidence.');
  const NOTE = 'Ty declined the Governor evidence preview. Do not invent available models or pricing.';
  const governorAdvice = (async (): Promise<GovernorAdviceOutcome> => ({ ran: false, note: NOTE })) as never;
  const out = await runDeepTool({ text: SENTENCE, words: '', calls: callOf({ task: 'Build a made-up recipe app' }), context: s.context, seat: s.seat, deps: { evidence, governorAdvice } });
  assert.equal(s.asked.length, 1, 'the seat is asked once'); assert.equal(s.asked[0]!.tried, NOTE, 'told the note as tried');
  assert.equal(out, 'I could not ask the Governor: you declined the evidence.', 'her answer is the reply');
  assert.ok(s.routes.some(r => (r.deepTool as { outcome?: string } | undefined)?.outcome === 'refused'), 'the route records it as not run');
});

await provesAsync({ ...C, id: 'v6889.s9.s9_seam.never_a_word_match_a_sentence_about_models_with_no_call_runs_nothing', sourceRef: 'turn/deepTools.ts runDeepTool (firstKnownCall: no call, nothing runs)' }, async () => {
  resetShortcutPrefsForTests(); setCapabilitySwitch(GOVERNOR_ADVICE_ID, true);
  try {
    for (const text of [SENTENCE, 'Which AI model is best for coding?', 'Compare the made-up models for me.']) {
      const s = standIn(); let ran = 0;
      const governorAdvice = (async (): Promise<GovernorAdviceOutcome> => { ran++; return { ran: true, said: 'never' }; }) as never;
      const out = await runDeepTool({ text, words: 'Here is what I think.', calls: [], context: s.context, seat: s.seat, deps: { evidence, governorAdvice } });
      assert.equal(ran, 0, `"${text}": with no call, the Governor never runs (even with his switch on)`);
      assert.equal(out, 'Here is what I think.', 'her own words are the reply'); assert.equal(s.asked.length, 0);
    }
  } finally { resetShortcutPrefsForTests(); }
});

finishEvidenceSuite('v6889-s9-gate-s9-seam');
