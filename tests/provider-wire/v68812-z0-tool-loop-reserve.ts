// v6.8.8.12 Gate Z.0.2 (2) — a Gemini tool loop's middle steps send, and reserve, their own output cap, and what Google already
// counted is taken as counted. Cause (job_my0piuiv_dl2p, gemini-4-neon): a middle call that cost $0.06 to $0.10 reserved $1.80
// to $2.48 (the whole 65,536-token reply plus the resent conversation at a token a byte), so a task was refused with $1.59 left.
// The real engine, the real broker and budget store; fetch is a fake replaying a tool loop. $0: no provider, no network.
// Neon's rates here: input $3, output $15 per 1M. All expected values are worked from those.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runInteractions, type InteractionsRequest } from '../../src/utils/geminiInteractionsEngine';
import { budgetSnapshot, BudgetExceededError } from '../../src/utils/inferenceBroker';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { toolStepOutputTokens, TOOL_STEP_OUTPUT_TOKENS } from '../../src/utils/hubOutputRequirement';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { registerTierConfirmer } from '../../src/utils/geminiTierNotice';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = 'v68812.z0.tool_loop_reserve' as never;
const ID = (s: string) => `v68812.z0.tool_loop_reserve.${s}`;
const M = 'gemini-4-neon', WHOLE = 65_536, STEP = 16_384;
console.warn = () => {};

type Reply = { usage?: { total_input_tokens: number; total_output_tokens: number } | null; kind: 'call' | 'text' | 'cut' | 'cut-with-text' };
const sent: any[] = [];
let script: Reply[] = [];
globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body));
  const r = script[sent.length];
  sent.push(body);
  assert.ok(r, `an unscripted request (${sent.length})`);
  const usage = r.usage === null ? {} : r.usage ?? { total_input_tokens: 100, total_output_tokens: 10 };
  const steps = r.kind === 'call' ? [{ type: 'function_call', id: `c${sent.length}`, name: 'read', arguments: { n: sent.length } }]
    : r.kind === 'cut' ? [{ type: 'thought', signature: 'sig' }]
    : [{ type: 'model_output', content: [{ type: 'text', text: r.kind === 'text' ? 'done' : 'half a rep' }] }];
  const status = r.kind === 'call' ? 'requires_action' : r.kind === 'text' ? 'completed' : 'incomplete';
  return new Response(JSON.stringify({ id: `i${sent.length}`, model: M, status, steps, usage }), { headers: { 'content-type': 'application/json' } });
}) as typeof fetch;

let wallet = 0;
const newRef = (ceilingUsd: number) => ({ id: `z0-wallet-${++wallet}`, mode: 'hard' as const, ceilingUsd });
const RESULT = 'file contents';
function run(replies: Reply[], ref: { id: string; ceilingUsd: number }, o: Partial<InteractionsRequest> = {}) {
  sent.length = 0; script = replies;
  return runInteractions({
    key: 'paid-key', model: M, credentialTier: 'paid', history: [{ role: 'user', content: 'hello' }], maxToolRounds: 3,
    tools: { functions: [{ name: 'read', description: 'Read', parameters: { type: 'object', properties: {} } }] },
    onFunctionCall: async () => RESULT, generation: { maxOutputTokens: WHOLE }, toolStepOutputTokens: STEP,
    trace: { surface: 'hub', budget: ref }, ...o,
  } as InteractionsRequest);
}
const caps = () => sent.map(b => b.generation_config.max_output_tokens);
const rows = (ref: { id: string; ceilingUsd: number }) => budgetSnapshot(ref).requests.slice().sort((a, b) => a.createdAt - b.createdAt);
/* What was held for each request, as its trace row recorded it at dispatch. */
const held = (ref: { id: string; ceilingUsd: number }) => getRequestTrace().filter(t => t.budgetId === ref.id).sort((a, b) => a.at - b.at || Number(a.attempt) - Number(b.attempt)).map(t => t.reservedUsd!);
const LOOP: Reply[] = [{ kind: 'call' }, { kind: 'call' }, { kind: 'call' }, { kind: 'text' }];

await provesAsync({ claim, id: ID('w1.first_and_last_rounds_have_the_whole_allowance_the_middle_ones_their_own'), evidence: ['wire-request', 'production-callsite'], sourceRef: 'geminiInteractionsEngine.runInteractions' }, async () => {
  await run(LOOP, newRef(20));
  assert.deepEqual(caps(), [65536, 16384, 16384, 65536]);
  assert.ok(sent[2].tools?.length, 'the middle rounds still have their tools');
  assert.equal(sent[3].tools, undefined, 'the last round has none');
});

