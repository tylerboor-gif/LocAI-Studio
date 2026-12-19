// v6.8.8.9 session 7, Gate N: she says what she did in her own words. The real mac/herWords.ts and mac/commands.ts (runMacCommands, runReadCommands),
// turn/deepTools.ts (runDeepTool) and brains/hybridBrain.ts (createHybridBrain, phraserFor) over stand-in dispatch deps and stand-in seats (the TaiResponder
// contract: what the seat is sent is read on the context it receives, rule 22), with qwenTurnNote proving the slot reaches the local model's note.
// Made-up names, no clock read for content. No Mac, no model, no network. $0.
// Proves: 1 a done command is said in the stand-in's words, the receipt is in the route's steps, said 'hers', the stand-in asked once with didThis, no tools;
//   2 a time/number/day not in the receipt, a name not in the receipt or his sentence: LocAI's line, said 'locai' with why; 3 a late and an empty sentence: LocAI's
//   line, the wait past the receipt about the bound; 4 a refused write: LocAI's line, her request aborted, her words unused; 5 hybrid: Apple's cloud seat and a
//   read command -> the on-device (Apple) stand-in asked, no cloud request; the local seat -> the local stand-in; 6 checkHerSentence pure; deep tool: the seat that
//   made the call is the phraser, a curable refusal stops her request; time_left is never phrased; no phraseDone: nothing asked.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { checkHerSentence, didThisLine, seatPhraser, herOrLocai, askHer, HER_WORDS_BOUND_MS } from '../../src/utils/tai/mac/herWords';
import { runMacCommands, runReadCommands, runMacSteps, resetMacCommandsForTests, askHerFor, doingWhat, type MacCommandDeps } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
import { createHybridBrain } from '../../src/utils/tai/brains/hybridBrain';
import { createTypedRouter, type Decide, type Facts } from '../../src/utils/tai/router/router';
import { READ_KINDS, type CommandAsk, type CommandAskTools } from '../../src/utils/tai/router/commandRead';
import { qwenTurnNote } from '../../src/utils/tai/qwenResponder';
import { PERSONA_RECORD } from '../../src/utils/tai/personaRecord';
import { resetAppHandsForTests, setTypingChoice, setPressingChoice } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const OPEN: MacCommand = { kind: 'open_app', name: 'TextEdit' };
const TYPE: MacCommand = { kind: 'type_text', text: 'milk and eggs', app: 'TextEdit' } as never;
const ASKED = 'Open TextEdit for me.';
const reset = () => { resetMacCommandsForTests(); resetAppHandsForTests(); resetTimersForTests(); resetWorkForTests(); setTypingChoice('free'); setPressingChoice('free'); };

const deps = (o: { refuse?: boolean } = {}): MacCommandDeps => ({
  dispatch: (async () => ({ status: 'ran', result: { value: { opened: true, app: 'TextEdit' } } })) as never,
  snapshot: (async () => ({ entries: [] })) as never, now: () => T0,
  typeIn: (async (app: string | null) => o.refuse ? { line: `There is no document open in ${app}. Nothing was typed.`, outcome: 'refused', ready: { ready: 'no-document', role: 'AXList', places: 0, visited: 3, walkMs: 5, cutShort: false, byTime: false } } : { line: `Typed it in ${app}.`, outcome: 'done' }) as never,
  pressIn: (async () => ({ line: 'Pressed.', outcome: 'done' })) as never,
});
/** A stand-in brain: records the context of each request; answers `say` after `delayMs` (or throws when `say` is null); sees its signal abort. */
function standIn(say: string | null, delayMs = 0) {
  const seen: Array<{ text: string; c: TaiResponderContext }> = []; const aborted: boolean[] = [];
  const s = { source: 'stand-in', label: 'stand-in', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (text: string, c: TaiResponderContext) => {
    seen.push({ text, c });
    await new Promise<void>((res, rej) => { const t = setTimeout(res, delayMs); c.signal?.addEventListener('abort', () => { clearTimeout(t); aborted.push(true); rej(new Error('aborted')); }, { once: true }); });
    if (say === null) throw new Error('nothing'); return say; } } as unknown as TaiResponder;
  return { s, seen, aborted };
}
function turn(extra: Record<string, unknown> = {}) {
  const routes: Array<Record<string, any>> = [], said: string[] = [];
  const base = { turnIndex: 1, origin: 'typed', currentTurnId: 'n-1', sessionId: 's-n', signal: new AbortController().signal, history: [], onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); }, ...extra } as unknown as TaiResponderContext;
  return { routes, said, base };
}
const withHer = (si: ReturnType<typeof standIn>, t: ReturnType<typeof turn>, asked = ASKED) => ({ ...t.base, phraseDone: { phrase: seatPhraser(si.s, asked, t.base), asked } }) as TaiResponderContext;
const mac = (t: ReturnType<typeof turn>) => t.routes.map(r => r.macCommand).filter(Boolean).at(-1);

