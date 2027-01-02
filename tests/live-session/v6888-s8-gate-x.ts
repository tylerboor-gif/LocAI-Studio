// v6.8.8.8 session 8, Gate X (X1, X2, X3, X6; X4 is the mounted test beside it): Ty's first spoken run, 12-12.
// X1 a play that cannot start is said in time (doneLine, notStarted, runMacCommands with a stub dispatch); X2 a time said as
// three or four digits before a meridiem is a clock time (calendarDraft timesOf, draftCalendarEvent, draftReminder) and an unclear
// draft says what she heard; X3 a turn the on-device read took is said as that (routeChip, readOnThisMac, transcriptLines);
// X6 the command read's yes or no is prewarmed afresh when a conversation starts (prewarmCommandRead, createHybridBrain prepare)
// and the route records whether the first question ran warm (readCommandsFirst, commandFirst.firstPrewarmed).
// Real modules; stubbed: the dispatch under runMacCommands, the Apple and deep seats, the asks. Fixed clocks, made-up names
// and sentences, never today's date. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { doneLine, notStarted, runMacCommands, resetMacCommandsForTests, type MacCommand } from '../../src/utils/tai/mac/commands';
import { draftCalendarEvent, timesOf } from '../../src/utils/tai/senses/calendarDraft';
import { draftReminder } from '../../src/utils/tai/senses/reminderCreate';
import { routeChip, readOnThisMac, transcriptLines, newTaiSession, reduceTaiSession, type TaiSessionEvent, type TaiTurnRoute } from '../../src/utils/tai/sessionProtocol';
import { createTypedRouter, prewarmCommandRead, resetCommandReadPrewarmForTests, readCommandsFirst, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { READ_KINDS, resetCommandKindsForTests, actQuestionLean, type CommandAsk, type CommandAskTools } from '../../src/utils/tai/router/commandRead';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ALONE_COMMAND_KINDS } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).
resetCommandKindsForTests(ALONE_COMMAND_KINDS);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);
const NOW = new Date(2031, 0, 6, 9, 0);   // Monday, January 6, 2031, 9:00 local (fixed)
const PLAY: MacCommand = { kind: 'play', app: 'music', what: 'Glass Lanterns', whatIs: 'album' };
const PRESS: MacCommand = { kind: 'media', app: 'music', action: 'play' };
const PAUSE: MacCommand = { kind: 'media', app: 'music', action: 'pause' };

/* ── X1: a play that cannot start ── */
proves({ ...C, id: 'v6888.s8.x1.a_timed_out_play_is_said_in_time_with_its_search_opened_and_is_not_started', sourceRef: 'mac/commands.ts doneLine, notStarted' }, () => {
  const out = { played: false, searched: true, timedOut: true };
  assert.equal(doneLine(PLAY, out), 'I couldn\'t start “Glass Lanterns” myself in time, so I opened Music\'s search for it.');
  assert.equal(notStarted(PLAY, out), true);
  assert.equal(doneLine(PLAY, { played: false, searched: true }), 'I couldn\'t start “Glass Lanterns” myself, so I opened Music\'s search for it.', 'a name not in the library: unchanged');
  assert.equal(doneLine(PRESS, { done: false, timedOut: true }), 'Music didn\'t answer in time, so it didn\'t start playing.');
  assert.equal(notStarted(PRESS, { done: false, timedOut: true }), true);
  assert.equal(doneLine(PRESS, { done: false, state: 'stopped' }), 'Music didn\'t start playing.', 'not timed out: unchanged');
  assert.equal(doneLine(PLAY, { played: true, title: 'Glass Lanterns' }), 'Playing “Glass Lanterns” in Music.');
});
await provesAsync({ ...C, id: 'v6888.s8.x1.runMacCommands_with_a_timed_out_play_is_not_done_says_the_in_time_line_and_runs_nothing_after_it', sourceRef: 'mac/commands.ts runMacCommands step (dispatch value timedOut → not-done)' }, async () => {
  for (const [cmd, value, line] of [
    [PLAY, { played: false, searched: true, timedOut: true }, 'I couldn\'t start “Glass Lanterns” myself in time, so I opened Music\'s search for it.'],
    [PRESS, { done: false, timedOut: true }, 'Music didn\'t answer in time, so it didn\'t start playing.'],
  ] as const) {
    resetMacCommandsForTests(); const seen: string[] = [], routes: Array<Record<string, any>> = [];
    const c = { currentTurnId: 'tt', sessionId: 's', signal: new AbortController().signal, onRoute: (r: Record<string, any>) => routes.push(r) } as unknown as TaiResponderContext;
    const said = await runMacCommands([cmd, PAUSE], c, 'owner-intent', { dispatch: (async (req: { id: string }) => { seen.push(req.id); return { status: 'ran', result: { value } }; }) as never, snapshot: (async () => ({ entries: [] })) as never, now: () => T0 });
    assert.equal(said, line); assert.equal(seen.length, 1, 'the pause after it was not run');
    assert.equal(routes.find(r => r.macCommand)?.macCommand.outcome, 'not-done');
    assert.equal(routes.find(r => r.macCommand)?.macCommand.steps[0].outcome, 'not-done');
  }
});

