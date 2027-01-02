// v6.8.8.9 session 8, item 0.3: the replay measures her as she is, and never writes. Real telemetry/replay.ts (runSettings, replayRunLine),
// router/intents.ts (liveSeatSettings, turnArrangement, deepToolsOn), mac/commands.ts (runMacCommands during a replay), turn/deepTools.ts
// (runDeepTool's document tool) and brains/deepSeat.ts (the local seat's NO_WORDS_LINE) over stand-ins that record any call.
// Made-up text, no clock read, no Mac, no model, no network. $0.
// Proves:
//   1 "As she is" for the local seat holds his switch (deep first with her tools) and the tables with it off; the run line says
//     "tools on|off"; a run that holds those settings makes turnArrangement('local') and deepToolsOn('local') read them; null clears.
//   2 during a replay a turn with a write command (reminder, typing, or open_app then typing) runs nothing: no create, no dispatch, no card;
//     one step 'replay-not-run' with LocAI's line naming it. A read-only command still runs. With no replay the stand-ins are called.
//   3 the document tool during a replay calls neither the service nor the folder card and says replayDocumentLine.
//   4 the local seat answering with no words and no call says NO_WORDS_LINE (host status); with `tried` set it returns '' as before.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSettings, replayRunLine, replaySeat } from '../../src/utils/tai/telemetry/replay';
import { liveSeatSettings, setArrangementForRun, turnArrangement, deepToolsOn } from '../../src/utils/tai/router/intents';
import { createDeepSeat, saveDeepBrain, DEEP_BRAIN_KEY, NO_WORDS_LINE } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { runMacCommands, resetMacCommandsForTests, REPLAY_NOT_RUN, type MacCommandDeps } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { runDeepTool, replayDocumentLine } from '../../src/utils/tai/turn/deepTools';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000;
const qwenSeat = () => globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'qwen');
const reset = () => { resetMacCommandsForTests(); resetPaidChoiceForTests(); setArrangementForRun(null); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); };

/* ── 1: "As she is" ── */
proves({ ...C, id: 'v6889.s8.r1.as_she_is_for_the_local_seat_holds_his_switch_and_the_run_line_says_tools_on_or_off', sourceRef: 'telemetry/replay.ts runSettings, replayRunLine; router/intents.ts liveSeatSettings' }, () => {
  reset();
  try {
    qwenSeat(); const seat = replaySeat(); assert.equal(seat.brain, 'local');
    setQwenTools(true);
    assert.deepEqual(runSettings('as-is', 'local'), { arrangement: 'deep-first', deepTools: true });   // v6.9.1 s1 (rule 19): one list, so a run names none
    assert.deepEqual(liveSeatSettings('local'), { arrangement: 'deep-first', deepTools: true });
    assert.match(replayRunLine('as-is', seat), / on this Mac · As she is · tools on · silent · 0 private-cloud calls$/);
    assert.match(replayRunLine('as-is', seat, false), /· tools on · spoken · /);
    // the run holds it
    setArrangementForRun(runSettings('as-is', 'local'));
    assert.equal(turnArrangement('local'), 'deep-first'); assert.equal(deepToolsOn('local'), true);
    setArrangementForRun(null);
    setQwenTools(false);
    assert.deepEqual(runSettings('as-is', 'local'), { arrangement: 'split', deepTools: false });
    assert.match(replayRunLine('as-is', seat), /· As she is · tools off · silent · /); assert.ok(!replayRunLine('as-is', seat).includes('tools on'));
    setArrangementForRun(runSettings('as-is', 'local'));
    assert.equal(turnArrangement('local'), 'split'); assert.equal(deepToolsOn('local'), false);
    setArrangementForRun(null);
    // the clouds' lines carry no tools words
    globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'pcc'); assert.ok(!/tools (on|off)/.test(replayRunLine('as-is', replaySeat())));
  } finally { reset(); }
});

