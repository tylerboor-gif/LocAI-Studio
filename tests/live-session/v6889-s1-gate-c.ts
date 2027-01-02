// v6.8.8.9 session 1, Gate C (C1 to C6): Qwen in the deep seat uses her tools, as the private cloud does, behind his one switch "Qwen uses her
// tools (trial)". Proved at the engine's seam (house rule 22): the real turn path (brains/deepSeat.ts createDeepSeat over the real
// qwenResponder.ts, the local transport) and the body the local worker's fetch is handed. The stand-in launcher answers
// /launcher/tai/local/* as scripts/locai-qwen-worker.py does (status ready with a valid identity equal to the profile in
// scripts/local-models.json; NDJSON frames started, text, tool {id,name,arguments}, metrics, completed). What her calls reach is
// real: turn/deepTools.ts runDeepTool (calculate; look_up and read_calendar over stand-in readers; on_this_mac over the REAL launcher
// with the fixture Senses, its consent cards the real toolApproval cards). Made-up sentences, a fixed clock, no Mac, no model, no
// network beyond loopback. $0.
// Proves: C5 with the switch on and Deep brain Qwen, the local worker's request body carries `tools` (the short list, by name) and the
//   rule line; a `tool` frame for each of look_up, read_calendar, calculate and on_this_mac (open an app; type text) is run by LocAI
//   through runDeepTool with Qwen as the seat (the answer is a second, tool-less request to the same worker); typing shows its card
//   (the same card, args and provider as typing called any other way) and nothing is typed before his yes or after his no; opening an
//   app on "Ask first" waits for its card; the route records deepBrain qwen and carries deepTool; a tool that cannot run leaves her
//   words, or Qwen answers the turn again with no tools. C6 with the switch off the body and the prompt are byte for byte a request
//   made with no turnTools (no `tools` key, no rule line, the same history), the worker is asked once, and the warm read carries no
//   tools; with it on, Qwen picked or as the private cloud's understudy has them too (v6.8.8.11 s3), an image turn and a turn that carries a read get none.
//   C1 and C2 deepSeatNow is local, pcc or paid by setting; the local seat's tables and its switch's effect; qwenToolsOn reads only
//   a saved "on". C3 deepFirstReadyOf's truth table (switch off, on and ready, on with a blocked cloud, a paid model chosen) and
//   localSeatReadyOf. The warm read after a turn carries the tools that turn offered.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createTaiServices } from '../../scripts/locai-tai-services.mjs';
import { createDeepSeat, saveDeepBrain, localLoadingLine } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, qwenToolsOn, setQwenTools, localSeatReadyOf, readLocalSeatStatus } from '../../src/utils/tai/brains/localSeat';
import { deepSeatNow, deepToolsOn, turnArrangement, LOCAL_TRIAL, LIVE_DEEP_TOOLS, LIVE_TURN_ARRANGEMENT } from '../../src/utils/tai/router/intents';
import { deepFirstReadyOf } from '../../src/utils/tai/host';
import { setPaidChoice, resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
// v6.9.1 s1 (rule 19): the short list, its wordings and their rule lines are gone; every deep brain is offered the one list (spineTools) with one rule (SPINE_RULE), and calls by its names.
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';
import { calculatedLine, NOT_CALCULATED_LINE, type DeepToolDeps } from '../../src/utils/tai/turn/deepTools';
import { rangeOfDays } from '../../src/utils/tai/senses/hostFirst';
import { typeInApp, TYPING_REVIEW_TOOL, setTypingChoice, resetAppHandsForTests } from '../../src/utils/tai/hands/appHands';
import { resetMacCommandsForTests, APP_OPEN_CAPABILITY } from '../../src/utils/tai/mac/commands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { resetTimersForTests, setTimersTransportForTests } from '../../src/utils/tai/standing/timers';
import { setNativeTransportForTests, nativeCapabilities } from '../../src/utils/tai/nativeClient';
import { setActivityTransportForTests } from '../../src/utils/tai/activity/client';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests, setCapabilityAsksFirst } from '../../src/utils/tai/shortcutPrefs';
import { getPendingApprovals, settleApproval } from '../../src/utils/toolApproval';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning (never today)
const NOW = new Date(2031, 0, 6, 9, 0, 0);
const LIST = ['web', 'calendar', 'reminders_timers', 'mac_hands', 'memory', 'errand', 'wait'];   // the one list, with no look and no document
const TYPED = 'session one works.';

/* the profile the stand-in worker reports: the one in scripts/local-models.json, as the worker would (a valid identity) */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };

type Frame = Record<string, unknown>;
type Body = Record<string, any>;
const reply = (text: string): Frame[] => [{ type: 'text', text }];
const callFrame = (name: string, args: Record<string, unknown>, id = 'call_1'): Frame => ({ type: 'tool', id, name, arguments: JSON.stringify(args) });
/** The stand-in launcher for /launcher/tai/local/*: every path it is asked is kept; a generate is answered by `script(n, body)`. */
function localLauncher(script: (n: number, body: Body) => Frame[]) {
  const urls: string[] = [], gens: Body[] = [], primes: Body[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); urls.push(path); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { primes.push(body); return json({ remembered: true, ms: 1 }); }
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const frames: Frame[] = [{ type: 'started', identity: IDENTITY }, ...script(gens.length, body), { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, urls, gens, primes };
}
const namesOf = (b: Body): string[] => (Array.isArray(b.tools) ? b.tools : []).map((t: { function: { name: string } }) => t.function.name);
const lastUser = (b: Body): string => String((b.messages as Array<{ role: string; content: string }>).at(-1)!.content);
const sansId = (b: Body) => { const { requestId: _r, ...rest } = b; return rest; };
const settle = (ms = 80) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); };

const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as unknown as TaiTurnV1;
const turn = (id: string, text: string) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: '', status: 'final', delivery: 'heard', route: {}, startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;
const HISTORY = [user('u-1', 'What is the capital of a made-up country?'), turn('a-1', 'Its capital is Pixelburg.')];

