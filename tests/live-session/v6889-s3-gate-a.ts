// v6.8.8.9 session 3, Gate A (A1 to A3): Qwen's slow turns, by their three causes. Proved at the engine's seam (house rule 22): the real
// qwenResponder.ts (the local transport and the private cloud's, the paid brain's with a stand-in `paid.generate`) over a stand-in launcher
// that answers /launcher/tai/{local,pcc}/* and keeps every prime body, every generate body and every url; the real deep seat
// (brains/deepSeat.ts) and the real runDeepTool (turn/deepTools.ts) over it. The stand-in worker remembers what it pinned (a prime with
// `pin: true` is held, and the same start asked for again is answered `remembered`), as the real worker does (scripts/locai-qwen-worker.py).
// Made-up sentences, no Mac, no model, no network beyond loopback. $0.
// Proves: A1 a second conversation's first request starts with a prefix the worker already holds: the first warm read is the stable
//   start alone (one system message, her tools) with `pin: true`; a conversation's end with keepWorker() true sends no stop and hands
//   the stop to brains/localSeat.ts (localWorkerKept); the next conversation's prepare takes it back (no stop) and its warm read of the
//   same start is answered remembered; its first request's messages[0] and tools are what was pinned; releaseKeptLocalWorker() sends
//   one stop. Without keepWorker, and on the private cloud, a conversation's end stops as before and nothing is pinned.
//   A2 for the local seat with her tools a turn's own message is under 600 characters plus his words with no memory, note or look-up in
//   it, and the tools' rule ends the system message (promptLayers.ruleChars); the private cloud keeps the rule in the turn's message.
//   A3 the request after a look-up carries the same tools (and the same system message) as the one before it; a call she makes in the
//   answer after is in the route's afterToolCalls and is not run; the private cloud's and the paid brain's answers after a call carry no
//   tools. The private cloud's and the paid brain's bodies for a fixed turn are byte for byte what cbd2ad51 sent (a fixture made by
//   running tests/support/v6889-s3-bodies.ts against `src/` of cbd2ad51).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools, localWorkerKept, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { runDeepTool } from '../../src/utils/tai/turn/deepTools';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, TURN_TOOLS_RULE, toolRuleFor, wordedTools } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { captureBodies } from '../support/v6889-s3-bodies';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { bodiesDifferOnlyInTheEditedTools } from '../support/v6889-s6-bodies-compare';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));   // the local seat's list in her wording, as the deep seat and the host offer it
const RULE = toolRuleFor(toolWordingNow('local'));
const SAY = 'Tell me something.';

const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };

type Body = Record<string, any>;
type Frame = Record<string, unknown>;
const reply = (text: string): Frame[] => [{ type: 'text', text }];
const callFrame = (name: string, args: Record<string, unknown>, id = 'call_1'): Frame => ({ type: 'tool', id, name, arguments: JSON.stringify(args) });
/** The stand-in launcher for /launcher/tai/{local,pcc}/*. A prime with `pin: true` is held; the same start asked for again is `remembered`. */
function launcher(script: (n: number, body: Body) => Frame[] = () => reply('Pixelburg is the capital.')) {
  const urls: string[] = [], gens: Body[] = [], primes: Body[] = [], held = new Set<string>();
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); urls.push(path); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', pccCheck: { available: true }, configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { primes.push(body); const key = JSON.stringify([body.messages, body.tools ?? null]), was = held.has(key); if (body.pin === true) held.add(key); return json({ remembered: was, ms: 1, ...(body.pin === true ? { pinned: true } : {}) }); }
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const frames = [{ type: 'started', identity: path.includes('/pcc/') ? PCC : IDENTITY }, ...script(gens.length, body), { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, urls, gens, primes, stops: () => urls.filter(u => u.endsWith('/stop')).length };
}
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); };
const lastUser = (b: Body): string => String(b.messages.at(-1).content);

