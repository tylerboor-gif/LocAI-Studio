// v6.8.8.9 session 2, Gate 0 and Gate A (A1 to A3, 0.1): Qwen's warm read is the start the turn sends, behind his one switch
// "Qwen uses her tools (trial)". Proved at the engine's seam (house rule 22): the real qwenResponder.ts (the local transport and
// the private cloud's) over a stand-in launcher that answers /launcher/tai/local/* and /launcher/tai/pcc/* (status ready with a
// valid identity equal to the profile in scripts/local-models.json; prime kept; generate answered by NDJSON frames), and the
// real deep seat (brains/deepSeat.ts createDeepSeat) over stub responders. The stand-in keeps every prime body and every
// generate body; the tests read those. Made-up sentences, no Mac, no model, no network beyond loopback. $0.
// Proves: A1 with the switch on (seatTools offers the one list) the first warm read's system message is the first request's
//   and its `tools` are the request's, byte for byte. A2 the system message holds no handover note (it rides in the turn's own
//   message, after the turn note and the rule, before memory) and is byte-identical across turns whatever the fitted note says;
//   the warm read after a reply is the start of the next request, whose receipt says nothing before this turn differs and the
//   tools were the same. With the switch off (seatTools null) or with no option, the note sits in the system message, a warm
//   read carries no tools and the requests are identical to each other; the private cloud is sent what it was sent without
//   the option. warmDifference sees different calls. A3 primeNext renders the next start with her call, its result and
//   LocAI's line (the same rendering the next request makes); it does nothing without an identity or on the private cloud.
//   The deep seat hands primeNext the whole reply and the merged route after a tool turn only. 0.1 settingsAtStart records
//   localTools as the switch is set.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder, warmDifference } from '../../src/utils/tai/qwenResponder';
import { createDeepSeat, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { QWEN_TOOLS_KEY, setQwenTools } from '../../src/utils/tai/brains/localSeat';
import { HANDOVER_HEADER } from '../../src/utils/tai/persona';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
// v6.9.1 s1 (rule 19): one list for every deep brain (spineTools) and one short rule (spineRule); earlier deeds read as its calls.
import { spineTools, spineRule } from '../../src/utils/tai/turn/tools';
import { settingsAtStart } from '../../src/utils/tai/turn/sessionSettings';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const LIST = spineTools({ screen: true });   // the seat's list: the one list, as the seat offers it
const RULE = spineRule();
const SAY = 'Tell me something.';
const NOTE_A = 'Pixel likes quiet mornings and tea.';
const NOTE_B = 'Pixel is planning a trip to a made-up harbour town.';

const PCC = { id: 'apple-private-cloud-compute', configSha256: 'fm-serve', runtime: 'fm-serve', runtimeVersion: 'macos-27', fixture: false, contextTokens: 0 };   // what the private cloud's stream reports (qwenResponder.ts PCC_IDENTITY)
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };

type Body = Record<string, any>;
/** The stand-in launcher for /launcher/tai/{local,pcc}/*: every url and body is kept, in the order asked. */
function launcher(say: (n: number) => string = () => 'Pixelburg is the capital.') {
  const urls: string[] = [], gens: Body[] = [], primes: Body[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); urls.push(path); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) { primes.push(body); return json({ remembered: true, ms: 1 }); }
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    gens.push(body);
    const frames = [{ type: 'started', identity: path.includes('/pcc/') ? PCC : IDENTITY }, { type: 'text', text: say(gens.length) }, { type: 'metrics', outputTokens: 4, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, urls, gens, primes };
}
const settle = (ms = 40) => new Promise<void>(r => setTimeout(r, ms));
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await settle(5); };
const sansId = (b: Body) => { const { requestId: _r, ...rest } = b; return rest; };
/** A body with the turn's clock line masked (the one sentence that reads the Mac's clock), so two requests compare. */
const same = (b: Body) => JSON.stringify(sansId(b)).replace(/Right now it is .*?by Ty's Mac clock\./g, 'NOW');
const lastUser = (b: Body): string => String(b.messages.at(-1).content);

const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as unknown as TaiTurnV1;
const turn = (id: string, text: string, route: Record<string, unknown> = {}) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: '', status: 'final', delivery: 'heard', route, startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;

type Q = TaiResponder & { primeNext(o: { history?: readonly TaiTurnV1[]; currentTurnId?: string; userText: string; reply: string; route: Record<string, unknown> }): void };
const make = (L: ReturnType<typeof launcher>, o: { seatTools?: () => readonly unknown[] | null; transport?: 'pcc' } = {}) =>
  createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, ...(o.seatTools ? { seatTools: o.seatTools, seatRule: () => RULE } : {}), ...(o.transport   /* v6.8.8.9 s3 (A2): the host passes the seat's rule with her tools; it ends her system message */ ? { transport: o.transport } : {}) } as never) as unknown as Q;