interface Ran { out: string; urls: string[]; gens: Body[]; primes: Body[]; routes: Array<Record<string, any>>; said: string[]; pccCalls: number; seat: ReturnType<typeof createDeepSeat>; qwen: TaiResponder }
interface Rig { fallback?: 'cloud-pro-qwen'; on: boolean; setting?: 'qwen' | 'pcc'; cloudAllowed?: boolean; script: (n: number, body: Body) => Frame[]; deps?: DeepToolDeps; say?: string; history?: TaiTurnV1[]; extra?: Partial<TaiResponderContext>; after?: (r: Ran) => Promise<void> | void; during?: (go: Promise<string>, r: Ran) => Promise<void> }
/** One turn through the real deep seat over the real local-transport responder and the stand-in launcher. */
async function converse(o: Rig): Promise<Ran> {
  const setting = o.setting ?? 'qwen';
  globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); if (o.on) setQwenTools(true);
  saveDeepBrain(setting);
  const L = localLauncher(o.script), routes: Array<Record<string, any>> = [], said: string[] = [];
  const qwen = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1 } as never) as TaiResponder;
  let pccCalls = 0;
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), respond: async () => { pccCalls++; throw new Error('the private cloud is never asked here'); } } as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc, qwen, setting: () => setting, cloudAllowed: () => o.cloudAllowed ?? true, limit: async () => null, preference: () => 'automatic', ...(o.fallback ? { fallback: () => o.fallback } : {}),
    toolList: () => spineTools({ screen: true }), toolDeps: { now: () => NOW, browsers: () => [], ...(o.deps ?? {}) }, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  const ran: Ran = { out: '', urls: L.urls, gens: L.gens, primes: L.primes, routes, said, pccCalls: 0, seat, qwen };
  const go = seat.respond(o.say ?? 'Tell me something.', { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: o.history ?? [], signal: new AbortController().signal,
    onText: (t: string) => { said.push(t); }, onReceipt: () => {}, onRoute: (r: Record<string, any>) => { routes.push(r); }, ...(o.extra ?? {}) } as unknown as TaiResponderContext);
  if (o.during) await o.during(go, ran);
  ran.out = await go; ran.pccCalls = pccCalls;
  if (o.after) await o.after(ran);
  await seat.close!();
  return ran;
}
const deepToolRoute = (r: Ran) => [...r.routes].reverse().find(x => x.deepTool)?.deepTool as Record<string, any> | undefined;   // the record's last word (the call, then its outcome)
const reset = () => { resetAppHandsForTests(); resetMacCommandsForTests(); resetTimersForTests(); resetWorkForTests(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };

/* ───────────────────────── C5: the body, switch on ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s1.c5.with_the_switch_on_and_qwen_chosen_the_local_workers_body_carries_the_short_list_and_the_rule_line', sourceRef: 'brains/deepSeat.ts askQwen (toolsOffer) → qwenResponder.ts local request (turnTools); router/intents.ts deepToolsOn(local); turn/tools.ts spineTools' }, async () => {
  reset();
  const r = await converse({ on: true, history: HISTORY, script: () => reply('Pixelburg, as I said.') });
  assert.equal(r.gens.length, 1, 'one request to the worker'); assert.ok(r.urls.every(u => u.startsWith('/launcher/tai/local/')), `only the local worker's routes were asked: ${[...new Set(r.urls)].join(', ')}`);
  assert.equal(r.pccCalls, 0, 'the private cloud was not asked');
  const b = r.gens[0]!;
  assert.deepEqual(namesOf(b), LIST, 'the body carries `tools`: the one list, by name, in order'); assert.deepEqual(b.tools, spineTools({ screen: true }), 'the list is the one list itself, word for word');
  assert.ok(lastUser(b).includes(SPINE_RULE), 'the final message carries the one rule'); assert.match(lastUser(b), /Ty asks: Tell me something\.$/);
  assert.equal(r.out, 'Pixelburg, as I said.');
  const route = r.routes.find(x => x.deepBrain)!; assert.equal(route.deepBrain, 'qwen'); assert.equal(deepToolRoute(r), undefined, 'she called nothing: no deepTool');
});

/* ───────────────────────── C5: what she calls is run by LocAI ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s1.c5.a_look_up_frame_runs_through_runDeepTool_with_qwen_as_the_seat_and_the_answer_is_a_second_request_with_the_same_tools', sourceRef: 'deepSeat.ts runWhatItCalled → turn/deepTools.ts runDeepTool (look_up) over a stand-in lookUp; qwenResponder.ts tool frame' }, async () => {
  reset(); const seen: Array<{ seat: unknown; query: string; hostRead?: string }> = []; let qwenRef: TaiResponder | null = null;
  const lookUp = (async (seat: TaiResponder, text: string, query: string, ctx: TaiResponderContext) => { seen.push({ seat, query, ...(ctx.turnTools ? { hostRead: 'tools-were-left-on' } : {}) });
    const out = await seat.respond(text, { ...ctx, hostRead: 'A made-up page says the studio opens at noon.' }); return { answered: true, text: out, reason: '', outcome: 'answered' }; }) as never;
  const r = await converse({ on: true, say: 'When does the made-up studio open?', deps: { lookUp }, script: n => n === 1 ? [callFrame('web', { action: 'search', query: 'made-up studio opening time' })] : reply('It opens at noon.') });
  assert.equal(r.gens.length, 2, 'the call, then the answer'); assert.deepEqual(namesOf(r.gens[0]!), LIST);
  assert.equal(seen.length, 1); assert.equal(seen[0]!.query, 'made-up studio opening time'); assert.equal(Object.getPrototypeOf(Object.getPrototypeOf(seen[0]!.seat)), r.qwen, 'the seat is Qwen\'s own responder (runDeepTool wraps it to flush held sentences and, v6.8.8.11 s5, to ask once more when a read is only called again)'); assert.equal('hostRead' in seen[0]!, true, 'the context it answers from keeps her tools (v6.8.8.9 s3 A3: asked again with the same tools)');
  assert.deepEqual(r.gens[1]!.tools, r.gens[0]!.tools, 'the second request offers the same tools as the first (v6.8.8.9 s3 A3)'); assert.ok(lastUser(r.gens[1]!).includes('A made-up page says the studio opens at noon.'), 'it carries the read');
  assert.ok(lastUser(r.gens[1]!).includes(SPINE_RULE), 'and the rule line, with the tools it goes with (this responder has no seat rule, so it rides in the turn\'s message)');
  assert.equal(r.out, 'It opens at noon.'); assert.equal(r.pccCalls, 0);
  assert.equal(r.routes.find(x => x.deepBrain)!.deepBrain, 'qwen'); assert.deepEqual(deepToolRoute(r), { called: ['look_up'], ran: 'look_up', outcome: 'answered', tool: 'web' });
  assert.deepEqual(r.urls.filter(u => !/\/(prime|status|launch|stop|cancel)$/.test(u)).map(u => u.split('/').at(-1)), ['generate', 'generate']);
  void qwenRef;
});

await provesAsync({ ...C, id: 'v6889.s1.c5.a_read_calendar_frame_reads_the_named_days_and_qwen_answers_from_the_read', sourceRef: 'runDeepTool (read_calendar → rangeOfDays, answerFromHostRead) with Qwen as the seat' }, async () => {
  reset(); const ranges: Array<{ start: Date; end: Date }> = [];
  const readCalendar = (async (range: { start: Date; end: Date; label: string; isDefault: boolean }) => { ranges.push({ start: range.start, end: range.end });
    return { kind: 'read', read: { range, events: [], ms: 1, text: 'Nothing is on your calendar on that day.' } }; }) as never;
  const r = await converse({ on: true, say: 'What is on my calendar on the seventh?', deps: { readCalendar }, script: n => n === 1 ? [callFrame('calendar', { action: 'read', from: '2031-01-07', to: '2031-01-07' })] : reply('Nothing is on your calendar then.') });
  assert.equal(r.gens.length, 2); assert.deepEqual(namesOf(r.gens[0]!), LIST); assert.equal(ranges.length, 1);
  assert.equal(ranges[0]!.start.getTime(), rangeOfDays('2031-01-07', '2031-01-07', NOW).start.getTime(), 'the days she named');
  assert.deepEqual(r.gens[1]!.tools, r.gens[0]!.tools, 'the same tools again (A3)'); assert.ok(lastUser(r.gens[1]!).includes('Nothing is on your calendar on that day.'), 'the read is what the second request carries');
  assert.equal(r.out, 'Nothing is on your calendar then.'); assert.equal(r.pccCalls, 0);
  assert.equal(deepToolRoute(r)!.ran, 'read_calendar'); assert.equal(r.routes.find(x => x.deepBrain)!.deepBrain, 'qwen');
});

await provesAsync({ ...C, id: 'v6889.s1.c5.a_calculate_frame_is_worked_out_exactly_by_locai_and_a_sum_it_cannot_do_is_said_so', sourceRef: 'runDeepTool (calculate) with Qwen as the seat; deepTools.ts calculatedLine, NOT_CALCULATED_LINE' }, async () => {
  reset();
  const r = await converse({ on: true, say: 'What is 15% of 80?', script: n => n === 1 ? [callFrame('web', { action: 'calculate', expression: '15% * 80' })] : reply('That is 12.') });
  assert.equal(r.gens.length, 2); assert.deepEqual(namesOf(r.gens[0]!), LIST);
  assert.ok(lastUser(r.gens[1]!).includes(calculatedLine('15% * 80', '12')), 'LocAI\'s own result is what the second request carries'); assert.deepEqual(r.gens[1]!.tools, r.gens[0]!.tools, 'the same tools again (A3)');
  assert.equal(r.out, 'That is 12.'); assert.deepEqual(deepToolRoute(r), { called: ['calculate'], ran: 'calculate', outcome: 'done', tool: 'web' }); assert.equal(r.routes.find(x => x.deepBrain)!.deepBrain, 'qwen');
  const bad = await converse({ on: true, say: 'What is the made-up sum?', script: n => n === 1 ? [callFrame('web', { action: 'calculate', expression: 'sin(3)' })] : reply('I could not work that out.') });
  assert.ok(lastUser(bad.gens[1]!).includes(NOT_CALCULATED_LINE), 'a sum LocAI cannot do is said so, never worked out by the model'); assert.match(String(deepToolRoute(bad)!.outcome), /^refused-/);
});

/* ── on_this_mac over the real launcher with the fixture Senses, as the private cloud's calls reach it ── */
interface Native { key: string; args: Record<string, any> }
interface Launcher { native: Native[]; keys: () => string[] }
async function withLauncher<T>(body: (L: Launcher) => Promise<T>): Promise<T> {
  const env: Record<string, string> = { LOCAI_TAI_NATIVE_FIXTURE: '1' };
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
  try { return await body({ native, keys: () => native.map(n => n.key) }); }
  finally { setNativeTransportForTests(null); setActivityTransportForTests(null); setTimersTransportForTests(null); await tai.native.shutdown(); await new Promise<void>(r => server.close(() => r())); }
}
async function macRig(L: Launcher) {
  const caps = await nativeCapabilities(true);
  const inputs = (): ResolverInputs => ({ asOf: T0, native: caps as never, consent: { capabilities: [] as never[] }, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
  reset(); resetDispatcherForTests(); resetShortcutPrefsForTests(); setDispatchInputsForTests(inputs); L.native.length = 0;
}
const executorKeys = (L: Launcher) => L.keys().filter(k => k.startsWith('handsExecutor.'));
const macCalls = (action: string, args: Record<string, unknown>) => (n: number) => (n === 1 ? [callFrame('mac_hands', { action, ...args })] : reply('Done.'));

await withLauncher(async L => {
  await provesAsync({ ...C, id: 'v6889.s1.c5.an_on_this_mac_type_text_frame_shows_the_same_card_as_typing_called_any_other_way_and_types_only_on_his_yes', sourceRef: 'runDeepTool (on_this_mac type_text) → mac/commands.ts → appHands.ts typeInApp (requestToolApproval, tai_hands_type) → fixture handsExecutor; Qwen as the seat' }, async () => {
    await macRig(L); setTypingChoice('ask');
    // the card typing shows when called directly: the pattern the card must match
    const direct = typeInApp('TextEdit', TYPED, { turnId: 'h', sessionId: 's-h' }, { pauseMs: 0 }); await until(() => getPendingApprovals().length > 0);
    const [ref] = getPendingApprovals(); assert.ok(ref, 'a direct call shows a card'); const wanted = { name: ref!.name, args: ref!.args, provider: ref!.provider }; settleApproval(ref!.id, { approved: false, args: ref!.args }); await direct; L.native.length = 0;
    // yes
    let card: { name: string; args: Record<string, any>; provider: string } | null = null;
    const r = await converse({ on: true, say: 'Type session one works in TextEdit.', script: macCalls('type_text', { app: 'TextEdit', text: TYPED }), during: async go => {
      await until(() => getPendingApprovals().length > 0); const [c] = getPendingApprovals(); assert.ok(c, 'a card was put up for what Qwen called'); card = { name: c!.name, args: c!.args, provider: c!.provider };
      assert.deepEqual(executorKeys(L), [], 'nothing reached the Mac before his yes'); settleApproval(c!.id, { approved: true, args: c!.args }); void go;
    } });
    assert.deepEqual(namesOf(r.gens[0]!), LIST); assert.deepEqual(card, wanted, 'the same card (name, args, provider) as typing called directly'); assert.equal(card!.name, TYPING_REVIEW_TOOL); assert.deepEqual(card!.args, { app: 'TextEdit', text: TYPED });
    /* v6.8.8.9 s7 (Gate N, rule 19): the done command is said in the seat's own words: the worker is asked once more, beside the act, for one sentence (the stand-in says "Done.", which names nothing the receipt does not); that request carries what LocAI is doing and no tools. */
    assert.equal(r.out, 'Done.', 'her sentence, checked against the receipt, is said'); assert.equal(r.gens.length, 2, 'the call, then her one sentence'); assert.deepEqual(r.gens[1]!.tools, r.gens[0]!.tools, 'her sentence\'s request carries the seat\'s own tools, as the turn\'s first (v6.8.8.9 s8 0.2)'); assert.match(JSON.stringify(r.gens[1]), /LocAI is doing what .* asked, and checks it: Type .*session one works.* in TextEdit\./, 'the body carries what LocAI is doing');
    assert.deepEqual(executorKeys(L), ['handsExecutor.acquire', 'handsExecutor.insert', 'handsExecutor.release']); assert.equal(L.native.find(n => n.key === 'handsExecutor.insert')!.args.value, TYPED);
    assert.deepEqual(getPendingApprovals(), []); assert.equal(r.pccCalls, 0);
    assert.equal(r.routes.find(x => x.deepBrain)!.deepBrain, 'qwen'); assert.equal(deepToolRoute(r)!.ran, 'type_in_app'); assert.deepEqual(deepToolRoute(r)!.called, ['type_in_app']); assert.equal(deepToolRoute(r)!.tool, 'mac_hands', 'the operation is recorded, and the tool it came by');
    // no
    await macRig(L); setTypingChoice('ask');
    const no = await converse({ on: true, say: 'Type session one works in TextEdit.', script: macCalls('type_text', { app: 'TextEdit', text: TYPED }), during: async go => { await until(() => getPendingApprovals().length > 0); const [c] = getPendingApprovals(); settleApproval(c!.id, { approved: false, args: c!.args }); void go; } });
    assert.equal(no.out, "Okay, I didn't type anything in TextEdit."); assert.deepEqual(executorKeys(L), [], 'his no types nothing'); assert.deepEqual(getPendingApprovals(), []);
    // a card he changed is no yes
    await macRig(L); setTypingChoice('ask');
    const changed = await converse({ on: true, say: 'Type session one works in TextEdit.', script: macCalls('type_text', { app: 'TextEdit', text: TYPED }), during: async go => { await until(() => getPendingApprovals().length > 0); const [c] = getPendingApprovals(); settleApproval(c!.id, { approved: true, args: { ...c!.args, text: `${TYPED} And more.` } }); void go; } });
    assert.equal(changed.out, "Okay, I didn't type anything in TextEdit."); assert.deepEqual(executorKeys(L), [], 'text other than the one shown is not typed');
    // a card number is refused with no card at all (the same checks)
    await macRig(L); setTypingChoice('ask');
    const refused = await converse({ on: true, say: 'Type my card in TextEdit.', script: macCalls('type_text', { app: 'TextEdit', text: 'My card is 4111 1111 1111 1111 thanks' }) });
    assert.equal(refused.out, "I won't type that: it looks like a card number."); assert.deepEqual(executorKeys(L), []); assert.deepEqual(getPendingApprovals(), []);
    setTypingChoice('ask');
  });
});

await withLauncher(async L => {
  await provesAsync({ ...C, id: 'v6889.s1.c5.an_on_this_mac_open_app_frame_opens_the_app_on_her_own_and_waits_for_his_card_on_ask_first', sourceRef: 'runDeepTool (on_this_mac open_app) → mac/commands.ts runMacCommands → dispatcher (apps.open); Qwen as the seat' }, async () => {
    await macRig(L); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, false);
    const r = await converse({ on: true, say: 'Open Notes.', script: macCalls('open_app', { app: 'Notes' }) });
    assert.deepEqual(namesOf(r.gens[0]!), LIST); assert.deepEqual(L.native.filter(n => n.key === 'apps.open').map(n => n.args.name), ['Notes'], 'LocAI opened it');
    assert.equal(r.out, 'Done.', 'v6.8.8.9 s7 (N): her sentence, held and checked'); assert.equal(r.gens.length, 2); assert.deepEqual(r.gens[1]!.tools, r.gens[0]!.tools, 'the same tools as the first request (s8 0.2)'); assert.match(JSON.stringify(r.gens[1]), /Open Notes\./); assert.equal(r.routes.find(x => x.deepBrain)!.deepBrain, 'qwen'); assert.equal(deepToolRoute(r)!.ran, 'open_app'); assert.equal(deepToolRoute(r)!.tool, 'mac_hands'); assert.deepEqual(getPendingApprovals(), []);
    // on Ask first: she asks in one line (a pending yes-or-no, as for any Mac command) and nothing is opened
    await macRig(L); setCapabilityAsksFirst(APP_OPEN_CAPABILITY, true);
    const asked = await converse({ on: true, say: 'Open Notes.', script: macCalls('open_app', { app: 'Notes' }) });
    assert.match(asked.out, /Say yes, or no\.$/, 'she asks first, in her own line'); assert.match(asked.out, /Notes/); assert.deepEqual(L.keys().filter(k => k === 'apps.open'), [], 'nothing opened before his yes');
    assert.equal(asked.routes.find(x => x.macCommand)?.macCommand.outcome, 'asked', 'the route says it asked'); assert.equal(asked.routes.find(x => x.deepBrain)!.deepBrain, 'qwen'); assert.equal(asked.gens.length, 1, 'v6.8.8.9 s7 (N3): a first command whose pill asks first ends the turn with LocAI\'s question, so she is not asked for a sentence'); assert.equal(asked.routes.find(x => x.macCommand)?.macCommand.said, undefined, 'not asked: the record is as before');
    resetShortcutPrefsForTests(); resetDispatcherForTests();
  });
});

/* ───────────────────────── a tool that cannot run ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s1.c5.a_tool_that_fails_leaves_her_words_or_qwen_answers_again_with_the_same_tools', sourceRef: 'deepSeat.ts runWhatItCalled (catch → her words, or seat.respond without tools); route deepTool outcome failed' }, async () => {
  reset(); const boom = (async () => { throw new Error('made-up look-up failure'); }) as never;
  const withWords = await converse({ on: true, say: 'Look up the made-up studio.', deps: { lookUp: boom }, script: () => [...reply('Let me check. '), callFrame('web', { action: 'search', query: 'made-up studio' })] });
  assert.equal(withWords.out.trim(), 'Let me check.', 'her words stand'); assert.equal(withWords.gens.length, 1, 'the worker is not asked again'); assert.deepEqual(deepToolRoute(withWords), { called: ['look_up'], ran: null, outcome: 'failed' });
  assert.equal(withWords.routes.find(x => x.deepBrain)!.deepBrain, 'qwen');
  const noWords = await converse({ on: true, say: 'Look up the made-up studio.', deps: { lookUp: boom }, script: n => (n === 1 ? [callFrame('web', { action: 'search', query: 'made-up studio' })] : reply('I could not look that up, but from memory it is a studio.')) });
  assert.equal(noWords.gens.length, 2); assert.deepEqual(noWords.gens[1]!.tools, noWords.gens[0]!.tools, 'Qwen answers the turn again with the same tools (A3)'); assert.equal(noWords.out, 'I could not look that up, but from memory it is a studio.'); assert.deepEqual(deepToolRoute(noWords), { called: ['look_up'], ran: null, outcome: 'failed' });
  assert.equal(noWords.pccCalls, 0);
});

await provesAsync({ ...C, id: 'v6889.s1.c5.a_call_to_a_tool_that_is_not_one_of_hers_is_not_run_and_her_words_stand', sourceRef: 'runDeepTool (firstKnownCall null → words)' }, async () => {
  reset();
  const r = await converse({ on: true, say: 'Do something made up.', script: () => [...reply('I will try. '), callFrame('launch_missiles', { target: 'nowhere' })] });
  assert.equal(r.out.trim(), 'I will try.'); assert.equal(r.gens.length, 1); assert.deepEqual(deepToolRoute(r), { called: ['launch_missiles'], ran: null });
});

/* ───────────────────────── C6: the switch off ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s1.c6.with_the_switch_off_the_body_and_the_prompt_are_byte_for_byte_a_request_with_no_turn_tools', sourceRef: 'deepSeat.ts askQwen (withTools false) → qwenResponder.ts (turnTools null); the body of a request made directly with turnTools undefined' }, async () => {
  reset(); const say = 'What is the capital of a made-up country?';
  const off = await converse({ on: false, say, history: HISTORY, script: () => reply('Pixelburg.') });
  // the same request made straight to the responder, with Gate C's tools path absent (no turnTools)
  const L = localLauncher(() => reply('Pixelburg.')); const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1 } as never) as TaiResponder; await q.prepare!(new AbortController().signal);
  await q.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: HISTORY, signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: () => {} } as unknown as TaiResponderContext);
  await q.close!();
  assert.equal(off.gens.length, 1); assert.equal(L.gens.length, 1);
  const a = off.gens[0]!, b = L.gens[0]!;
  assert.equal('tools' in a, false, 'no `tools` key'); assert.equal(lastUser(a).includes(SPINE_RULE), false, 'no rule line'); assert.equal(/look_up|mac_hands|reminders_timers|"name":"web"/.test(JSON.stringify(a)), false, 'no tool name anywhere in the request');
  assert.deepEqual(a.messages.slice(0, -1), b.messages.slice(0, -1), 'the system message and the history are identical'); assert.deepEqual(sansId(a), sansId(b), 'the whole request is identical (but its id)');
  assert.equal(JSON.stringify(sansId(a)), JSON.stringify(sansId(b)), 'byte for byte');
  assert.equal(deepToolRoute(off), undefined); assert.equal(off.routes.find(x => x.deepBrain)!.deepBrain, 'qwen', 'Qwen answered by his setting, as before');
  assert.equal(off.pccCalls, 0);
});

await provesAsync({ ...C, id: 'v6889.s1.c6.with_the_switch_off_a_message_that_asks_for_a_look_up_is_asked_of_the_worker_once_with_no_tools_and_the_warm_read_has_none', sourceRef: 'deepSeat.ts askQwen; qwenResponder.ts prime (primeTools null)' }, async () => {
  reset();
  const off = await converse({ on: false, say: 'Look up when the made-up studio opens.', script: () => reply('I think noon.'), after: async r => { await until(() => r.primes.length > 1); await settle(20); } });
  assert.equal(off.gens.length, 1); assert.equal('tools' in off.gens[0]!, false); assert.ok(off.primes.length >= 1, 'a warm read happened');
  assert.ok(off.primes.every(p => !('tools' in p)), 'and none of them carries tools (off: a warm read is exactly as before)');
});

await provesAsync({ ...C, id: 'v6889.s1.c6.the_switch_reads_only_a_saved_on_and_the_local_seat_is_as_it_was_without_it', sourceRef: 'brains/localSeat.ts qwenToolsOn; router/intents.ts deepToolsOn, turnArrangement, LIVE_* tables' }, async () => {
  reset();
  assert.equal(qwenToolsOn(), false, 'off by default'); assert.equal(globalThis.localStorage.getItem(QWEN_TOOLS_KEY), null); assert.equal(QWEN_TOOLS_KEY, 'locai:tai:qwen-tools:v1');
  for (const v of ['off', 'true', '1', 'ON', '']) { globalThis.localStorage.setItem(QWEN_TOOLS_KEY, v); assert.equal(qwenToolsOn(), false, `${JSON.stringify(v)} reads off`); }
  setQwenTools(true); assert.equal(globalThis.localStorage.getItem(QWEN_TOOLS_KEY), 'on'); assert.equal(qwenToolsOn(), true);
  setQwenTools(false); assert.equal(globalThis.localStorage.getItem(QWEN_TOOLS_KEY), null); assert.equal(qwenToolsOn(), false);
  let heard: boolean[] = []; const { onQwenTools } = await import('../../src/utils/tai/brains/localSeat'); const off = onQwenTools(x => heard.push(x)); setQwenTools(true); setQwenTools(false); off(); setQwenTools(true); setQwenTools(false); assert.deepEqual(heard, [true, false], 'listeners hear it until they leave');
  assert.deepEqual(LIVE_DEEP_TOOLS, { pcc: true, paid: true, local: false }); assert.deepEqual(LIVE_TURN_ARRANGEMENT, { pcc: 'deep-first', paid: 'deep-first', local: 'split' });   // v6.9.1 s1 (rule 19): no list is chosen per seat any more (one list)
  assert.deepEqual(LOCAL_TRIAL, { tools: true, arrangement: 'deep-first' });
  assert.equal(deepToolsOn('local'), false); assert.equal(turnArrangement('local'), 'split');
  setQwenTools(true);
  assert.equal(deepToolsOn('local'), true); assert.equal(turnArrangement('local'), 'deep-first');
  assert.equal(deepToolsOn('pcc'), true); assert.equal(turnArrangement('pcc'), 'deep-first'); assert.equal(deepToolsOn('paid'), true, 'the other seats are as they were');
  setQwenTools(false);
});

/* ───────────────────────── however the turn comes to her; never on an image or a read ───────────────────────── */
/* v6.8.8.11 s3 (Gate C, rule 19): the switch says she uses her tools however a turn comes to her. Before, only by his Deep brain setting. */
await provesAsync({ ...C, id: 'v6889.s1.c6.qwen_picked_or_as_the_private_clouds_understudy_has_her_tools_with_the_switch_on_and_none_with_it_off', sourceRef: 'deepSeat.ts askQwen (localTools); chooseDeep (chosen-qwen), the cloud-off fallback' }, async () => {
  reset(); const say = 'What is 15% of 80?';
  const picks: Array<[string, Partial<Rig>]> = [['his "Ask Qwen" pick', { extra: { deepPick: 'qwen' } }], ['the understudy, with nothing allowed to leave', { cloudAllowed: false, fallback: 'cloud-pro-qwen' }]];
  for (const [how, rig] of picks) {
    const on = await converse({ ...rig, on: true, setting: 'pcc', say, script: () => reply('About 12.') });
    assert.equal(on.gens.length, 1, how); assert.deepEqual(namesOf(on.gens[0]!), LIST, `${how}: her tools`); assert.ok(JSON.stringify(on.gens[0]).includes('search the web') || JSON.stringify(on.gens[0]).includes('Search the web'));
    assert.ok(lastUser(on.gens[0]!).includes(SPINE_RULE), `${how}: and the rule line`); assert.equal(on.pccCalls, 0);
    const off = await converse({ ...rig, on: false, setting: 'pcc', say, script: () => reply('About 12.') });
    assert.equal('tools' in off.gens[0]!, false, `${how}, switch off: no tools`); assert.equal(lastUser(off.gens[0]!).includes(SPINE_RULE), false); assert.equal(off.pccCalls, 0);
  }
  const picked = await converse({ on: true, setting: 'pcc', say, extra: { deepPick: 'qwen' }, script: () => reply('About 12.') });
  assert.equal(picked.out, `${localLoadingLine()} About 12.`, 'her loading line (the setting is the private cloud), then Qwen\'s words');
  // a tool frame on a request that offered none is not run: the responder refuses the stream
  const rogue = await converse({ on: false, setting: 'pcc', say, extra: { deepPick: 'qwen' }, script: () => [callFrame('web', { action: 'calculate', expression: '1+1' })] }).then(() => 'ran', () => 'refused');
  assert.equal(rogue, 'refused');
});

await provesAsync({ ...C, id: 'v6889.s1.c6.an_image_turn_and_a_turn_that_carries_a_read_get_no_tools_from_qwen', sourceRef: 'deepSeat.ts askQwen (why !== image, no hostRead, no hostData)' }, async () => {
  reset();
  const read = await converse({ on: true, say: 'What is on my calendar?', extra: { hostRead: 'A made-up read of the calendar.' }, script: () => reply('Nothing much.') });
  assert.equal('tools' in read.gens[0]!, false, 'a turn LocAI already read something for: no tools'); assert.equal(lastUser(read.gens[0]!).includes(SPINE_RULE), false);
  const data = await converse({ on: true, say: 'What does it say?', extra: { hostData: { text: 'A made-up page.', items: [] } } as never, script: () => reply('It says hello.') });
  assert.equal('tools' in data.gens[0]!, false, 'hostData: no tools');
  const plain = await converse({ on: true, say: 'Tell me something.', script: () => reply('Something.') });
  assert.deepEqual(namesOf(plain.gens[0]!), LIST, 'the same turn without either carries them');
});

/* ───────────────────────── the warm read after a tool turn ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s1.c5.the_warm_read_after_a_turn_that_offered_tools_sends_the_same_tools', sourceRef: 'qwenResponder.ts primeTools (set at the request, sent with prime), qwenHistory(offeredNames(primeTools))' }, async () => {
  reset();
  const r = await converse({ on: true, history: HISTORY, say: 'Tell me something.', extra: { behaviorText: loadTaiBehavior().text /* rule 19, v6.8.8.11 s4: as every adapter passes it, so the first warm read, when it comes after the turn, is known to be read already */ }, script: () => reply('Something, with tools offered.'), after: async x => { await until(() => x.primes.some(p => 'tools' in p)); } });
  const tooled = r.primes.filter(p => 'tools' in p); assert.ok(tooled.length >= 1, `a warm read carried tools (primes: ${r.primes.length})`);
  const last = r.primes.at(-1)!; assert.deepEqual(namesOf(last), LIST, 'the last warm read offers the same short list'); assert.deepEqual(last.tools, r.gens[0]!.tools, 'the same tools, byte for byte');
  assert.equal(last.messages[0].role, 'system'); assert.equal(last.messages.at(-1).content, 'Something, with tools offered.', 'it reads the reply as the next turn will carry it');
});