/* ── X2: a time said as four digits ── */
const clockOf = (d: Date) => [d.getHours(), d.getMinutes()];
proves({ ...C, id: 'v6888.s8.x2.three_or_four_digits_before_a_meridiem_are_a_clock_time_without_one_they_are_not', sourceRef: 'senses/calendarDraft.ts timesOf, clock' }, () => {
  assert.deepEqual((timesOf('add lunch on tuesday at 930 am') as any).start, { h: 9, m: 30 });
  assert.deepEqual((timesOf('add lunch on tuesday at 1230 p.m.') as any).start, { h: 12, m: 30 });
  assert.deepEqual((timesOf('add lunch on tuesday at 1230 pm') as any).start, { h: 12, m: 30 });
  assert.deepEqual((timesOf('add lunch on tuesday at 1230 am') as any).start, { h: 0, m: 30 });
  const range = timesOf('add lunch on tuesday from 930 to 1030 am') as any;
  assert.deepEqual([range.start, range.end], [{ h: 9, m: 30 }, { h: 10, m: 30 }]);
  assert.equal(timesOf('add lunch on tuesday at 1230'), null, 'four digits with no meridiem are not a time');
  assert.equal(timesOf('add lunch on tuesday at 930'), null, 'three digits with no meridiem are not a time');
  assert.deepEqual((timesOf('add lunch on tuesday at 3pm') as any).start, { h: 15, m: 0 }, 'one digit: as before');
  assert.deepEqual((timesOf('add lunch on tuesday at 3:15 pm') as any).start, { h: 15, m: 15 }, 'with its colon: as before');
});
proves({ ...C, id: 'v6888.s8.x2.draftCalendarEvent_reads_a_time_said_as_digits_and_leaves_a_year_alone', sourceRef: 'senses/calendarDraft.ts draftCalendarEvent' }, () => {
  const a = draftCalendarEvent('Add CTA luncheon to my calendar on Tuesday at 1230 p.m.', NOW) as any;
  assert.equal(a.kind, 'draft'); assert.deepEqual(clockOf(a.start), [12, 30]); assert.equal(a.start.getDay(), 2, 'a Tuesday'); assert.equal(a.start.getDate(), 7, 'the next one: January 7, 2031'); assert.equal(a.start.getFullYear(), 2031);
  const b = draftCalendarEvent('Add CTA luncheon to my calendar on Tuesday at 930 am', NOW) as any; assert.equal(b.kind, 'draft'); assert.deepEqual(clockOf(b.start), [9, 30]);
  const r = draftCalendarEvent('Add CTA luncheon to my calendar on Tuesday from 930 to 1030 am', NOW) as any; assert.equal(r.kind, 'draft'); assert.deepEqual(clockOf(r.start), [9, 30]); assert.deepEqual(clockOf(r.end), [10, 30]);
  const y = draftCalendarEvent('Add CTA luncheon to my calendar on January 14, 2031 at 3pm', NOW) as any; assert.equal(y.kind, 'draft'); assert.deepEqual(clockOf(y.start), [15, 0]); assert.equal(y.start.getFullYear(), 2031); assert.equal(y.start.getDate(), 14, 'the year is not a time');
});
proves({ ...C, id: 'v6888.s8.x2.an_unclear_draft_says_what_she_heard_and_gives_the_example_only_when_she_heard_nothing', sourceRef: 'senses/calendarDraft.ts draftCalendarEvent, readOf, unclearLine' }, () => {
  const a = draftCalendarEvent('Add CTA luncheon to my calendar on Tuesday at 1230', NOW) as any;
  assert.equal(a.kind, 'unclear'); assert.ok(a.missing.includes('a start time'), 'four digits and no meridiem: no start time');
  assert.match(a.sentence, /I heard/); assert.match(a.sentence, /CTA luncheon/); assert.match(a.sentence, /need a start time/); assert.ok(!/For example/.test(a.sentence), 'no example: she heard something');
  const none = draftCalendarEvent('Add it to my calendar', NOW) as any;
  assert.equal(none.kind, 'unclear'); assert.match(none.sentence, /For example/); assert.ok(!/I heard/.test(none.sentence), 'nothing read: the example');
});
proves({ ...C, id: 'v6888.s8.x2.draftReminder_reads_a_time_said_as_digits_and_its_title_does_not_keep_them', sourceRef: 'senses/reminderCreate.ts draftReminder' }, () => {
  const d = draftReminder('Remind me to call Sam tomorrow at 1230 p.m.', NOW) as any;
  assert.equal(d.kind, 'draft'); assert.deepEqual(clockOf(d.due), [12, 30]); assert.equal(d.due.getDate(), 7); assert.ok(!/1230/.test(d.title), `title is ${d.title}`); assert.match(d.title, /call Sam/i);
});

