// v6.8.8.9 session 6, Gate H (page side): her hands finish the job. The real mac/commands.ts (runSteps, runMacSteps, runReadCommands, closing lines),
// turn/deepTools.ts (runDeepTool, macCommandWhy) and hands/appHands.ts over stand-in deps (dispatch, typeIn, pressIn) and, for H4, over the REAL launcher
// (createTaiServices over a local http server) with the stand-in Senses (scripts/tai-native/fixture-senses.mjs, which reads hands-acts.mjs: house rule 22).
// Made-up text, no clock read. No Mac, no model, no network beyond loopback. $0.
// Proves:
//   H1 an open then a type with no app types in the app the open's result named (else the name asked); the open's failure leaves a type with no app;
//      each step has its ms, summed in the route; the steps card shows the opened app for such a step.
//   H2 a curable refusal (no-document, no-window, no-place, no-focused-field) gives the brain that made the call ONE more round: its words are not said,
//      its calls are taken, run with the opened app, at most three commands done in the turn; a second failure says what she tried and what stopped her
//      and never tells him to do it; sensitive-field, dialog and places-many are never sent back; with no turn tools there is no round; the on-device read's
//      hand-off returns `tried`.
//   H3 a dropped call's reason is on the route (`deepTool.notRunWhy`): the bad field, the limit, another kind first.
//   H4 a page that discards the insertion gets one value write and the read-back decides; the page-refused line.
//   rule 22: the stand-in's no-document/no-window lines equal hands-acts.mjs's.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { runDeepTool, macCommandWhy, type DeepToolCall, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { runMacCommands, runMacSteps, runReadCommands, curableStep, cureLine, triedLine, appOfStep, resetMacCommandsForTests, MAC_CHAIN_MAX, type MacCommandDeps, type Step } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { typeInApp, setTypingChoice, setPressingChoice, resetAppHandsForTests, type HandsTypingReady } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { setTimersTransportForTests, resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { HANDS_CURABLE_CODES, HANDS_READY_CODES, handsNotReadyLine, handsCureClause } from '../../scripts/tai-native/hands-acts.mjs';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000;
const TYPED = 'session six works';
const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ id: `c-${name}-${Math.abs(JSON.stringify(args).length)}`, name, arguments: JSON.stringify(args) });
const ready = (code: string): HandsTypingReady => ({ ready: code, role: 'AXList', places: 0, visited: 3, walkMs: 5, cutShort: false, byTime: false });