await provesAsync({ ...C, id: 'v6889.s1.c5.the_warm_read_after_a_tool_turn_keeps_the_first_asks_tools_and_a_following_turn_with_the_switch_off_has_none', sourceRef: 'turn/deepTools.ts follow-up context afterTool: true; qwenResponder.ts `if (!pcc && !dry && !context.afterTool) primeTools = ...`' }, async () => {
  reset();
  const on = await converse({ on: true, say: 'What is 15% of 80?', script: n => n === 1 ? [callFrame('web', { action: 'calculate', expression: '15% * 80' })] : reply('That is 12.'), after: async x => { await until(() => x.primes.length > 0); await settle(40); } });
  assert.equal(on.gens.length, 2, 'the call, then the answer'); assert.deepEqual(namesOf(on.gens[0]!), LIST, 'the first request carries the short list'); assert.deepEqual(on.gens[1]!.tools, on.gens[0]!.tools, 'the second request has the same tools (v6.8.8.9 s3 A3)');
  assert.equal(on.out, 'That is 12.'); assert.ok(on.primes.length >= 1, 'a warm read happened');
  const last = on.primes.at(-1)!; assert.deepEqual(namesOf(last), LIST, 'the last warm read after the turn carries the short list, not 0 tools'); assert.deepEqual(last.tools, on.gens[0]!.tools, 'the same tools as the first request, byte for byte');
  const off = await converse({ on: false, say: 'Tell me something.', script: () => reply('Something, with no tools.'), after: async x => { await until(() => x.primes.length > 0); await settle(40); } });
  assert.equal(off.gens.length, 1); assert.equal('tools' in off.gens[0]!, false, 'switch off: the request has no tools'); assert.ok(off.primes.length >= 1, 'a warm read happened');
  assert.ok(off.primes.every(p => !('tools' in p)), 'and the warm read after it carries no tools');
});

