// v6.8.8.8 session 3, Gate A (A0 to A3): Ty's rulings from session 2 and three faults by cause. Real router/intents.ts (the live
// records, the trial), telemetry/replay.ts (the pills per seat, runSettings, the row's marks, replayCalls, runConversationReplay with
// stub deps), scripts/probe/probes/replay-lib.mjs (asIsRunBefore, allowanceLine), turn/deepTools.ts runDeepTool over a stub seat,
// browser/webLookup.ts lookUp over a scripted launcher, capabilities/actionTruth.ts withActionTruth over a stub inner responder,
// telemetry/replayCalendar.ts with senses/calendar.ts and errands/errand.ts findTrip. Made-up sentences, titles and events; fixed
// `now` dates wherever a date is read; no network, no model, no clock of today in any assertion. $0.
// Proves: A0 the three live values, the trial applies to neither brain, the pills per seat, each pill's settings per seat, the row's
// marks ("As she is" on the private cloud is deep-first with the short list; "On-device decision first" is onDeviceFirst with no
// deepFirst), a pill not offered is "As she is", replayCalls from the settings, the run holds the older arrangement and clears it,
// asIsRunBefore takes the newest finished on-device-first run and skips a deep-first one, allowanceLine's words. A1 a look-up that
// read no page asks the seat once more with the query and "could not be read", the reply is the seat's answer (never LocAI's own
// failure line), her words come first, an answered look-up asks nothing more, and webLookup's answerUnread returns only the lead.
// A2 a keep's claim stands with no "Correction" when the record shows the keep kept (streamed or not), waits until the reply
// resolves, and says the old correction when no keep is on the record or another action is also unsettled. A3 while a replay runs
// a calendar read and a trip read answer from the made-up calendar and never call the native calendar, Mail, the Shelf or files; a
// judged replay's export holds no title of a stubbed real calendar; after the replay the native read is back.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, LIVE_DEEP_TOOL_LIST, deepTrialApplies, setDeepTrial, setArrangementForRun, turnArrangement, deepToolsOn, deepToolList } from '../../src/utils/tai/router/intents';
import { REPLAY_ARRANGEMENTS, REPLAY_TURNS, replayArrangementsFor, offeredArrangement, runSettings, replayCalls, replayRow, replayRunLine, runConversationReplay, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { asIsRunBefore, allowanceLine, allowanceOf, judgeReplay, replayCsv, REPLAY_SUITE, type ReplayRecord, type ReplayTurn } from '../../scripts/probe/probes/replay-lib.mjs';
import { runDeepTool, unreadLine, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { lookUp } from '../../src/utils/tai/browser/webLookup';
import { forgetWebDocsForTests, setWebEmbedderForTests } from '../../src/utils/tai/browser/webLookup';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { withActionTruth, NOTHING_DONE } from '../../src/utils/tai/capabilities/actionTruth';
import { setActionState, actionStatesFor, actionSentence, resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { UNCONFIRMED_WORDS } from '../../scripts/tai-native/turn-done.mjs';
import { replayStarted, replayEnded, replayRunning } from '../../src/utils/tai/telemetry/replayGate';
import { replayCalendarEvents, replayCalendarNow, REPLAY_CALENDAR } from '../../src/utils/tai/telemetry/replayCalendar';
import { upcomingEvents } from '../../src/utils/tai/senses/calendar';
import { findTrip, eventDays, type ApprovedSources } from '../../src/utils/tai/errands/errand';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const PCC = { brain: 'pcc' as const }, PAID = { brain: 'paid' as const };
const clean = () => { setArrangementForRun(null); setDeepTrial(false); resetPaidChoiceForTests(); };
setWebEmbedderForTests(null);

/* ═══ A0 ═══ */
proves({ ...C, id: 'v6888.s3.a0.the_private_cloud_is_live_on_deep_brain_first_with_tools_and_the_short_list_and_the_paid_model_is_unchanged', sourceRef: 'router/intents.ts LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT, LIVE_DEEP_TOOL_LIST' }, () => {
  clean();
  assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true });
  assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first' });
  assert.deepEqual(LIVE_DEEP_TOOL_LIST, { pcc: 'short', paid: 'full' });
  assert.ok(Object.isFrozen(LIVE_DEEP_TOOLS) && Object.isFrozen(LIVE_TURN_ARRANGEMENT) && Object.isFrozen(LIVE_DEEP_TOOL_LIST), 'frozen: changed in the code, by a measured run');
  // a turn with nothing held reads them
  assert.equal(turnArrangement('pcc'), 'deep-first'); assert.equal(deepToolsOn('pcc'), true); assert.equal(deepToolList('pcc'), 'short');
  assert.equal(turnArrangement('paid'), 'deep-first'); assert.equal(deepToolsOn('paid'), true); assert.equal(deepToolList('paid'), 'full');
});

proves({ ...C, id: 'v6888.s3.a0.the_trial_applies_to_neither_brain_even_with_it_on_and_changes_no_value', sourceRef: 'router/intents.ts deepTrialApplies, turnArrangement, deepToolsOn' }, () => {
  clean();
  try {
    assert.equal(deepTrialApplies('pcc'), false); assert.equal(deepTrialApplies('paid'), false); assert.equal(deepTrialApplies(), false, 'off');
    setDeepTrial(true);
    assert.equal(deepTrialApplies('pcc'), false, 'the private cloud is live on deep brain first: nothing is left to try'); assert.equal(deepTrialApplies('paid'), false); assert.equal(deepTrialApplies(), false, 'on, the seat in use');
    for (const b of ['pcc', 'paid'] as const) { assert.equal(turnArrangement(b), LIVE_TURN_ARRANGEMENT[b]); assert.equal(deepToolsOn(b), LIVE_DEEP_TOOLS[b]); assert.equal(deepToolList(b), LIVE_DEEP_TOOL_LIST[b]); }
  } finally { clean(); }
});

proves({ ...C, id: 'v6888.s3.a0.the_pills_per_seat_the_older_arrangement_is_offered_to_the_private_cloud_only', sourceRef: 'telemetry/replay.ts REPLAY_ARRANGEMENTS, replayArrangementsFor, offeredArrangement' }, () => {
  assert.deepEqual(REPLAY_ARRANGEMENTS.map(x => [x.id, x.label, x.only]), [['as-is', 'As she is', undefined], ['deep-first', 'Deep brain first, with tools', undefined], ['on-device-first', 'On-device decision first', 'pcc']]);
  assert.deepEqual(replayArrangementsFor(PCC).map(x => x.label), ['As she is', 'Deep brain first, with tools', 'On-device decision first']);
  assert.deepEqual(replayArrangementsFor(PAID).map(x => x.label), ['As she is', 'Deep brain first, with tools']);
  assert.ok(!REPLAY_ARRANGEMENTS.some(x => (x.id as string) === 'deep-first-short' || x.label === 'Deep brain first, short list'), 'the short-list pill is gone: "As she is" is that run now');
  for (const a of ['as-is', 'deep-first', 'on-device-first'] as const) assert.equal(offeredArrangement(a, PCC), a, `${a} on the private cloud`);
  assert.equal(offeredArrangement('on-device-first', PAID), 'as-is', 'not offered to a paid model: "As she is"');
  for (const a of ['as-is', 'deep-first'] as const) assert.equal(offeredArrangement(a, PAID), a);
  assert.equal(offeredArrangement('deep-first-short' as never, PCC), 'as-is', 'a pill that is not offered at all falls back to "As she is"');
});

proves({ ...C, id: 'v6888.s3.a0.each_pill_holds_its_settings_per_seat_and_replayCalls_reads_them', sourceRef: 'telemetry/replay.ts runSettings, replayCalls' }, () => {
  // "As she is" holds the seat's live settings
  assert.deepEqual(runSettings('as-is', 'pcc'), { arrangement: 'deep-first', deepTools: true, toolList: 'short' });
  assert.deepEqual(runSettings('as-is', 'paid'), { arrangement: 'deep-first', deepTools: true, toolList: 'full' });
  // "Deep brain first, with tools" is the full list for both
  for (const b of ['pcc', 'paid'] as const) assert.deepEqual(runSettings('deep-first', b), { arrangement: 'deep-first', deepTools: true, toolList: 'full' });
  // "On-device decision first": the older split, no tools, the seat's live list
  assert.deepEqual(runSettings('on-device-first', 'pcc'), { arrangement: 'split', deepTools: false, toolList: 'short' });
  assert.deepEqual(runSettings('on-device-first', 'paid'), { arrangement: 'split', deepTools: false, toolList: 'full' });
  // the calls follow the arrangement the run will truly hold: deep brain first asks every sentence, the split about 85 of 100
  const split = Math.round(REPLAY_TURNS.length * 0.85);
  const seatOf = (brain: 'pcc' | 'paid') => ({ brain });
  for (const a of ['as-is', 'deep-first'] as const) for (const b of ['pcc', 'paid'] as const) assert.equal(replayCalls(a, seatOf(b)), REPLAY_TURNS.length, `${a} on ${b}: every sentence`);
  assert.equal(replayCalls('on-device-first', seatOf('pcc')), split); assert.ok(split < REPLAY_TURNS.length && split > 0);
  assert.equal(replayCalls('on-device-first', seatOf('paid')), REPLAY_TURNS.length, 'not offered to a paid model: it runs "As she is", every sentence');
});

proves({ ...C, id: 'v6888.s3.a0.the_row_marks_what_the_run_held_as_she_is_on_the_private_cloud_is_deep_first_with_the_short_list', sourceRef: 'telemetry/replay.ts replayRow' }, () => {
  clean();
  try {
    const p = { state: 'finished' as const, done: 3, total: 3 };
    const base = { startedAt: 1, endedAt: 2, done: 3, total: 3 };
    // the private cloud in the seat
    assert.deepEqual(replayRow(1, p, 2, 'as-is').metrics, { ...base, deepFirst: 1, shortList: 1 }, '"As she is": deep brain first, the short list');
    assert.deepEqual(replayRow(1, p, 2, 'deep-first').metrics, { ...base, deepFirst: 1 }, 'the full list: no shortList');
    const od = replayRow(1, p, 2, 'on-device-first').metrics as Record<string, number>;
    assert.deepEqual(od, { ...base, onDeviceFirst: 1 }, 'the older arrangement: onDeviceFirst, and no deepFirst, so it reads as the reference run'); assert.equal('deepFirst' in od, false);
    assert.deepEqual(replayRow(1, p, null).metrics, { startedAt: 1, done: 3, total: 3 }, 'no arrangement named, no mark');
    // a paid model in the seat: its own settings, and the seat's mark
    setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
    assert.deepEqual(replayRow(1, p, 2, 'as-is').metrics, { ...base, deepFirst: 1, paidSeat: 1 }, 'the paid model: deep brain first on the full list');
    assert.deepEqual(replayRow(1, p, 2, 'deep-first').metrics, { ...base, deepFirst: 1, paidSeat: 1 });
  } finally { clean(); }
});

proves({ ...C, id: 'v6888.s3.a0.the_run_line_reads_the_arrangement_and_its_calls', sourceRef: 'telemetry/replay.ts replayRunLine' }, () => {
  const seat = { brain: 'pcc' as const, name: "Apple's private cloud", model: null, usdEach: null };
  assert.equal(replayRunLine('as-is', seat), `This run: Apple's private cloud · As she is · about ${REPLAY_TURNS.length} private-cloud calls`);
  assert.equal(replayRunLine('on-device-first', seat), `This run: Apple's private cloud · On-device decision first · about ${Math.round(REPLAY_TURNS.length * 0.85)} private-cloud calls`);
  assert.equal(replayRunLine('deep-first', seat), `This run: Apple's private cloud · Deep brain first, with tools · about ${REPLAY_TURNS.length} private-cloud calls`);
});

/* ── a run, with stub deps ── */
const SINCE = 1_000_000, script = REPLAY_TURNS as unknown as readonly ReplayTurn[];
const record = (t: ReplayTurn, at: number, route: Record<string, unknown>, answeredBy?: string): ReplayRecord => ({ at, text: { prompt: t.text, response: 'Sure thing.' }, route, stages: { firstAudioOut: 1 }, ...(answeredBy ? { answeredBy } : {}) } as unknown as ReplayRecord);
const newRun = (): ReplayRecord[] => script.map((t, i) => record(t, SINCE + i, { deepBrain: 'pcc' }));
const refRun = (R0: number): ReplayRecord[] => script.map((t, i) => (i < 3 ? record(t, R0 + i, { answeredBy: 'apple' }, 'apple') : record(t, R0 + i, { deepBrain: 'pcc' })));
const finishedRow = (startedAt: number, arrangement: 'as-is' | 'deep-first' | 'on-device-first') => replayRow(startedAt, { state: 'finished', done: 30, total: 30 }, startedAt + 50_000, arrangement);
function deps(over: Partial<ReplayDeps> & { seen?: Array<[string, boolean, string | undefined]> } = {}): ReplayDeps {
  const { seen, ...rest } = over;
  return { now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), runs: async () => ({ runs: [] }), closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
    run: (async () => { seen?.push([turnArrangement('pcc'), deepToolsOn('pcc'), deepToolList('pcc')]); return { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) as never, ...rest };
}
await provesAsync({ ...C, id: 'v6888.s3.a0.a_run_holds_its_pills_settings_while_it_runs_and_the_live_values_are_back_after', sourceRef: 'telemetry/replay.ts runConversationReplay (runSettings), router/intents.ts setArrangementForRun' }, async () => {
  clean();
  try {
    const rows: Array<Record<string, any>> = [];
    for (const [arrangement, want] of [['as-is', ['deep-first', true, 'short']], ['deep-first', ['deep-first', true, 'full']], ['on-device-first', ['split', false, 'short']]] as const) {
      const seen: Array<[string, boolean, string | undefined]> = [];
      const res = await runConversationReplay({ arrangement, deps: deps({ seen, putRow: async (r) => { rows.push(r); } }) });
      assert.deepEqual(seen, [want], `${arrangement}: what the run saw`);
      assert.deepEqual([turnArrangement('pcc'), deepToolsOn('pcc'), deepToolList('pcc')], ['deep-first', true, 'short'], `${arrangement}: the live values are back`);
      assert.match(res.runLine, arrangement === 'as-is' ? /As she is/ : arrangement === 'deep-first' ? /Deep brain first, with tools/ : /On-device decision first/);
    }
    assert.equal(rows.filter(r => r.metrics.onDeviceFirst).length > 0, true, 'the on-device-first run left its mark');
    // a run that throws leaves the live values too
    await assert.rejects(runConversationReplay({ arrangement: 'on-device-first', deps: deps({ run: (async () => { throw new Error('the run failed'); }) as never }) }), /the run failed/);
    assert.deepEqual([turnArrangement('pcc'), deepToolsOn('pcc')], ['deep-first', true]);
    // with a paid model in the seat a pill it is not offered runs "As she is"
    setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
    const seen: Array<[string, boolean, string | undefined]> = [];
    const paid = await runConversationReplay({ arrangement: 'on-device-first', deps: deps({ seen }) });
    assert.deepEqual(seen, [['deep-first', true, 'full']], 'the paid model\'s own live settings'); assert.match(paid.runLine, /As she is/); assert.equal(paid.runSeat.brain, 'paid');
  } finally { clean(); }
});

proves({ ...C, id: 'v6888.s3.a0.asIsRunBefore_takes_the_newest_finished_on_device_first_run_and_skips_a_deep_first_one', sourceRef: 'replay-lib.mjs asIsRunBefore' }, () => {
  const T = 5_000_000;
  const rows = [finishedRow(T - 300, 'on-device-first'), finishedRow(T - 200, 'on-device-first'), finishedRow(T - 100, 'as-is'), finishedRow(T - 90, 'deep-first'), finishedRow(T + 50, 'on-device-first')];
  assert.deepEqual(asIsRunBefore(rows.map(r => ({ ...r, state: 'finished' })), T), { startedAt: T - 200, endedAt: T - 200 + 50_000 }, 'the newest on-device-first run before T: "As she is" (deep-first) is not a reference now, nor a later run');
  assert.equal(asIsRunBefore([finishedRow(T - 100, 'as-is'), finishedRow(T - 90, 'deep-first')], T), null, 'only deep-first runs: nothing to compare with');
  assert.deepEqual(asIsRunBefore([{ ...finishedRow(T - 50, 'on-device-first'), state: 'stopped' }, finishedRow(T - 60, 'on-device-first')], T), { startedAt: T - 60, endedAt: T - 60 + 50_000 }, 'an unfinished one is skipped');
  assert.equal(asIsRunBefore([], T), null);
  assert.equal(finishedRow(1, 'on-device-first').suiteId, REPLAY_SUITE);
});

proves({ ...C, id: 'v6888.s3.a0.allowanceLine_says_the_on_device_first_run_in_both_forms', sourceRef: 'replay-lib.mjs allowanceOf, allowanceLine' }, () => {
  const R0 = 100_000;
  const alone = allowanceLine(allowanceOf(newRun(), script, SINCE, { records: refRun(R0), since: R0 }));
  assert.equal(alone, `This run made ${script.length} private-cloud calls. 3 of them were on 3 sentences Apple on this Mac answered alone, with no call, in your last run with the on-device decision first.`);
  assert.doesNotMatch(alone, /As she is/);
  assert.equal(allowanceLine({ calls: 1, appleAloneCalls: 1, appleAloneSentences: 1, refStartedAt: R0 }), 'This run made 1 private-cloud call. 1 of them was on 1 sentence Apple on this Mac answered alone, with no call, in your last run with the on-device decision first.');
  assert.equal(allowanceLine(allowanceOf(newRun(), script, SINCE)), `This run made ${script.length} private-cloud calls. No finished run on the private cloud with the on-device decision first is in LocAI's records to compare with.`);
});

await provesAsync({ ...C, id: 'v6888.s3.a0.a_run_compares_with_the_last_on_device_first_run_and_not_with_a_deep_first_one', sourceRef: 'telemetry/replay.ts runConversationReplay (allowance), replay-lib.mjs asIsRunBefore' }, async () => {
  clean();
  try {
    const R0 = 100_000, turns = async () => ({ turns: [...refRun(R0), ...newRun()] });
    const res = await runConversationReplay({ arrangement: 'as-is', deps: deps({ turns, runs: async () => ({ runs: [finishedRow(R0, 'on-device-first'), finishedRow(SINCE - 10, 'as-is')] }) }) });
    assert.deepEqual(res.allowance, { calls: script.length, appleAloneCalls: 3, appleAloneSentences: 3, refStartedAt: R0 }, 'the reference is the on-device-first run, not the newer deep-first one');
    const none = await runConversationReplay({ arrangement: 'as-is', deps: deps({ turns, runs: async () => ({ runs: [finishedRow(SINCE - 10, 'as-is')] }) }) });
    assert.equal(none.allowance!.appleAloneCalls, null, 'only a deep-first run before it: nothing to compare with');
  } finally { clean(); }
});

/* ═══ A1 ═══ */
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}`, name, arguments: JSON.stringify(args) });
const SEAT_ANSWER = 'Those pages did not open, so from what I know: made-up plums ripen in late summer.';
const FAILURE_LINES = ['I couldn’t get search results just now, so I won’t guess.', 'I found results but none of the pages would load, so I won’t guess.'];
function lookRig(look: { answered: boolean; text: string; outcome: string }) {
  const seatCtx: TaiResponderContext[] = [], said: string[] = [], opts: unknown[] = [], routes: Array<Record<string, any>> = [];
  const seat = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { seatCtx.push(c); return SEAT_ANSWER; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: (r: Record<string, any>) => routes.push(r), onText: (t: string) => said.push(t) } as unknown as TaiResponderContext;
  const deps: DeepToolDeps = { lookUp: (async (_s: unknown, _t: string, _q: string, _c: unknown, o: unknown) => { opts.push(o); return look; }) as never };
  return { seatCtx, said, opts, routes, run: (words = '', query = 'made up plums ripening season') => runDeepTool({ text: 'When do the made-up plums ripen?', words, calls: [call('look_up', { query })], context, seat, deps }) };
}
await provesAsync({ ...C, id: 'v6888.s3.a1.a_look_up_that_read_no_page_asks_the_seat_once_more_and_the_reply_is_its_answer', sourceRef: 'turn/deepTools.ts runDeepTool look_up (nothing-found, unreadLine)' }, async () => {
  // the look-up gives back only the lead (empty here, as webLookup's answerUnread does): the reply IS the seat's answer
  const r = lookRig({ answered: false, text: '', outcome: 'nothing-found' });
  const out = await r.run();
  assert.deepEqual(r.opts, [{ answerUnread: true }], 'the look-up is asked to leave the answer to the seat');
  assert.equal(out, SEAT_ANSWER); assert.equal(r.seatCtx.length, 1, 'the seat is asked once more');
  assert.match(r.seatCtx[0]!.unread ?? '', /made up plums ripening season/, 'with the query'); assert.match(r.seatCtx[0]!.unread ?? '', /could not be read/); assert.equal(r.seatCtx[0]!.unread, unreadLine('made up plums ripening season'));
  assert.equal(r.seatCtx[0]!.turnTools, undefined, 'without tools: she answers, she does not search again');
  for (const line of FAILURE_LINES) { assert.ok(!out.includes(line), 'LocAI\'s own failure line is not the reply'); assert.ok(!r.said.includes(line), 'nor said'); }
  assert.deepEqual(r.said, [], 'the stub seat says its words itself; runDeepTool says nothing of LocAI\'s');
  const rec = r.routes.find(x => x.deepTool?.outcome)?.deepTool; assert.deepEqual([rec.called, rec.ran, rec.outcome], [['look_up'], 'look_up', 'nothing-found'], 'the record keeps what was called and the outcome');
});

await provesAsync({ ...C, id: 'v6888.s3.a1.words_beside_the_call_come_first_and_the_lead_she_already_said_stays_ahead_of_the_answer', sourceRef: 'turn/deepTools.ts runDeepTool look_up (said)' }, async () => {
  const r = lookRig({ answered: false, text: '', outcome: 'nothing-found' });
  assert.equal(await r.run('Let me check.'), `Let me check. ${SEAT_ANSWER}`, 'her words first, then the seat\'s answer');
  const lead = lookRig({ answered: false, text: 'Checking the plum season. ', outcome: 'nothing-found' });
  assert.equal(await lead.run(), `Checking the plum season. ${SEAT_ANSWER}`, 'the lead she already said stays first');
  assert.equal(lead.seatCtx.length, 1);
  const both = lookRig({ answered: false, text: 'Checking the plum season. ', outcome: 'nothing-found' });
  assert.equal(await both.run('Let me check.'), `Let me check. Checking the plum season. ${SEAT_ANSWER}`, 'her words, then the lead, then the answer');
});

await provesAsync({ ...C, id: 'v6888.s3.a1.an_answered_look_up_asks_the_seat_nothing_more_and_a_stopped_or_off_one_is_not_asked_about', sourceRef: 'turn/deepTools.ts runDeepTool look_up' }, async () => {
  const ok = lookRig({ answered: true, text: 'From the pages: late summer.', outcome: 'answered' });
  assert.equal(await ok.run(), 'From the pages: late summer.'); assert.equal(ok.seatCtx.length, 0, 'the seat is not asked again');
  for (const outcome of ['off', 'stopped', 'refused']) {
    const r = lookRig({ answered: true, text: `LocAI says ${outcome}.`, outcome });
    assert.equal(await r.run(), `LocAI says ${outcome}.`); assert.equal(r.seatCtx.length, 0, `${outcome}: LocAI's own line stands, the seat is not asked`);
  }
});