await provesAsync({ claim, id: ID('w2.without_a_step_allowance_every_body_has_the_whole_one'), evidence: 'wire-request', sourceRef: 'geminiInteractionsEngine.runInteractions' }, async () => {
  await run(LOOP, newRef(20), { toolStepOutputTokens: undefined });
  assert.deepEqual(caps(), [65536, 65536, 65536, 65536]);
  const without = sent.map(b => JSON.stringify({ ...b, generation_config: { ...b.generation_config, max_output_tokens: 0 } }));
  await run(LOOP, newRef(20));
  assert.deepEqual(sent.map(b => JSON.stringify({ ...b, generation_config: { ...b.generation_config, max_output_tokens: 0 } })), without, 'the step allowance changes nothing else in any body');
});

/* A big conversation: 600,000 bytes of ASCII that Google counts as 200,000 tokens. */
const BIG = { history: [{ role: 'user' as const, content: 'word '.repeat(120_000) }] };
const BIG_USAGE = { total_input_tokens: 200_000, total_output_tokens: 100 };
const COST = (200_000 * 3 + 100 * 15) / 1e6;   // $0.6015
/* What is added after the first call: its function_call step and our function_result, a few hundred bytes. */
const middleBound = (tokens: number, appended: number) => ((tokens + appended + 256) * 3 + STEP * 15) / 1e6;