/* ───────────────────────── C1, C2: the seat now ───────────────────────── */
proves({ ...C, id: 'v6889.s1.c1.deepSeatNow_is_local_pcc_or_paid_by_setting_and_the_paid_card', sourceRef: 'router/intents.ts deepSeatNow, setDeepSettingReader (registered by brains/deepSeat.ts)' }, () => {
  reset();
  saveDeepBrain('pcc'); assert.equal(deepSeatNow(), 'pcc'); saveDeepBrain('qwen'); assert.equal(deepSeatNow(), 'local'); saveDeepBrain('cloud-pro'); assert.equal(deepSeatNow(), 'pcc', 'Cloud Pro sits on the private cloud\'s seat');
  saveDeepBrain('qwen'); setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 }); assert.equal(deepSeatNow(), 'paid', 'a paid model chosen wins over Qwen'); resetPaidChoiceForTests();
  assert.equal(deepSeatNow(), 'local'); saveDeepBrain('pcc'); assert.equal(deepSeatNow(), 'pcc');
  // the switch alone changes nothing about which seat it is
  setQwenTools(true); assert.equal(deepSeatNow(), 'pcc'); saveDeepBrain('qwen'); assert.equal(deepSeatNow(), 'local'); setQwenTools(false); saveDeepBrain('pcc');
  // the seat now decides the defaults: the pcc's tools on whatever the switch, Qwen's only with it
  saveDeepBrain('qwen'); assert.equal(deepToolsOn(), false); assert.equal(turnArrangement(), 'split'); setQwenTools(true); assert.equal(deepToolsOn(), true); assert.equal(turnArrangement(), 'deep-first'); setQwenTools(false);
  saveDeepBrain('pcc'); setQwenTools(true); assert.equal(deepToolsOn(), true); assert.equal(turnArrangement(), 'deep-first'); setQwenTools(false);
});