/* ── 2: a replay writes nothing ── */
const REMIND: MacCommand = { kind: 'add_reminder', said: 'Remind me to call Madeup Person at noon' };
const TYPE: MacCommand = { kind: 'type_text', app: 'Notes', text: 'milk and eggs' };
const OPEN: MacCommand = { kind: 'open_app', name: 'Notes' };
function stand(replay: boolean) {
  const log: string[] = [];
  const deps: MacCommandDeps = { replay: () => replay, now: () => T0, snapshot: (async () => ({ entries: [] })) as never,
    dispatch: (async (req: { id: string }) => { log.push(`dispatch:${req.id}`); return { status: 'ran', result: { value: { opened: true, app: 'Notes', seconds: 60 } } }; }) as never,
    addReminder: (async () => { log.push('addReminder'); return { text: 'Added.', made: true }; }) as never,
    typeIn: (async () => { log.push('type'); return { line: 'Typed it.', outcome: 'done' }; }) as never,
    review: (async () => { log.push('review'); return { approved: true }; }) as never };
  return { deps, log };
}
const ctx = () => { const routes: Array<Record<string, any>> = []; return { c: { turnIndex: 1, origin: 'typed', currentTurnId: 'r-1', sessionId: 's-r', signal: new AbortController().signal, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext, routes }; };
const stepsOf = (routes: Array<Record<string, any>>) => (Object.assign({}, ...routes) as Record<string, any>).macCommand?.steps as Array<Record<string, any>>;
const cases: Array<[string, MacCommand[], RegExp]> = [['a reminder', [REMIND], /a reminder from “Remind me to call Madeup Person at noon”/], ['typing', [TYPE], /typing “milk and eggs” in Notes/], ['open_app then typing', [OPEN, TYPE], /open_app; then typing “milk and eggs” in Notes/]];
for (const [name, list, words] of cases) {
  await provesAsync({ ...C, id: `v6889.s8.r2.during_a_replay_${name.replace(/\W+/g, '_')}_runs_nothing_and_the_row_says_what_would_have_run`, sourceRef: 'mac/commands.ts runSteps, replayNotRunLine, wouldRunWords' }, async () => {
    reset(); const s = stand(true), x = ctx();
    const line = await runMacCommands(list, x.c, 'owner-intent', s.deps);
    assert.deepEqual(s.log, [], 'no create, no dispatch, no card, not even open_app');
    const steps = stepsOf(x.routes); assert.equal(steps.length, 1); assert.equal(steps[0]!.outcome, REPLAY_NOT_RUN); assert.equal(steps[0]!.outcome, 'replay-not-run');
    assert.match(line, /^Nothing is written on this Mac during a replay\. This would have run: /); assert.match(line, words);
  });
}
await provesAsync({ ...C, id: 'v6889.s8.r2.a_read_only_command_still_runs_during_a_replay_and_with_no_replay_the_write_is_called', sourceRef: 'mac/commands.ts runSteps (REPLAY_UNWRITTEN)' }, async () => {
  for (const list of [[OPEN], [{ kind: 'time_left' } as MacCommand]]) {
    reset(); const s = stand(true), x = ctx(); await runMacCommands(list, x.c, 'owner-intent', s.deps);
    const st = stepsOf(x.routes); assert.ok(st?.length >= 1, `${list[0]!.kind} ran a step`); assert.notEqual(st[0]!.outcome, REPLAY_NOT_RUN);
    if (list[0]!.kind === 'open_app') assert.ok(s.log.some(l => l.startsWith('dispatch')), 'open_app dispatched');
  }
  reset(); const s = stand(false), x = ctx(); await runMacCommands([REMIND], x.c, 'owner-intent', s.deps);
  assert.ok(s.log.length > 0, 'no replay: the stand-in is called'); assert.notEqual(stepsOf(x.routes)?.[0]?.outcome, REPLAY_NOT_RUN);
});

/* ── 3: the document tool ── */
await provesAsync({ ...C, id: 'v6889.s8.r3.the_document_tool_during_a_replay_calls_no_service_and_no_card', sourceRef: 'turn/deepTools.ts runDeepTool (document, replay)' }, async () => {
  reset(); const log: string[] = [], routes: Array<Record<string, any>> = [], said: string[] = [];
  const seat = { source: 'qwen-local', label: 'seat', respond: async () => { throw new Error('the seat is not asked'); } } as unknown as TaiResponder;
  const out = await runDeepTool({ text: 'Shorten line two.', words: '', seat, calls: [{ id: 'c1', name: 'document', arguments: JSON.stringify({ kind: 'edit', changes: [{ id: 2, text: 'Short.' }] }) }],
    context: { turnIndex: 1, origin: 'typed', currentTurnId: 'r-doc', sessionId: 's-r', signal: new AbortController().signal, document: { inPlay: { path: '/made-up/Plan.docx', name: 'Plan.docx', source: 'attached' }, page: null },
      onText: (t: string) => { said.push(t); }, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext,
    deps: { replay: () => true, docCall: (async () => { log.push('docCall'); return { ok: false, code: 'X', error: 'x' }; }) as never, askFolder: (async () => { log.push('askFolder'); return { approved: true }; }) as never, folderFor: (async () => { log.push('folderFor'); return '/made-up'; }) as never } as never });
  assert.deepEqual(log, [], 'no service call, no folder card');
  assert.equal(out, replayDocumentLine('edit')); assert.ok(said.join('').includes(replayDocumentLine('edit')));
  const route = Object.assign({}, ...routes) as Record<string, any>;
  assert.equal(route.deepTool.outcome, 'replay-not-run'); assert.deepEqual(route.document, { op: 'edit', ok: false, code: 'REPLAY' });
});

/* ── 4: NO_WORDS_LINE ── */
async function localTurn(extra: Record<string, unknown>) {
  reset(); setQwenTools(true); saveDeepBrain('qwen');
  const r = { source: 'qwen-local', label: 'seat', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), close: async () => {}, respond: async () => '' } as unknown as TaiResponder;
  const never = { ...r, respond: async () => { throw new Error('not asked'); } } as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc: never, qwen: r, apple: never, cloudPro: never, setting: () => 'qwen', preference: () => 'automatic', fallback: () => 'ask', limit: async () => null, cloudAllowed: () => true, offer: () => {}, tools: () => true, idleStopMs: 1, toolDeps: { browsers: () => [], now: () => T0 } } as never);
  const routes: Array<Record<string, any>> = [], said: string[] = [];
  const out = await seat.respond('Say something.', { turnIndex: 1, origin: 'typed', currentTurnId: `r-nw-${Object.keys(extra).length}`, sessionId: 's-nw', signal: new AbortController().signal, ...extra, onText: (t: string) => { said.push(t); }, onRoute: (x: Record<string, any>) => { routes.push(x); } } as unknown as TaiResponderContext);
  return { out, said, route: Object.assign({}, ...routes) as Record<string, any> };
}
await provesAsync({ ...C, id: 'v6889.s8.r4.the_local_seat_with_no_words_and_no_call_says_NO_WORDS_LINE_and_with_tried_returns_empty', sourceRef: 'brains/deepSeat.ts askQwen; NO_WORDS_LINE' }, async () => {
  const a = await localTurn({});
  assert.equal(a.out.trim(), NO_WORDS_LINE); assert.ok(a.said.join('').includes(NO_WORDS_LINE)); assert.equal(a.route.host?.kind, 'status');
  const b = await localTurn({ tried: 'Something was tried.' });
  assert.equal(b.out, ''); assert.ok(!b.said.join('').includes(NO_WORDS_LINE)); assert.notEqual(b.route.host?.kind, 'status');
});

finishEvidenceSuite('v6889-s8-gate-0-replay');