await provesAsync({ claim, id: ID('r1.a_middle_call_reserves_what_google_counted_plus_the_new_bytes_and_1_59_left_is_enough'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'runInteractions measuredPrefix → inferenceFetch → billingEnvelope; durable budget records' }, async () => {
  const ref = newRef(20);
  await run([{ kind: 'call', usage: BIG_USAGE }, { kind: 'text', usage: BIG_USAGE }], ref, {
    ...BIG,
    /* Between the two calls the job is left with exactly $1.59. */
    onFunctionCall: async () => { ref.ceilingUsd = budgetSnapshot(ref).settledKnownUsd + 1.59; return RESULT; },
  });
  assert.equal(sent.length, 2, 'the middle call is not refused with $1.59 left');
  assert.deepEqual(caps(), [65536, 16384]);
  const appended = Buffer.byteLength(JSON.stringify(sent[1].input.slice(sent[0].input.length)));
  assert.ok(appended > 0 && appended < 1000, `${appended}`);
  const [first, second] = rows(ref), [firstHeld, secondHeld] = held(ref);
  assert.ok(firstHeld > 2, `the first call has no count to go on: $${firstHeld}`);
  /* (200,100 + appended + 256) x $3/M + 16,384 x $15/M, about $0.85. */
  assert.ok(Math.abs(secondHeld - middleBound(200_100, appended)) < 0.0005, `$${secondHeld} against $${middleBound(200_100, appended)}`);
  assert.ok(secondHeld < 1);
  for (const r of [first, second]) { assert.equal(r.state, 'settled'); assert.ok(Math.abs(r.knownUsd - COST) < 1e-9, `settled at $${r.knownUsd}`); }
});

await provesAsync({ claim, id: ID('r2.with_less_left_than_the_bound_it_is_refused_before_anything_is_sent'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'inferenceBroker.reserve' }, async () => {
  const ref = newRef(20);
  await assert.rejects(run([{ kind: 'call', usage: BIG_USAGE }, { kind: 'text' }], ref, {
    ...BIG, onFunctionCall: async () => { ref.ceilingUsd = budgetSnapshot(ref).settledKnownUsd + 0.80; return RESULT; },
  }), (e: unknown) => e instanceof BudgetExceededError);
  assert.equal(sent.length, 1, 'the second request never reached fetch');
});

await provesAsync({ claim, id: ID('r3.a_reply_without_usage_sends_the_next_call_back_to_the_byte_bound'), evidence: 'production-behavior', sourceRef: 'runInteractions measured → textAdmissionEnvelope' }, async () => {
  const ref = newRef(20);
  await run([{ kind: 'call', usage: BIG_USAGE }, { kind: 'call', usage: null }, { kind: 'text' }], ref, BIG);
  const [, second, third] = held(ref);
  assert.ok(second < 1, `$${second}`);
  /* 600,000 bytes x $3/M = $1.80, plus 65,536 or 16,384 x $15/M. The third call is the second middle round: 16,384. */
  assert.deepEqual(caps(), [65536, 16384, 16384]);
  assert.ok(third > 1.8 + STEP * 15 / 1e6, `$${third}`);
});

await provesAsync({ claim, id: ID('c1.a_cut_off_step_with_no_text_is_asked_again_once_with_the_whole_allowance'), evidence: ['wire-request', 'production-behavior'], sourceRef: 'geminiInteractionsEngine.runInteractions incomplete step' }, async () => {
  const ref = newRef(20), usage = { total_input_tokens: 1000, total_output_tokens: 2000 };
  const out = await run([{ kind: 'call', usage }, { kind: 'cut', usage }, { kind: 'call', usage }, { kind: 'call', usage }, { kind: 'text', usage }], ref);
  assert.deepEqual(caps(), [65536, 16384, 65536, 65536, 65536]);
  assert.deepEqual(sent[2].input, sent[1].input, 'the same step is asked again, without the cut-off reply');
  assert.equal(out.text, 'done');
  const all = rows(ref);
  assert.equal(all.length, 5);
  for (const r of all) { assert.equal(r.state, 'settled'); assert.ok(Math.abs(r.knownUsd - 0.033) < 1e-9, `$${r.knownUsd}`); }   // 1,000 x $3 + 2,000 x $15
  assert.ok(Math.abs(budgetSnapshot(ref).settledKnownUsd - 5 * 0.033) < 1e-9);
});

await provesAsync({ claim, id: ID('c2.a_second_empty_cut_off_is_not_asked_a_third_time'), evidence: 'wire-request', sourceRef: 'geminiInteractionsEngine.runInteractions incomplete step' }, async () => {
  await run([{ kind: 'call' }, { kind: 'cut' }, { kind: 'cut' }], newRef(20));
  assert.deepEqual(caps(), [65536, 16384, 65536]);
});

await provesAsync({ claim, id: ID('c3.a_cut_off_step_that_wrote_text_is_not_asked_again'), evidence: ['wire-request', 'production-behavior'], sourceRef: 'geminiInteractionsEngine.runInteractions incomplete step' }, async () => {
  const out = await run([{ kind: 'call' }, { kind: 'cut-with-text' }], newRef(20));
  assert.deepEqual(caps(), [65536, 16384]);
  assert.equal(out.text, 'half a rep');
});

/* The Hub's way in: its sender takes the step allowance to the engine. The sender streams, so this fake answers as a stream. */
await provesAsync({ claim, id: ID('h1.the_hubs_sender_carries_the_step_allowance_to_the_wire'), evidence: ['wire-request', 'production-callsite'], sourceRef: 'senders.makeRunRoundtableSpeaker → geminiTurn → runInteractions' }, async () => {
  const bodies: any[] = [], saved = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    const n = bodies.length, more = n < 3;
    const events = [
      { event_type: 'interaction.created', interaction: { id: `s${n}`, status: 'in_progress', model: M } },
      { event_type: 'step.start', index: 0, step: more ? { type: 'function_call', id: `c${n}`, name: 'read', arguments: {} } : { type: 'model_output' } },
      ...(more ? [] : [{ event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'done' } }]),
      { event_type: 'step.stop', index: 0 },
      { event_type: 'interaction.completed', interaction: { id: `s${n}`, status: more ? 'requires_action' : 'completed', model: M, usage: { total_input_tokens: 100, total_output_tokens: 10 } } },
    ];
    return new Response(events.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  const unregister = registerTierConfirmer(async () => true);
  try {
    const speak = makeRunRoundtableSpeaker({ geminiKey: 'paid-key', mcpServers: [], xaiPriceFor: () => null } as never);
    let text = '';
    await speak({
      speaker: 'gemini', model: M, system: 's', messages: [{ role: 'user', content: 'hello' }], signal: new AbortController().signal,
      maxTokens: WHOLE, toolStepOutputTokens: STEP, maxToolRounds: 4,
      fileTools: [{ type: 'function', name: 'read', description: 'Read', parameters: { type: 'object', properties: {} } }],
      onFileTool: async () => RESULT, onChunk: (t: string) => { text += t; }, onCost: () => {}, onUsage: () => {},
      trace: { surface: 'hub', budget: newRef(20), actionId: 'z0-hub-sender' },
    } as never);
    assert.equal(text, 'done');
    assert.deepEqual(bodies.map(b => b.generation_config.max_output_tokens), [65536, 16384, 16384]);
  } finally { unregister(); globalThis.fetch = saved; }
});

proves({ claim, id: ID('o1.16384_by_default_and_the_plans_own_bigger_need_wins'), evidence: 'production-behavior', sourceRef: 'hubOutputRequirement.toolStepOutputTokens' }, () => {
  assert.equal(TOOL_STEP_OUTPUT_TOKENS, 16_384);
  assert.equal(toolStepOutputTokens(undefined), 16384);
  assert.equal(toolStepOutputTokens({}), 16384);
  const need = (minimumTokens: number, basis: string, channel: 'response' | 'execution' = 'response') => toolStepOutputTokens({ outputRequirement: { minimumTokens, basis, channel } });
  assert.equal(need(65536, 'Selected model resolved response allowance before wallet shaping'), 16384, "LocAI's own default is not a declared need");
  assert.equal(need(40000, 'The planner: one whole file in one reply'), 40000);
  assert.equal(need(2000, 'The planner: a short note'), 16384);
  assert.equal(need(40000, 'Approved execution token allowance, capped by the exact model limit', 'execution'), 16384);
});

finishEvidenceSuite('v6.8.8.12 Z.0 — tool-loop output cap and reservation');