/* ───────────────────────── C3: deep brain first, the local seat ───────────────────────── */
proves({ ...C, id: 'v6889.s1.c3.deepFirstReadyOf_truth_table_for_the_local_seat', sourceRef: 'host.ts deepFirstReadyOf (localTools, localReady)' }, () => {
  const base = { blocked: false, paidChosen: false, paidReady: false, deepSetting: 'qwen' as const, account: null };
  const ready = (o: Partial<Parameters<typeof deepFirstReadyOf>[0]>) => deepFirstReadyOf({ ...base, ...o });
  assert.equal(ready({}), false, 'absent localTools: never first, as before');
  assert.equal(ready({ localTools: false, localReady: true }), false, 'switch off: false');
  assert.equal(ready({ localTools: true, localReady: false }), false, 'on, worker not ready: false');
  assert.equal(ready({ localTools: true, localReady: true }), true, 'on and ready: true');
  assert.equal(ready({ localTools: true, localReady: true, blocked: true }), true, 'a blocked cloud does not apply to a model on this Mac');
  assert.equal(ready({ localTools: false, localReady: true, blocked: true }), false);
  assert.equal(ready({ localTools: true, localReady: true, account: { down: true, routes: { pcc: { limited: true } } } }), true, 'nor does the private cloud\'s account');
  // a paid model chosen: the local flags are ignored
  assert.equal(ready({ paidChosen: true, paidReady: true, localTools: false, localReady: false }), true, 'paid chosen and ready: true whatever the local flags');
  assert.equal(ready({ paidChosen: true, paidReady: false, localTools: true, localReady: true }), false, 'paid chosen, not ready: false, whatever the local flags');
  // v6.8.8.11 s3 (Gate C, rule 19): with nothing allowed to leave, the paid brain cannot answer; the model on this Mac is next.
  assert.equal(ready({ paidChosen: true, paidReady: true, blocked: true, localTools: true, localReady: true }), true, 'paid chosen with a blocked cloud: the local seat is next');
  assert.equal(ready({ paidChosen: true, paidReady: true, blocked: true, localTools: false, localReady: true }), false, 'and not without her tools');
  // the private cloud's own rules are as they were, and the local flags do not touch them
  const pcc = { ...base, deepSetting: 'pcc' as const };
  assert.equal(deepFirstReadyOf({ ...pcc, account: { routes: { pcc: {} } } }), true); assert.equal(deepFirstReadyOf({ ...pcc, account: { routes: { pcc: {} } }, localTools: false, localReady: false }), true, 'private cloud up: true, local flags ignored');
  assert.equal(deepFirstReadyOf({ ...pcc, blocked: true, account: { routes: { pcc: {} } }, localTools: true, localReady: true }), false, 'private cloud, cloud blocked: false');
  assert.equal(deepFirstReadyOf({ ...pcc, account: { down: true, routes: { pcc: {} } } }), false); assert.equal(deepFirstReadyOf({ ...pcc, account: { routes: { pcc: { limited: true } } } }), false); assert.equal(deepFirstReadyOf({ ...pcc, account: null }), false);
});