/* ── 1: said in her words, the receipt kept, one ask, no tools ── */
await provesAsync({ ...C, id: 'v6889s7.n1.a_done_command_is_said_in_the_stand_ins_words_with_the_receipt_on_the_route_and_one_ask_with_didThis_and_no_tools', sourceRef: 'mac/commands.ts runMacCommands (askHerFor, sayHersOrLocai, say), herWords.ts seatPhraser' }, async () => {
  reset();
  const si = standIn('TextEdit is open for you.'), t = turn(), ctx = withHer(si, t);
  const line = await runMacCommands([OPEN], ctx, 'owner-intent', deps());
  assert.equal(line, 'TextEdit is open for you.'); assert.deepEqual(t.said, [line], 'her sentence is said once; nothing of it was streamed earlier');
  const m = mac(t); assert.equal(m.said, 'hers'); assert.equal(m.saidWhy, undefined); assert.equal(typeof m.herMs, 'number'); assert.equal(typeof m.herWaitMs, 'number');
  assert.equal(m.steps.length, 1); assert.equal(m.steps[0].outcome, 'done'); assert.match(m.steps[0].line, /TextEdit is open/, 'LocAI\'s own receipt is on the route');
  assert.equal(si.seen.length, 1, 'asked once');
  const c = si.seen[0]!.c;
  assert.equal(si.seen[0]!.text, ASKED, 'his sentence');
  assert.equal(c.didThis, didThisLine(doingWhat([OPEN])), 'the slot names what LocAI is doing'); assert.match(String(c.didThis), /Open TextEdit\./);
  assert.equal(c.turnTools, undefined, 'no tools'); assert.equal(c.phraseDone, undefined, 'it cannot ask again'); assert.equal(c.onRoute, undefined); assert.notEqual(c.onText, t.base.onText);
  // the slot reaches the local model's turn note (qwenResponder puts didThis in the note)
  assert.ok(qwenTurnNote({ now: 'Now.', didThis: c.didThis }).includes(String(c.didThis)));
});

/* ── 2: a sentence that says what the receipt does not ── */
await provesAsync({ ...C, id: 'v6889s7.n2.a_time_number_day_or_name_not_in_the_receipt_is_replaced_by_locais_line_and_recorded_with_why', sourceRef: 'herWords.ts checkHerSentence, herOrLocai; commands.ts say (said, saidWhy)' }, async () => {
  for (const [say, why] of [['TextEdit is open at 3:30.', /^number-not-in-receipt/], ['TextEdit is open for Tuesday.', /^day-not-in-receipt:tuesday/], ['TextEdit is open, and “Pages” too.', /^name-not-in-receipt/], ['Done. It is open. Enjoy it.', /^too-many-sentences/]] as const) {
    reset(); const si = standIn(say), t = turn(), line = await runMacCommands([OPEN], withHer(si, t), 'owner-intent', deps());
    assert.equal(line, 'TextEdit is open.', `LocAI's line for: ${say}`); const m = mac(t); assert.equal(m.said, 'locai'); assert.match(m.saidWhy, why); assert.deepEqual(t.said, [line]);
  }
});

