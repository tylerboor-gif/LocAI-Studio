// v6.8.8.8 session 7, Gate O row O2: every call of a paid answer's first batch reaches LocAI, in the model's order.
// Cause (Ty 12-08, two commands in one sentence): paidGenerate sent only the first client-tool call as a `tool` event, so a second call
// in the same answer was dropped. Both engines hand a batch's calls over one by one in the order written, report what onClientTool /
// onFunctionCall throws to the model and go on to the next, and the abort then stops the next round; paidGenerate now sends each of the
// first MAX_PAID_CALLS (4) as its own `tool` event, ids `call_<requestId>`, `call_<requestId>_2`..., and the turn still ends with no
// second round (brains/paidBrain.ts paidGenerate, onCall, MAX_PAID_CALLS).
// Real here (rule 22, the engine's seam): paidGenerate with the REAL engines (src/utils/anthropic.ts sendClaudeMessage and
// src/utils/geminiTurn.ts > geminiInteractionsEngine.ts runInteractions), the real deep seat (brains/deepSeat.ts), createQwenResponder over the
// paid transport and turn/deepTools.ts runDeepTool. Stubbed: globalThis.fetch at the wire (made-up SSE answers; every request is counted and
// kept), and the Mac dep of runDeepTool (it records what it was given). Made-up keys and arguments. No Mac, no model, no network. $0.
// Proves: 1 Claude's one answer with two tool_use blocks is two `tool` events in order with their names and arguments, one request on the
// wire, finishReason tool_calls; 2 the same for Gemini (requires_action, two function_call steps); 3 five calls send the first four; 4 through
// the deep seat the two calls are two Mac commands in one runMacCommands call, first first, and the same run with the old behaviour put back
// (only the first `tool` event of the stream) fails the same check.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createDeepSeat } from '../../src/utils/tai/brains/deepSeat';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { paidGenerate, paidReadiness, paidName, paidModelOf, setPaidChoice as choosePaidModel, setPaidKeysForTests, resetPaidBrainForTests, saveGeminiKeyTier, MAX_PAID_CALLS } from '../../src/utils/tai/brains/paidBrain';
import { withheldOf } from '../../src/utils/tai/brains/paidSight';
// v6.9.1 s1 (rule 19): her tools are the one list (turn/tools.ts spineTools), each call a tool with its action.
import { spineTools } from '../../src/utils/tai/turn/tools';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import type { MacCommand } from '../../src/utils/tai/mac/macCommand';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.8.10 s5 (Z0.2, rule 19): the paid brain answers only while his Paid brain permission is on, so every choice here is made with it on.
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
const setPaidChoice: typeof choosePaidModel = c => { setPaidBrainAllowed(true); choosePaidModel(c); };

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
type Line = Record<string, unknown> & { type: string };
const readStream = async (res: Response) => { assert.equal(res.status, 200); return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l) as Line); };
const sse = (events: Array<Record<string, unknown>>, key: 'type' | 'event_type') => events.map(e => `event: ${String(e[key])}\ndata: ${JSON.stringify(e)}\n\n`).join('');

/* made-up calls, in the order the model wrote them */
const CALLS: Array<{ name: string; args: Record<string, unknown> }> = [
  { name: 'mac_hands', args: { action: 'open_app', app: 'Notes' } }, { name: 'reminders_timers', args: { action: 'set_timer', amount: 30, unit: 'seconds' } }, { name: 'reminders_timers', args: { action: 'time_left' } },
  { name: 'reminders_timers', args: { action: 'cancel_timer' } }, { name: 'mac_hands', args: { action: 'open_app', app: 'Calendar' } },
];
/* the wire's answers: one assistant message / one interaction holding all the calls; any later request would get a plain answer (and be counted) */
const claudeWire = (calls: typeof CALLS) => [
  { type: 'message_start', message: { usage: { input_tokens: 40 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'On it. ' } }, { type: 'content_block_stop', index: 0 },
  ...calls.flatMap((c, i) => [{ type: 'content_block_start', index: i + 1, content_block: { type: 'tool_use', id: `toolu_made_${i + 1}`, name: c.name, input: {} } },
    { type: 'content_block_delta', index: i + 1, delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.args) } }, { type: 'content_block_stop', index: i + 1 }]),
  { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 20 } }, { type: 'message_stop' }];