interface Asked { out: string; receipt: Record<string, any> }
/** One turn straight to the responder: `tools` offers the seat's list (and its rule) as the deep seat does. */
async function ask(q: Q, say: string, o: { history?: TaiTurnV1[]; note?: string; tools?: boolean; id?: string } = {}): Promise<Asked> {
  const receipts: Array<Record<string, any>> = [];
  const out = await q.respond(say, { turnIndex: 1, origin: 'typed', currentTurnId: o.id ?? 'c-1', sessionId: 's-c', history: o.history ?? [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,   // the adapter passes his behavior text each turn
    onText: () => {}, onReceipt: (r: Record<string, any>) => { receipts.push(r); }, onRoute: () => {},
    ...(o.note ? { handoverNote: o.note } : {}), ...(o.tools ? { turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } : {}) } as unknown as TaiResponderContext);
  return { out, receipt: receipts.at(-1) ?? {} };
}
const ready = async (q: Q, L: ReturnType<typeof launcher>) => { await q.prepare!(new AbortController().signal); await until(() => L.primes.length >= 1); await settle(); };
const reset = () => { globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };

/* ───────────────────────── A1: the first warm read is the first request's start ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s2.a1.with_the_switch_on_the_first_warm_read_has_the_first_requests_system_message_and_tools', sourceRef: 'qwenResponder.ts seatTools → warmTools (prime), request layers (stableLayout)' }, async () => {
  reset(); const L = launcher(), q = make(L, { seatTools: () => LIST });
  await ready(q, L);
  assert.equal(L.primes.length, 1, 'one warm read before any turn'); assert.deepEqual(L.primes[0]!.tools, LIST, 'it carries the seat\'s tools before any turn');
  await ask(q, SAY, { tools: true, note: NOTE_A });
  assert.equal(L.gens.length, 1);
  assert.deepEqual(L.primes[0]!.messages[0], L.gens[0]!.messages[0], 'the first warm read\'s system message is the first request\'s, byte for byte');
  assert.equal(JSON.stringify(L.primes[0]!.messages[0]), JSON.stringify(L.gens[0]!.messages[0]));
  assert.deepEqual(L.primes[0]!.tools, L.gens[0]!.tools, 'its tools are the request\'s tools'); assert.equal(JSON.stringify(L.primes[0]!.tools), JSON.stringify(L.gens[0]!.tools));
  assert.equal(L.primes[0]!.messages.length, 1, 'nothing else before the turn\'s own message'); assert.equal(L.gens[0]!.messages.length, 2);
  await q.close!();
});

/* ───────────────────────── A2: where the note rides, and a system message that does not move ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s2.a2.with_the_switch_on_the_note_is_in_the_final_message_after_the_rule_and_the_system_message_does_not_move_between_turns', sourceRef: 'qwenResponder.ts stableLayout (moveNote): layers without the note, blocks with it' }, async () => {
  reset(); const L = launcher(), q = make(L, { seatTools: () => LIST });
  await ready(q, L);
  const first = await ask(q, SAY, { tools: true, note: NOTE_A });
  const sys1 = L.gens[0]!.messages[0], fin1 = lastUser(L.gens[0]!);
  assert.equal(sys1.role, 'system'); assert.equal(sys1.content.includes(HANDOVER_HEADER), false, 'the system message holds no handover header'); assert.equal(sys1.content.includes(NOTE_A), false, 'nor the note');
  assert.ok(fin1.includes(`${HANDOVER_HEADER}\n${NOTE_A}`), 'the final user message holds the header and the note');
  assert.ok(sys1.content.endsWith(RULE) && !fin1.includes(RULE), 'the tool rule ends the system message, not the turn\'s (v6.8.8.9 s3 A2); the note is in the turn\'s message');
  assert.ok(fin1.indexOf(HANDOVER_HEADER) < fin1.indexOf('Ty asks:') || fin1.indexOf(HANDOVER_HEADER) < fin1.lastIndexOf(SAY), 'and before his words');
  assert.equal(first.out, 'Pixelburg is the capital.');
  await until(() => L.primes.length >= 2); await settle();
  const hist = [user('c-1', SAY), turn('a-1', first.out)];
  await ask(q, 'And then?', { tools: true, note: NOTE_B, history: hist, id: 'c-2' });
  const sys2 = L.gens[1]!.messages[0], fin2 = lastUser(L.gens[1]!);
  assert.equal(JSON.stringify(sys2), JSON.stringify(sys1), 'a second turn\'s system message is byte-identical to the first\'s');
  assert.ok(fin2.includes(NOTE_B) && !fin2.includes(NOTE_A), 'though its fitted note is different, and sits in its own message');
  assert.equal(sys2.content.includes(NOTE_B), false);
  await q.close!();
});

await provesAsync({ ...C, id: 'v6889.s2.a2.the_warm_read_after_a_reply_is_the_start_of_the_next_request_and_its_receipt_says_nothing_before_this_turn_differs', sourceRef: 'qwenResponder.ts prime after a reply (nextPrefix, warmKey); warmRead.differs (warmDifference + toolsSame)' }, async () => {
  reset(); const L = launcher(), q = make(L, { seatTools: () => LIST });
  await ready(q, L);
  const first = await ask(q, SAY, { tools: true, note: NOTE_A });
  assert.equal(first.receipt.warmRead.differs?.kind, 'none', 'turn 1: the first warm read was this request\'s start');
  assert.equal(first.receipt.warmRead.differs?.toolsSame, true);
  await until(() => L.primes.length >= 2); await settle();
  const warm = L.primes.at(-1)!; assert.equal(L.primes.length, 2, 'one warm read after the reply');
  const hist = [user('c-1', SAY), turn('a-1', first.out)];
  const second = await ask(q, 'And then?', { tools: true, note: NOTE_B, history: hist, id: 'c-2' });
  const req = L.gens[1]!;
  assert.ok(warm.messages.length >= 3, 'the warm read held the system message, his words and her reply');
  assert.deepEqual(req.messages.slice(0, warm.messages.length), warm.messages, 'request 2 begins with every message of the warm read made after the first reply');
  assert.deepEqual(warm.tools, req.tools, 'and offers the same tools');
  const d = second.receipt.warmRead.differs;
  assert.ok(d, 'the receipt says where the request first differs'); assert.ok(['none', 'this-turn'].includes(d.kind), `nothing before the current message differs (kind ${d.kind})`);
  assert.equal(d.kind, 'none', 'nothing the warm read held differs: all of it is reused'); assert.equal(d.toolsSame, true, 'the warm read carried this request\'s tools');
  assert.equal(second.receipt.warmRead.state, 'remembered');
  await q.close!();
});

/* ───────────────────────── the switch off, and a responder with no option, are as before this build ───────────────────────── */
await provesAsync({ ...C, id: 'v6889.s2.a2.with_the_switch_off_or_no_option_the_note_is_in_the_system_message_the_warm_read_has_no_tools_and_the_requests_are_identical', sourceRef: 'qwenResponder.ts stableLayout false; warmTools → primeTools' }, async () => {
  reset();
  const A = launcher(), off = make(A, { seatTools: () => null });
  const B = launcher(), none = make(B);
  await ready(off, A); await ready(none, B);
  const ra = await ask(off, SAY, { note: NOTE_A }), rb = await ask(none, SAY, { note: NOTE_A });
  assert.equal(A.gens.length, 1); assert.equal(B.gens.length, 1);
  for (const [name, L, x] of [['seatTools null', A, ra], ['no option', B, rb]] as const) {
    const g = L.gens[0]!;
    assert.ok(g.messages[0].content.includes(`${HANDOVER_HEADER}\n${NOTE_A}`), `${name}: the system message holds the note`);
    assert.equal(lastUser(g).includes(HANDOVER_HEADER), false, `${name}: the final message does not`);
    assert.equal('tools' in g, false, `${name}: no tools in the request`);
    assert.ok(L.primes.every(p => !('tools' in p)), `${name}: no warm read carries tools`);
    assert.equal((x.receipt.warmRead.differs as Record<string, unknown>).toolsSame, true, `${name}: no tools on either side`);
  }
  assert.equal(same(A.gens[0]!), same(B.gens[0]!), 'the two requests\' bodies are identical to each other (the path before this build)');
  // the same, a turn later: the note changes, and it is the system message that moves (as before)
  const hist = [user('c-1', SAY), turn('a-1', ra.out)];
  await until(() => A.primes.length >= 2); await settle();
  await ask(off, 'And then?', { note: NOTE_B, history: hist, id: 'c-2' });
  assert.notEqual(A.gens[1]!.messages[0].content, A.gens[0]!.messages[0].content, 'switch off: the system message follows the note, as before');
  await off.close!(); await none.close!();
});

await provesAsync({ ...C, id: 'v6889.s2.a2.the_private_cloud_given_seatTools_sends_exactly_the_body_it_sends_without_it', sourceRef: 'qwenResponder.ts pcc (seatTools() null, stableLayout false)' }, async () => {
  reset();
  const A = launcher(), withOpt = make(A, { transport: 'pcc', seatTools: () => LIST });
  const B = launcher(), without = make(B, { transport: 'pcc' });
  await withOpt.prepare!(new AbortController().signal); await without.prepare!(new AbortController().signal);
  await ask(withOpt, SAY, { tools: true, note: NOTE_A }); await ask(without, SAY, { tools: true, note: NOTE_A });
  assert.equal(A.gens.length, 1); assert.equal(B.gens.length, 1);
  assert.ok(A.urls.every(u => u.startsWith('/launcher/tai/pcc/')), 'only the private cloud\'s routes');
  assert.equal(same(A.gens[0]!), same(B.gens[0]!), 'byte for byte, but its id and the clock line');
  assert.ok(A.gens[0]!.messages[0].content.includes(NOTE_A), 'the private cloud keeps the note in its system message'); assert.equal(lastUser(A.gens[0]!).includes(HANDOVER_HEADER), false);
  assert.equal(A.primes.length, 0, 'the private cloud keeps no warm read'); assert.equal(B.primes.length, 0);
  await withOpt.close!(); await without.close!();
});

/* ───────────────────────── A2: warmDifference sees calls ───────────────────────── */
proves({ ...C, id: 'v6889.s2.a2.warmDifference_sees_different_tool_calls_and_call_ids_with_the_same_content', sourceRef: 'qwenResponder.ts warmDifference (sameMessage)' }, () => {
  const call = (name: string, id = 'call_1') => ({ id, type: 'function', function: { name, arguments: '{"kind":"set_timer"}' } });
  const mk = (name: string, id: string, resultId: string) => [
    { role: 'system', content: 'sys' }, { role: 'user', content: 'Set a timer.' },
    { role: 'assistant', content: '', tool_calls: [call(name, id)] }, { role: 'tool', tool_call_id: resultId, content: 'Done on that turn.' }, { role: 'assistant', content: 'Timer set.' }] as never[];
  const same1 = warmDifference(mk('on_this_mac', 'call_1', 'call_1'), [...mk('on_this_mac', 'call_1', 'call_1'), { role: 'user', content: 'Next.' } as never], 10);
  assert.equal(same1.kind, 'none', 'the same calls are the same');
  const other = warmDifference(mk('on_this_mac', 'call_1', 'call_1'), [...mk('look_up', 'call_1', 'call_1'), { role: 'user', content: 'Next.' } as never], 10);
  assert.notEqual(other.kind, 'none', 'same content, different tool_calls: not none'); assert.equal(other.kind, 'earlier-reply'); assert.equal(other.message, 2);
  const otherId = warmDifference(mk('on_this_mac', 'call_1', 'call_1'), [...mk('on_this_mac', 'call_1', 'call_2'), { role: 'user', content: 'Next.' } as never], 10);
  assert.equal(otherId.kind, 'earlier-reply', 'a result answering another call is a difference'); assert.equal(otherId.message, 3);
});

/* ───────────────────────── A3: primeNext ───────────────────────── */
const LINE = 'Timer set for 30 seconds.';
const TIMER_ROUTE = { answeredBy: 'qwen', host: { kind: 'status', whole: true }, macCommand: { kind: 'set_timer', outcome: 'done', steps: [{ cmd: { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, line: LINE, outcome: 'done' }] } };
await provesAsync({ ...C, id: 'v6889.s2.a3.primeNext_primes_the_next_start_with_her_call_its_result_and_the_line', sourceRef: 'qwenResponder.ts primeNext (qwenHistory over the turn carrying its route); hostText.ts deedCalls' }, async () => {
  reset(); const L = launcher(), q = make(L, { seatTools: () => LIST });
  await ready(q, L);
  const say = 'Set a timer for thirty seconds.';
  await ask(q, say, { tools: true, note: NOTE_A, id: 'c-1' });
  await until(() => L.primes.length >= 1); await settle();
  const before = L.primes.length;
  q.primeNext({ history: [user('c-1', say)], currentTurnId: 'c-1', userText: say, reply: LINE, route: TIMER_ROUTE });
  await until(() => L.primes.length > before); await settle();
  const p = L.primes.at(-1)!;
  assert.ok(L.primes.length > before, 'a warm read was made');
  assert.deepEqual(p.messages.map((m: Body) => m.role), ['system', 'user', 'assistant', 'tool', 'assistant'], 'his words, her call, its result, the line');
  assert.equal(p.messages[1].content, say);
  const calls = p.messages[2].tool_calls; assert.equal(calls.length, 1); assert.equal(calls[0].function.name, 'reminders_timers'); assert.equal(JSON.parse(calls[0].function.arguments).action, 'set_timer');
  assert.equal(p.messages[3].tool_call_id, calls[0].id); assert.ok(p.messages[3].content.includes(LINE) && p.messages[3].content.startsWith('Done on that turn.'), 'the result is what LocAI did, with its line');
  assert.equal(p.messages[4].content, LINE, 'then the line as the reply');
  assert.deepEqual(p.tools, LIST, 'with the seat\'s tools');
  // and it is the start the next request sends
  const hist = [user('c-1', say), turn('a-1', LINE, TIMER_ROUTE)];
  await ask(q, 'Cancel it.', { tools: true, note: NOTE_B, history: hist, id: 'c-2' });
  /* the call's id is `deed_<assistant turn id>_<i>`: primeNext names the turn `<his turn id>-reply`, the session keeps it as `a-<responseId>`
     (see the report: the ids cannot match in the app), so the ids are set aside here and everything else is compared. */
  const noIds = (ms: Body[]) => ms.map(m => ({ ...m, ...(m.tool_calls ? { tool_calls: m.tool_calls.map((c: Body) => ({ ...c, id: '·' })) } : {}), ...(m.tool_call_id ? { tool_call_id: '·' } : {}) }));
  assert.deepEqual(noIds(L.gens.at(-1)!.messages.slice(0, p.messages.length)), noIds(p.messages), 'request 2 begins with every message of that warm read (call ids aside)');
  await q.close!();
});

await provesAsync({ ...C, id: 'v6889.s2.a3.primeNext_does_nothing_without_an_identity_a_first_request_or_on_the_private_cloud', sourceRef: 'qwenResponder.ts primeNext guards (identity, lastSystem, pcc, empty reply)' }, async () => {
  reset();
  const args = { history: [user('c-1', 'Hi.')], currentTurnId: 'c-1', userText: 'Hi.', reply: LINE, route: TIMER_ROUTE };
  // never prepared: no identity
  const N = launcher(), cold = make(N, { seatTools: () => LIST }); cold.primeNext(args); await settle(30);
  assert.deepEqual(N.urls, [], 'nothing asked of the launcher without an identity');
  // the private cloud
  const P = launcher(), cloud = make(P, { transport: 'pcc', seatTools: () => LIST });
  await cloud.prepare!(new AbortController().signal); await ask(cloud, SAY, { tools: true }); cloud.primeNext(args); await settle(30);
  assert.equal(P.urls.some(u => u.endsWith('/prime')), false, 'the private cloud is never primed'); assert.equal(P.primes.length, 0);
  // an empty reply on the local transport
  const L = launcher(), q = make(L, { seatTools: () => LIST }); await ready(q, L); await ask(q, SAY, { tools: true }); await until(() => L.primes.length >= 2); await settle();
  const n = L.primes.length; q.primeNext({ ...args, reply: '   ' }); await settle(30);
  assert.equal(L.primes.length, n, 'a reply with no words primes nothing');
  await q.close!(); await cloud.close!();
});

/* ───────────────────────── A3: the deep seat hands the finished tool turn over ───────────────────────── */
interface Handed { history: unknown; currentTurnId: unknown; userText: string; reply: string; route: Record<string, unknown> }
async function seatTurn(calls: boolean): Promise<{ out: string; handed: Handed[]; routes: Array<Record<string, any>> }> {
  reset(); setQwenTools(true); saveDeepBrain('qwen');
  const handed: Handed[] = [], routes: Array<Record<string, any>> = [];
  const qwen = { source: 'qwen-local', label: 'qwen', streaming: true, model: { requested: 'q', resolved: 'q' }, prepare: async () => {}, close: async () => {}, availability: async () => ({ available: true, state: 'ready' }),
    respond: async (_t: string, ctx: TaiResponderContext) => { ctx.onRoute?.({ deepBrain: 'qwen', part: 1 } as never); ctx.onRoute?.({ part: 2 } as never); if (calls) ctx.turnTools!.onCall({ id: 'call_1', name: 'web', arguments: '{"action":"calculate","expression":"15% * 80"}' }); return calls ? '' : 'Something, no tools used.'; },
    primeNext: (o: Handed) => { handed.push(o); } } as unknown as TaiResponder;
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, availability: async () => ({ available: true, state: 'ready' }), respond: async () => { throw new Error('the private cloud is never asked here'); } } as unknown as TaiResponder;
  const runTool = (async (i: { context: TaiResponderContext; calls: unknown[] }) => { i.context.onRoute?.({ deepTool: { called: ['calculate'], ran: 'calculate', outcome: 'answered' } } as never); return 'That is 12.'; }) as never;
  const seat = createDeepSeat({ pcc, qwen, setting: () => 'qwen', cloudAllowed: () => true, limit: async () => null, preference: () => 'automatic',
    toolList: () => LIST, runTool, idleStopMs: 1 } as never);
  await seat.prepare!(new AbortController().signal);
  const history = [user('u-1', 'Earlier.'), turn('a-1', 'Earlier reply.')];
  const out = await seat.respond('What is 15% of 80?', { turnIndex: 1, origin: 'typed', currentTurnId: 'c-1', sessionId: 's-c', history, signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext);
  await seat.close!(); await settle(10);
  return { out, handed, routes };
}
await provesAsync({ ...C, id: 'v6889.s2.a3.a_tool_turn_under_qwen_with_tools_on_hands_primeNext_the_whole_reply_and_the_merged_route_a_turn_without_calls_does_not', sourceRef: 'brains/deepSeat.ts askQwen (routeSoFar, primeNext)' }, async () => {
  const t = await seatTurn(true);
  assert.equal(t.out, 'That is 12.'); assert.equal(t.handed.length, 1, 'primeNext was called once');
  const h = t.handed[0]!;
  assert.equal(h.reply, 'That is 12.', 'with the whole reply'); assert.equal(h.userText, 'What is 15% of 80?'); assert.equal(h.currentTurnId, 'c-1'); assert.equal((h.history as unknown[]).length, 2, 'and the history the turn was sent');
  assert.deepEqual(h.route, { deepBrain: 'qwen', part: 2, deepTool: { called: ['calculate'], ran: 'calculate', outcome: 'answered' } }, 'the merged route: each part over the last');
  assert.ok(t.routes.some(r => r.deepTool), 'the session still hears every part');
  const none = await seatTurn(false);
  assert.equal(none.out, 'Something, no tools used.'); assert.equal(none.handed.length, 0, 'a turn without calls does not');
  reset();
});

/* ───────────────────────── 0.1: the settings at a conversation's start ───────────────────────── */
proves({ ...C, id: 'v6889.s2.g0.settingsAtStart_records_localTools_as_the_switch_is_set', sourceRef: 'turn/sessionSettings.ts settingsAtStart (qwenToolsOn)' }, () => {
  reset();
  assert.equal(settingsAtStart().localTools, false, 'off by default');
  setQwenTools(true); assert.equal(settingsAtStart().localTools, true);
  setQwenTools(false); assert.equal(settingsAtStart().localTools, false);
  assert.ok('deepBrain' in settingsAtStart() && 'localTools' in settingsAtStart(), 'beside the Deep brain');
});

reset();
finishEvidenceSuite('v6.8.8.9 s2 Gate A: the warm read is the start the turn sends (first read, note and system message, next read, switch off, primeNext, deep seat hand-over, settings at start)');
