// v6.8.8.10 session 2, Gate 0 (0.3): her warm start never ends on his message, waits (a little) for his starred examples, and every start
// refused busy gets its own second ask. Ty's 12-20 records: Gemma replies 4 and 5 `warmRead.code` prime-messages (a turn whose reply did not do
// what was asked is left out of the history, so the next start ended on his message and the worker refuses that); Qwen turn 1 `pinnedStart.firstDiffAt`
// 2628 (the pin was read before his examples arrived, and its one retry was spent on the start without them). The real qwenResponder.ts
// (primeMessagesOf, QWEN_PRIME_MAX_MESSAGES, primeNext, prepare's first warm read, the busy retry) over a stand-in launcher that keeps every
// /prime body, and the real teacher/styleExamples.ts (styleExamplesReady). Made-up text, no model, no network. $0.
// Proves: primeMessagesOf trims his trailing messages, ends on her reply or a tool's result or is her system message alone, and is system only
// past 63 messages; primeNext after a turn whose history ends on his message sends a /prime ending on her or a tool's message (or system only);
// styleExamplesReady is immediate when never started, settles after the first read and after `ms` when the read hangs; the first warm read waits
// for it (asked with QWEN_EXAMPLES_WAIT_MS), and goes on if it fails; a start refused busy and then a different start refused busy each get one
// more ask after QWEN_PRIME_RETRY_MS, and neither is asked in a loop.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder, primeMessagesOf, QWEN_PRIME_MAX_MESSAGES, QWEN_PRIME_RETRY_MS, QWEN_EXAMPLES_WAIT_MS } from '../../src/utils/tai/qwenResponder';
import { startStyleExamples, styleExamplesReady, setStyleExamplesForTests } from '../../src/utils/tai/teacher/styleExamples';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { spineTools, SPINE_RULE } from '../../src/utils/tai/turn/tools';   // v6.9.1 s1 (rule 19): one list, one rule
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import type { TaiResponder } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Msg = { role: 'system' | 'user' | 'assistant' | 'tool'; content: string };
type Body = Record<string, any>;
const sys: Msg = { role: 'system', content: 'Her made-up start.' };
const u = (c: string): Msg => ({ role: 'user', content: c }), a = (c: string): Msg => ({ role: 'assistant', content: c }), tl = (c: string): Msg => ({ role: 'tool', content: c });
const delay = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
async function until<T>(fn: () => T, test: (v: T) => boolean, label: string, ms = 6000): Promise<T> { for (const end = Date.now() + ms; ; await delay(10)) { const v = fn(); if (test(v)) return v; if (Date.now() > end) throw new Error(`Timed out: ${label}`); } }
const endsRight = (ms: readonly Msg[]) => ms.length === 1 || ms.at(-1)!.role === 'assistant' || ms.at(-1)!.role === 'tool';

proves({ ...C, id: 'v68810.s2.0_3.primeMessagesOf_never_ends_on_his_message_and_is_her_system_message_alone_otherwise', sourceRef: 'qwenResponder.ts primeMessagesOf, QWEN_PRIME_MAX_MESSAGES' }, () => {
  assert.equal(QWEN_PRIME_MAX_MESSAGES, 63);
  assert.deepEqual(primeMessagesOf('S', [u('hi'), a('hello')]), [{ role: 'system', content: 'S' }, u('hi'), a('hello')], 'ending on her reply: as it is');
  assert.deepEqual(primeMessagesOf('S', [u('hi'), a('', ), tl('done')]).map(m => m.role), ['system', 'user', 'assistant', 'tool'], 'ending on a tool result: as it is');
  assert.deepEqual(primeMessagesOf('S', [u('hi'), a('hello'), u('and?')]).map(m => m.content), ['S', 'hi', 'hello'], 'his trailing message is set aside');
  assert.deepEqual(primeMessagesOf('S', [u('hi'), a('hello'), u('and?'), u('more?')]).map(m => m.content), ['S', 'hi', 'hello'], 'all of his trailing messages');
  for (const h of [[], [u('only his')], [u('a'), u('b')]]) assert.deepEqual(primeMessagesOf('S', h), [{ role: 'system', content: 'S' }], `system alone: ${h.length} message(s)`);
  const fits = Array.from({ length: 62 }, (_, i) => (i % 2 ? a(`a${i}`) : u(`u${i}`)));   // 62 history + system = 63: the bound
  assert.equal(primeMessagesOf('S', fits).length, 63, 'system and 62 messages are inside the bound'); assert.ok(endsRight(primeMessagesOf('S', fits)));
  const over = [...fits, u('x'), a('y')]; assert.deepEqual(primeMessagesOf('S', over), [{ role: 'system', content: 'S' }], 'over 63 messages in all: system only');
  const input = [u('hi'), a('hello'), u('and?')]; primeMessagesOf('S', input); assert.equal(input.length, 3, 'the history given is not changed');
});

