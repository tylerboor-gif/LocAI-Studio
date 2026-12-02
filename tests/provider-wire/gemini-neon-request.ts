// Deterministic production Interactions requests only: stubbed fetch, no network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { GEMINI_NEON } from '../../src/data/geminiArgonContract';
import { runInteractions, type InteractionsRequest } from '../../src/utils/geminiInteractionsEngine';
import { resolveGeminiTransport } from '../../src/utils/geminiTransport';

const MODEL = 'gemini-4-neon';
const KEY = 'neon-fixture-not-a-credential';
const originalFetch = globalThis.fetch;
const sent: { url: string; headers: Headers; body: any }[] = [];
globalThis.fetch = async (url, init) => {
  sent.push({ url: String(url), headers: new Headers(init?.headers), body: JSON.parse(String(init?.body)) });
  return Response.json({
    id: 'neon-fixture', model: MODEL, status: 'completed',
    steps: [{ type: 'model_output', content: [{ type: 'text', text: 'fixture complete' }] }],
    usage: {},
  });
};
const request: InteractionsRequest = {
  key: KEY, model: MODEL, history: [{ role: 'user', content: 'Deterministic Neon fixture' }],
};
try {
  assert.equal(GEMINI_NEON.id, MODEL);
  assert.equal(GEMINI_NEON.synchronousOutput, 65_536);
  assert.deepEqual(GEMINI_NEON.thinkingLevels, ['low', 'medium', 'high', 'xhigh']);
  assert.equal(GEMINI_NEON.defaultThinking, 'unknown', 'do not borrow a neighbour default');
  assert.equal(GEMINI_NEON.params?.temperature, 'unknown');
  assert.equal(GEMINI_NEON.apiVersion, 'unknown', 'a local route is not provider evidence');
  const route = resolveGeminiTransport({ model: MODEL, needs: ['text', 'thinking'] });
  assert.equal(route.supported, true, 'basic chat must reach the request builder');
  assert.equal(route.apiVersion, 'v1beta');
  assert.match(route.versionReason, /unconfirmed/);

  for (const level of ['low', 'medium', 'high', 'xhigh'] as const) {
    const before = sent.length;
    const result = await runInteractions({ ...request, generation: { thinkingLevel: level } });
    assert.equal(sent.length, before + 1, 'one real request builder dispatch per fixture');
    const wire = sent.at(-1)!;
    assert.equal(wire.url, '/gemini/v1beta/interactions');
    assert.equal(wire.headers.get('content-type'), 'application/json');
    assert.equal(wire.headers.get('x-goog-api-key'), KEY);
    assert.equal(wire.headers.has('authorization'), false);
    assert.equal(wire.body.model, MODEL);
    assert.deepEqual(wire.body.generation_config, { thinking_level: level, max_output_tokens: 65_536 });
    for (const field of ['temperature', 'top_p', 'top_k', 'thinking_budget', 'thinkingBudget']) {
      assert.equal(field in wire.body.generation_config, false, `${field} must be omitted`);
    }
    assert.equal('tools' in wire.body, false, 'no unsolicited tools');
    assert.equal(result.text, 'fixture complete');
  }

  // No confirmed provider default: never serialize the contract's "unknown" sentinel.
  await runInteractions(request);
  assert.deepEqual(sent.at(-1)!.body.generation_config, { max_output_tokens: 65_536 });
  await runInteractions({ ...request, generation: { thinkingLevel: 'high', maxOutputTokens: 512 } });
  assert.deepEqual(sent.at(-1)!.body.generation_config, { thinking_level: 'high', max_output_tokens: 512 });

  const beforeInvalid = sent.length;
  for (const generation of [
    { temperature: 0.7 }, { topP: 0.9 }, { topK: 20 },
    { maxOutputTokens: 65_537 }, { maxOutputTokens: 0 }, { maxOutputTokens: 1.5 },
  ]) {
    await assert.rejects(runInteractions({ ...request, generation }));
  }
  assert.equal(sent.length, beforeInvalid, 'invalid settings are refused before fetch');
} finally {
  globalThis.fetch = originalFetch;
}
console.log('PASS Neon production request shape (stubbed fetch; no live-provider claim; $0)');