/* ── X3: who read a turn ── */
const COMMAND_READ = { answeredBy: 'none', tier: 'apple-model', routeMs: 40, macCommand: { kind: 'play', outcome: 'done', by: 'command-read' } } as unknown as TaiTurnRoute;
const DEEP_READ = { answeredBy: 'none', tier: 'rules', deepBrain: 'pcc', macCommand: { kind: 'play', outcome: 'done', by: 'deep-brain' } } as unknown as TaiTurnRoute;
proves({ ...C, id: 'v6888.s8.x3.routeChip_says_who_read_a_turn_LocAI_did_and_an_ordinary_turn_is_unchanged', sourceRef: 'sessionProtocol.ts routeChip, readOnThisMac; conversationBrains.ts whoReadLabel' }, () => {
  assert.equal(routeChip(COMMAND_READ), 'Apple on device read it; LocAI did it');
  assert.equal(routeChip(DEEP_READ), 'Private cloud read it; LocAI did it');
  assert.equal(routeChip({ answeredBy: 'qwen', tier: 'apple-model', routeMs: 40, deepBrain: 'pcc' } as unknown as TaiTurnRoute), 'Apple routed in 40 ms → Private cloud');
  assert.equal(routeChip({ answeredBy: 'qwen', tier: 'apple-model', routeMs: 40 } as unknown as TaiTurnRoute), 'Apple routed in 40 ms → the deep brain');
  assert.equal(routeChip(undefined), '');
  assert.equal(readOnThisMac(COMMAND_READ), true); assert.equal(readOnThisMac(DEEP_READ), false); assert.equal(readOnThisMac(undefined), false);
  assert.equal(readOnThisMac({ answeredBy: 'apple' } as unknown as TaiTurnRoute), false);
});
proves({ ...C, id: 'v6888.s8.x3.transcriptLines_drops_the_session_mode_name_from_a_turn_the_on_device_read_took_and_keeps_it_for_a_deep_turn', sourceRef: 'sessionProtocol.ts transcriptLines (readOnThisMac), sessionModeName' }, () => {
  let s = newTaiSession({ sessionId: 's-x3', mode: 'qwen-apple', at: 0 }); let at = 1;
  const send = (e: Record<string, unknown>) => { s = reduceTaiSession(s, { epoch: s.epoch, at: at++, ...e } as TaiSessionEvent); };
  send({ type: 'session.requested', mode: 'qwen-apple', egress: 'none' }); send({ type: 'session.connected' });
  const turn = (i: number, route: TaiTurnRoute, text: string) => {
    send({ type: 'user.final', turnId: `u${i}`, text: `Question ${i}`, source: 'apple-transcribed' });
    send({ type: 'response.started', responseId: `r${i}`, source: 'qwen-apple' }); send({ type: 'response.route', responseId: `r${i}`, route });
    send({ type: 'response.generated', responseId: `r${i}`, text, cumulative: false }); send({ type: 'response.completed', responseId: `r${i}`, audible: false });
  };
  turn(1, { answeredBy: 'qwen', tier: 'apple-model', routeMs: 40, deepBrain: 'pcc' } as unknown as TaiTurnRoute, 'A deep answer.');
  turn(2, COMMAND_READ, 'Playing it.');
  const lines = transcriptLines(s).filter(l => l.who === 'TAI');
  assert.equal(lines.length, 2); const mode = 'Apple Intelligence + private cloud';
  assert.ok(lines[0]!.note.includes(mode), `the ordinary deep turn keeps the mode name: ${lines[0]!.note}`);
  assert.ok(!lines[1]!.note.includes(mode) && !/private cloud|Qwen/i.test(lines[1]!.note), `the on-device read names no mode: ${lines[1]!.note}`);
  assert.ok(lines[1]!.note.includes('Apple on device read it; LocAI did it'), lines[1]!.note);
});