/* ── 3: late and empty ── */
await provesAsync({ ...C, id: 'v6889s7.n3.a_late_sentence_and_an_empty_one_are_replaced_and_the_delay_past_the_receipt_is_about_the_bound_not_more', sourceRef: 'herWords.ts herOrLocai (HER_WORDS_BOUND_MS)' }, async () => {
  reset(); const late = standIn('TextEdit is open.', 5000), t = turn(), t0 = Date.now();
  const line = await runMacCommands([OPEN], withHer(late, t), 'owner-intent', deps()), took = Date.now() - t0;
  assert.equal(line, 'TextEdit is open.'); const m = mac(t); assert.equal(m.said, 'locai'); assert.equal(m.saidWhy, 'late');
  assert.ok(took >= HER_WORDS_BOUND_MS - 50 && took < HER_WORDS_BOUND_MS + 600, `about the bound, not more: ${took} ms`); assert.ok(m.herWaitMs >= HER_WORDS_BOUND_MS - 50 && m.herWaitMs < HER_WORDS_BOUND_MS + 600, `herWaitMs ${m.herWaitMs}`);
  assert.deepEqual(late.aborted, [true], 'her request is stopped when it is late');
  reset(); const empty = standIn('   '), t2 = turn(); const l2 = await runMacCommands([OPEN], withHer(empty, t2), 'owner-intent', deps());
  assert.equal(l2, 'TextEdit is open.'); assert.equal(mac(t2).said, 'locai'); assert.equal(mac(t2).saidWhy, 'empty');
  reset(); const bad = standIn(null), t3 = turn(); await runMacCommands([OPEN], withHer(bad, t3), 'owner-intent', deps()); assert.equal(mac(t3).saidWhy, 'failed');
});

/* ── 4: refusal ── */
await provesAsync({ ...C, id: 'v6889s7.n5.a_refused_write_is_locais_line_her_request_is_stopped_and_her_words_are_never_used', sourceRef: 'herWords.ts herOrLocai (not-done stops her); commands.ts runReadCommands (curable stop)' }, async () => {
  reset(); const si = standIn('I typed it for you.', 800), t = turn(), line = await runMacCommands([TYPE], withHer(si, t), 'owner-intent', deps({ refuse: true }));
  assert.match(line, /no document open/i); assert.doesNotMatch(line, /I typed it/); const m = mac(t); assert.equal(m.said, 'locai'); assert.equal(m.saidWhy, 'not-done'); assert.notEqual(m.steps[0].outcome, 'done');
  assert.equal(si.seen.length, 1); assert.deepEqual(si.aborted, [true], 'her request was aborted');
  assert.ok(!t.said.some(x => /I typed it/.test(x)), 'her words never reached the transcript');
  // the on-device read: a curable refusal goes back to the deep brain; her request is stopped
  reset(); const sr = standIn('I typed it for you.', 800), tr = turn(); const r = await runReadCommands([TYPE], withHer(sr, tr), deps({ refuse: true }));
  assert.ok(r.tried, 'handed on'); assert.deepEqual(sr.aborted, [true]); assert.ok(!tr.said.some(x => /I typed it/.test(x)));
  // no phraser, or a command whose line is the information: nothing is asked
  reset(); const t0 = turn(); await runMacCommands([OPEN], t0.base, 'owner-intent', deps()); assert.equal(mac(t0).said, undefined, 'no phraser: the record is as before');
  assert.equal(await askHerFor([{ kind: 'time_left' } as never], withHer(standIn('x'), turn())), null); assert.equal(await askHerFor([{ kind: 'read_window' } as never], withHer(standIn('x'), turn())), null);
});

