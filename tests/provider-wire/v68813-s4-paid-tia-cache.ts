// v6.8.8.13 session 4, Gate 0.1: a conversation with TIA on Claude is cached as any chat with Claude is. Asked through the
// app's real door (brains/paidBrain.ts paidGenerate) with `fetch` the only stand-in; what a model is sent is asserted on the
// body handed to it. Made-up key, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { setEconomicsOptimization, getEconomicsOptimization } from '../../src/utils/executionEconomics';
import { paidGenerate, paidAsk, paidRead, paidModelOf, PAID_DEFAULT_OF, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, type PaidTurnTool, type PaidEngines } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const MODEL = 'claude-sonnet-5-6';

/* ── the one stand-in ── */
const bodies: any[] = [];
let cacheUsage: Record<string, number> = {};
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  assert.match(String(url), /\/v1\/messages/, `only Claude's Messages endpoint may be reached, got ${url}`);
  bodies.push(JSON.parse(String(init?.body)));
  const events = [{ type: 'message_start', message: { usage: { input_tokens: 100, ...cacheUsage } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ok' } }, { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 5 } }, { type: 'message_stop' }];
  return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;

/* ── her turns, as the deep seat sends them ── */
const LONG = 'You are TIA, his companion on this Mac. Keep to what he asked and say what you did. '.repeat(150);
type M = { role: 'system' | 'user' | 'assistant'; content: string };
const sys = (content: string): M => ({ role: 'system', content }), u = (content: string): M => ({ role: 'user', content }), a = (content: string): M => ({ role: 'assistant', content });
/** A turn's own note rides on his newest message only; the next request holds that message without it. */
const note = (text: string, n: number): M => u(`${text}\n\n[this turn only: note ${n}]`);
const talk = (n: 1 | 2 | 3, system = LONG): M[] => {
  const past = [u('Why is my mix muddy?'), a('The low mids pile up.'), u('Which band first?'), a('Start near 300 Hz.')];
  return [sys(system), ...past.slice(0, (n - 1) * 2), note(['Why is my mix muddy?', 'Which band first?', 'And after that?'][n - 1]!, n)];
};
let k = 0;
const fresh = () => `s4-conv-${++k}`;
const TOOLS: PaidTurnTool[] = [{ type: 'function', function: { name: 'open_app', description: 'Open an app on this Mac.', parameters: { type: 'object', properties: { name: { type: 'string' } } } } }];
const gen = async (req: Record<string, unknown>, engines: PaidEngines = {}) => {
  const out = await (await paidGenerate({ requestId: `s4-${++k}`, ...req } as never, undefined, engines)).text();
  assert.ok(!/"type":"error"/.test(out), `the turn answered: ${out}`);
};
const sent = async (req: Record<string, unknown>) => { const n = bodies.length; await gen(req); assert.equal(bodies.length, n + 1, 'exactly one request'); return bodies[n]; };

const markers = (v: unknown) => (JSON.stringify(v).match(/"cache_control"/g) ?? []).length;
const systemMarked = (b: any) => Array.isArray(b.system) && !!b.system[0].cache_control;
const marked = (m: any) => Array.isArray(m.content) && m.content.some((x: any) => !!x.cache_control);
/** What a message says, however it is shaped, without the marker. */
const said = (m: any) => [m.role, typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join('')];

resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true);
const choose = () => setPaidChoice({ model: MODEL, level: paidModelOf(MODEL)!.defaultLevel, maxOutput: 1024, fast: false });
choose();

await provesAsync({ ...C, id: 'v68813.s4.tia_claude_conversation_is_cached', sourceRef: 'brains/paidBrain.ts claudeCacheOf → paidGenerate → anthropic.ts startsTheSame → cacheWire history before-newest' }, async () => {
  assert.equal(getEconomicsOptimization(), 'advisory', 'the optimizer is at its default');
  const conversation = fresh();
  const one = await sent({ conversation, messages: talk(1) });
  assert.ok(systemMarked(one), 'turn 1: her system message is marked');
  assert.equal(markers(one), 1, 'turn 1: his only message holds its note, so it is not written');
  const two = await sent({ conversation, messages: talk(2) });
  const three = await sent({ conversation, messages: talk(3) });
  for (const [turn, b] of [[2, two], [3, three]] as const) {
    assert.ok(systemMarked(b), `turn ${turn}: system marked`);
    assert.deepEqual(b.messages.map(marked), b.messages.map((_: unknown, i: number) => i === b.messages.length - 2),
      `turn ${turn}: the history is marked just before the newest message, and the newest is not`);
    assert.equal(b.messages.at(-2).role, 'assistant');
    assert.ok(markers(b) <= 4, `turn ${turn}: at most four markers, got ${markers(b)}`);
  }
  assert.deepEqual(three.messages.slice(0, two.messages.length - 1).map(said), two.messages.slice(0, -1).map(said), 'what turn 2 wrote is how turn 3 begins, so it is read again');
});

await provesAsync({ ...C, id: 'v68813.s4.optimizer_off_means_no_markers', sourceRef: 'anthropic.ts onByDefault' }, async () => {
  setEconomicsOptimization('off');
  try {
    const conversation = fresh();
    for (const n of [1, 2] as const) assert.equal(markers(await sent({ conversation, messages: talk(n) })), 0, `turn ${n}: Off means no markers`);
  } finally { setEconomicsOptimization('advisory'); }
});

await provesAsync({ ...C, id: 'v68813.s4.one_request_asks_are_not_marked', sourceRef: 'claudeCacheOf; paidAsk; paidRead' }, async () => {
  let n = bodies.length;
  await paidAsk(LONG, 'Write one search line.', new AbortController().signal, {}, fresh());
  assert.equal(bodies.length, n + 1); assert.equal(markers(bodies[n]), 0, 'paidAsk');
  n = bodies.length;
  await paidRead(paidModelOf(MODEL)!, LONG, 'Read this page.', {});
  assert.equal(bodies.length, n + 1); assert.equal(markers(bodies[n]), 0, 'paidRead');
  assert.equal(markers(await sent({ conversation: fresh(), spendAs: 'lesson', messages: talk(2) })), 0, 'a lesson');
  assert.equal(markers(await sent({ messages: talk(2) })), 0, 'a turn that names no conversation');
});

await provesAsync({ ...C, id: 'v68813.s4.an_ask_with_other_tools_is_its_own_start', sourceRef: 'claudeCacheOf cacheIdentity → anthropic.ts startsTheSame' }, async () => {
  /* The two kinds of ask carry different system text here, so one shared start would read as changed at every switch. */
  const conversation = fresh(), plain = `${LONG} Answer in words.`;
  const withTools = async (n: 1 | 2 | 3) => sent({ conversation, messages: talk(n), tools: TOOLS });
  const without = async (n: 1 | 2 | 3) => sent({ conversation, messages: talk(n, plain) });
  for (const n of [1, 2, 3] as const) for (const [what, b] of [['with tools', await withTools(n)], ['without', await without(n)]] as const) {
    assert.ok(markers(b) >= 1 && markers(b) <= 4, `turn ${n} ${what}: marked, got ${markers(b)}`);
    assert.equal(!!b.tools?.length, what === 'with tools', 'the tools are what the ask carried');
    if (n > 1) assert.ok(marked(b.messages.at(-2)) && !marked(b.messages.at(-1)), `turn ${n} ${what}: the history stays marked`);
  }
});

await provesAsync({ ...C, id: 'v68813.s4.a_system_message_that_changes_is_not_written_again', sourceRef: 'anthropic.ts startsTheSame' }, async () => {
  const conversation = fresh();
  assert.ok(systemMarked(await sent({ conversation, messages: talk(1, `${LONG} minute 1`) })), 'the first is marked');
  for (const n of [2, 3] as const) assert.equal(markers(await sent({ conversation, messages: talk(n, `${LONG} minute ${n}`) })), 0, `turn ${n}: not written to the cache`);
});

await provesAsync({ ...C, id: 'v68813.s4.a_gemini_turn_is_unaffected', sourceRef: 'paidGenerate gemini branch' }, async () => {
  const id = PAID_DEFAULT_OF.gemini;
  setPaidChoice({ model: id, level: paidModelOf(id)!.defaultLevel, maxOutput: 1024, fast: false });
  const seen: any[] = [], n = bodies.length;
  try {
    await gen({ conversation: fresh(), messages: talk(2) }, {
      gemini: (async (o: unknown) => { seen.push(o); return { text: 'ok', streamed: false, costUsd: 0 }; }) as never,
      claude: (async () => { assert.fail('a Gemini turn does not go to Claude'); }) as never });
  } finally { choose(); }
  assert.equal(seen.length, 1); assert.equal(bodies.length, n);
  for (const key of ['cacheConversation', 'cacheIdentity', 'lastMessageChanges']) assert.ok(!(key in seen[0]), `Gemini is not handed ${key}`);
  assert.equal(markers(seen[0].contents), 0);
});

await provesAsync({ ...C, id: 'v68813.s4.what_claude_read_from_the_cache_is_on_the_turns_receipt', sourceRef: 'paidBrain.ts PaidReceipt cachedTokens → qwenResponder.ts → TaiSessionUsage.tsx' }, async () => {
  const receiptOf = async (usage: Record<string, number>) => { let r: any; cacheUsage = usage; try { await (await paidGenerate({ requestId: `s4-${++k}`, conversation: fresh(), messages: talk(2) } as never, undefined, {}, x => { r = x; })).text(); } finally { cacheUsage = {}; } return r; };
  const read = await receiptOf({ cache_read_input_tokens: 9000, cache_creation_input_tokens: 0 });
  assert.equal(read.cachedTokens, 9000, 'the tokens Claude says it read from its cache'); assert.equal(read.inputTokens, 9100, 'the whole prompt, cached part included');
  assert.ok(!(await receiptOf({})).cachedTokens, 'nothing cached: nothing said');
});

resetPaidBrainForTests(); setPaidBrainAllowed(false);
finishEvidenceSuite('v6.8.8.13 s4 · a conversation with TIA on Claude is cached · $0');