/* ── X6: the live command gate is prewarmed ── */
await provesAsync({ ...C, id: 'v6888.s8.x6.prewarmCommandRead_asks_once_and_again_only_when_fresh', sourceRef: 'router/router.ts prewarmCommandRead, resetCommandReadPrewarmForTests' }, async () => {
  resetCommandReadPrewarmForTests(); const got: string[] = [], stub = async (i: string) => { got.push(i); };
  prewarmCommandRead(stub); prewarmCommandRead(stub); await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(got, [actQuestionLean().instructions], 'twice called, asked once');
  prewarmCommandRead(stub, { fresh: true }); await new Promise(r => setTimeout(r, 5));
  assert.equal(got.length, 2, 'fresh asks again'); assert.equal(got[1], actQuestionLean().instructions);
  prewarmCommandRead(stub); await new Promise(r => setTimeout(r, 5)); assert.equal(got.length, 2, 'and a plain one after it is still once');
  resetCommandReadPrewarmForTests();
});
const readDeps = (prewarmed: boolean | undefined) => ({ commandRead: () => 'simple' as const, ask: () => (async () => ({ values: { act: true }, ms: 1, ...(prewarmed === undefined ? {} : { prewarmed }) })) as CommandAsk,
  askTools: () => (async () => ({ calls: [{ name: 'media', arguments: { app: 'music', action: 'pause' } }], ms: 1, order: 'model' as const })) as CommandAskTools, kinds: () => READ_KINDS, prewarm: () => undefined, shortcutNames: () => [] as string[], browserNames: () => ['Safari'], appFound: () => true, timersRunning: () => 1 });
