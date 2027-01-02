// v6.8.8.8 session 9A, Track 2 Gate C (tests/ side): a name is said once and read by the one rule.
// C1  an app's name as he says it ("text edit" is TextEdit) and a name that is a run of his words (router/commandRead.ts foldedRunOf, groundCheck).
// C2  a play's name from his words: playCandidates, musicLibraryFind, and the canonical name through readCommand against the
//     stand-in Senses' media twin (scripts/tai-native/fixture-senses.mjs, rule 22: it holds the library and its match; this file
//     holds none) behind setNativeTransportForTests.
// C5  a reminder is not a timer: the reader is asked once more without the timer tool (readCommand, trace.retried).
// C4  the early read registered at prepare, not at build (brains/hybridBrain.ts prepare, close; floor/earlyStart.ts;
//     router/router.ts withEarlyGate, earlyMissCode), at the hybrid's seam with the native transport the model's asks go through.
// Real modules. Stubbed: the reader and its yes or no (stand-ins for Apple's model) and the native transport. Made-up sentences,
// names and times, never today's date. No Mac, no model, no network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createSensesTwins, FIXTURE_LIBRARY } from '../../scripts/tai-native/fixture-senses.mjs';
import { foldedRunOf, groundCheck, readCommand, resetCommandKindsForTests, type CommandAsk, type CommandAskTools } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, withEarlyGate, EARLY_COMMAND_GATE, type Decide, type Facts, type EarlyUse } from '../../src/utils/tai/router/router';
import { musicLibraryFind, playCandidates, resetMusicLibraryForTests, setMusicLibraryOn, readMusicLibrary } from '../../src/utils/tai/mac/musicLibrary';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { taiPrefSet } from '../../src/utils/tai/prefsStore';
import { beginEarly, earlyBegun, resetEarlyStartForTests } from '../../src/utils/tai/floor/earlyStart';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ALONE_COMMAND_KINDS } from '../../src/utils/tai/router/commandRead';
// v6.9.1 s1 (rule 19): no kind is read on this Mac by default now (LIVE_COMMAND_KINDS is []); the read is kept, so it is proven with the
// kinds lit, as when he puts them on this Mac (ALONE_COMMAND_KINDS is the same seven, in the same order, that were live before).
resetCommandKindsForTests(ALONE_COMMAND_KINDS);

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (ms = 5) => new Promise<void>(r => setTimeout(r, ms));
const LIB_KEY = 'locai:tai:music-library:v1';
const yes: CommandAsk = async () => ({ values: { act: true }, ms: 1 });
type Call = { name: string; arguments: Record<string, unknown> };
const toolsOf = (calls: Call[]): CommandAskTools => (async () => ({ calls, ms: 2, order: 'model' as const })) as CommandAskTools;
const ARTIST = FIXTURE_LIBRARY[0]!.artist;   // 'The Quiet Harbors', made up

/* ── C1: names as he says them ── */
proves({ ...C, id: 'v6888.s9a.c1.groundCheck_open_app_TextEdit_passes_for_text_edit_and_a_name_he_did_not_say_does_not', sourceRef: 'router/commandRead.ts groundCheck (open_app), foldedRunOf' }, () => {
  assert.equal(groundCheck({ kind: 'open_app', name: 'TextEdit' }, 'Open text edit.'), null, '"text edit" is TextEdit by the one rule');
  assert.notEqual(groundCheck({ kind: 'open_app', name: 'Notes' }, 'Open text edit.'), null, 'Notes is not a word he said');
  assert.equal(groundCheck({ kind: 'open_app', name: 'Notes' }, 'Open notes.'), null, 'unchanged: a name he said');
});
proves({ ...C, id: 'v6888.s9a.c1.foldedRunOf_a_name_is_a_run_of_his_words_by_the_fold_across_a_comma_and_not_a_longer_word', sourceRef: 'router/commandRead.ts foldedRunOf' }, () => {
  assert.equal(foldedRunOf('Play dance, Gavin dance.', 'Dance Gavin Dance'), true, 'the recognizer\'s comma');
  assert.equal(foldedRunOf('Play dance, Gavin dance.', 'Gavin Dancer'), false, 'a longer word is not the run');
  assert.equal(foldedRunOf('Open text edit.', 'TextEdit'), true);
  assert.equal(foldedRunOf('Open text edit.', ''), false, 'nothing is a run of anything');
});