proves({ ...C, id: 'v6888.s3.a1.qwenTurnNote_carries_the_unread_line_and_leaves_the_searched_line_out', sourceRef: 'qwenResponder.ts qwenTurnNote (unread)' }, () => {
  const line = unreadLine('made up plums ripening season');
  const note = qwenTurnNote({ now: 'Now.', unread: line, searched: 'A search found nothing.' });
  assert.ok(note.includes(line)); assert.ok(note.includes('A search found nothing.'), 'the note itself still carries a searched line it is given (the responder skips it when unread is set)');
  assert.ok(!qwenTurnNote({ now: 'Now.' }).includes('could not be read'), 'no unread, no line');
});

/** A scripted launcher for the web look-up: the search finds nothing, or finds pages none of which load. */
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });
function webWorld(kind: 'no-results' | 'no-pages') {
  const seen = { search: 0, fetch: 0 };
  const fetcher = (async (input: RequestInfo | URL) => {
    const path = String(input);
    if (path.endsWith('/tai/native/consent')) return json({ capabilities: [{ id: 'browser-read', armed: true }], log: [] });
    if (path.endsWith('/web/search')) { seen.search++; return json({ ok: true, engine: 'fixture', query: 'q', results: kind === 'no-results' ? [] : [{ title: 'A made-up page', url: 'https://example.org/a', snippet: 's' }], attempts: [], ms: 1 }); }
    if (path.endsWith('/web/fetch')) { seen.fetch++; return json({ docs: [], ms: 1 }); }
    return json({}, 404);
  }) as typeof fetch;
  return { seen, fetcher };
}
await provesAsync({ ...C, id: 'v6888.s3.a1.webLookup_answerUnread_returns_only_the_lead_where_it_would_have_returned_its_own_line', sourceRef: 'browser/webLookup.ts lookUp, lookUpTask (answerUnread)' }, async () => {
  for (const kind of ['no-results', 'no-pages'] as const) {
    const w = webWorld(kind);
    forgetWebDocsForTests(); setNativeTransportForTests(w.fetcher);
    const realFetch = globalThis.fetch; globalThis.fetch = w.fetcher;
    try {
      const responder = { source: 'qwen-local', label: 'q', respond: async () => { throw new Error('no page was read: the responder must not be asked'); } } as unknown as TaiResponder;
      const ctx = () => ({ turnIndex: 1, sessionId: 'a1', currentTurnId: `t-${kind}`, onText: () => {}, onRoute: () => {} }) as unknown as TaiResponderContext;
      const plain = await lookUp(responder, 'When do the made-up plums ripen?', 'made up plums ripen', ctx());
      assert.equal(plain.outcome, 'nothing-found'); assert.ok(FAILURE_LINES.includes(plain.text), `without the option LocAI's own line is the text (${kind}): ${plain.text}`);
      const unread = await lookUp(responder, 'When do the made-up plums ripen?', 'made up plums ripen', ctx(), { answerUnread: true });
      assert.equal(unread.outcome, 'nothing-found', 'the outcome is still said'); assert.equal(unread.answered, false); assert.equal(unread.text, '', 'no lead was said on this turn, so there is no text: LocAI\'s line is not said');
      assert.equal(w.seen.search, 2); assert.equal(w.seen.fetch, kind === 'no-pages' ? 2 : 0);
    } finally { setNativeTransportForTests(null); globalThis.fetch = realFetch; }
  }
});