// v6.9.1 s1 (rule 19): "Pause the music." alone is a reflex now (router/tier0Reflex.ts), done with no read, so the brain is given a longer sentence.
await provesAsync({ ...C, id: 'v6888.s8.x6.readCommandsFirst_returns_firstPrewarmed_and_the_route_records_it_only_when_it_is_a_boolean', sourceRef: 'router/router.ts readCommandsFirst; brains/hybridBrain.ts commandFirst record' }, async () => {
  assert.equal((await readCommandsFirst('Pause the music.', undefined, readDeps(true)))?.firstPrewarmed, true);
  assert.equal((await readCommandsFirst('Pause the music.', undefined, readDeps(false)))?.firstPrewarmed, false);
  assert.equal((await readCommandsFirst('Pause the music.', undefined, readDeps(undefined)))?.firstPrewarmed, null, 'LocAI Senses did not say');
  const build = (prewarmed: boolean | undefined, extra: Record<string, unknown> = {}) => {
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answers.'); return 'Deep answers.'; } };
    const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      deepFirstReady: async () => true, commandFirst: ((text: string, signal: AbortSignal | undefined) => readCommandsFirst(text, signal, readDeps(prewarmed))) as never,
      macCommand: (async (_c: readonly MacCommand[], c: TaiResponderContext) => { c.onText?.('Ran.'); return { said: 'Ran.', tried: null }; }) as never, ...extra } as never);
    return brain as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void> };
  };
  const { setArrangementForRun } = await import('../../src/utils/tai/router/intents');
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    for (const [given, expected] of [[true, true], [false, false]] as const) {
      const brain = build(given); await brain.prepare(new AbortController().signal); const routes: Array<Record<string, any>> = [];
      await brain.respond('Pause the music in the kitchen.', { turnIndex: 1, history: [], currentTurnId: 't1', sessionId: 'x6', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext);
      assert.equal(routes.find(r => r.commandFirst)?.commandFirst.firstPrewarmed, expected);
    }
    const brain = build(undefined); await brain.prepare(new AbortController().signal); const routes: Array<Record<string, any>> = [];
    await brain.respond('Pause the music in the kitchen.', { turnIndex: 1, history: [], currentTurnId: 't1', sessionId: 'x6', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext);
    assert.ok(!('firstPrewarmed' in routes.find(r => r.commandFirst)!.commandFirst), 'null is not recorded');
  } finally { setArrangementForRun(null as never); }
});
await provesAsync({ ...C, id: 'v6888.s8.x6.createHybridBrain_prepare_asks_for_the_prewarm_once_apple_is_ready_and_the_read_is_on', sourceRef: 'brains/hybridBrain.ts prepare (opts.prewarmCommandRead, commandReadNow)' }, async () => {
  const make = (appleOk: boolean, calls: { n: number }) => {
    const apple = { prepare: async () => { if (!appleOk) throw new Error('not ready'); }, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'x' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => 'y' };
    return createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => ({ values: {}, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: {}, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      prewarmCommandRead: () => { calls.n++; } } as never) as unknown as { prepare(s: AbortSignal): Promise<void> };
  };
  try {
    const on = { n: 0 }; await make(true, on).prepare(new AbortController().signal); assert.equal(on.n, 1, 'Apple ready, the read on: asked once');
    const down = { n: 0 }; await make(false, down).prepare(new AbortController().signal); assert.equal(down.n, 0, 'Apple not ready: not asked');
    resetCommandKindsForTests([]); const off = { n: 0 }; await make(true, off).prepare(new AbortController().signal); assert.equal(off.n, 0, 'the read off: not asked');
  } finally { resetCommandKindsForTests(ALONE_COMMAND_KINDS); }
});

finishEvidenceSuite('v6.8.8.8 session 8 Gate X (tests/ side): a play that cannot start is said in time (X1), a time said as digits is a clock time and an unclear draft says what she heard (X2), who read a turn on the stage (X3), the live command gate prewarmed afresh (X6)');
