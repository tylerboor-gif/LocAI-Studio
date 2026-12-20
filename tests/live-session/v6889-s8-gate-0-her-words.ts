// v6.8.8.9 session 8, item 0.2 (her own words arrive in time). $0: no model, no network; made-up words, fixed clock.
//   1 on the request body at the engine's seam (rule 22): the real local seat's responder over a stand-in launcher keeps every generate body; the phraser's
//     body carries the same tools and the same stable start (system message) as the turn's, and differs only after it (the note with didThis).
//   2 a tool call in her answer is dropped: herOrLocai says LocAI's line with why 'tool-call'; the phraser never calls the turn's onReceipt.
//   3 her request's receipt `pinnedStart.shared` reaches herOrLocai's herShared and the route's macCommand.herShared.
//   4 the private cloud is never called only to phrase: localPhraser is null when the setting is not the local model (N6 itself is session 7's test).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { loadTaiBehavior } from '../../src/utils/tai/behaviorPrefs';
import { turnToolsFor, toolRuleFor, wordedTools } from '../../src/utils/tai/turn/tools';
import { deepToolList, toolWordingNow } from '../../src/utils/tai/router/intents';
import { QWEN_TOOLS_KEY, releaseKeptLocalWorker } from '../../src/utils/tai/brains/localSeat';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { saveDeepBrain, createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { seatPhraser, herOrLocai, askHer, didThisLine } from '../../src/utils/tai/mac/herWords';
import { runMacCommands, resetMacCommandsForTests, doingWhat, type MacCommandDeps } from '../../src/utils/tai/mac/commands';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import { resetAppHandsForTests, setTypingChoice, setPressingChoice } from '../../src/utils/tai/hands/appHands';
import { resetWorkForTests } from '../../src/utils/tai/hands/events';
import { resetTimersForTests } from '../../src/utils/tai/standing/timers';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const T0 = 1_800_000_000_000;
const OPEN: MacCommand = { kind: 'open_app', name: 'TextEdit' };
const ASKED = 'Open TextEdit for me.';
const reset = () => { resetMacCommandsForTests(); resetAppHandsForTests(); resetTimersForTests(); resetWorkForTests(); setTypingChoice('free'); setPressingChoice('free'); };
const deps = (): MacCommandDeps => ({
  dispatch: (async () => ({ status: 'ran', result: { value: { opened: true, app: 'TextEdit' } } })) as never,
  snapshot: (async () => ({ entries: [] })) as never, now: () => T0,
  typeIn: (async () => ({ line: 'Typed it.', outcome: 'done' })) as never, pressIn: (async () => ({ line: 'Pressed.', outcome: 'done' })) as never,
});

const LIST = wordedTools(turnToolsFor(deepToolList('local'), { screen: true }), toolWordingNow('local'));
const RULE = toolRuleFor(toolWordingNow('local'));
const PROFILE = (JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { profiles: Array<{ key: string; id: string; runtime: string; runtimeVersion: string; contextTokens: number }> }).profiles.find(p => p.key === 'qwen3.5-4b')!;
const IDENTITY = { id: PROFILE.id, runtime: PROFILE.runtime, runtimeVersion: PROFILE.runtimeVersion, configSha256: 'a'.repeat(64), contextTokens: PROFILE.contextTokens, fixture: false };
type Body = Record<string, any>;

function launcher() {
  const generates: Body[] = [];
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input); const body: Body = init?.body ? JSON.parse(String(init.body)) : {};
    if (path.endsWith('/status')) return json({ state: 'ready', configured: { pythonExists: true, modelExists: true, profileKnown: true }, health: { identity: IDENTITY } });
    if (path.endsWith('/launch') || path.endsWith('/stop') || path.endsWith('/cancel')) return json({ ok: true });
    if (path.endsWith('/prime')) return json({ ok: true, remembered: false, ms: 5, boundaryTokens: 9 });
    if (!path.endsWith('/generate')) return new Response('{}', { status: 404 });
    generates.push({ path, ...body });
    const frames = [{ type: 'started', identity: IDENTITY }, { type: 'context', promptTokens: 60, droppedMessages: 0, pinnedStart: { tokens: 2800, shared: 2793 } }, { type: 'text', text: 'Fine.' }, { type: 'metrics', outputTokens: 2, promptTokens: 60 }, { type: 'completed', metrics: { completionMs: 3 } }];
    return new Response(frames.map(f => JSON.stringify({ ...f, requestId: body.requestId })).join('\n') + '\n', { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  }) as typeof fetch;
  return { fetchImpl, generates };
}