proves({ ...C, id: 'v6889.s1.c3.localSeatReadyOf_is_ready_or_startable_and_never_failed', sourceRef: 'brains/localSeat.ts localSeatReadyOf' }, () => {
  assert.equal(localSeatReadyOf(null), false, 'the launcher could not be read');
  assert.equal(localSeatReadyOf({ state: 'ready' }), true, 'ready');
  assert.equal(localSeatReadyOf({ state: 'ready', configured: { pythonExists: false, modelExists: false } }), true, 'ready, whatever configured says');
  assert.equal(localSeatReadyOf({ state: 'stopped', configured: { pythonExists: true, modelExists: true, profileKnown: true } }), true, 'stopped but its Python and model folder are there: it can be started');
  assert.equal(localSeatReadyOf({ state: 'stopped', configured: { pythonExists: true, modelExists: true } }), true, 'profile not said: not refused');
  assert.equal(localSeatReadyOf({ state: 'stopped', configured: { pythonExists: true, modelExists: false } }), false, 'no model folder');
  assert.equal(localSeatReadyOf({ state: 'stopped', configured: { pythonExists: false, modelExists: true } }), false, 'no Python');
  assert.equal(localSeatReadyOf({ state: 'stopped', configured: { pythonExists: true, modelExists: true, profileKnown: false } }), false, 'profile not known');
  assert.equal(localSeatReadyOf({ state: 'failed', configured: { pythonExists: true, modelExists: true, profileKnown: true } }), false, 'failed');
  assert.equal(localSeatReadyOf({ state: 'stopped' }), false, 'nothing configured'); assert.equal(localSeatReadyOf({}), false);
});