const claudeLater = [{ type: 'message_start', message: { usage: { input_tokens: 60 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'LATER ROUND' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }, { type: 'message_stop' }];
const geminiWire = (calls: typeof CALLS, status = 'requires_action') => [
  { event_type: 'interaction.created', interaction: { id: 'v1_made', status: 'in_progress', model: 'gemini-4-hydrogen' } },
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'On it. ' } }, { event_type: 'step.stop', index: 0 },
  ...calls.flatMap((c, i) => [{ event_type: 'step.start', index: i + 1, step: { type: 'function_call', id: `fc_made_${i + 1}`, name: c.name, arguments: {} } },
    { event_type: 'step.delta', index: i + 1, delta: { type: 'arguments_delta', arguments: JSON.stringify(c.args) } }, { event_type: 'step.stop', index: i + 1 }]),
  { event_type: 'interaction.completed', interaction: { id: 'v1_made', status, usage: { total_input_tokens: 30, total_output_tokens: 6 } } }];
const geminiLater = [{ event_type: 'interaction.created', interaction: { id: 'v1_later', status: 'in_progress', model: 'gemini-4-hydrogen' } }, { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'LATER ROUND' } }, { event_type: 'step.stop', index: 0 }, { event_type: 'interaction.completed', interaction: { id: 'v1_later', status: 'completed', usage: { total_input_tokens: 9, total_output_tokens: 2 } } }];

/** Put fetch at the wire: the first request gets the batch, any other the plain answer; every request body is kept. */
async function onWire<T>(provider: 'claude' | 'gemini', calls: typeof CALLS, run: () => Promise<T>): Promise<{ out: T; requests: Array<{ url: string; body: Record<string, any> }> }> {
  const requests: Array<{ url: string; body: Record<string, any> }> = [], original = globalThis.fetch;
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) });
    const first = requests.length === 1;
    const text = provider === 'claude' ? sse(first ? claudeWire(calls) : claudeLater, 'type') : sse(first ? geminiWire(calls) : geminiLater, 'event_type') + 'event: done\ndata: [DONE]\n\n';
    return new Response(text, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try { return { out: await run(), requests }; } finally { globalThis.fetch = original; }
}
const model = (provider: 'claude' | 'gemini') => { const m = paidModelOf(provider === 'claude' ? 'claude-sonnet-5-5' : 'gemini-4-hydrogen')!; setPaidChoice({ model: m.id, level: m.defaultLevel, maxOutput: 2048 }); };
const asked = (requestId = 'req-o2') => ({ requestId, messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'Open Notes and set a timer for 30 seconds.' }], tools: spineTools() });
/* the launcher's native route is stubbed so the Mac stand-in is the only thing a command reaches */
setNativeTransportForTests((async () => new Response('{}', { status: 404 })) as typeof fetch);
const setup = (provider: 'claude' | 'gemini') => { resetPaidBrainForTests(); saveGeminiKeyTier(provider === 'gemini'); setPaidKeysForTests(() => 'made-up-key'); model(provider); };
const toolsOf = (lines: Line[]) => lines.filter(l => l.type === 'tool');
const shape = (lines: Line[]) => toolsOf(lines).map(l => [l.id, l.name, JSON.parse(String(l.arguments))]);
const finish = (lines: Line[]) => (lines.find(l => l.type === 'completed')!.metrics as { finishReason: string }).finishReason;