/** Stand-in hands: TextEdit with or without a document; pressing File › New makes one only when `pressMakes`. Records each call. */
function hands(o: { pressMakes?: boolean; refuse?: string; doc?: boolean } = {}) {
  let doc = o.doc === true;
  const log: string[] = [], typedApps: Array<string | null> = [];
  const deps: MacCommandDeps = {
    dispatch: (async (req: { id: string }) => { log.push(`dispatch:${req.id}`); return { status: 'ran', result: { value: { opened: true, app: 'TextEdit' } } }; }) as never,
    snapshot: (async () => ({ entries: [] })) as never, now: () => T0,
    typeIn: (async (app: string | null, text: string) => {
      log.push(`type:${app}`); typedApps.push(app);
      if (o.refuse) return { line: `${handsNotReadyLine(o.refuse, app ?? 'TextEdit')} Nothing was typed.`, outcome: 'refused', ready: ready(o.refuse) };
      return doc ? { line: `Typed it in ${app}.`, outcome: 'done' }
        : { line: `${handsNotReadyLine('no-document', app ?? 'Finder')} Nothing was typed.`, outcome: 'refused', ready: ready('no-document') };
    }) as never,
    pressIn: (async (app: string | null, control: string) => { log.push(`press:${app}:${control}`); if (o.pressMakes !== false) doc = true; return { line: `Pressed “${control}” in ${app}.`, outcome: 'done' }; }) as never,
  };
  return { deps, log, typedApps };
}
/** A turn context with a seat's tool slot. */
function turn(withTools = true) {
  const routes: Array<Record<string, any>> = [], said: string[] = [];
  const context = { turnIndex: 1, origin: 'typed', currentTurnId: 'h6-1', sessionId: 's-h6', signal: new AbortController().signal, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); },
    ...(withTools ? { turnTools: { tools: [], rule: '', onCall: () => { throw new Error('the turn\'s own onCall must not be used in the cure round'); } } } : {}) } as unknown as TaiResponderContext;
  return { routes, said, context };
}
/** A seat whose respond makes `calls` through the context's tool slot and says words (which must never be said). */
function seat(calls: DeepToolCall[], words = 'Let me make a new document for you, please click File and New.') {
  const seen: TaiResponderContext[] = [], texts: string[] = [];
  const s = { source: 'pcc', label: 'seat', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (t: string, c: TaiResponderContext) => { if (c.didThis) return '';   /* s7 (Gate N, rule 19): her one sentence's request is not a round of this gate; it answers nothing, so LocAI's line is said */
    seen.push(c); texts.push(t); for (const x of calls) c.turnTools?.onCall(x); c.onText?.(words); return words; } } as unknown as TaiResponder;
  return { s, seen, texts };
}
const deepRun = (h: ReturnType<typeof hands>, t: ReturnType<typeof turn>, s: ReturnType<typeof seat>, calls: DeepToolCall[], extra: Partial<DeepToolDeps> = {}, said = 'Open TextEdit, make a new document and type session six works.') =>
  runDeepTool({ text: said, words: '', calls, context: t.context, seat: s.s, deps: { macSteps: ((cmds, c, by, _d, seed) => runMacSteps(cmds, c, by, h.deps, seed)) as never, browsers: () => [], ...extra } });
const deepOf = (t: ReturnType<typeof turn>) => t.routes.map(r => r.deepTool).filter(Boolean);
const OPEN_TYPE = [call('open_app', { name: 'TextEdit' }), call('type_in_app', { text: TYPED })];
const CURE = [call('press_in_app', { control: 'File › New', app: 'TextEdit' }), call('type_in_app', { text: TYPED, app: 'TextEdit' })];
const reset = () => { resetMacCommandsForTests(); resetAppHandsForTests(); resetTimersForTests(); resetWorkForTests(); setTypingChoice('free'); setPressingChoice('free'); };   // reset makes his typing and pressing pills "Ask first" again: these runs are "On her own"

