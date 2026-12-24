// v6.8.8.12 session 2A, Gate A1: what xAI is sent comes from the record / capability registry, not a list in api.ts. Real
// sendChatMessage on both endpoints (chat completions, and Responses when a hosted tool forces it); the stand-in is `fetch`
// alone and every assertion is on the request body. Made-up key, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const sse = (events: unknown[]) => events.map(e => `data: ${JSON.stringify(e)}\n\n`).join('');

async function send(model: string, reasoningEffort: string | undefined, extra: Record<string, unknown> = {}) {
  const original = globalThis.fetch; const sent: Array<{ url: string; body: any }> = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    const events = String(url).includes('responses')
      ? [{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { usage: { input_tokens: 10, output_tokens: 2 } } }]
      : [{ choices: [{ delta: { content: 'ok' } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2 } }];
    return new Response(sse(events), { headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try { await sendChatMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model, apiBase: '/xai', maxTokens: 1000, temperature: 0.7, reasoningEffort, ...extra } as never, () => {}, () => {}, () => {}); }
  finally { globalThis.fetch = original; }
  assert.equal(sent.length, 1);
  return sent[0]!;
}
const completions = async (m: string, e: string | undefined, x: Record<string, unknown> = {}) => { const s = await send(m, e, x); assert.match(s.url, /chat\/completions/); return s.body; };
const responses = async (m: string, e: string | undefined, x: Record<string, unknown> = {}) => { const s = await send(m, e, { webSearch: true, ...x }); assert.match(s.url, /responses/); return s.body; };

await provesAsync({ ...C, id: 'v68812.s2a.grok47_is_sent_its_effort_on_both_endpoints', sourceRef: 'api.ts xaiEffort → sendChatMessage and sendChatViaResponses; modelCapabilities.effortFor xai record' }, async () => {
  for (const [chosen, wire] of [['low', 'low'], ['medium', 'medium'], ['high', 'high'], ['extra', 'xhigh'], ['max', 'xhigh']] as const) {
    const c = await completions('grok-4.7', chosen);
    assert.equal(c.reasoning_effort, wire, `completions ${chosen}`);
    assert.equal('reasoning' in c, false);
    const r = await responses('grok-4.7', chosen);
    assert.deepEqual(r.reasoning, { effort: wire }, `Responses ${chosen}`);
    assert.equal('reasoning_effort' in r, false);
    assert.equal('temperature' in r, false, 'a reasoning turn on Responses carries no temperature');
  }
  for (const none of [undefined, 'none']) {
    assert.equal('reasoning_effort' in await completions('grok-4.7', none), false);
    assert.equal('reasoning' in await responses('grok-4.7', none), false);
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.the_older_groks_still_take_their_dial', sourceRef: 'modelCapabilities.effortFor xai rows without a record' }, async () => {
  const LADDER: Record<string, Record<string, string>> = {
    'grok-4.3': { low: 'low', medium: 'medium', high: 'high', extra: 'high' },
    'grok-4.5': { low: 'low', medium: 'medium', high: 'high', extra: 'high' },
    'grok-4.6': { low: 'low', medium: 'medium', high: 'high', extra: 'xhigh' },
  };
  for (const [model, ladder] of Object.entries(LADDER)) for (const [chosen, wire] of Object.entries(ladder)) {
    assert.equal((await completions(model, chosen)).reasoning_effort, wire, `${model} completions ${chosen}`);
    assert.deepEqual((await responses(model, chosen)).reasoning, { effort: wire }, `${model} Responses ${chosen}`);
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.grok420_and_undocumented_ids_are_sent_no_effort_and_keep_temperature', sourceRef: 'api.ts xaiEffort returns null → body.temperature' }, async () => {
  // supportsReasoning is what a Roundtable seat passes: it must not bring the field back for xAI.
  for (const model of ['grok-4.20', 'grok-4.20-reasoning', 'grok-9-unrecorded']) for (const supportsReasoning of [false, true]) {
    for (const send of [completions, responses]) {
      const b = await send(model, 'high', { supportsReasoning });
      assert.equal('reasoning_effort' in b, false, `${model}: no reasoning_effort`);
      assert.equal('reasoning' in b, false, `${model}: no reasoning block`);
      assert.equal(b.temperature, 0.7, `${model}: its temperature`);
    }
  }
});

finishEvidenceSuite('v6.8.8.12 s2A Gate A1: Grok effort on the wire');