/* ── 5: the seat that phrases (the real hybrid brain, router and runner hand-off; the runner is a stand-in that asks the phraser it is handed) ── */
const BASE = { intent: 'quick-fact', fast_lane_ok: true, needs_fresh_information: false, reasoning_depth: 'light', needs_frontier: false };
const yesOrNo: CommandAsk = async () => ({ values: { act: true }, ms: 3 });
const reader: CommandAskTools = async () => ({ calls: [{ name: 'open', arguments: { which: 'app', target: 'TextEdit', browser: 'default' } }], ms: 4, order: 'model' });
async function hybridRun(o: { localSeat: boolean }) {
  const appleSi = standIn('TextEdit is open.'), qwenSi = standIn('TextEdit is open.'), deepAsked: string[] = [], phrases: string[] = [];
  const apple = { prepare: async () => {}, prewarm: async () => {}, close: async () => {}, offeredToolNames: () => [], summarize: async () => ({ summary: '', ms: 0 }), lastReplyRef: () => ({ id: 'r' }), discardReply: () => {},
    respond: (t: string, c: TaiResponderContext) => (appleSi.s as any).respond(t, c) };
  // The seat is the private cloud (no localPhraser answer) or a local model (localPhraser returns the local stand-in as phraser): both exactly as createDeepSeat.localPhraser decides.
  const qwen: Record<string, unknown> = { source: 'qwen-local', label: 'q', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, respond: async () => { deepAsked.push('deep'); return 'x'; },
    localPhraser: (text: string, c: TaiResponderContext) => o.localSeat ? seatPhraser(qwenSi.s, text, c) : null };
  const brain = createHybridBrain({ qwen: qwen as never, apple: apple as never, route: createTypedRouter({ decide: (async () => ({ values: BASE, ms: 1 })) as Decide, facts: (async () => ({ values: { request: 'none' }, ms: 1 })) as Facts,
      command: { commandRead: () => 'simple', ask: () => yesOrNo, askTools: () => reader, kinds: () => READ_KINDS, appFound: () => true, shortcutNames: () => [] }, rules: async () => ({ rules: [] }) as never, record: () => {} }), hub: null,
    localBrain: (() => ({ preference: 'automatic', windowBasis: 'runtime-reported' })) as never, qwenHeadStart: () => false, assists: false, decisionHoldMs: 0, lateDecisionCapMs: 0,
    macCommand: (async (_cmds: readonly MacCommand[], c: TaiResponderContext) => { const r = await c.phraseDone!.phrase('Open TextEdit.', new AbortController().signal), s = typeof r === 'string' ? r : r.text; phrases.push(s);   /* v6.8.8.9 s8 (0.2, rule 19): a phraser may return { text, why, shared } */ c.onText?.(s); return { said: s, tried: null }; }) as never } as never);
  await (brain as unknown as { prepare(s: AbortSignal): Promise<void> }).prepare(new AbortController().signal);
  const t = turn(), out = await (brain as unknown as TaiResponder).respond('Open TextEdit.', t.base);
  return { out, appleSi, qwenSi, deepAsked, phrases };
}
await provesAsync({ ...C, id: 'v6889s7.n6.with_apples_cloud_in_the_seat_the_on_device_stand_in_phrases_a_read_command_and_with_the_local_seat_the_local_stand_in_does', sourceRef: 'brains/hybridBrain.ts withPhraser/phraserFor; brains/deepSeat.ts localPhraser; brains/qwenBrain.ts' }, async () => {
  const cloud = await hybridRun({ localSeat: false });
  assert.deepEqual(cloud.phrases, ['TextEdit is open.']); assert.equal(cloud.out, 'TextEdit is open.');
  const mine = (si: ReturnType<typeof standIn>) => si.seen.filter(x => x.c.didThis);
  assert.equal(mine(cloud.appleSi).length, 1, `Apple on-device is asked, once (all Apple requests: ${cloud.appleSi.seen.length})`); assert.equal(cloud.qwenSi.seen.length, 0); assert.deepEqual(cloud.deepAsked, [], 'the deep seat (private cloud) is not asked, and no cloud request is made');
  const a = mine(cloud.appleSi)[0]!.c as any; assert.equal(a.light, true); assert.equal(a.toolScope, 'none'); assert.equal(a.turnTools, undefined); assert.match(String(a.didThis), /Open TextEdit\./);
  const local = await hybridRun({ localSeat: true });
  assert.equal(mine(local.qwenSi).length, 1, 'the local stand-in is asked'); assert.equal(mine(local.appleSi).length, 0, 'Apple is not asked to phrase'); assert.deepEqual(local.deepAsked, []);
  assert.equal(local.qwenSi.seen[0]!.c.turnTools, undefined); assert.match(String(local.qwenSi.seen[0]!.c.didThis), /Open TextEdit\./);
});

/* ── the deep brain's own call: the seat that made it says it ── */
await provesAsync({ ...C, id: 'v6889s7.n6.the_deep_brain_that_made_the_call_says_what_was_done_and_a_curable_refusal_stops_her_request', sourceRef: 'turn/deepTools.ts runDeepTool (askHerFor with seatPhraser(o.seat), sayHersOrLocai, ask.stop on a cure)' }, async () => {
  reset();
  const call = (name: string, args: Record<string, unknown>): DeepToolCall => ({ id: `c-${name}`, name, arguments: JSON.stringify(args) });
  const si = standIn('TextEdit is open for you.'), t = turn();
  const out = await runDeepTool({ text: ASKED, words: '', calls: [call('open_app', { name: 'TextEdit' })], context: t.base, seat: si.s, deps: { macSteps: ((cmds: any, c: any, by: any) => runMacSteps(cmds, c, by, deps())) as never, browsers: () => [] } });
  assert.equal(out, 'TextEdit is open for you.'); assert.equal(si.seen.length, 1); assert.equal(si.seen[0]!.c.turnTools, undefined); assert.match(String(si.seen[0]!.c.didThis), /Open TextEdit\./); assert.equal(mac(t).said, 'hers');
  // a curable refusal: the seat is asked for her cure round (with tools), her sentence request is stopped
  reset(); const slow = standIn('I typed it.', 900), t2 = turn({ turnTools: { tools: [], rule: '', onCall: () => {} } });
  const seatCalls: string[] = [];
  const seat2 = { ...slow.s, respond: async (tx: string, c: TaiResponderContext) => { if (c.didThis) return (slow.s as any).respond(tx, c); seatCalls.push('cure'); return 'ok'; } } as unknown as TaiResponder;
  const out2 = await runDeepTool({ text: 'Type milk and eggs in notes.', words: '', calls: [call('type_in_app', { text: 'milk and eggs', app: 'TextEdit' })], context: t2.base, seat: seat2, deps: { macSteps: ((cmds: any, c: any, by: any) => runMacSteps(cmds, c, by, deps({ refuse: true }))) as never, browsers: () => [] } });
  assert.deepEqual(slow.aborted, [true], 'her sentence request was stopped'); assert.doesNotMatch(out2, /I typed it/);
});

