// v6.8.7.5 Gate 7 corrective 2, item 4 — a Hub Lead's tool continuations read the earlier turns from cache.
// Cause: the production Claude sender added cache markers only under optimizer "apply"; the setting defaults to
// "advisory", so each follow-up call of a Hub tool loop resent the whole conversation uncached (Ty's Mac:
// cachedInputTokens 0 on three planning calls, 192,342 and 197,452 input tokens on the second and third).
// Through the production sender on a substituted transport. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { setEconomicsOptimization, getEconomicsOptimization } from '../../src/utils/executionEconomics';
import { LONG_SYSTEM } from '../support/anthropicWireCapture';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const sse = (events: Array<Record<string, unknown>>) => events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const start = (u: Record<string, number>) => ({ type: 'message_start', message: { usage: u } });
const end = [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: '{"tasks":[]}' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 20 } }, { type: 'message_stop' }];
const toolUse = (id: string) => [{ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id, name: 'workspace_read', input: {} } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"path":"src/utils/api.ts","from":1,"to":200}' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 15 } }, { type: 'message_stop' }];
const markers = (v: unknown) => (JSON.stringify(v).match(/"cache_control"/g) ?? []).length;
type Body = { system: unknown; messages: Array<{ role: string; content: unknown }>; tools?: unknown[] };

async function threeCalls(surface: string, model = 'claude-sonnet-5'): Promise<Body[]> {
  const bodies: Body[] = []; let i = 0;
  const replies = [sse([start({ input_tokens: 6494 }), ...toolUse('toolu_1')]), sse([start({ input_tokens: 9000 }), ...toolUse('toolu_2')]), sse([start({ input_tokens: 11000 }), ...end])];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return new Response(replies[Math.min(i++, 2)], { headers: { 'content-type': 'text/event-stream' } }); }) as typeof fetch;
  try {
    await sendClaudeMessage('fixture', [{ role: 'user', content: 'GOAL: say what actually stopped. Produce a plan as JSON ONLY.' }], { model, systemPrompt: LONG_SYSTEM, maxTokens: 400, temperature: 1,
      clientTools: [{ name: 'workspace_read', description: 'Read a range of a file in the staged copy.', parameters: { type: 'object', properties: { path: { type: 'string' }, from: { type: 'number' }, to: { type: 'number' } } } }],
      onClientTool: async () => 'src/utils/api.ts · lines 1-200 of 3100\n// the video polling path', maxToolRounds: 4, trace: { surface, kind: 'planning' } } as never, () => {}, () => {}, () => {});
  } finally { globalThis.fetch = original; }
  return bodies;
}
const lastBlock = (b: Body) => { const c = b.messages.at(-1)!.content; return Array.isArray(c) ? (c as Array<Record<string, unknown>>).at(-1)! : {}; };

const before = getEconomicsOptimization();
try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7c2.hub_tool_continuation_reads_from_cache', evidence: ['production-callsite', 'wire-request'], sourceRef: 'sendClaudeMessage (surface hub, a tool loop) → planAnthropicCache → the request body of each call' }, async () => {
    setEconomicsOptimization('advisory');   // the default setting, as on Ty's Mac
    const hub = await threeCalls('hub');
    assert.equal(hub.length, 3, 'three calls: two tool rounds, then the plan');
    /* Every call marks the stable prefix (tools + system), so the next call reads it from cache. */
    for (const [n, b] of hub.entries()) assert.ok(Array.isArray(b.system) && (b.system as Array<Record<string, unknown>>)[0].cache_control, `call ${n + 1}: the system prefix carries the cache marker`);
    /* The second call's request carries the cache marker on its newest block (the tool result), so the third call reads
       everything before it (the first exchange included) from cache instead of paying for it again. */
    assert.equal(hub[1].messages.length, 3, 'the continuation resends the question, the tool call and the tool result');
    assert.equal(lastBlock(hub[1]).type, 'tool_result'); assert.ok(lastBlock(hub[1]).cache_control, 'the second call marks its newest tool result');
    assert.equal(lastBlock(hub[2]).type, 'tool_result'); assert.ok(lastBlock(hub[2]).cache_control, 'and the third marks its own');
    assert.ok(markers(hub[1]) <= 4 && markers(hub[2]) <= 4, 'within the provider\'s four-marker limit');
    /* What the third call resends before its marker is byte-identical to what the second call sent, so it is a cache read. */
    const strip = (v: unknown) => JSON.parse(JSON.stringify(v, (k, x) => (k === 'cache_control' ? undefined : x)));
    assert.deepEqual(strip(hub[2].messages.slice(0, 3)), strip(hub[1].messages), 'the earlier turns are resent unchanged, which is what makes them readable from cache');
    assert.deepEqual(strip(hub[2].system), strip(hub[1].system));

    /* Other surfaces keep the optimizer setting exactly: advisory means no marker. */
    const other = await threeCalls('wire-capture');
    assert.equal(other.reduce((n, b) => n + markers(b), 0), 0, 'a non-Hub surface under "advisory" is unchanged');
    /* "Off" is off, on the Hub too. */
    setEconomicsOptimization('off');
    const off = await threeCalls('hub');
    assert.equal(off.reduce((n, b) => n + markers(b), 0), 0, 'the owner\'s "off" is respected');
  });
} finally { setEconomicsOptimization(before); finishEvidenceSuite('v6875-gate7 corrective 2 hub cache'); }