/* ── 1: the request body at the seam ── */
await provesAsync({ ...C, id: 'v6889s8.g0.her_request_carries_the_seats_tools_and_the_same_stable_start_as_the_turn_and_differs_only_after_it', sourceRef: 'mac/herWords.ts seatPhraser (tools); qwenResponder.ts (body sent to /launcher/tai/local/generate)' }, async () => {
  const L = launcher();
  await releaseKeptLocalWorker(); globalThis.localStorage.removeItem(QWEN_TOOLS_KEY); resetPaidChoiceForTests(); saveDeepBrain('pcc');
  const q = createQwenResponder({ fetchImpl: L.fetchImpl, pollMs: 1, transport: 'qwen-local', seatTools: () => LIST, seatRule: () => RULE } as never) as unknown as TaiResponder;
  await q.prepare!(new AbortController().signal);
  const turnReceipts: Array<Record<string, any>> = [];
  const turnTools = { tools: LIST, rule: RULE, onCall: () => {} };
  const ctx = { turnIndex: 1, origin: 'typed', currentTurnId: 'g0-1', sessionId: 's-g0', history: [], signal: new AbortController().signal, behaviorText: loadTaiBehavior().text,
    onText: () => {}, onReceipt: (r: Record<string, any>) => { turnReceipts.push(r); }, onRoute: () => {}, turnTools } as unknown as TaiResponderContext;
  await q.respond(ASKED, ctx);
  const afterTurn = turnReceipts.length; assert.ok(afterTurn >= 1, 'the turn itself reports receipts');
  const phraser = seatPhraser(q, ASKED, ctx, { tools: turnTools });
  const r = await phraser(doingWhat([OPEN]), new AbortController().signal);
  await q.close!();
  assert.equal(L.generates.length, 2, 'one generate for the turn, one for her sentence');
  const [turnBody, herBody] = L.generates as [Body, Body];
  assert.ok(Array.isArray(turnBody.tools) && turnBody.tools.length > 0, 'the turn sends the seat\'s tools');
  assert.deepEqual(herBody.tools, turnBody.tools, 'her request carries the same tools');
  assert.equal(herBody.messages[0].role, 'system'); assert.equal(herBody.messages[0].content, turnBody.messages[0].content, 'the stable start (system message) is the same');
  assert.ok(String(turnBody.messages[0].content).includes(RULE.trim().slice(0, 40)) === String(herBody.messages[0].content).includes(RULE.trim().slice(0, 40)), 'the rule is in both or in neither system message');
  const didThis = didThisLine(doingWhat([OPEN]));
  assert.ok(!JSON.stringify(turnBody.messages).includes(didThis), 'the turn does not carry didThis');
  assert.ok(JSON.stringify(herBody.messages.slice(1)).includes(didThis), 'her request carries didThis after the stable start');
  assert.notDeepEqual(herBody.messages, turnBody.messages, 'the bodies differ only after the start');
  assert.deepEqual(r, { text: 'Fine.', shared: 2793 }, 'her sentence and the shared count read from the request\'s receipt');
  assert.equal(turnReceipts.length, afterTurn, 'her request\'s receipt was not forwarded to the turn\'s onReceipt');
});

