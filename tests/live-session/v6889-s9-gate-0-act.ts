// v6.8.8.9 session 9, Gate 0 (0.3 typing, 0.4 a yes to her question): the real router/commandRead.ts (in_app's app field, inAppNamed, inAppOf,
// answersHerQuestion), router/router.ts readCommandsFirst, brains/hybridBrain.ts, turn/deepTools.ts (runDeepTool, withReadApp, the cure round) and
// mac/commands.ts over stand-in hands (typeIn, pressIn) and a scripted on-device read. Made-up text, no clock, no Mac, no model, no network. $0.
// Proves:
//   3a the read's in_app carries the app he named, checked against his words as open_app's name is (his words, a run of them): an app that is not
//      his word is dropped; readCommandsFirst returns it as inApp; the hybrid brain passes it to the deep seat beside actExpected as actApp.
//   3b withReadApp: a type_text or press with no app takes the read's app; an app that is not his word is replaced by it; his own word is kept; no read
//      app, no change; other commands untouched.
//   3c at the seam: Notes named, Music in front: the deep brain's type_in_app with no app, and one with Music, both type in Notes and never in Music, the
//      front app or nowhere (the stand-in hands' typeIn is the witness).
//   3d the cure round: after the cure's own step succeeds (a press that makes the document), LocAI runs the stopped command once more, in that app (route
//      deepTool.cure.again 'done'); a cure that does not make it possible says what stopped her (again 'not-done', two type attempts at most); a cure that
//      itself fails runs nothing again and says so; a cure that included the same command is not run a second time.
//   4  a turn right after her question is not read for a command: "Yes." and "Yes, make that change on this turn." skip the read (the stand-in never
//      called, route commandFirstSkipped 'answers-her-question') and the deep brain answers; the same sentence with nothing asked before it is read.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { answersHerQuestion, commandTools, inAppNamed, inAppOf, readCommand, toolOutcome, type CommandAskTools, type CommandReading } from '../../src/utils/tai/router/commandRead';
import { createTypedRouter, readCommandsFirst, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { setArrangementForRun } from '../../src/utils/tai/router/intents';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { runDeepTool, withReadApp, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { runMacSteps, resetMacCommandsForTests, type MacCommandDeps } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { setTypingChoice, setPressingChoice, resetAppHandsForTests } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { handsNotReadyLine } from '../../scripts/tai-native/hands-acts.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000;
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}-${JSON.stringify(args).length}`, name, arguments: JSON.stringify(args) });
const SAID = 'Type milk and eggs in Notes.';
const reset = () => { resetMacCommandsForTests(); resetAppHandsForTests(); resetTimersForTests(); resetWorkForTests(); setTypingChoice('free'); setPressingChoice('free'); };

/* ───────────── 3a: the read carries the app ───────────── */
const TOOLS = commandTools({ shortcuts: [], browsers: [] });
proves({ ...C, id: 'v6889.s9.0_3.the_in_app_tool_has_an_optional_app_field_and_its_reading_keeps_the_app_named', sourceRef: 'router/commandRead.ts fieldsOf (in_app), toolOutcome' }, () => {
  const inApp = JSON.stringify(TOOLS.find(t => t.name === 'in_app'));
  assert.ok(inApp.includes('"app"'), 'the in_app tool offers an app field, or nothing LocAI knew of his words reached the hands: ' + inApp);
  const r = toolOutcome('in_app', { act: 'type', app: '  Notes ' }).reading as Extract<CommandReading, { kind: 'in_app' }>;
  assert.deepEqual([r.kind, r.act, r.app], ['in_app', 'type', 'Notes']);
  assert.equal((toolOutcome('in_app', { act: 'type' }).reading as { app?: string | null }).app ?? null, null, 'none named: none kept');
  assert.equal(inAppOf([{ kind: 'in_app', act: 'type', app: null }, { kind: 'in_app', act: 'press', app: 'Notes' }]), 'Notes'); assert.equal(inAppOf([]), null); assert.equal(inAppOf(undefined), null);
});
await provesAsync({ ...C, id: 'v6889.s9.0_3.an_app_the_read_names_is_kept_only_when_it_is_his_word_and_readCommandsFirst_returns_it', sourceRef: 'router/commandRead.ts inAppNamed, readCommand (in_app); router/router.ts readCommandsFirst (inApp)' }, async () => {
  assert.equal(await inAppNamed('Notes', SAID), 'Notes'); assert.equal(await inAppNamed('Music', SAID), null, 'an app he did not say is not his');
  assert.equal(await inAppNamed(null, SAID), null); assert.equal(await inAppNamed('TextEdit', 'Type hello in text edit.'), 'TextEdit', 'a run of his words (the one rule open_app has)');
  const ask = (app: string | undefined): CommandAskTools => (async () => ({ calls: [{ name: 'in_app', arguments: { act: 'type', ...(app ? { app } : {}) } }], ms: 1, order: 'model' as const })) as unknown as CommandAskTools;
  const deps = (app?: string) => ({ commandRead: () => 'simple' as const, ask: () => (async () => ({ values: { act: true }, ms: 1 })) as never, askTools: () => ask(app), kinds: () => ['open_app', 'media'] as never, prewarm: () => undefined, shortcutNames: () => [] as string[], browserNames: () => [] as string[], appFound: () => true, timersRunning: () => 0 });
  const named = await readCommandsFirst(SAID, undefined, deps('Notes') as never);
  assert.ok(named, 'the read ran'); assert.equal(named!.first, 'in_app'); assert.deepEqual(named!.commands, [], 'acting in an app is no command LocAI runs itself'); assert.equal(named!.inApp, 'Notes');
  const wrong = await readCommandsFirst(SAID, undefined, deps('Music') as never); assert.equal(wrong!.first, 'in_app'); assert.ok(!('inApp' in wrong!), 'an app that is not his word is not passed on');
  const none = await readCommandsFirst(SAID, undefined, deps() as never); assert.ok(!('inApp' in none!), 'none named, none passed');
  const direct = await readCommand(SAID, { candidate: 'simple', ask: (async () => ({ values: { act: true }, ms: 1 })) as never, askTools: ask('Notes'), choices: {}, now: () => 0 });
  assert.deepEqual(direct.readings.map(r => [r.kind, (r as { app?: string | null }).app]), [['in_app', 'Notes']]);
});

/* ───────────── 3a/4: the hybrid brain ───────────── */
const toolsRead = (app?: string): CommandAskTools => (async () => ({ calls: [{ name: 'in_app', arguments: { act: 'type', ...(app ? { app } : {}) } }], ms: 1, order: 'model' as const })) as unknown as CommandAskTools;
const readDeps = (askTools: CommandAskTools) => ({ commandRead: () => 'simple' as const, ask: () => (async () => ({ values: { act: true }, ms: 1 })) as never, askTools: () => askTools, kinds: () => ['open_app', 'media'] as never, prewarm: () => undefined, shortcutNames: () => [] as string[], browserNames: () => [] as string[], appFound: () => true, timersRunning: () => 0 });
type Turn = { id: string; role: 'user' | 'assistant'; text?: string; generatedText?: string; heardText?: string };
function brainWith(read: (text: string) => Promise<unknown>) {
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {}, respond: async () => 'Apple answers.' };
  const deepSeen: TaiResponderContext[] = [];
  const deep = { source: 'qwen-local', label: 'deep', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async (_t: string, c: TaiResponderContext) => { deepSeen.push(c); c.onText?.('Deep answers.'); return 'Deep answers.'; } };
  const brain = createHybridBrain({ qwen: deep as never, apple: apple as never, hub: null, localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    route: createTypedRouter({ decide: (async () => ({ values: { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false }, ms: 1 })) as unknown as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts, rules: async () => ({ rules: [] }) } as never),
    deepFirstReady: async () => true, commandFirst: ((text: string) => read(text)) as never,
    macCommand: (async (_c: readonly MacCommand[], c: TaiResponderContext) => { c.onText?.('Ran.'); return { said: 'Ran.', tried: null }; }) as never } as never);
  return { brain: brain as unknown as TaiResponder & { prepare(s: AbortSignal): Promise<void> }, deepSeen };
}
async function turnOf(b: ReturnType<typeof brainWith>, said: string, history: Turn[]) {
  await b.brain.prepare(new AbortController().signal); const routes: Array<Record<string, any>> = [];
  await b.brain.respond(said, { turnIndex: history.length + 1, history, currentTurnId: 't-now', sessionId: 's9', origin: 'typed', onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {} } as unknown as TaiResponderContext);
  return routes;
}
await provesAsync({ ...C, id: 'v6889.s9.0_3.the_hybrid_brain_gives_the_deep_seat_the_app_the_read_named_beside_actExpected', sourceRef: 'brains/hybridBrain.ts (actExpected, actApp)' }, async () => {
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    for (const [app, want] of [['Notes', 'Notes'], ['Music', undefined], [undefined, undefined]] as const) {
      const b = brainWith(text => readCommandsFirst(text, undefined, readDeps(toolsRead(app)) as never));
      await turnOf(b, SAID, []);
      assert.equal(b.deepSeen.length, 1, 'the deep seat is asked'); assert.equal(b.deepSeen[0]!.actExpected, 'in_app'); assert.equal(b.deepSeen[0]!.actApp, want, `read app ${app}: the seat is given ${want}`);
    }
  } finally { setArrangementForRun(null as never); }
});

/* ───────────── 3b, 3c: the app on the command ───────────── */
proves({ ...C, id: 'v6889.s9.0_3.withReadApp_fills_a_missing_app_replaces_one_that_is_not_his_word_and_touches_nothing_else', sourceRef: 'turn/deepTools.ts withReadApp' }, () => {
  const type: MacCommand = { kind: 'type_text', app: null, text: 'milk' }, press: MacCommand = { kind: 'press', app: null, control: 'File › New' };
  assert.deepEqual(withReadApp(type, 'Notes', SAID), { kind: 'type_text', app: 'Notes', text: 'milk' }); assert.equal((withReadApp(press, 'Notes', SAID) as { app: string }).app, 'Notes');
  assert.equal((withReadApp({ ...type, app: 'Music' }, 'Notes', SAID) as { app: string }).app, 'Notes', 'the front app he did not name is never typed into');
  assert.equal((withReadApp({ ...type, app: 'notes' }, 'Notes', SAID) as { app: string }).app, 'notes', 'his own word stays as it was');
  assert.equal((withReadApp({ ...type, app: 'Notes' }, 'Notes', 'something else entirely') as { app: string }).app, 'Notes', 'the read\'s own app is never replaced by itself');
  assert.equal(withReadApp(type, null, SAID), type, 'no app read: as called'); assert.equal(withReadApp({ ...type, app: 'Music' }, undefined, SAID).kind, 'type_text'); assert.equal((withReadApp({ ...type, app: 'Music' }, undefined, SAID) as { app: string }).app, 'Music');
  const open: MacCommand = { kind: 'open_app', name: 'Music' }; assert.equal(withReadApp(open, 'Notes', SAID), open, 'only type and press take the app');
});

/** Stand-in hands: the front app is Music. Notes has a note open (`doc` true) or not. */
function hands(o: { doc?: boolean; pressMakes?: boolean; pressFails?: boolean } = {}) {
  let doc = o.doc !== false;
  const log: string[] = [], typedApps: Array<string | null> = [];
  const deps: MacCommandDeps = {
    dispatch: (async (req: { id: string }) => { log.push(`dispatch:${req.id}`); return { status: 'ran', result: { value: { opened: true, app: 'Notes' } } }; }) as never,
    snapshot: (async () => ({ entries: [] })) as never, now: () => T0,
    typeIn: (async (app: string | null) => { log.push(`type:${app}`); typedApps.push(app);
      return doc ? { line: `Typed it in ${app}.`, outcome: 'done' } : { line: `${handsNotReadyLine('no-document', app ?? 'Music')} Nothing was typed.`, outcome: 'refused', ready: { ready: 'no-document', role: 'AXList', places: 0, visited: 1, walkMs: 1, cutShort: false, byTime: false } }; }) as never,
    pressIn: (async (app: string | null, control: string) => { log.push(`press:${app}:${control}`);
      if (o.pressFails) return { line: `Could not press “${control}” in ${app}.`, outcome: 'refused' };
      if (o.pressMakes !== false) doc = true; return { line: `Pressed “${control}” in ${app}.`, outcome: 'done' }; }) as never,
  };
  return { deps, log, typedApps };
}
function turn(actApp?: string) {
  const routes: Array<Record<string, any>> = [], said: string[] = [];
  const context = { turnIndex: 1, origin: 'typed', currentTurnId: 'z-1', sessionId: 's-z', signal: new AbortController().signal, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); },
    ...(actApp ? { actExpected: 'in_app', actApp } : {}), turnTools: { tools: [], rule: '', onCall: () => { throw new Error('the turn\'s own onCall must not be used in the cure round'); } } } as unknown as TaiResponderContext;
  return { routes, said, context };
}
function seat(calls: DeepToolCall[]) {
  const seen: TaiResponderContext[] = [];
  const s = { source: 'pcc', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => { if (c.didThis) return ''; seen.push(c); for (const x of calls) c.turnTools?.onCall(x); c.onText?.('Words that are never said.'); return 'Words that are never said.'; } } as unknown as TaiResponder;
  return { s, seen };
}
const run = (h: ReturnType<typeof hands>, t: ReturnType<typeof turn>, s: ReturnType<typeof seat>, calls: DeepToolCall[], said = SAID, extra: Partial<DeepToolDeps> = {}) =>
  runDeepTool({ text: said, words: '', calls, context: t.context, seat: s.s, deps: { macSteps: ((cmds, c, by, _d, seed) => runMacSteps(cmds, c, by, h.deps, seed)) as never, browsers: () => [], ...extra } });

await provesAsync({ ...C, id: 'v6889.s9.0_3.with_Notes_named_and_Music_in_front_a_type_with_no_app_and_one_naming_Music_both_type_in_Notes', sourceRef: 'turn/deepTools.ts runDeepTool (withReadApp)' }, async () => {
  for (const args of [{ text: 'milk and eggs' }, { text: 'milk and eggs', app: 'Music' }, { text: 'milk and eggs', app: 'Notes' }]) {
    reset(); const h = hands(), t = turn('Notes'), s = seat([]);
    const out = await run(h, t, s, [call('type_in_app', args)]);
    assert.deepEqual(h.typedApps, ['Notes'], `${JSON.stringify(args)}: it typed in Notes, once, and never toward Music or the front app (typed: ${JSON.stringify(h.typedApps)})`);
    assert.match(out, /Typed it in Notes\./);
  }
  // the same call with no app read: as called (nothing invented); the stand-in gets what the brain said
  reset(); const h = hands(), t = turn(), s = seat([]); await run(h, t, s, [call('type_in_app', { text: 'milk', app: 'Music' })], 'Type milk in Music.'); assert.deepEqual(h.typedApps, ['Music'], 'when he named Music, Music');
  // a press takes it too
  reset(); const hp = hands(), tp = turn('Notes'); await run(hp, tp, seat([]), [call('press_in_app', { control: 'Format › Bold' })], 'Press Bold in Notes.'); assert.deepEqual(hp.log.filter(x => x.startsWith('press:')), ['press:Notes:Format › Bold']);
});

/* ───────────── 3d: the cure, then the same command once ───────────── */
const OPEN_TYPE = [call('open_app', { name: 'Notes' }), call('type_in_app', { text: 'milk and eggs' })];
const NEW_NOTE = call('press_in_app', { control: 'File › New Note', app: 'Notes' });
const SAID_OPEN = 'Open Notes and type milk and eggs.';
await provesAsync({ ...C, id: 'v6889.s9.0_3.after_a_cure_step_succeeds_the_stopped_command_runs_once_more_in_that_app', sourceRef: 'turn/deepTools.ts runDeepTool (cure.again)' }, async () => {
  reset(); const h = hands({ doc: false, pressMakes: true }), t = turn(), s = seat([NEW_NOTE]);
  const out = await run(h, t, s, OPEN_TYPE, SAID_OPEN);
  assert.deepEqual(h.log.filter(x => /^(press|type):/.test(x)), ['type:Notes', 'press:Notes:File › New Note', 'type:Notes'], 'the type was stopped, the cure pressed, and LocAI ran the type again: once, in Notes');
  assert.equal(s.seen.length, 1, 'the brain is asked once, never to type again');
  const cure = t.routes.map(r => r.deepTool).filter(Boolean).find(d => d.cure)!.cure;
  assert.deepEqual(cure, { code: 'no-document', asked: ['press_in_app'], ran: 2, outcome: 'done', again: 'done' }, JSON.stringify(cure));
  assert.match(out, /Typed it in Notes\./); assert.ok(!out.includes('Words that are never said'), 'her words are not said');
  const steps = t.routes.filter(r => r.macCommand).at(-1)!.macCommand.steps as Array<{ cmd: MacCommand; outcome: string }>;
  assert.deepEqual(steps.map(x => [x.cmd.kind, x.outcome]), [['open_app', 'done'], ['press', 'done'], ['type_text', 'done']], 'each once');
});
await provesAsync({ ...C, id: 'v6889.s9.0_3.a_cure_that_does_not_make_it_possible_says_so_and_the_command_is_not_run_a_third_time', sourceRef: 'turn/deepTools.ts runDeepTool (cure.again not-done)' }, async () => {
  reset(); const h = hands({ doc: false, pressMakes: false }), t = turn(), s = seat([NEW_NOTE]);
  const out = await run(h, t, s, OPEN_TYPE, SAID_OPEN);
  assert.equal(h.log.filter(x => x.startsWith('type:')).length, 2, 'the first, and the one repeat: never a third');
  assert.equal(t.routes.map(r => r.deepTool).filter(Boolean).find(d => d.cure)!.cure.again, 'not-done');
  assert.match(out, /could not type there: Notes has no document open|had no document open|no document/i, 'it says what stopped her: ' + out); assert.doesNotMatch(out, /Typed it in Notes/);
});
await provesAsync({ ...C, id: 'v6889.s9.0_3.a_cure_step_that_itself_fails_runs_nothing_again_and_says_so', sourceRef: 'turn/deepTools.ts runDeepTool (redoes needs every cure step done)' }, async () => {
  reset(); const h = hands({ doc: false, pressFails: true }), t = turn(), s = seat([NEW_NOTE]);
  const out = await run(h, t, s, OPEN_TYPE, SAID_OPEN);
  assert.equal(h.log.filter(x => x.startsWith('type:')).length, 1, 'the command is not run again after a cure that failed');
  const cure = t.routes.map(r => r.deepTool).filter(Boolean).find(d => d.cure)!.cure; assert.equal(cure.outcome, 'not-done'); assert.ok(!('again' in cure), 'nothing was run again, so nothing is said of an again');
  assert.doesNotMatch(out, /Typed it in Notes/); assert.match(out, /Could not press|could not|no document/i, out);
});
await provesAsync({ ...C, id: 'v6889.s9.0_3.a_cure_that_already_typed_is_not_followed_by_a_second_type', sourceRef: 'turn/deepTools.ts runDeepTool (redoes: none of the stopped kind)' }, async () => {
  reset(); const h = hands({ doc: false, pressMakes: true }), t = turn(), s = seat([NEW_NOTE, call('type_in_app', { text: 'milk and eggs', app: 'Notes' })]);
  await run(h, t, s, OPEN_TYPE, SAID_OPEN);
  assert.deepEqual(h.log.filter(x => /^(press|type):/.test(x)), ['type:Notes', 'press:Notes:File › New Note', 'type:Notes'], 'the brain\'s own type is the one that ran; LocAI adds none');
  assert.ok(!('again' in t.routes.map(r => r.deepTool).filter(Boolean).find(d => d.cure)!.cure));
});

/* ───────────── 4: a yes to her question is not read for a command ───────────── */
proves({ ...C, id: 'v6889.s9.0_4.answersHerQuestion_reads_her_last_reply_ends_mark_and_nothing_of_his_words', sourceRef: 'router/commandRead.ts answersHerQuestion' }, () => {
  const a = (t: string, id = 'a1'): Turn => ({ id, role: 'assistant', generatedText: t }), u = (t: string, id = 'u1'): Turn => ({ id, role: 'user', text: t });
  assert.equal(answersHerQuestion([u('Add it.'), a('Which day should I put it on?')]), true);
  assert.equal(answersHerQuestion([u('Add it.'), a('Which day should I put it on? ')]), true, 'trailing space');
  assert.equal(answersHerQuestion([a('Do you mean “Friday”?”'.replace('”?”', '?”'))]), true, 'a closing quote after the mark');
  assert.equal(answersHerQuestion([a('Done.')]), false); assert.equal(answersHerQuestion([]), false); assert.equal(answersHerQuestion(undefined), false); assert.equal(answersHerQuestion([u('Hello?')]), false, 'his own question mark is not hers');
  assert.equal(answersHerQuestion([a('Shall I?'), u('Yes.', 't-now')], 't-now'), true, 'his current turn, already in the history, is passed over');
  assert.equal(answersHerQuestion([a('Shall I?'), a('Done. I added it.', 'a2')]), false, 'only her last reply counts: she said something after');
  assert.equal(answersHerQuestion([{ id: 'a', role: 'assistant', generatedText: 'Shall I?', heardText: 'Shall I go ahead.' }]), false, 'what he heard is what she said');
  assert.equal(answersHerQuestion([{ id: 'x', role: 'system' } as never, a('Shall I?')]), true, 'a system line in front is passed over by the loop only after an assistant');
  // v6.9 s6: an offer of more is no question; `turnsBefore` made this rule work in the app.
  for (const t of ['Done. Anything else?', "Music is playing. What's next?", 'What else can I do for you, boss?', 'How can I help you today?']) assert.equal(answersHerQuestion([a(t)]), false, t);
  for (const t of ['What is the next step?', 'Shall I press Reserve?']) assert.equal(answersHerQuestion([a(t)]), true, t);
});
await provesAsync({ ...C, id: 'v6889.s9.0_4.a_yes_right_after_her_question_skips_the_read_and_the_deep_brain_answers_the_same_words_with_no_question_are_read', sourceRef: 'brains/hybridBrain.ts (answersHerQuestion, commandFirstSkipped)' }, async () => {
  const asked: Turn[] = [{ id: 'u0', role: 'user', text: 'Add a dentist visit.' }, { id: 'a0', role: 'assistant', generatedText: 'Which day should I put it on?' }];
  const statement: Turn[] = [{ id: 'u0', role: 'user', text: 'Add a dentist visit.' }, { id: 'a0', role: 'assistant', generatedText: 'I put it on Friday.' }];
  try {
    setArrangementForRun({ arrangement: 'deep-first', deepTools: true });
    for (const said of ['Yes.', 'Yes, make that change on this turn.']) {
      let reads = 0; const b = brainWith(async () => { reads++; return null; });
      const routes = await turnOf(b, said, asked);
      assert.equal(reads, 0, `"${said}" right after her question: the on-device read is never asked (it opened Messages and Calendar on his 12-19 run)`);
      assert.ok(routes.some(r => r.commandFirstSkipped === 'answers-her-question'), 'the route says why: ' + JSON.stringify(routes.map(r => Object.keys(r))));
      assert.ok(!routes.some(r => r.commandFirst), 'no read record'); assert.equal(b.deepSeen.length, 1, 'the deep brain answers'); assert.ok(!b.deepSeen[0]!.actExpected, 'no act was read');
      let readsPlain = 0; const p = brainWith(async () => { readsPlain++; return null; });
      const plain = await turnOf(p, said, statement);
      assert.equal(readsPlain, 1, `"${said}" with no question before it is read as today`); assert.ok(!plain.some(r => r.commandFirstSkipped));
      let readsFirst = 0; const f = brainWith(async () => { readsFirst++; return null; });
      await turnOf(f, said, []); assert.equal(readsFirst, 1, 'the first turn of a conversation is read');
    }
  } finally { setArrangementForRun(null as never); }
});

finishEvidenceSuite('v6889-s9-gate-0-act');