/* ── H1 ── */
await provesAsync({ ...C, id: 'v6889.s6.h1.open_then_type_with_no_app_types_in_the_app_the_open_result_named_and_each_step_has_its_ms', sourceRef: 'mac/commands.ts runSteps (openedApp), say (steps[].ms, macCommand.ms)' }, async () => {
  reset(); setTypingChoice('free');
  const h = hands({ doc: true });
  let clock = T0; const deps: MacCommandDeps = { ...h.deps, now: () => (clock += 50) };
  const t = turn(false);
  const open: MacCommand = { kind: 'open_app', name: 'textedit' }, type: MacCommand = { kind: 'type_text', app: null, text: TYPED };
  const out = await runMacCommands([open, type], t.context, 'conductor', deps);
  assert.deepEqual(h.typedApps, ['TextEdit'], 'the open\'s result named TextEdit (the name asked was "textedit"), and the type with no app went there, not to the front app');
  assert.match(out, /Typed it in TextEdit\./);
  const mc = t.routes.at(-1)!.macCommand, steps = mc.steps as Array<{ cmd: MacCommand; ms?: number }>;
  assert.equal((steps[1]!.cmd as Extract<MacCommand, { kind: 'type_text' }>).app, 'TextEdit', 'the step\'s record names the app it typed in');
  for (const s of steps) assert.ok(Number.isFinite(s.ms) && s.ms! >= 0, 'each step has its ms');
  assert.equal(mc.ms, steps.reduce((n, s) => n + s.ms!, 0), 'the route holds their sum');
});
await provesAsync({ ...C, id: 'v6889.s6.h1.an_open_that_did_not_finish_leaves_a_type_with_no_app_and_a_named_app_is_kept', sourceRef: 'mac/commands.ts runSteps' }, async () => {
  reset(); setTypingChoice('free');
  const h = hands(), bad: MacCommandDeps = { ...h.deps, dispatch: (async () => ({ status: 'failed', reason: 'nope', error: new Error('no such app') })) as never };
  await runMacCommands([{ kind: 'open_app', name: 'TextEdit' }, { kind: 'type_text', app: null, text: TYPED }], turn(false).context, 'conductor', bad);
  assert.deepEqual(h.typedApps, [], 'a failed open stops the chain: the type is not sent anywhere');
  reset(); setTypingChoice('free'); const h2 = hands();
  await runMacCommands([{ kind: 'open_app', name: 'TextEdit' }, { kind: 'type_text', app: 'Notes', text: TYPED }], turn(false).context, 'conductor', h2.deps);
  assert.deepEqual(h2.typedApps, ['Notes'], 'a type that names its app keeps it');
});
await provesAsync({ ...C, id: 'v6889.s6.h1.the_steps_card_shows_the_opened_app_for_a_type_with_no_app', sourceRef: 'mac/commands.ts runSteps (shown)' }, async () => {
  reset(); setTypingChoice('ask');
  const h = hands(), cards: Array<Record<string, any>> = [];
  const review = (async (q: { args: Record<string, any> }) => { cards.push(q.args); return { approved: true, args: q.args }; }) as never;
  await runMacCommands([{ kind: 'open_app', name: 'TextEdit' }, { kind: 'type_text', app: null, text: TYPED }], turn(false).context, 'conductor', { ...h.deps, review });
  assert.equal(cards.length, 1, 'one card for the turn\'s steps'); assert.deepEqual(cards[0]!.steps.map((s: { act: string; app: string }) => [s.act, s.app]), [['open', 'TextEdit'], ['type', 'TextEdit']]);
  setTypingChoice('free');
});