/* ── C2: a play's name from his words ── */
proves({ ...C, id: 'v6888.s9a.c2.playCandidates_every_run_holds_the_readers_name_longest_first_and_the_name_last', sourceRef: 'mac/musicLibrary.ts playCandidates' }, () => {
  const trip = playCandidates("I'm planning a short trip to the coast", 'short trip');
  assert.ok(trip.length > 0 && trip.every(c => /short trip/i.test(c)), `every candidate holds "short trip": ${JSON.stringify(trip)}`);
  assert.ok(!trip.some(c => /^coast$/i.test(c)) && !trip.includes('coast'), 'never "coast" alone');
  assert.equal(trip[trip.length - 1], 'short trip', 'the name itself last');
  for (let i = 1; i < trip.length - 1; i++) assert.ok(trip[i - 1]!.split(' ').length >= trip[i]!.split(' ').length, 'longest run first');
  const comma = playCandidates('Play the quiet, harbors.', 'harbors');
  assert.deepEqual(comma, ['Play the quiet harbors', 'the quiet harbors', 'quiet harbors', 'harbors'], 'across the comma, longest first, the bare word last');
  assert.deepEqual(playCandidates('Play something nice.', 'jazz'), ['jazz'], 'a name that is not his words: itself alone');
  assert.ok(playCandidates('Play '.padEnd(400, 'word ') + 'x', 'x').every(c => c.length <= 120), 'at most 120 characters each');
});

/* the stand-in Senses' media twin behind the native transport (the page's own nativeInvoke path) */
const twinTransport = (bodies: Array<{ module?: string; op?: string; args?: Record<string, unknown> }>) => {
  const media = createSensesTwins({ behave: new Set<string>(), now: () => Date.UTC(2031, 0, 6, 9) }).media;
  return (async (_url: string, init?: { body?: string }) => {
    const b = JSON.parse(String(init?.body ?? '{}')) as { module?: string; op?: string; args?: Record<string, unknown> }; bodies.push(b);
    if (b.module !== 'media') return new Response('{}', { status: 503 });
    const frame = await new Promise<Record<string, unknown>>(resolve => media.invoke({ op: b.op, args: b.args ?? {}, finish: (v: unknown) => resolve({ t: 'result', result: v, receipt: {} }), fail: (code: string, message: string) => resolve({ t: 'error', code, message }) } as never));
    return new Response(`${JSON.stringify(frame)}\n`);
  }) as never;
};
await provesAsync({ ...C, id: 'v6888.s9a.c2.through_readCommand_a_play_across_a_comma_is_one_play_command_by_the_librarys_own_spelling_after_one_anyOf_question', sourceRef: 'router/commandRead.ts readCommand → commandFacts (libraryFind) → settle; mac/musicLibrary.ts musicLibraryFind; fixture-senses.mjs media library anyOf' }, async () => {
  const bodies: Array<{ module?: string; op?: string; args?: Record<string, unknown> }> = [];
  setNativeTransportForTests(twinTransport(bodies));
  taiPrefSet(LIB_KEY, null); resetMusicLibraryForTests(null);
  try {
    setMusicLibraryOn(true); await readMusicLibrary();   // the pill on; its own read goes to the same twin
    const asked = () => bodies.filter(b => b.module === 'media' && b.op === 'library' && b.args && 'anyOf' in b.args);
    const read = (said: string, what: string) => readCommand(said, { candidate: 'simple', ask: yes, askTools: toolsOf([{ name: 'play', arguments: { what, what_is: 'unsure' } }]), choices: { libraryFind: musicLibraryFind } });
    const r = await read('Play the quiet, harbors.', 'harbors');
    assert.deepEqual(r.commands, [{ kind: 'play', app: 'music', what: ARTIST, whatIs: 'unsure' }], `one play, by the library's own spelling: ${r.trace.why}`);
    assert.equal(r.trace.why, null);
    assert.equal(asked().length, 1, 'one anyOf question');
    assert.deepEqual(asked()[0]!.args!.anyOf, ['Play the quiet harbors', 'the quiet harbors', 'quiet harbors', 'harbors'], 'longest run first, the bare word last');
    // a name of nothing in his library: no command, a check why
    bodies.length = 0;
    const no = await read('Play the short trip.', 'short trip');
    assert.deepEqual(no.commands, []); assert.equal(no.trace.why, 'check: "short trip" is not in his Music library');
    // musicLibraryFind alone: the pill off asks nothing
    setMusicLibraryOn(false); bodies.length = 0;
    assert.deepEqual(await musicLibraryFind('harbors', 'Play harbors.'), { has: null }); assert.equal(bodies.length, 0, 'the pill off: LocAI Senses is not asked');
  } finally { setNativeTransportForTests(null); taiPrefSet(LIB_KEY, null); resetMusicLibraryForTests(null); }
});