/* ── stand-in seats ── */
const mkTurn = () => {
  const routes: Array<Record<string, any>> = []; const receipts: unknown[] = [];
  const base = { turnIndex: 1, origin: 'typed', currentTurnId: 'g0-2', sessionId: 's-g0', signal: new AbortController().signal, history: [], onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: () => {}, onReceipt: (r: unknown) => { receipts.push(r); } } as unknown as TaiResponderContext;
  return { routes, receipts, base };
};
const seatOf = (fn: (c: TaiResponderContext) => string) => ({ source: 's', label: 's', streaming: true, model: { requested: 's', resolved: 's' }, respond: async (_t: string, c: TaiResponderContext) => fn(c) }) as unknown as TaiResponder;

/* ── 2: a tool call in her answer ── */
await provesAsync({ ...C, id: 'v6889s8.g0.a_tool_call_in_her_answer_is_dropped_locais_line_is_said_with_why_tool_call_and_the_turns_receipt_is_untouched', sourceRef: 'mac/herWords.ts seatPhraser, herOrLocai' }, async () => {
  const t = mkTurn(); const tt = { tools: [{ name: 'x' }], rule: 'r', onCall: () => { throw new Error('the turn\'s own onCall must not be used'); } };
  const seat = seatOf(c => { c.turnTools!.onCall({ id: 'c1', name: 'open_app', arguments: '{}' }); c.onReceipt?.({ pinnedStart: { tokens: 10, shared: 4 } } as never); return 'I will open it.'; });
  const ask = askHer(seatPhraser(seat, ASKED, t.base, { tools: tt as never }), 'Open TextEdit.');
  const out = await herOrLocai(ask, ['done'], 'TextEdit is open.', ASKED);
  assert.equal(out.said, 'locai'); assert.equal(out.why, 'tool-call'); assert.equal(out.line, 'TextEdit is open.');
  assert.deepEqual(t.receipts, [], 'the phraser never called the turn\'s onReceipt');
});

/* ── 3: herShared ── */
await provesAsync({ ...C, id: 'v6889s8.g0.her_requests_shared_count_reaches_herOrLocai_and_the_route_macCommand', sourceRef: 'mac/herWords.ts herOrLocai (herShared); mac/commands.ts (macCommand.herShared)' }, async () => {
  const seat = seatOf(c => { c.onReceipt?.({ pinnedStart: { tokens: 2800, shared: 2793 } } as never); return 'TextEdit is open for you.'; });
  const t = mkTurn(); const tt = { tools: [], rule: '', onCall: () => {} };
  const out = await herOrLocai(askHer(seatPhraser(seat, ASKED, t.base, { tools: tt }), 'Open TextEdit.'), ['done'], 'TextEdit is open.', ASKED);
  assert.equal(out.said, 'hers'); assert.equal(out.herShared, 2793);
  reset(); const t2 = mkTurn();
  const ctx = { ...t2.base, phraseDone: { phrase: seatPhraser(seat, ASKED, t2.base, { tools: tt }), asked: ASKED } } as TaiResponderContext;
  const line = await runMacCommands([OPEN], ctx, 'owner-intent', deps());
  assert.equal(line, 'TextEdit is open for you.');
  const m = t2.routes.map(r => r.macCommand).filter(Boolean).at(-1); assert.equal(m.said, 'hers'); assert.equal(m.herShared, 2793);
  assert.deepEqual(t2.receipts, [], 'the turn\'s receipt is untouched');
});

/* ── 4: the private cloud is never called only to phrase ── */
await provesAsync({ ...C, id: 'v6889s8.g0.localPhraser_is_null_when_the_deep_brain_setting_is_the_private_cloud_so_it_is_never_asked_only_to_phrase', sourceRef: 'brains/deepSeat.ts localPhraser (session 7 N6 covers the hybrid hand-off)' }, async () => {
  const asked: string[] = []; const stub = (n: string) => ({ source: n, label: n, streaming: true, model: { requested: n, resolved: n }, respond: async () => { asked.push(n); return 'x'; } }) as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc: stub('pcc'), qwen: stub('qwen'), setting: () => 'pcc' } as never);
  assert.equal(seat.localPhraser(ASKED, mkTurn().base), null); assert.deepEqual(asked, []);
});

finishEvidenceSuite('v6889-s8-gate-0-her-words');