/* ── H2 ── */
await provesAsync({ ...C, id: 'v6889.s6.h2.a_no_document_refusal_gives_the_brain_one_more_round_its_words_are_not_said_and_its_press_and_type_run', sourceRef: 'turn/deepTools.ts runDeepTool (cure round); mac/commands.ts runMacSteps, curableStep, cureLine' }, async () => {
  reset(); const h = hands({ pressMakes: true }), t = turn(), s = seat(CURE);
  const out = await deepRun(h, t, s, OPEN_TYPE);
  assert.deepEqual(h.log.filter(x => !x.startsWith('dispatch')), ['type:TextEdit', 'press:TextEdit:File › New', 'type:TextEdit'], 'the type was refused, then her round\'s press and type ran');
  assert.equal(s.seen.length, 1, 'the seat is asked once more, not twice');
  const c = s.seen[0]!;
  assert.match(String(c.tried), /TextEdit had no document open, so nothing was typed\./, 'it is told the code in one plain clause');
  assert.match(String(c.tried), /one more round/); assert.equal(c.afterTool, true); assert.equal(c.onRoute, undefined, 'its route is not written');
  assert.equal(t.said.length, 1, 'one thing was said: LocAI\'s line'); assert.equal(t.said[0], out);
  assert.ok(!t.said.join(' ').includes('click File and New') && !out.includes('click File and New'), 'her words are in neither what was said nor the line returned');
  assert.match(out, /Typed it in TextEdit\./); assert.doesNotMatch(out, /Nothing was typed/, 'the refused step is replaced by the round\'s result');
  const cure = deepOf(t).find(d => d.cure)!.cure;
  assert.deepEqual(cure, { code: 'no-document', asked: ['press_in_app', 'type_in_app'], ran: 2, outcome: 'done' });
  const steps = t.routes.filter(r => r.macCommand).at(-1)!.macCommand.steps as Array<{ cmd: MacCommand; outcome: string }>;
  assert.deepEqual(steps.map(x => [x.cmd.kind, x.outcome]), [['open_app', 'done'], ['press', 'done'], ['type_text', 'done']], 'the route holds the steps that were done, each once');
});
await provesAsync({ ...C, id: 'v6889.s6.h2.a_second_failure_says_what_she_tried_and_what_stopped_her_and_asks_nothing_of_him_and_there_is_only_one_extra_round', sourceRef: 'turn/deepTools.ts runDeepTool; mac/commands.ts triedLine' }, async () => {
  reset(); const h = hands({ pressMakes: false }), t = turn(), s = seat(CURE);
  const out = await deepRun(h, t, s, OPEN_TYPE);
  assert.equal(s.seen.length, 1, 'one extra round only'); assert.equal(h.log.filter(x => x.startsWith('type:')).length, 2, 'two type attempts in all: the first and her round\'s; never a third');
  assert.match(out, /^I opened TextEdit and pressed “File › New”, but I could not type there: TextEdit has no document open\./, out);
  assert.doesNotMatch(out, /ask again|make a new one|click where|try again/i, 'it does not tell him to do it');
  assert.equal(deepOf(t).find(d => d.cure)!.cure.outcome, 'not-done');
  assert.ok(t.said.every(x => !/click File/.test(x)), 'her words are never said');
});
await provesAsync({ ...C, id: 'v6889.s6.h2.a_seat_that_makes_no_call_leaves_what_she_tried_and_the_round_is_not_repeated', sourceRef: 'turn/deepTools.ts runDeepTool' }, async () => {
  reset(); const h = hands(), t = turn(), s = seat([]), out = await deepRun(h, t, s, OPEN_TYPE);
  assert.equal(s.seen.length, 1); assert.deepEqual(deepOf(t).find(d => d.cure)!.cure, { code: 'no-document', asked: [], ran: 0, outcome: 'no-call' });
  assert.match(out, /^I opened TextEdit, but I could not type there: TextEdit has no document open\./); assert.doesNotMatch(out, /ask again|make a new one/i);
  assert.equal(h.log.filter(x => x.startsWith('type:')).length, 1, 'nothing more was tried');
});
await provesAsync({ ...C, id: 'v6889.s6.h2.at_most_three_commands_are_done_in_the_turn_calls_that_are_not_mac_commands_are_ignored_and_a_repeat_runs_once', sourceRef: 'turn/deepTools.ts runDeepTool (MAC_CHAIN_MAX minus steps done)' }, async () => {
  assert.equal(MAC_CHAIN_MAX, 3);
  reset(); const h = hands({ pressMakes: true }), t = turn();
  const s = seat([call('look_up', { query: 'x' }), CURE[0]!, CURE[0]!, CURE[1]!, call('press_in_app', { control: 'File › Save', app: 'TextEdit' })]);
  await deepRun(h, t, s, OPEN_TYPE);
  const done = h.log.filter(x => /^(press|type):/.test(x));
  assert.deepEqual(done, ['type:TextEdit', 'press:TextEdit:File › New', 'type:TextEdit'], 'the open leaves room for two more: the press (its repeat is the same command, once) and the type; the save press after them is cut, and look_up is no Mac command');
  const doneSteps = (t.routes.filter(r => r.macCommand).at(-1)!.macCommand.steps as Array<{ outcome: string }>).filter(x => x.outcome === 'done').length;
  assert.equal(doneSteps, MAC_CHAIN_MAX, 'three done in all, never more');
});
await provesAsync({ ...C, id: 'v6889.s6.h2.sensitive_field_dialog_and_places_many_are_never_sent_back_and_with_no_turn_tools_there_is_no_round', sourceRef: 'mac/commands.ts curableStep; turn/deepTools.ts runDeepTool' }, async () => {
  for (const code of ['sensitive-field', 'dialog', 'places-many']) {
    reset(); const h = hands({ refuse: code }), t = turn(), s = seat(CURE), out = await deepRun(h, t, s, OPEN_TYPE);
    assert.equal(s.seen.length, 0, `${code}: the brain is not asked`); assert.equal(h.log.filter(x => x.startsWith('press:')).length, 0, `${code}: nothing pressed`); assert.ok(!deepOf(t).some(d => d.cure), code);
    assert.ok(out.length > 0, code);
  }
  reset(); const h = hands(), t = turn(false), s = seat(CURE), out = await deepRun(h, t, s, OPEN_TYPE);
  assert.equal(s.seen.length, 0, 'no turn tools: no round'); assert.match(out, /TextEdit has no document open\. Nothing was typed\./);
  for (const c of ['sensitive-field', 'dialog', 'places-many']) assert.equal(curableStep([{ cmd: { kind: 'type_text', app: 'TextEdit', text: 'x' }, line: 'x', outcome: 'not-done', hands: ready(c) } as Step]), null, c);
  for (const c of HANDS_CURABLE_CODES) assert.ok(curableStep([{ cmd: { kind: 'type_text', app: 'TextEdit', text: 'x' }, line: 'x', outcome: 'not-done', hands: ready(c) } as Step]), c);
});
proves({ ...C, id: 'v6889.s6.h2.cureLine_and_triedLine_are_pure_what_the_brain_is_told_and_what_she_says_she_tried', sourceRef: 'mac/commands.ts cureLine, triedLine, appOfStep' }, () => {
  const open: Step = { cmd: { kind: 'open_app', name: 'textedit' }, line: 'TextEdit is open.', outcome: 'done', openedApp: 'TextEdit' };
  const typeStep: Step = { cmd: { kind: 'type_text', app: null, text: 'x' }, line: 'TextEdit has no document open. Nothing was typed.', outcome: 'not-done', hands: ready('no-document') };
  assert.equal(appOfStep([open, typeStep], typeStep), 'TextEdit', 'the app of a step that names none is the one opened');
  const told = cureLine([open, typeStep], typeStep);
  assert.ok(told.includes(handsCureClause('no-document', 'TextEdit')), 'the clause is the one rule\'s'); assert.match(told, /one more round/); assert.match(told, /words in that round are not said/);
  assert.equal(triedLine([open, typeStep]), 'I opened TextEdit, but I could not type there: TextEdit has no document open. Nothing was typed.');
  const press: Step = { cmd: { kind: 'press', app: 'TextEdit', control: 'File › New' }, line: 'Pressed.', outcome: 'done' };
  assert.equal(triedLine([open, press, typeStep]), 'I opened TextEdit and pressed “File › New”, but I could not type there: TextEdit has no document open. Nothing was typed.');
  assert.equal(triedLine([open]), 'TextEdit is open.', 'nothing stopped: the lines as they are');
});
await provesAsync({ ...C, id: 'v6889.s6.h2.the_on_device_reads_hand_off_returns_tried_for_a_curable_code_and_not_for_the_others', sourceRef: 'mac/commands.ts runReadCommands (curableStep → tried)' }, async () => {
  reset(); const h = hands(), t = turn();
  const r = await runReadCommands([{ kind: 'open_app', name: 'TextEdit' }, { kind: 'type_text', app: null, text: TYPED }], t.context, h.deps);
  assert.match(String(r.tried), /TextEdit had no document open, so nothing was typed\./); assert.match(String(r.tried), /one more round/);
  assert.equal(r.said, 'TextEdit is open.', 'what ran before it is said; the refusal is not (the deep brain makes the round)');
  assert.deepEqual(t.said, ['TextEdit is open.']);
  reset(); const h2 = hands({ refuse: 'dialog' }), t2 = turn();
  const r2 = await runReadCommands([{ kind: 'type_text', app: 'TextEdit', text: TYPED }], t2.context, h2.deps);
  assert.equal(r2.tried, null, 'a dialog is not handed back'); assert.match(r2.said, /has a dialog open/);
});