for (const provider of ['claude', 'gemini'] as const) {
  await provesAsync({ ...C, id: `v6888.s7.o2.${provider}_two_calls_in_one_answer_are_two_tool_events_in_order_with_one_request_on_the_wire`, sourceRef: `brains/paidBrain.ts paidGenerate (onCall, MAX_PAID_CALLS) over ${provider === 'claude' ? 'anthropic.ts sendClaudeMessage' : 'geminiInteractionsEngine.ts runInteractions'}, fetch at the wire` }, async () => {
    setup(provider);
    try {
      const { out: lines, requests } = await onWire(provider, CALLS.slice(0, 2), async () => readStream(await paidGenerate(asked(), undefined)));
      assert.deepEqual(shape(lines), [['call_req-o2', 'mac_hands', CALLS[0]!.args], ['call_req-o2_2', 'reminders_timers', CALLS[1]!.args]], 'both calls, the model\'s order, their names and arguments, then the ids');
      assert.equal(requests.length, 1, 'one request reached the wire: no continuation round');
      assert.ok(requests[0]!.url.length > 0); assert.ok(JSON.stringify(requests[0]!.body).includes('mac_hands'), 'her tools were on that request (the wire carried the declarations)');
      assert.equal(finish(lines), 'tool_calls'); assert.equal(lines.at(-1)!.type, 'completed'); assert.ok(!lines.some(l => l.type === 'error' || l.type === 'cancelled'));
      assert.ok(!lines.some(l => l.type === 'text' && String(l.text).includes('LATER ROUND')), 'nothing from a second round');
      assert.ok(lines.findIndex(l => l.type === 'tool') < lines.findIndex(l => l.type === 'completed'), 'the calls come before the end');
    } finally { resetPaidBrainForTests(); saveGeminiKeyTier(false); }
  });

  await provesAsync({ ...C, id: `v6888.s7.o2.${provider}_five_calls_send_the_first_four_and_a_single_call_is_as_it_was`, sourceRef: `brains/paidBrain.ts paidGenerate (MAX_PAID_CALLS) over ${provider === 'claude' ? 'anthropic.ts sendClaudeMessage' : 'geminiInteractionsEngine.ts runInteractions'}, fetch at the wire` }, async () => {
    setup(provider);
    try {
      assert.equal(MAX_PAID_CALLS, 4);
      const five = await onWire(provider, CALLS, async () => readStream(await paidGenerate(asked('req-five'), undefined)));
      assert.deepEqual(shape(five.out), ['call_req-five', 'call_req-five_2', 'call_req-five_3', 'call_req-five_4'].map((id, i) => [id, CALLS[i]!.name, CALLS[i]!.args]), 'the first four, in order; the fifth is not sent');
      assert.equal(five.requests.length, 1); assert.equal(finish(five.out), 'tool_calls');
      const one = await onWire(provider, CALLS.slice(0, 1), async () => readStream(await paidGenerate(asked('req-one'), undefined)));
      assert.deepEqual(shape(one.out), [['call_req-one', 'mac_hands', CALLS[0]!.args]], 'one call keeps the id it always had'); assert.equal(one.requests.length, 1); assert.equal(finish(one.out), 'tool_calls');
    } finally { resetPaidBrainForTests(); saveGeminiKeyTier(false); }
  });
}