/* ───────────── the responder over a stand-in launcher ───────────── */
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
function launcher(prime: (n: number) => Response = () => okRead()) {
  const primes: Body[] = [], times: number[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/generate')) {
      const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
      const frames = [{ type: 'started', identity: IDENTITY }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 40 }, { type: 'completed', metrics: { completionMs: 2 } }];
      return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
    }
    if (path.endsWith('/prime')) { primes.push(init?.body ? JSON.parse(String(init.body)) : {}); times.push(Date.now()); return prime(primes.length); }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
  return { fetchImpl, primes, times };
}
const okRead = () => new Response(JSON.stringify({ ok: true, remembered: false, ms: 5, boundaryTokens: 9 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
const busy = () => new Response(JSON.stringify({ ok: false, error: { code: 'prime-busy', message: 'made up' } }), { status: 409, headers: { 'Content-Type': 'application/json' } });
const LIST = spineTools({ screen: true }), LIST_B = LIST.slice(0, -1);   // one tool fewer: a different start
const reset = async () => { await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc'); };
type Q = TaiResponder & { primeNext(o: { history?: readonly TaiTurnV1[]; currentTurnId?: string; userText: string; reply: string; route: Record<string, unknown> }): void };
const user = (id: string, text: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', status: 'final', revisions: 0, startedAt: 1, updatedAt: 1, text }) as unknown as TaiTurnV1;
const reply = (id: string, text: string, route: Record<string, unknown> = {}) => ({ id, role: 'assistant', responseId: `r-${id}`, source: 'qwen-local', generatedText: text, heardText: '', status: 'final', delivery: 'heard', route, startedAt: 1, updatedAt: 1 }) as unknown as TaiTurnV1;
const make = (L: ReturnType<typeof launcher>, extra: Record<string, unknown> = {}) => createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => SPINE_RULE, styleExamplesReady: async () => undefined, ...extra } as never) as unknown as Q;

await provesAsync({ ...C, id: 'v68810.s2.0_3.primeNext_after_a_turn_whose_history_ends_on_his_message_sends_a_start_the_worker_takes', sourceRef: 'qwenResponder.ts primeNext (primeMessagesOf)' }, async () => {
  await reset(); const L = launcher();
  const q = make(L); await q.prepare!(new AbortController().signal); await until(() => L.primes.length, n => n >= 1, 'the first warm read'); await delay(40);
  await q.respond('Hello there.', { turnIndex: 1, origin: 'typed', currentTurnId: 'c-0', sessionId: 's-p2', history: [], signal: new AbortController().signal, onText: () => {}, onReceipt: () => {}, onRoute: () => {}, turnTools: { tools: LIST, rule: SPINE_RULE, onCall: () => {} } } as never);   // a request: the start the next turn sends is known
  await delay(60);
  // Her reply is LocAI's own words only (a host-only reply is never hers in the history), so the rendered history ends on his message.
  const hostOnly = { host: { kind: 'status', whole: true } };
  const before = L.primes.length;
  q.primeNext({ history: [user('c-0', 'Hello there.'), reply('a-0', 'Hi, Ty.'), user('c-1', 'Do the thing.')], currentTurnId: 'c-1', userText: 'Do the thing.', reply: 'Nothing was done.', route: hostOnly });
  await until(() => L.primes.length, n => n > before, 'the warm read after the turn'); await delay(30);
  const p1 = L.primes.at(-1)!.messages as Msg[]; assert.ok(endsRight(p1), `ends on her reply, a tool result or is system alone: ${p1.map(m => m.role).join(',')}`);
  assert.deepEqual(p1.map(m => m.role), ['system', 'user', 'assistant'], 'the earlier exchange stays; his unanswered message is set aside'); assert.equal(p1[1]!.content, 'Hello there.');
  const b2 = L.primes.length;
  q.primeNext({ history: [], currentTurnId: 'c-9', userText: 'Do it.', reply: 'Nothing was done.', route: hostOnly });
  await until(() => L.primes.length, n => n > b2, 'the warm read of a first turn'); await delay(30);
  const p2 = L.primes.at(-1)!.messages as Msg[]; assert.deepEqual(p2.map(m => m.role), ['system'], 'nothing before his message: her system message alone');
  // A turn of hers with words ends on her reply, as before.
  const b3 = L.primes.length;
  q.primeNext({ history: [user('c-3', 'Hello.')], currentTurnId: 'c-3', userText: 'Hello.', reply: 'Hi, Ty.', route: {} });
  await until(() => L.primes.length, n => n > b3, 'the warm read after an ordinary reply'); await delay(30);
  const p3 = L.primes.at(-1)!.messages as Msg[]; assert.deepEqual(p3.map(m => m.role), ['system', 'user', 'assistant']); assert.equal(p3.at(-1)!.content, 'Hi, Ty.');
  for (const b of L.primes) assert.ok(endsRight(b.messages), 'no warm read of this test ever ended on his message');
  await q.close!();
});

/* ───────────── styleExamplesReady ───────────── */
await provesAsync({ ...C, id: 'v68810.s2.0_3.styleExamplesReady_is_immediate_when_never_started_and_settles_after_the_first_read_or_ms', sourceRef: 'teacher/styleExamples.ts styleExamplesReady, startStyleExamples' }, async () => {
  setStyleExamplesForTests(null, null);
  const t0 = Date.now(); await styleExamplesReady(5000); assert.ok(Date.now() - t0 < 500, 'never started: at once');
  let release: () => void = () => undefined, calls = 0;
  const hang = (async () => { calls++; await new Promise<void>(r => { release = r; }); return new Response(JSON.stringify({ examples: ['A starred reply.'] })); }) as typeof fetch;
  setStyleExamplesForTests(null, hang); startStyleExamples(); await until(() => calls, n => n === 1, 'the first read began');
  const t1 = Date.now(); await styleExamplesReady(60); const waited = Date.now() - t1; assert.ok(waited >= 40 && waited < 1500, `a hanging read: settles after ms (${waited} ms)`);
  let settled = false; const p = styleExamplesReady(5000).then(() => { settled = true; }); await delay(30); assert.equal(settled, false, 'waits while the read is out');
  release(); await p; assert.equal(settled, true, 'settles as soon as the read answers');
  const t2 = Date.now(); await styleExamplesReady(5000); assert.ok(Date.now() - t2 < 500, 'after the first read: at once');
  const bad = (async () => { throw new Error('no launcher'); }) as unknown as typeof fetch; setStyleExamplesForTests(null, bad); startStyleExamples(); await styleExamplesReady(5000);   // a failed read settles it too, never rejects
  setStyleExamplesForTests(null, null);
});

await provesAsync({ ...C, id: 'v68810.s2.0_3.the_first_warm_read_waits_for_his_examples_and_goes_on_without_them_if_the_wait_fails', sourceRef: 'qwenResponder.ts prepare (examplesFirst, QWEN_EXAMPLES_WAIT_MS)' }, async () => {
  assert.ok(QWEN_EXAMPLES_WAIT_MS > 0 && QWEN_EXAMPLES_WAIT_MS <= 3000);
  await reset(); let release: () => void = () => undefined; const waited: number[] = [];
  const L = launcher(), q = make(L, { styleExamplesReady: (ms: number) => { waited.push(ms); return new Promise<void>(r => { release = r; }); } });
  await q.prepare!(new AbortController().signal); await delay(120);
  assert.deepEqual(waited, [QWEN_EXAMPLES_WAIT_MS], 'asked once, bounded by the wait'); assert.equal(L.primes.length, 0, 'no warm read while his examples are awaited');
  release(); await until(() => L.primes.length, n => n >= 1, 'the warm read after the examples'); assert.equal(L.primes[0]!.messages.length, 1); await q.close!();
  await reset(); const L2 = launcher(), q2 = make(L2, { styleExamplesReady: () => Promise.reject(new Error('made up')) });
  await q2.prepare!(new AbortController().signal); await until(() => L2.primes.length, n => n >= 1, 'a failed wait goes on'); await q2.close!();
  await reset(); const L3 = launcher(), asked: number[] = [], q3 = make(L3, { transport: 'pcc', styleExamplesReady: (ms: number) => { asked.push(ms); return Promise.resolve(); } });
  await q3.prepare!(new AbortController().signal); await delay(60); assert.deepEqual(asked, [], 'the private cloud keeps no warm start and never waits for his examples'); await q3.close!();
});

/* ───────────── the busy retry is per start ───────────── */
await provesAsync({ ...C, id: 'v68810.s2.0_3.a_start_refused_busy_and_then_a_different_start_refused_busy_each_get_their_own_second_ask', sourceRef: 'qwenResponder.ts prime (retriedBusy per start asked)' }, async () => {
  assert.ok(QWEN_PRIME_RETRY_MS > 0 && QWEN_PRIME_RETRY_MS <= 2000); assert.notEqual(JSON.stringify(LIST), JSON.stringify(LIST_B), 'two different starts');
  await reset(); let tools = LIST, changed: () => void = () => undefined;
  const L = launcher(n => (n <= 3 ? busy() : okRead())), q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => tools, seatRule: () => SPINE_RULE, styleExamplesReady: async () => undefined, subscribeSeatTools: (f: () => void) => { changed = f; return () => undefined; } } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  await until(() => L.primes.length, n => n === 1, 'start A asked'); await delay(40);
  tools = LIST_B; changed();   // a different start (her tools changed) while A's retry is waiting
  await until(() => L.primes.length, n => n >= 2, 'start B asked'); assert.notEqual(JSON.stringify(L.primes[0]!.tools), JSON.stringify(L.primes[1]!.tools), 'B is not A');
  // Both refused busy: A's retry, then B's own. (A boolean spent on A would leave B with none.)
  await until(() => L.primes.length, n => n >= 4, 'each start had its own second ask', QWEN_PRIME_RETRY_MS * 4);
  const settledAt = L.primes.length; await delay(QWEN_PRIME_RETRY_MS + 500); assert.equal(L.primes.length, settledAt, 'and neither is asked in a loop');
  await q.close!();
});

finishEvidenceSuite('v68810-s2-gate-0-prime');