/* ── H3 ── */
proves({ ...C, id: 'v6889.s6.h3.macCommandWhy_says_which_field_and_which_check_and_agrees_with_macCommandOf', sourceRef: 'turn/deepTools.ts macCommandWhy' }, () => {
  assert.deepEqual(macCommandWhy('open_app', { name: 'TextEdit' }), { cmd: { kind: 'open_app', name: 'TextEdit' } });
  const cases: Array<[string, Record<string, unknown>, RegExp]> = [['open_app', {}, /name/], ['type_in_app', { text: '  ' }, /text: empty/], ['press_in_app', {}, /control/], ['set_timer', { amount: 'x' }, /amount "x"/],
    ['control_media', { app: 'winamp', action: 'play' }, /app "winamp" is not one of/], ['control_media', { app: 'music', action: 'stop' }, /action "stop" is not one of/], ['on_this_mac', { kind: 'telepathy' }, /kind "telepathy" is not one of/], ['run_shortcut', {}, /shortcut/]];
  for (const [name, args, why] of cases) { const r = macCommandWhy(name, args, 'x'); assert.equal(r.cmd, null, name); assert.match(String(r.why), why, name); }
});
await provesAsync({ ...C, id: 'v6889.s6.h3.a_dropped_call_has_its_reason_on_the_route_the_limit_and_another_kind_first', sourceRef: 'turn/deepTools.ts runDeepTool (deepTool.notRunWhy)' }, async () => {
  const run = async (calls: DeepToolCall[]) => { reset(); const t = turn(false), h = hands(); await deepRun(h, t, seat([]), calls); return deepOf(t).find(d => d.notRun)!; };
  const bad = await run([call('open_app', { name: 'TextEdit' }), call('set_timer', { amount: 'soon' })]);
  assert.deepEqual(bad.notRun, ['set_timer']); assert.equal(bad.notRunWhy.length, 1); assert.equal(bad.notRunWhy[0].name, 'set_timer'); assert.match(bad.notRunWhy[0].why, /amount "soon"/);
  const empty = await run([call('open_app', { name: 'TextEdit' }), call('type_in_app', { text: ' ' })]); assert.match(empty.notRunWhy[0].why, /text: empty/);
  const over = await run([call('open_app', { name: 'A' }), call('open_app', { name: 'B' }), call('open_app', { name: 'C' }), call('open_app', { name: 'D' })]);
  assert.deepEqual(over.notRunWhy, [{ name: 'open_app', why: `more than ${MAC_CHAIN_MAX} Mac commands on one turn` }]);
  const first = await run([call('look_up', { query: 'tea' }), call('open_app', { name: 'TextEdit' })], );
  assert.match(first.notRunWhy[0].why, /only one kind of tool runs on a turn, and look_up came first/);
  for (const d of [bad, empty, over, first]) assert.ok(d.notRunWhy.length <= 4 && d.notRunWhy.every((w: { name: string; why: string }) => w.name.length <= 40 && w.why.length > 0));
});
await provesAsync({ ...C, id: 'v6889.s6.h3.the_dropped_calls_reason_goes_to_the_brain_in_the_cure_round', sourceRef: 'turn/deepTools.ts runDeepTool (clause: Not run before)' }, async () => {
  reset(); const h = hands({ pressMakes: true }), t = turn(), s = seat(CURE);
  await deepRun(h, t, s, [...OPEN_TYPE, call('set_timer', { amount: 'soon' })].slice(0, 3));
  assert.match(String(s.seen[0]!.tried), /Not run before: set_timer \(amount "soon"/);
});

/* ── H4, through the real launcher over the stand-in Senses (rule 22) ── */
interface Native { key: string; args: Record<string, any> }
async function withLauncher<T>(behave: string[], body: (L: { keys: () => string[] }) => Promise<T>): Promise<T> {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1', ...(behave.length ? { LOCAI_TAI_NATIVE_FIXTURE_BEHAVE: behave.join(',') } : {}) };
  const tai = createTaiServices({ selfRoot: process.cwd(), envValue: (k: string) => env[k], platform: 'linux' });
  const server = createServer(async (req, res) => { const url = new URL(req.url || '/', 'http://127.0.0.1'); const json = (c: number, b: unknown) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); }; if (!(await tai.handle(url, req, json, res))) json(404, {}); });
  server.keepAliveTimeout = 0; await new Promise<void>(r => server.listen(0, '127.0.0.1', () => r()));
  const port = (server.address() as { port: number }).port, native: Native[] = [];
  const direct = (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init);
  setNativeTransportForTests((async (input: string, init?: RequestInit) => {
    const path = String(input).replace(/^\/launcher/, '');
    if (path === '/tai/native/invoke' && init?.body) { const b = JSON.parse(String(init.body)) as { module: string; op: string; args?: Record<string, any> }; native.push({ key: `${b.module}.${b.op}`, args: b.args ?? {} }); }
    return direct(path, init);
  }) as typeof fetch);
  setActivityTransportForTests(((input: string, init?: RequestInit) => direct(String(input).replace(/^\/launcher/, ''), init)) as typeof fetch);
  setTimersTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);
  try { return await body({ keys: () => native.map(n => n.key) }); }
  finally { setNativeTransportForTests(null); setActivityTransportForTests(null); setTimersTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
}
const MADE = 'made-up milk and eggs.';
await withLauncher(['page-discards-insert'], async L => {
  await provesAsync({ ...C, id: 'v6889.s6.h4.a_page_that_discards_the_insertion_gets_one_value_write_and_the_read_back_decides_it_is_done', sourceRef: 'appHands.ts typeInApp; HandsExecutor.swift insert (value write); stand-in behave page-discards-insert' }, async () => {
    reset(); setTypingChoice('free');
    const r = await typeInApp('TextEdit', MADE, { turnId: 'h', sessionId: 's' }, { pauseMs: 0 });
    assert.equal(r.outcome, 'done', r.line); assert.match(r.line, /Typed it in TextEdit\./);
    assert.equal(L.keys().filter(k => k === 'handsExecutor.insert').length, 1, 'one insert call: the value write is made inside it, once, never a second call');
  });
});
await withLauncher(['page-refuses-text'], async L => {
  await provesAsync({ ...C, id: 'v6889.s6.h4.a_page_that_takes_neither_says_the_page_did_not_take_the_text', sourceRef: 'appHands.ts typeInApp (pageRefused); stand-in behave page-refuses-text' }, async () => {
    reset(); setTypingChoice('free');
    const r = await typeInApp('TextEdit', MADE, { turnId: 'h', sessionId: 's' }, { pauseMs: 0 });
    assert.notEqual(r.outcome, 'done'); assert.equal(r.line, "TextEdit's page did not take the text.", r.line);
    assert.equal(L.keys().filter(k => k === 'handsExecutor.insert').length, 1, 'still one insert call');
  });
});
await withLauncher(['read-back-misses'], async () => {
  await provesAsync({ ...C, id: 'v6889.s6.h4.a_read_back_that_missed_with_no_value_write_keeps_the_old_line', sourceRef: 'appHands.ts typeInApp' }, async () => {
    reset(); setTypingChoice('free');
    const r = await typeInApp('TextEdit', MADE, { turnId: 'h', sessionId: 's' }, { pauseMs: 0 });
    assert.notEqual(r.line, "TextEdit's page did not take the text.", 'the page line is only for a page whose one value write was also not read back');
  });
});