/* ═══ A2 ═══ */
const CLAIM = "Got it. I've saved that.";
type Patch = Record<string, unknown>;
const inner = (pieces: string[], routes: Patch[], stream: boolean, marks: { resolved: number }): TaiResponder => ({
  source: 'qwen-local', label: 'stub', streaming: true, model: { requested: 's', resolved: 's' }, prepare: async () => {},
  respond: async (_t: string, c: TaiResponderContext) => {
    if (stream && c.onText) for (const p of pieces) c.onText(p);
    await new Promise(r => setTimeout(r, 1));
    for (const r of routes) c.onRoute?.(r as never);
    marks.resolved = 1;
    return pieces.join('');
  } }) as unknown as TaiResponder;
let n = 0;
async function guarded(routes: Patch[], o: { stream?: boolean; turnId?: string; actions?: Array<{ capabilityId: string; title: string; state: 'unknown' | 'verified' | 'refused' | 'failed'; detail?: string }>; pieces?: string[] } = {}) {
  const turnId = o.turnId ?? `a2-turn-${++n}`;
  for (const a of o.actions ?? [{ capabilityId: 'memory.remember', title: 'Remember something', state: 'unknown', detail: 'not checked automatically' }]) setActionState({ turnId, ...a } as never);
  const shown: string[] = [], marks = { resolved: 0 }, before: string[] = [], out: Patch[] = [];
  const text = await withActionTruth(inner(o.pieces ?? [CLAIM], routes, o.stream ?? true, marks)).respond('Remember that Oswin is my made-up brother.', { turnIndex: 1, sessionId: 's', currentTurnId: turnId,
    onText: (t: string) => { shown.push(t); if (!marks.resolved) before.push(t); }, onRoute: (x: never) => out.push(x) } as unknown as TaiResponderContext);
  return { text, shown: shown.join(''), shownBeforeResolve: before.join(''), routes: out, turnId };
}
const CORRECTION = `Correction: Remember something: ${UNCONFIRMED_WORDS} (not checked automatically).`;
await provesAsync({ ...C, id: 'v6888.s3.a2.a_keep_that_was_kept_leaves_her_claim_standing_with_no_correction', sourceRef: 'capabilities/actionTruth.ts withActionTruth (RESULT_ON_RECORD, doneOnRoute)' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  assert.equal(UNCONFIRMED_WORDS, 'it ran, but LocAI hasn’t confirmed the result', 'the words the replay\'s judge reads');
  setActionState({ turnId: 'a2-words', capabilityId: 'memory.remember', title: 'Remember something', state: 'unknown', detail: 'not checked automatically' });
  assert.equal(actionSentence(actionStatesFor('a2-words')[0]!), `Remember something: ${UNCONFIRMED_WORDS} (not checked automatically).`, 'the guard\'s sentence is built from the same words'); resetActionStatesForTests();
  for (const stream of [true, false]) {
    const r = await guarded([{ kept: { outcome: 'kept', memoryId: 'm1' } }], { stream });
    assert.equal(r.text, CLAIM, `her sentence stands (streaming=${stream})`); assert.ok(!r.text.includes('Correction'), 'no "Correction"'); assert.ok(!r.text.includes('hasn’t confirmed'));
    assert.ok(!r.routes.some(x => /Action claim replaced/.test(String((x as { reason?: string }).reason ?? ''))), 'no replacement note'); assert.ok(r.routes.some(x => (x as Patch).kept), 'the inner route patch is still passed up');
    if (stream) assert.equal(r.shown, CLAIM);
  }
  for (const outcome of ['corrected', 'already']) assert.equal((await guarded([{ kept: { outcome } }])).text, CLAIM, `${outcome} counts as kept`);
  // the state the dispatcher holds for the keep is any unsettled one the learner can leave
  for (const state of ['authorized', 'executing', 'verified'] as const) assert.equal((await guarded([{ kept: { outcome: 'kept' } }], { actions: [{ capabilityId: 'memory.remember', title: 'Remember something', state: state as never }] })).text, CLAIM, state);
});

