// v6.8.8.9 session 7, Gate A (A2: no conversation carries a clip) and Gate G2 (the pinned-start measure). $0: no model, no provider, loopback only; made-up words.
//   A   the real qwenResponder.ts (local seat) over a stand-in launcher that keeps every body it is sent: a typed turn, a spoken turn and a turn with history
//       send /launcher/tai/local/generate a body with no `audio` key anywhere (rule 22: proven on the request body at the seam).
//   G2a the PRODUCTION MlxRuntime.pinned_shared (scripts/locai-qwen-worker.py) on a fake self (tests/support/pinned-shared-check.py): an equal prefix shares
//       every pinned token and names no difference; a difference at index k names k, both token ids and the pinned side's piece; a prompt shorter than the
//       pinned start reports turnToken -1; nothing pinned, no cache or an encoder that fails is None.
//   G2b the real qwenResponder.ts keeps the generate's context event's `pinnedStart` on the turn's receipt (numbers and a piece of at most 24 characters), and a
//       context event without one leaves the receipt without one.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, toolRuleFor, wordedTools } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;   // rule 22
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
type Body = Record<string, any>;

/** A launcher that keeps every generate body and answers with the frames it is given (a context frame included). */
function launcher(context: Record<string, unknown> | null) {
  const generates: Body[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ ok: true, remembered: false, ms: 5, boundaryTokens: 9 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    generates.push({ path, ...body });
    const frames = [{ type: 'started', identity: IDENTITY }, ...(context ? [{ type: 'context', promptTokens: 60, droppedMessages: 0, ...context }] : []), { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, generates };
}
async function turn(L: ReturnType<typeof launcher>, origin: 'typed' | 'voice', history: Array<{ role: 'user' | 'assistant'; content: string }> = []): Promise<Record<string, any>> {
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  const receipts: Array<Record<string, any>> = [];
  await q.respond('Tell me something made up.', { turnIndex: history.length / 2 + 1, origin, currentTurnId: 'a-1', sessionId: 's-a', history, signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: (r: Record<string, any>) => { receipts.push(r); }, onRoute: () => {}, turnTools: { tools: LIST, rule: RULE, onCall: () => {} } } as unknown as TaiResponderContext);
  await q.close!();
  return receipts.at(-1)!;
}

await provesAsync({ ...C, id: 'v6889.s7.a.no_conversation_request_carries_a_clip', sourceRef: 'src/utils/tai/qwenResponder.ts (the body sent to /launcher/tai/local/generate)' }, async () => {
  const L = launcher(null);
  await turn(L, 'typed'); await turn(L, 'voice');
  await turn(L, 'typed', [{ role: 'user', content: 'Hello there.' }, { role: 'assistant', content: 'Hello.' }]);
  assert.equal(L.generates.length, 3, 'one generate per turn');
  for (const g of L.generates) {
    assert.ok(g.path.endsWith('/launcher/tai/local/generate'), g.path);
    assert.ok(!('audio' in g), `the body has no audio key: ${Object.keys(g).join(',')}`);
    assert.ok(!JSON.stringify(g).includes('"audio"'), 'and none anywhere inside it');
  }
});

/* ───────────── G2a: MlxRuntime.pinned_shared ───────────── */
const python = spawnSync('python3', ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).stdout.trim();
const check = (c: Record<string, unknown>): any => {
  const r = spawnSync(python, ['tests/support/pinned-shared-check.py', JSON.stringify(c)], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout.trim());
};
const codes = (s: string) => [...s].map(ch => ch.charCodeAt(0));

await provesAsync({ ...C, id: 'v6889.s7.g2.pinned_shared_counts_the_leading_tokens_a_turn_shares_with_the_pinned_start_and_names_the_first_difference', sourceRef: 'scripts/locai-qwen-worker.py MlxRuntime.pinned_shared' }, async () => {
  const pinned = codes('abcdef');
  const equal = check({ pinned, prompt: 'abcdef plus a turn' });
  assert.deepEqual(equal, { tokens: 6, shared: 6 }, 'the whole pinned start is the start of the turn: no difference named');
  assert.ok(!('firstDiffAt' in equal));
  const exactly = check({ pinned, prompt: 'abcdef' });
  assert.deepEqual(exactly, { tokens: 6, shared: 6 });
  const k = check({ pinned, prompt: 'abcXef and more' });
  assert.deepEqual(k, { tokens: 6, shared: 3, firstDiffAt: 3, pinnedToken: 100, turnToken: 88, pinnedPiece: 'd' }, 'a difference at index 3: both ids and the pinned side\'s piece');
  const first = check({ pinned, prompt: 'Xbcdef' });
  assert.equal(first.shared, 0); assert.equal(first.firstDiffAt, 0); assert.equal(first.pinnedToken, 97); assert.equal(first.turnToken, 88);
  const shorter = check({ pinned, prompt: 'abc' });
  assert.deepEqual([shorter.shared, shorter.firstDiffAt, shorter.pinnedToken, shorter.turnToken], [3, 3, 100, -1], 'a prompt that ends inside the pinned start: turnToken -1');
  const long = check({ pinned: codes('0123456789'), prompt: '0123!', pad: 'x'.repeat(40) });
  assert.ok(long.pinnedPiece.length <= 24, 'the piece is cut to 24 characters'); assert.equal(long.firstDiffAt, 4);
  assert.equal(check({ pinned, prompt: 'abcXef', decodeFails: true }).pinnedPiece, undefined, 'a piece that cannot be decoded is left out; the numbers stay');
  assert.equal(check({ pinned, prompt: 'abcXef', decodeFails: true }).firstDiffAt, 3);
  for (const none of [{ pinned: null }, { pinned: [] }, { noApc: true }, { noExact: true }, { pinned, encodeFails: true }]) assert.equal(check({ prompt: 'abcdef', ...none }), null, `nothing to measure: ${JSON.stringify(none)}`);
});

/* ───────────── G2b: the turn's receipt keeps it ───────────── */
await provesAsync({ ...C, id: 'v6889.s7.g2.the_turns_receipt_keeps_the_pinned_start_measure_from_the_context_event', sourceRef: 'src/utils/tai/qwenResponder.ts (context event pinnedStart)' }, async () => {
  const diff = await turn(launcher({ pinnedStart: { tokens: 2764, shared: 41, firstDiffAt: 41, pinnedToken: 7, turnToken: 9, pinnedPiece: 'LocAI made-up piece' } }), 'typed');
  assert.deepEqual(diff.pinnedStart, { tokens: 2764, shared: 41, firstDiffAt: 41, pinnedToken: 7, turnToken: 9, pinnedPiece: 'LocAI made-up piece' });
  const same = await turn(launcher({ pinnedStart: { tokens: 2764, shared: 2764 } }), 'typed');
  assert.deepEqual(same.pinnedStart, { tokens: 2764, shared: 2764 }, 'an equal prefix carries no difference');
  const long = await turn(launcher({ pinnedStart: { tokens: 10, shared: 3, firstDiffAt: 3, pinnedToken: 1, turnToken: 2, pinnedPiece: 'y'.repeat(60) } }), 'typed');
  assert.equal(long.pinnedStart.pinnedPiece.length, 24, 'a piece is at most 24 characters on the record');
  const junk = await turn(launcher({ pinnedStart: { tokens: 'many', shared: 3 } }), 'typed');
  assert.ok(!('pinnedStart' in junk), 'a measure that is not numbers is not recorded');
  const none = await turn(launcher({}), 'typed');
  assert.ok(!('pinnedStart' in none), 'a context event with no measure leaves the receipt without one');
  const noContext = await turn(launcher(null), 'typed');
  assert.ok(!('pinnedStart' in noContext));
});
await releaseKeptLocalWorker();
finishEvidenceSuite('v6.8.8.9 s7 Gate A and G2: no conversation request carries a clip; a turn\'s record says how much of her pinned start it shared and where it first differed');