/* ── through the deep seat: two Claude calls are two Mac commands, run in the model's order ── */
const SAYS = 'Open Notes and set a timer for 30 seconds.';
type MacGiven = Array<[readonly MacCommand[], string]>;
/** One deep turn on Claude: the real paid seat and real paidGenerate and sender over a stubbed fetch; `old` puts the old behaviour back (the stream keeps only its first `tool` event). */
async function deepTurn(old: boolean) {
  setup('claude');
  const given: MacGiven = [], routes: Array<Record<string, any>> = [];
  const generate = async (body: never, signal?: AbortSignal, onReceipt?: never) => {
    const res = await paidGenerate(body, signal, {}, onReceipt);
    if (!old) return res;
    let seen = false; const kept = (await res.text()).split('\n').filter(Boolean).filter(l => { if (JSON.parse(l).type !== 'tool') return true; if (seen) return false; seen = true; return true; });
    return new Response(kept.map(l => `${l}\n`).join(''), { status: 200, headers: { 'Content-Type': 'application/x-ndjson' } });
  };
  const paid = createQwenResponder({ transport: 'paid', paid: { generate, readiness: paidReadiness } } as never);
  const pcc = { source: 'qwen-local', label: 'pcc', streaming: true, model: { requested: 'p', resolved: 'p' }, prepare: async () => {}, respond: async () => { throw new Error('the private cloud is never asked'); } } as unknown as TaiResponder;
  const seat = createDeepSeat({ pcc: pcc as never, qwen: pcc as never, paid, setting: () => 'pcc', tools: () => true, cloudAllowed: () => true, limit: async () => null,
    paidState: (c) => { const r = paidReadiness(); return { chosen: !!paidName(), name: paidName(), ready: r.ready, ...(r.ready ? {} : { why: r.why }), withheld: withheldOf(c.readFrom)?.words ?? null }; },
    toolList: () => spineTools(),
    toolDeps: { mac: (async (cmds: readonly MacCommand[], _c: TaiResponderContext, by: string) => { given.push([cmds, by]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never } });
  await seat.prepare!(new AbortController().signal);
  const { out: reply, requests: all } = await onWire('claude', CALLS.slice(0, 2), () => seat.respond(SAYS, { turnIndex: 1, origin: 'typed', currentTurnId: 'u1', sessionId: 's-o2', history: [], signal: new AbortController().signal, onText: () => {}, onRoute: (r: Record<string, any>) => { routes.push(r); } } as unknown as TaiResponderContext));
  resetPaidBrainForTests(); saveGeminiKeyTier(false);
  return { given, routes, reply, requests: all.filter(r => r.url.includes('/anthropic/')) };
}
/** What O2 requires of a turn like that: one runMacCommands call, both commands, the first first. */
const bothInOrder = (given: MacGiven) => given.length === 1 && JSON.stringify(given[0]![0].map(c => c.kind)) === JSON.stringify(['open_app', 'set_timer']);

await provesAsync({ ...C, id: 'v6888.s7.o2.the_deep_seat_runs_both_of_one_claude_answers_calls_as_two_mac_commands_first_first_and_fails_if_the_second_is_dropped', sourceRef: 'brains/deepSeat.ts askPaid > turn/deepTools.ts runDeepTool (deps.mac) over brains/paidBrain.ts paidGenerate and anthropic.ts sendClaudeMessage, fetch at the wire' }, async () => {
  const now = await deepTurn(false);
  assert.equal(now.requests.length, 1, 'one Claude request'); assert.ok(bothInOrder(now.given), `one runMacCommands call with both: ${JSON.stringify(now.given)}`);
  assert.deepEqual(now.given[0]![0], [{ kind: 'open_app', name: 'Notes' }, { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }]);
  const route = now.routes.find(r => r.deepTool)!.deepTool; assert.equal(route.ran, 'open_app'); assert.equal(route.also, 'set_timer'); assert.deepEqual(route.called, ['open_app', 'set_timer']);
  // the fault put back: the second call is dropped from the stream (what paidGenerate did before O2); the same check must fail
  const before = await deepTurn(true);
  assert.equal(before.requests.length, 1); assert.deepEqual(before.given.map(g => g[0].map(c => c.kind)), [['open_app']], 'the old behaviour runs the first command only');
  assert.equal(bothInOrder(before.given), false, 'so the check above fails when the second call is dropped');
});

proves({ ...C, id: 'v6888.s7.o2.the_check_names_the_fault', sourceRef: 'this file (bothInOrder)' }, () => {
  assert.equal(bothInOrder([[[{ kind: 'open_app', name: 'Notes' }], 'owner-intent']]), false); assert.equal(bothInOrder([]), false);
  assert.equal(bothInOrder([[[{ kind: 'set_timer', ms: 1000, amount: 1, unit: 'seconds', label: null }, { kind: 'open_app', name: 'Notes' }], 'x']]), false, 'in the model\'s order only');
});

finishEvidenceSuite('v6.8.8.8 s7 Gate O row O2: every call of a paid answer\'s first batch reaches LocAI');