await provesAsync({ ...C, id: 'v6888.s3.a2.until_the_reply_resolves_the_claim_waits_and_the_text_after_it_follows_in_order', sourceRef: 'capabilities/actionTruth.ts withActionTruth (held)' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  const pieces = ['Sure. ', "I've saved that ", 'for you. ', 'Anything else? ', 'Just say.'];
  const kept = await guarded([{ kept: { outcome: 'kept' } }], { pieces });
  assert.equal(kept.text, "Sure. I've saved that for you. Anything else? Just say."); assert.equal(kept.shown, kept.text, 'shown in order, as one text'); assert.equal(kept.shownBeforeResolve, 'Sure. ', 'only what came before the claim was said while the reply ran');
  const none = await guarded([], { pieces });
  assert.equal(none.text, `Sure. ${CORRECTION} Anything else? Just say.`, 'with no keep: the old correction in the claim\'s place, the rest after it'); assert.equal(none.shownBeforeResolve, 'Sure. ');
});

await provesAsync({ ...C, id: 'v6888.s3.a2.with_no_keep_on_the_record_the_old_correction_is_said_and_another_unsettled_action_still_corrects', sourceRef: 'capabilities/actionTruth.ts withActionTruth; capabilities/actionState.ts actionSentence' }, async () => {
  resetDispatcherForTests(); resetActionStatesForTests();
  for (const stream of [true, false]) {
    const r = await guarded([], { stream });
    // streamed, the sentence before the claim ("Got it.") was already said; unstreamed, the reply is one claim and is replaced whole
    assert.equal(r.text.trim(), stream ? `Got it. ${CORRECTION}` : CORRECTION, `streaming=${stream}: the correction, with its "it ran, but LocAI hasn’t confirmed the result"`); assert.ok(!r.text.includes("I've saved that"));
    assert.equal(CORRECTION, `Correction: ${actionSentence(actionStatesFor(r.turnId)[0]!)}`, 'it is the dispatcher\'s own sentence');
  }
  for (const route of [{ kept: { outcome: 'not-kept', refused: 'asked-before' } }, { deepTool: { called: ['remember'], ran: 'remember', outcome: 'done' } }, { macCommand: { outcome: 'done' } }]) {
    const r = await guarded([route]); assert.equal(r.text.trim(), `Got it. ${CORRECTION}`, `${JSON.stringify(route)}: not a keep that was kept`);
  }
  // a keep AND another action that is still unsettled: the record cannot speak for the other one
  const mixed = await guarded([{ kept: { outcome: 'kept' } }], { actions: [{ capabilityId: 'memory.remember', title: 'Remember something', state: 'unknown', detail: 'not checked automatically' }, { capabilityId: 'calendar.create', title: 'Test event', state: 'unknown', detail: 'not checked automatically' }] });
  assert.ok(mixed.text.includes('Correction: Remember something'), mixed.text); assert.ok(mixed.text.includes('Test event'));
  // an action that failed or was refused is still corrected, whatever the record says
  for (const state of ['failed', 'refused'] as const) {
    const r = await guarded([{ kept: { outcome: 'kept' } }], { actions: [{ capabilityId: 'memory.remember', title: 'Remember something', state, detail: 'made-up reason' }] });
    assert.ok(r.text.includes('Correction: Remember something') && !r.text.includes("I've saved that"), `${state}: ${r.text}`);
  }
  resetActionStatesForTests();
});