/* ── rule 22: the stand-in obeys the same codes ── */
for (const behave of ['no-document', 'no-window']) await withLauncher([behave], async L => {
  await provesAsync({ ...C, id: `v6889.s6.h2.rule22.stand_in_${behave.replace('-', '_')}_refuses_with_the_one_rules_line_and_a_curable_code`, sourceRef: `fixture-senses.mjs behave ${behave}; hands-acts.mjs handsNotReadyLine, HANDS_CURABLE_CODES` }, async () => {
    reset(); setTypingChoice('free');
    const t = turn(false), out = await runMacCommands([{ kind: 'type_text', app: 'TextEdit', text: TYPED }], t.context, 'conductor', {});
    const hands = t.routes.at(-1)!.macCommand.hands;
    // no-document refuses at the lease with its code (the step the page can hand back); an app with no window at all is refused one step earlier, at the find (hands.target), by its plain line: the same line, no code.
    if (behave === 'no-document') assert.ok(hands && (HANDS_READY_CODES as readonly string[]).includes(hands.ready) && (HANDS_CURABLE_CODES as readonly string[]).includes(hands.ready), `${behave}: ready ${hands?.ready}`);
    assert.ok(out.startsWith(handsNotReadyLine(hands?.ready ?? behave, 'TextEdit')), out); assert.doesNotMatch(out, /make a new one|ask again/i);
    assert.ok(!L.keys().includes('handsExecutor.insert'), 'nothing was typed');
  });
});