await provesAsync({ ...C, id: 'v6889.s1.c3.readLocalSeatStatus_asks_the_launchers_loopback_status_and_reads_null_when_it_cannot', sourceRef: 'brains/localSeat.ts readLocalSeatStatus' }, async () => {
  const seen: Array<{ url: string; client: string | undefined }> = [];
  const ok = (async (u: string, init?: RequestInit) => { seen.push({ url: String(u), client: (init?.headers as Record<string, string> | undefined)?.['X-LocAI-Client'] }); return new Response(JSON.stringify({ state: 'ready' })); }) as unknown as typeof fetch;
  assert.deepEqual(await readLocalSeatStatus(ok), { state: 'ready' }); assert.deepEqual(seen, [{ url: '/launcher/tai/local/status', client: 'locai-app' }]);
  assert.equal(await readLocalSeatStatus((async () => new Response('{}', { status: 503 })) as unknown as typeof fetch), null, 'a refused read');
  assert.equal(await readLocalSeatStatus((async () => { throw new Error('launcher down'); }) as unknown as typeof fetch), null, 'an unreachable launcher');
});

reset(); setTypingChoice('ask'); resetAppHandsForTests();
finishEvidenceSuite('v6.8.8.9 s1 Gate C: Qwen uses her tools behind his switch (the body at the engine\'s seam, what she calls run by LocAI, the switch off unchanged, the local seat\'s first-turn truth)');