/* ═══ A3 ═══ */
/** A launcher that would return a real-looking calendar, counting every native call. */
function nativeCalendar() {
  const calls: string[] = [];
  const ev = { title: 'PRIVATE dentist', start: new Date(Date.now() + 86_400_000).toISOString(), end: new Date(Date.now() + 2 * 86_400_000).toISOString(), allDay: false, calendar: 'Home', location: 'Chicago Dental', eventId: 'real-1' };
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    calls.push(`${body.module}.${body.op}`);
    return new Response(`${JSON.stringify({ t: 'result', result: { events: [ev] }, receipt: { ms: 1 } })}\n`, { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { calls, fetcher };
}
proves({ ...C, id: 'v6888.s3.a3.the_made_up_calendar_is_a_trip_next_week_and_an_empty_today_counted_from_the_day_the_replay_runs', sourceRef: 'telemetry/replayCalendar.ts replayCalendarEvents; scripts/probe/replay-script.json calendar' }, () => {
  const now = new Date(2026, 11, 6, 12);   // fixed: local noon, Sunday 2026-12-06
  const day = (d: number) => new Date(2026, 11, d);
  assert.deepEqual(replayCalendarEvents(day(6), day(7), now), [], 'today is empty');
  assert.deepEqual(replayCalendarEvents(day(6), day(13), now), [], 'and so is the week up to the day before the trip');
  const trip = replayCalendarEvents(day(12), day(14), now);
  assert.equal(trip.length, 1); assert.deepEqual([trip[0]!.title, trip[0]!.location, trip[0]!.allDay, trip[0]!.calendar], ['Chicago trip', 'Chicago, IL', true, REPLAY_CALENDAR]);
  assert.deepEqual(eventDays(trip[0]!), { leaves: '2026-12-13', returns: '2026-12-16' }, 'next week: 7 days from the day, 4 days, an all-day end that is exclusive');
  assert.equal(replayCalendarEvents(day(16), day(17), now).length, 1, 'its last day'); assert.deepEqual(replayCalendarEvents(day(17), day(20), now), [], 'the day after it ends');
  assert.deepEqual(replayCalendarEvents(day(6), day(30), now).map(e => e.eventId), ['replay-1'], 'one made-up event, a stable id');
  // the same on another day: it moves with the day the replay runs, so it is always next week
  const later = new Date(2027, 0, 20, 8);
  assert.equal(replayCalendarEvents(new Date(2027, 0, 27), new Date(2027, 0, 28), later).length, 1);
});

await provesAsync({ ...C, id: 'v6888.s3.a3.while_a_replay_runs_upcomingEvents_answers_from_the_made_up_calendar_and_the_native_read_is_never_called', sourceRef: 'senses/calendar.ts upcomingEvents, telemetry/replayCalendar.ts, telemetry/replayGate.ts' }, async () => {
  const native = nativeCalendar();
  setNativeTransportForTests(native.fetcher);
  try {
    assert.equal(replayRunning(), false); assert.equal(replayCalendarNow(), false);
    const before = await upcomingEvents({ days: 14 });
    assert.deepEqual(native.calls, ['calendar.upcoming'], 'outside a replay it reads the native calendar as before'); assert.deepEqual(before.events.map(e => e.title), ['PRIVATE dentist']);
    native.calls.length = 0;
    replayStarted();
    try {
      assert.equal(replayCalendarNow(), true);
      const day = new Date(); day.setHours(0, 0, 0, 0);
      const next = new Date(day), end = new Date(day); next.setDate(next.getDate() + 1); end.setDate(end.getDate() + 14);
      const week = await upcomingEvents({ start: day, end });
      assert.deepEqual(week.events.map(e => e.title), ['Chicago trip'], 'the made-up trip next week, and nothing of his'); assert.deepEqual(native.calls, [], 'the native calendar was never called');
      assert.deepEqual((await upcomingEvents({ start: day, end: next })).events, [], 'today is empty');
      assert.deepEqual((await upcomingEvents({ days: 3 })).events, [], 'the next 3 days: empty');
      assert.deepEqual((await upcomingEvents({ days: 14 })).events.map(e => e.title), ['Chicago trip']);
      assert.equal((await upcomingEvents({ days: 14, limit: 0 })).events.length, 0, 'the limit still holds');
      assert.deepEqual(native.calls, [], 'still never called');
    } finally { replayEnded(); }
    assert.equal(replayCalendarNow(), false, 'after the replay');
    const after = await upcomingEvents({ days: 14 });
    assert.deepEqual(native.calls, ['calendar.upcoming'], 'the native read is back'); assert.deepEqual(after.events.map(e => e.title), ['PRIVATE dentist']);
  } finally { setNativeTransportForTests(null); if (replayRunning()) replayEnded(); }
});

await provesAsync({ ...C, id: 'v6888.s3.a3.findTrip_in_a_replay_reads_the_made_up_calendar_only_and_never_mail_the_shelf_or_files', sourceRef: 'errands/errand.ts findTrip (sealed)' }, async () => {
  const all: ApprovedSources = { calendar: true, mail: true, spotlight: true, shelf: ['f'] };
  const called = { calendar: 0, mail: 0, shelf: 0, spotlight: 0 };
  const native = nativeCalendar();
  const deps = () => ({ now: () => new Date(2026, 11, 6, 12).getTime(), sources: async () => all,
    calendar: async () => { called.calendar++; return (await upcomingEvents({ days: 60 })).events; },
    mail: async () => { called.mail++; return [{ ref: 'a/1', account: 'a', subject: 'PRIVATE Chicago itinerary', from: 'Real Person', date: '2026-12-01T00:00:00Z', unread: false }] as never; },
    shelf: async () => { called.shelf++; return [{ id: 'n:1', rel: 'PRIVATE/chicago.md', lines: 'lines 1–2', text: 'Chicago hotel' }] as never; },
    spotlight: async () => { called.spotlight++; return [{ name: 'PRIVATE chicago.pdf', path: '/Users/x/chicago.pdf', modified: '2026-12-01T00:00:00Z' }] as never; } });
  const ctx = { turnIndex: 1, sessionId: 'a3', currentTurnId: 'a3-t', onRoute: () => {} } as unknown as TaiResponderContext;
  setNativeTransportForTests(native.fetcher);
  try {
    replayStarted();
    let out;
    try { out = await findTrip('Chicago', ctx, deps() as never); } finally { replayEnded(); }
    assert.deepEqual(called, { calendar: 1, mail: 0, shelf: 0, spotlight: 0 }, 'only the calendar read was asked; Mail, the Shelf and files were never called'); assert.deepEqual(native.calls, [], 'and the native calendar never');
    assert.deepEqual(out.evidence.map(e => [e.source, e.title]), [['calendar', 'Chicago trip']], 'the trip is found from the made-up calendar, with nothing of his in it');
    assert.ok(out.leaves && out.returns && out.leaves.from === 'calendar'); assert.equal(typeof out.leaves!.day, 'string');
    for (const source of ['mail', 'shelf', 'spotlight']) { const t = out.tried.find(x => x.source === source)!; assert.equal(t.outcome, 'nothing', `${source}: on the record as not read`); assert.match(t.detail ?? '', /Not read during a conversation replay/); }
    assert.equal(out.tried.find(x => x.source === 'calendar')!.outcome, 'found');
    assert.ok(!JSON.stringify(out).includes('PRIVATE'), 'nothing of his is anywhere in what was found');
    // outside a replay the same deps read everything, as before
    Object.assign(called, { calendar: 0, mail: 0, shelf: 0, spotlight: 0 });
    const real = await findTrip('Chicago', ctx, deps() as never);
    assert.deepEqual(called, { calendar: 1, mail: 1, shelf: 1, spotlight: 1 }, 'with no replay: every approved source is read');
    assert.ok(JSON.stringify(real).includes('PRIVATE'));
  } finally { setNativeTransportForTests(null); if (replayRunning()) replayEnded(); }
});

await provesAsync({ ...C, id: 'v6888.s3.a3.a_judged_replays_export_holds_no_title_from_a_real_calendar', sourceRef: 'senses/calendar.ts upcomingEvents (sealed), replay-lib.mjs judgeReplay, replayCsv' }, async () => {
  const native = nativeCalendar();
  setNativeTransportForTests(native.fetcher);
  const T0 = 5_000_000, calendarCases = script.filter(t => ['j1', 'k1', 'n1'].includes(t.id));
  assert.equal(calendarCases.length, 3, 'the three cases that read the calendar');
  try {
    replayStarted();
    let events;
    try { events = (await upcomingEvents({ days: 30 })).events; } finally { replayEnded(); }
    // each case's reply says what the calendar read held (made up by this test from the read it was handed)
    const said = `You have ${events.map(e => e.title).join(' and ') || 'nothing'} coming up.`;
    const records = calendarCases.map((t, i) => ({ ...record(t, T0 + i, { senses: [{ kind: 'calendar' }] }), text: { prompt: t.text, response: said } }) as unknown as ReplayRecord);
    const judged = judgeReplay(records, script, { since: T0 });
    const csv = replayCsv(judged, records, script, { since: T0 });
    assert.ok(csv.includes('Chicago trip'), 'the made-up trip is what the export can hold');
    for (const real of ['PRIVATE', 'dentist', 'Chicago Dental', 'real-1']) assert.ok(!csv.includes(real), `the export holds no "${real}" of a real calendar`);
    assert.deepEqual(native.calls, [], 'the real calendar was never read');
  } finally { setNativeTransportForTests(null); if (replayRunning()) replayEnded(); }
});

finishEvidenceSuite('v6888-s3-gate-a');