/* ── source checks (Swift is not compiled here) ── */
provesStatic({ ...C, id: 'v6889.s6.h.source.handsInsert_returns_where_it_went_in_one_value_write_at_most_and_the_wait_ends_early_with_no_document', sourceRef: 'SOURCE ONLY, not a run: HandsFront.swift handsInsert, handsValueSplice, the ready wait; HandsExecutor.swift insert' }, () => {
  const read = (f: string) => readFileSync(`scripts/tai-native/Senses/${f}`, 'utf8');
  const front = read('HandsFront.swift'), executor = read('HandsExecutor.swift');
  assert.match(front, /func handsInsert\([^)]*\) -> \(code: AXError, readBack: Bool, before: String, at: Int\)/, 'SOURCE ONLY: the insert hands back where it went in');
  assert.match(front, /func handsValueSplice\(/, 'SOURCE ONLY: the value write is its own function');
  assert.equal(executor.split('handsValueSplice(').length - 1, 1, 'SOURCE ONLY: one call site: never a second write');
  for (const k of ['valueWrite', 'valueWriteAxCode', 'valueWriteReadBack']) assert.ok(executor.includes(`"${k}"`), `SOURCE ONLY: the numbers carry ${k}`);
  assert.match(executor, /lease\.ownerInputs == self\.observations\.ownerInputCount/, 'SOURCE ONLY: his input since the first write stops the second');
  assert.match(front, /if !walk\.cutShort && !walk\.hasDocument \{ ready\.role = f\.role; ready\.why = f\.why; break \}/, 'SOURCE ONLY (H6, s7 H1): the wait for a field ends early when a whole place walk met no text area and no place');
  assert.ok(!front.includes('handsHasDocument'), 'SOURCE ONLY: the quick look is gone');
});
proves({ ...C, id: 'v6889.s6.h2.the_swift_no_document_line_equals_the_rules_and_never_tells_him_to_make_one', sourceRef: 'HandsFront.swift handsNotReadyLine; hands-acts.mjs handsNotReadyLine (source text)' }, () => {
  const front = readFileSync('scripts/tai-native/Senses/HandsFront.swift', 'utf8');
  const m = /case "no-document": return "((?:[^"\\]|\\.)*)"/.exec(front);
  assert.ok(m, 'the Swift line is found'); assert.equal(m![1]!.replace(/\\\(name\)/g, 'TextEdit'), handsNotReadyLine('no-document', 'TextEdit'));
  assert.doesNotMatch(m![1]!, /make a new one|ask again/i);
});

finishEvidenceSuite('v6889-s6-gate-h');