/* ── C5: a reminder is not a timer ── */
await provesAsync({ ...C, id: 'v6888.s9a.c5.a_reminder_read_as_a_timer_is_asked_again_without_the_timer_tool_and_is_a_reminder', sourceRef: 'router/commandRead.ts readCommand (retried: timer-with-clock-time)' }, async () => {
  const seen: string[][] = [];
  const reader: CommandAskTools = (async (_i: string, tools: Array<{ name: string }>) => {
    const names = tools.map(t => t.name); seen.push(names);
    return { calls: names.includes('timer') ? [{ name: 'timer', arguments: { action: 'set', amount: '8', unit: 'hours' } }] : [{ name: 'add', arguments: { what: 'reminder' } }], ms: 2, order: 'model' as const };
  }) as unknown as CommandAskTools;
  const said = 'Remind me to take the bins out tonight at 8 PM.';
  const today = () => new Date(2030, 0, 9, 9, 0);   // fixed: a draft is whole against it (A2)
  const r = await readCommand(said, { candidate: 'simple', ask: yes, askTools: reader, choices: { today } });
  assert.equal(seen.length, 2, 'asked twice'); assert.ok(seen[0]!.includes('timer'), 'the first time with the timer tool'); assert.ok(!seen[1]!.includes('timer'), 'the second time without it');
  assert.deepEqual(r.commands.map(c => c.kind), ['add_reminder'], String(r.trace.why)); assert.equal(r.trace.retried?.why, 'timer-with-clock-time');
  assert.equal((r.commands[0] as { said: string }).said, said.trim());
  // a timer he asked for is asked once
  seen.length = 0;
  const t = await readCommand('Set a timer for 8 hours', { candidate: 'simple', ask: yes, askTools: reader, choices: { today } });
  assert.equal(seen.length, 1, 'asked once'); assert.deepEqual(t.commands.map(c => c.kind), ['set_timer']); assert.ok(!t.trace.retried, 'no retry');
  // a refused timer with no clock time in his sentence is not retried either
  seen.length = 0;
  const bare = await readCommand('Remind me to stretch', { candidate: 'simple', ask: yes, askTools: reader, choices: {} });
  assert.equal(seen.length, 1, 'no clock time: no second ask'); assert.ok(!bare.trace.retried);
});