/* ── 6: the checks, pure ── */
proves({ ...C, id: 'v6889s7.n2.checkHerSentence_numbers_in_words_names_from_his_sentence_and_the_sentence_count', sourceRef: 'herWords.ts checkHerSentence' }, () => {
  const R = 'Set a timer for 5 minutes called tea.';
  assert.deepEqual(checkHerSentence('Your tea timer is running for five minutes.', R, 'Five minutes for tea.'), { ok: true, text: 'Your tea timer is running for five minutes.' }, 'numbers in words are numbers');
  assert.equal((checkHerSentence('Your tea timer is running for six minutes.', R, '') as any).why, 'number-not-in-receipt:6');
  assert.equal(checkHerSentence('It is set for 5 minutes.', R, '').ok, true);
  assert.equal((checkHerSentence('It is set for 5 minutes at 3 pm.', R, '') as any).ok, false);
  assert.equal(checkHerSentence('Done, “Tea” is running.', R, '').ok, true, 'a quoted name in the receipt');
  assert.equal(checkHerSentence('Done, “Soup” is running.', R, 'Start soup.').ok, true, 'a name from his own sentence');
  assert.equal((checkHerSentence('Done, “Soup” is running.', R, 'Start tea.') as any).why, 'name-not-in-receipt');
  assert.equal(checkHerSentence('It is open. Tea is on.', R, 'tea').ok, true, 'two sentences');
  assert.equal((checkHerSentence('It is open. Tea is on. Enjoy.', R, 'tea') as any).why, 'too-many-sentences', 'three are refused');
  assert.equal((checkHerSentence('x'.repeat(281), R, '') as any).why, 'too-long'); assert.equal((checkHerSentence('  ', R, '') as any).why, 'empty'); assert.equal((checkHerSentence('', R, '') as any).ok, false);
  assert.equal(checkHerSentence(`Done, ${PERSONA_RECORD.boss.name}.`, R, '').ok, true, 'his name');
  assert.equal(checkHerSentence('Done, Pages is open.', R, '').ok, false, 'a capitalised name mid-sentence not in the receipt');
  assert.equal(checkHerSentence('I set it. It is running for tonight.', R, '').ok, false, 'a day word not in the receipt');
});
await provesAsync({ ...C, id: 'v6889s7.n3.herOrLocai_without_an_ask_is_locais_line_and_the_bound_is_one_and_a_half_seconds', sourceRef: 'herWords.ts herOrLocai, askHer, HER_WORDS_BOUND_MS' }, async () => {
  assert.equal(HER_WORDS_BOUND_MS, 1500);
  assert.deepEqual(await herOrLocai(null, ['done'], 'Line.', ''), { line: 'Line.', said: 'locai', why: 'not-asked' });
  assert.equal(askHer(null, 'x'), null);
  const ask = askHer(async () => 'It is open.', 'Open TextEdit.'); const r = await herOrLocai(ask, ['done'], 'TextEdit is open.', ''); assert.equal(r.said, 'hers'); assert.equal(r.line, 'It is open.');
  const ask2 = askHer(async () => 'It is open.', 'x'); assert.equal((await herOrLocai(ask2, ['done', 'not-run'], 'L.', '')).why, 'not-done');
});

finishEvidenceSuite('v6889-s7-gate-n');