type Q = TaiResponder;
interface Opts { seat?: boolean; keep?: boolean; transport?: 'pcc' }
const make = (L: ReturnType<typeof launcher>, o: Opts = {}) => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, ...(o.transport ? { transport: o.transport } : {}),
  ...(o.seat === false || o.transport ? {} : { seatTools: () => LIST, seatRule: () => RULE }), ...(o.keep ? { keepWorker: () => true } : {}) } as never) as unknown as Q;
interface Asked { out: string; receipt: Record<string, any> }
/** One turn straight to the responder; `tools` offers the seat's list and its rule as the deep seat does. */
async function ask(q: Q, say: string, o: { tools?: boolean; id?: string } = {}): Promise<Asked> {
  const receipts: Array<Record<string, any>> = [];
  const out = await q.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: o.id ?? 'c-1', sessionId: 's-c', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: (r: Record<string, any>) => { receipts.push(r); }, onRoute: () => {}, ...(o.tools ? { turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } : {}) } as unknown as TaiResponderContext);
  return { out, receipt: receipts.at(-1) ?? {} };
}
const prepared = async (q: Q, L: ReturnType<typeof launcher>, primes: number) => { await q.prepare!(new AbortController().signal); await until(() => L.primes.length >= primes); await settle(); };
const reset = async () => { await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };

/* ───────────────────────── A1: a second conversation starts with a prefix the worker already holds ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s3.a1.a_second_conversations_first_request_starts_with_the_prefix_the_worker_pinned_and_the_worker_was_not_stopped_between', sourceRef: 'qwenResponder.ts prime (pin), close (keepWorker → keepLocalWorker), prepare (claimLocalWorker); brains/localSeat.ts' }, async () => {
  await reset(); const L = launcher();
  const q1 = make(L, { keep: true }); await prepared(q1, L, 1);
  const p0 = L.primes[0]!;
  assert.equal(p0.pin, true, 'the first warm read is pinned'); assert.equal(p0.messages.length, 1, 'the stable start alone'); assert.equal(p0.messages[0].role, 'system'); assert.deepEqual(p0.tools, LIST, 'with the seat\'s tools');
  assert.ok(p0.messages[0].content.endsWith(RULE), 'the tools\' rule ends her system message');
  await q1.close!();
  assert.equal(L.stops(), 0, 'a conversation\'s end sends no stop'); assert.equal(localWorkerKept(), true, 'the worker is kept, and its stop is LocAI\'s');
  const q2 = make(L, { keep: true }); await q2.prepare!(new AbortController().signal);
  assert.equal(localWorkerKept(), false, 'the next conversation took the worker back'); assert.equal(L.stops(), 0, 'and nothing stopped it');
  await until(() => L.primes.length >= 2); await settle();
  const p1 = L.primes[1]!; assert.equal(p1.pin, true); assert.equal(JSON.stringify(p1.messages), JSON.stringify(p0.messages), 'the same start is read again'); assert.equal(JSON.stringify(p1.tools), JSON.stringify(p0.tools));
  const second = await ask(q2, SAY, { tools: true });
  assert.equal(second.receipt.warmRead.state, 'remembered', 'the worker answered it remembered');
  assert.equal(second.receipt.warmRead.differs?.kind, 'none'); assert.equal(second.receipt.warmRead.differs?.toolsSame, true);
  assert.equal(L.gens.length, 1);
  assert.equal(JSON.stringify(L.gens[0]!.messages[0]), JSON.stringify(p0.messages[0]), 'the new conversation\'s first request starts with the system message that was pinned');
  assert.equal(JSON.stringify(L.gens[0]!.tools), JSON.stringify(p0.tools), 'and offers the tools that were pinned');
  await q2.close!(); assert.equal(localWorkerKept(), true); assert.equal(L.stops(), 0);
  await releaseKeptLocalWorker();
  assert.equal(L.stops(), 1, 'releasing the kept worker sends one stop'); assert.equal(localWorkerKept(), false);
  await releaseKeptLocalWorker(); assert.equal(L.stops(), 1, 'and a second release sends none');
});

await provesAsync({ ...C, id: 'v6889.s3.a1.without_keepWorker_a_conversations_end_stops_the_worker_as_before_and_the_private_cloud_pins_and_keeps_nothing', sourceRef: 'qwenResponder.ts close (opts.keepWorker), prime (pin only for stableLayout)' }, async () => {
  await reset();
  const A = launcher(), off = make(A); await prepared(off, A, 1); await off.close!();
  assert.equal(A.stops(), 1, 'no keepWorker: a stop, as before'); assert.equal(localWorkerKept(), false);
  assert.equal(A.primes[0]!.pin, true, 'the start is still pinned for the life of the worker');
  const N = launcher(), none = make(N, { seat: false }); await prepared(none, N, 1);
  assert.equal(N.primes.length, 1); assert.equal('pin' in N.primes[0]!, false, 'no seat tools: nothing is pinned'); await none.close!(); assert.equal(N.stops(), 1);
  const P = launcher(), cloud = make(P, { transport: 'pcc', keep: true }); await cloud.prepare!(new AbortController().signal); await ask(cloud, SAY, { tools: true }); await cloud.close!();
  assert.equal(P.primes.length, 0, 'the private cloud keeps no warm read'); assert.equal(localWorkerKept(), false, 'and keeps no worker');
  assert.ok(P.urls.every(u => u.startsWith('/launcher/tai/pcc/')), 'only the private cloud\'s routes');
});

/* ───────────────────────── A2: the tools' rule ends the system message; the turn's own message is short ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s3.a2.the_local_seats_turn_message_is_under_600_characters_plus_his_words_and_the_rule_ends_the_system_message', sourceRef: 'qwenResponder.ts ruleInSystem (withRule), blocks, promptLayers.ruleChars' }, async () => {
  await reset(); const L = launcher(), q = make(L); await prepared(q, L, 1);
  const r = await ask(q, SAY, { tools: true });
  assert.equal(L.gens.length, 1); const b = L.gens[0]!, sys = b.messages[0].content as string, fin = lastUser(b);
  assert.equal(b.messages.length, 2, 'the system message and the turn\'s own');
  assert.ok(sys.endsWith(RULE), 'the rule ends the system message'); assert.equal(fin.includes(RULE), false, 'and is not in the turn\'s message');
  assert.ok(fin.endsWith(`Ty asks: ${SAY}`), 'the turn\'s message ends with his words');
  const own = fin.length - SAY.length;
  console.log(`  local seat's turn message: ${fin.length} characters (${own} before his ${SAY.length}-character words: the clock note and its label)`);
  assert.ok(own < 600, `the turn's own message is under 600 characters plus his words (${own})`);
  assert.equal(r.receipt.promptLayers.ruleChars, RULE.length, 'the receipt says how much of the system message is the rule'); assert.equal(r.receipt.promptLayers.turnChars, fin.length);
  assert.equal(JSON.stringify(L.primes[0]!.messages[0]), JSON.stringify(b.messages[0]), 'it is the very system message the first warm read pinned');
  // the private cloud keeps its rule in the turn's message, as before
  const P = launcher(), cloud = make(P, { transport: 'pcc' }); await cloud.prepare!(new AbortController().signal); const pr = await ask(cloud, SAY, { tools: true });
  const pb = P.gens[0]!; assert.ok(lastUser(pb).includes(RULE), 'the private cloud: the rule is in the turn\'s message'); assert.equal((pb.messages[0].content as string).includes(RULE), false, 'not in its system message');
  assert.equal('ruleChars' in pr.receipt.promptLayers, false); await q.close!(); await cloud.close!();
});

/* ───────────────────────── A3: the answer after a look-up keeps the same tools ───────────────────────── */
interface Turn { out: string; L: ReturnType<typeof launcher>; routes: Array<Record<string, any>>; kept: number }
async function lookUpTurn(script: (n: number) => Frame[]): Promise<Turn> {
  await reset(); setQwenTools(true); saveDeepBrain('qwen');
  const L = launcher(script), routes: Array<Record<string, any>> = []; let kept = 0;
  const qwen = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as Q;
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), respond: async () => { throw new Error('the private cloud is never asked here'); } } as unknown as TaiResponder;
  const lookUp = (async (seat: TaiResponder, text: string, _q: string, ctx: TaiResponderContext) => { const out = await seat.respond(text, { ...ctx, hostRead: 'A made-up page says the studio opens at noon.' }); return { answered: true, text: out, reason: '', outcome: 'answered' }; }) as never;
  const seat = createDeepSeat({ pcc, qwen, setting: () => 'qwen', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic', toolList: (_c: unknown, brain?: 'pcc' | 'paid' | 'local') => turnToolsFor(deepToolList(brain), { screen: true }),
    toolDeps: { lookUp, keep: (async () => { kept++; return { outcome: 'kept' }; }) as never }, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1);
  const out = await seat.respond('When does the made-up studio open?', { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: () => {}, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext);
  await seat.close!(); await reset();
  return { out, L, routes, kept };
}
await provesAsync({ ...C, id: 'v6889.s3.a3.the_request_after_a_look_up_carries_the_same_tools_and_system_message_as_the_one_before_it', sourceRef: 'turn/deepTools.ts runDeepTool (keepTools), brains/deepSeat.ts askQwen (local seat only)' }, async () => {
  const t = await lookUpTurn(n => n === 1 ? [callFrame('look_up', { query: 'made-up studio opening time' })] : reply('It opens at noon.'));
  assert.equal(t.out, 'It opens at noon.'); assert.equal(t.L.gens.length, 2, 'the call, then the answer');
  const [a, b] = t.L.gens as [Body, Body];
  assert.deepEqual(a.tools, LIST); assert.deepEqual(b.tools, a.tools, 'the answer after the look-up carries the same tools as the request before it'); assert.equal(JSON.stringify(b.tools), JSON.stringify(a.tools), 'byte for byte');
  assert.equal(JSON.stringify(b.messages[0]), JSON.stringify(a.messages[0]), 'under the same system message, so the start both read is the same');
  assert.ok(lastUser(b).includes('A made-up page says the studio opens at noon.'), 'and it carries the read');
  assert.equal([...t.routes].reverse().find(r => r.deepTool)?.deepTool.ran, 'look_up'); assert.equal(t.routes.some(r => 'afterToolCalls' in r), false, 'she called nothing after it');
});
await provesAsync({ ...C, id: 'v6889.s3.a3.a_call_she_makes_in_the_answer_after_is_recorded_in_afterToolCalls_and_not_run', sourceRef: 'turn/deepTools.ts afterCalls (route afterToolCalls); sessionProtocol.ts TaiTurnRoute.afterToolCalls' }, async () => {
  const t = await lookUpTurn(n => n === 1 ? [callFrame('look_up', { query: 'made-up studio opening time' })] : [...reply('It opens at noon.'), callFrame('remember', { fact: 'The made-up studio opens at noon.' }, 'call_2')]);
  assert.equal(t.L.gens.length, 2, 'no third request: the call in the answer is not run'); assert.equal(t.kept, 0, 'the keeper was not asked');
  assert.equal(t.out, 'It opens at noon.');
  const after = t.routes.find(r => r.afterToolCalls); assert.ok(after, 'the route records it'); assert.deepEqual(after.afterToolCalls, ['remember']);
  assert.equal([...t.routes].reverse().find(r => r.deepTool)?.deepTool.ran, 'look_up', 'what ran was the look-up alone');
});
await provesAsync({ ...C, id: 'v6889.s3.a3.keepTools_is_only_for_the_seat_that_asks_for_it_the_default_answer_after_a_call_carries_no_tools', sourceRef: 'turn/deepTools.ts runDeepTool (keepTools; again.turnTools)' }, async () => {
  const seen: Array<TaiResponderContext['turnTools'] | undefined> = [];
  const seat = { respond: async (_t: string, c: TaiResponderContext) => { seen.push(c.turnTools); return 'It opens at noon.'; } } as unknown as TaiResponder;
  const lookUp = (async (s: TaiResponder, text: string, _q: string, c: TaiResponderContext) => ({ answered: true, text: await s.respond(text, c), reason: '', outcome: 'answered' })) as never;
  const turnTools = { tools: LIST, rule: RULE, onCall: () => {} } as never;
  const run = (keepTools?: boolean) => runDeepTool({ text: 'When?', words: '', calls: [{ id: 'c1', name: 'look_up', arguments: '{"query":"made-up studio"}' }], context: { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's', history: [], signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: () => {}, turnTools } as unknown as TaiResponderContext, seat, deps: { lookUp }, ...(keepTools ? { keepTools } : {}) });
  await run(); await run(true);
  assert.equal(seen[0], undefined, 'default: no tools, as before'); assert.ok(seen[1], 'keepTools: tools'); assert.equal(seen[1]!.tools, LIST, 'the same list'); assert.equal(seen[1]!.rule, RULE);
  assert.notEqual(seen[1], turnTools, 'with a call recorded here, not the turn\'s own recorder');
  const bare = (await Promise.resolve(runDeepTool({ text: 'When?', words: '', calls: [{ id: 'c1', name: 'look_up', arguments: '{}' }], context: { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's', history: [], signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: () => {} } as unknown as TaiResponderContext, seat, deps: { lookUp }, keepTools: true }))) as string;
  assert.equal(bare, 'It opens at noon.'); assert.equal(seen[2], undefined, 'keepTools with no tools in the turn gives none');
});

/* ───────────────────────── the private cloud and the paid brain: what they were sent before this session ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s3.a.the_private_clouds_and_the_paid_brains_requests_for_a_turn_with_no_document_are_byte_for_byte_what_cbd2ad51_sent', sourceRef: 'qwenResponder.ts (pcc, paid: stableLayout false, no ruleInSystem), deepTools.ts keepTools unset; tests/support/v6889-s3-bodies-cbd2ad51.json' }, async () => {
  await reset();
  const then = JSON.parse(readFileSync('tests/support/v6889-s3-bodies-cbd2ad51.json', 'utf8')) as Record<string, Body[]>, now = await captureBodies();
  assert.deepEqual(Object.keys(now), Object.keys(then)); assert.deepEqual(Object.keys(then), ['pcc-plain', 'pcc-tools-note-history', 'paid-tools-note-history', 'paid-look-up']);
  // v6.8.8.9 s6 (Gate E, rule 19): byte for byte, but the three tools that gained the optional title, day and time on purpose, which are read from the tools module
  assert.deepEqual(bodiesDifferOnlyInTheEditedTools(now, then), ['add_event', 'add_reminder', 'look_up', 'on_this_mac', 'start_errand', 'wait'], 'only the three tools of Gate E and the two descriptions of Gate Q differ from what cbd2ad51 sent');
  assert.equal(then['paid-look-up']!.length, 2); assert.equal('tools' in then['paid-look-up']![1]!, false, 'the paid brain\'s answer after a look-up carries no tools, as before');
  assert.ok(then['pcc-tools-note-history']![0]!.messages.at(-1).content.includes(TURN_TOOLS_RULE), 'and the rule is in the turn\'s message');
  await reset();
});

await reset();
finishEvidenceSuite('v6.8.8.9 s3 Gate A: the worker kept and her start pinned, the rule in the system message, the answer after a look-up with the same tools, the private cloud and the paid brain as they were');