/* ── C4: the early read is registered at prepare ── */
const TEXT = 'Remind me to take the trash out tomorrow at eight pm';
type Asked = { op?: string; args?: { schema?: { name?: string } } };
const rig = (o: { answerMs?: number; failFirstGate?: string } = {}) => {
  const asked: Asked[] = []; let gates = 0;
  setNativeTransportForTests((async (_url: string, init?: { body?: string }) => {
    const b = JSON.parse(String(init?.body ?? '{}')) as Asked; asked.push(b);
    if (b.op === 'decide' && b.args?.schema?.name === 'TaiMacCommandAct') {
      gates++;
      if (o.answerMs) await tick(o.answerMs);
      if (o.failFirstGate && gates === 1) return new Response(JSON.stringify({ code: o.failFirstGate, error: 'no' }), { status: 500 });
      return new Response(`${JSON.stringify({ t: 'result', result: { values: { act: false }, ms: 1 }, receipt: {} })}\n`);
    }
    return new Response('{}', { status: 503 });
  }) as never);
  const gateAsks = () => asked.filter(b => b.op === 'decide' && b.args?.schema?.name === 'TaiMacCommandAct').length;
  const build = () => {
    const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
    const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { c.onText?.('Deep answers.'); return 'Deep answers.'; } };
    return createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
      route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) as never, record: () => {} }),
      deepFirstReady: async () => true, prewarmCommandRead: () => undefined } as never) as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void>; close(): Promise<void> };
  };
  const turn = async (brain: TaiResponder) => {
    const routes: Array<Record<string, any>> = [];
    await brain.respond(TEXT, { turnIndex: 1, history: [], currentTurnId: 't1', sessionId: 'c4', origin: 'typed', onRoute: (x: Record<string, any>) => { routes.push(x); }, onText: () => {} } as unknown as TaiResponderContext);
    return routes.find(x => x.commandFirst)?.commandFirst as Record<string, any> | undefined;
  };
  return { build, turn, gateAsks };
};
const withDeepFirst = async (f: () => Promise<void>) => {
  const { setArrangementForRun } = await import('../../src/utils/tai/router/intents');
  try { resetEarlyStartForTests(); resetCommandKindsForTests(ALONE_COMMAND_KINDS); setArrangementForRun({ arrangement: 'deep-first', deepTools: true }); await f(); }
  finally { setArrangementForRun(null as never); setNativeTransportForTests(null); resetCommandKindsForTests(ALONE_COMMAND_KINDS); resetEarlyStartForTests(); }
};
await provesAsync({ ...C, id: 'v6888.s9a.c4.a_hybrid_built_after_the_live_one_and_never_prepared_leaves_the_live_ones_early_read_and_the_turn_records_firstEarly', sourceRef: 'brains/hybridBrain.ts prepare (registerEarly, registerEarlyCommand), close; floor/earlyStart.ts' }, () => withDeepFirst(async () => {
  const r = rig();
  const live = r.build(); await live.prepare(new AbortController().signal);
  const throwaway = r.build();   // TaiAppHost builds one to show or check a mode, never prepares it
  beginEarly(TEXT); await tick(20);
  assert.equal(earlyBegun(EARLY_COMMAND_GATE), true); assert.equal(r.gateAsks(), 1, 'the on-device model was asked the yes or no, once, by the live brain');
  await throwaway.close();   // disposing it takes nothing from the live one
  const cf = await r.turn(live);
  assert.ok(cf, 'the read is recorded'); assert.equal(cf.firstEarly, true, `the early yes or no was used (before the fix: earlyMiss failed): ${JSON.stringify(cf)}`);
  assert.ok(!('earlyMiss' in cf), 'no miss'); assert.equal(r.gateAsks(), 1, 'asked once for the whole turn');
  await live.close();
}));
await provesAsync({ ...C, id: 'v6888.s9a.c4.a_yes_or_no_that_answers_before_the_final_is_in_hand_with_no_wait', sourceRef: 'floor/earlyStart.ts takeEarlyOf (inHand); router/router.ts withEarlyGate' }, () => withDeepFirst(async () => {
  const r = rig({ answerMs: 50 });
  const live = r.build(); await live.prepare(new AbortController().signal);
  beginEarly(TEXT); await tick(100);   // the final arrives 100 ms after the partial; the stand-in answered in 50
  const cf = await r.turn(live);
  assert.equal(cf?.firstEarly, true); assert.equal(cf?.earlyInHand, true, JSON.stringify(cf)); assert.equal(cf?.earlyWaitMs, 0);
  await live.close();
}));
await provesAsync({ ...C, id: 'v6888.s9a.c4.withEarlyGate_a_null_early_result_is_failed_not_asked_and_a_rejection_keeps_its_own_code', sourceRef: 'router/router.ts withEarlyGate (EarlyUse.missCode)' }, async () => {
  const model: CommandAsk = async () => ({ values: { act: false }, ms: 9 });
  const nullUse: EarlyUse = { early: false };
  await withEarlyGate(model, Promise.resolve(null), nullUse, () => 0)('i', { name: 'S', fields: [] } as never);
  assert.deepEqual([nullUse.early, nullUse.miss, nullUse.missCode], [false, 'failed', 'not-asked']);
  const rejUse: EarlyUse = { early: false };
  await withEarlyGate(model, Promise.reject(Object.assign(new Error('x'), { code: 'cancelled' })), rejUse, () => 0)('i', { name: 'S', fields: [] } as never);
  assert.deepEqual([rejUse.miss, rejUse.missCode], ['failed', 'cancelled']);
});
await provesAsync({ ...C, id: 'v6888.s9a.c4.the_routes_commandFirst_carries_earlyMissCode_when_the_early_question_failed', sourceRef: 'router/router.ts readKinds/readCommandsFirst earlyMissCode → brains/hybridBrain.ts firstRoute' }, () => withDeepFirst(async () => {
  const r = rig({ failFirstGate: 'deadline' });
  const live = r.build(); await live.prepare(new AbortController().signal);
  beginEarly(TEXT); await tick(20);   // the early question fails with its own code; the read asks again at the close
  const cf = await r.turn(live);
  assert.ok(cf, 'recorded'); assert.equal(cf.earlyMiss, 'failed'); assert.equal(cf.earlyMissCode, 'deadline', JSON.stringify(cf)); assert.ok(!cf.firstEarly);
  await live.close();
}));
await provesAsync({ ...C, id: 'v6888.s9a.c4.a_hybrid_never_prepared_registers_nothing_prepare_registers_close_unregisters', sourceRef: 'brains/hybridBrain.ts prepare, close' }, () => withDeepFirst(async () => {
  const r = rig();
  const idle = r.build();
  beginEarly(TEXT); await tick(10);
  assert.equal(earlyBegun(EARLY_COMMAND_GATE), false, 'built and never prepared: nothing registered'); assert.equal(r.gateAsks(), 0);
  resetEarlyStartForTests();
  const live = r.build(); await live.prepare(new AbortController().signal);
  beginEarly(TEXT); await tick(20); assert.equal(earlyBegun(EARLY_COMMAND_GATE), true, 'prepared: registered');
  await live.close(); await idle.close();
  resetEarlyStartForTests(); beginEarly(TEXT); await tick(10); assert.equal(earlyBegun(EARLY_COMMAND_GATE), false, 'closed: unregistered');
}));

finishEvidenceSuite('v6.8.8.8 session 9A Track 2 Gate C: names by the one rule (foldedRunOf, playCandidates, musicLibraryFind through the stand-in Senses\' media.library anyOf), the canonical play, a reminder retried without the timer tool, the early read registered at prepare (earlyMissCode)');
