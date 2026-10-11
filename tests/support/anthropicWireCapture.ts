// v6.8.3.2 Gate C1 — captures the EXACT bodies the production Claude sender transmits (and its settled receipts) for a
// fixed scenario set. Uses only v6.8.3.1 APIs so the same file produces the baseline wire golden on c99de3e.
import { sendClaudeMessage } from '../../src/utils/anthropic';

const sse = (events: Array<Record<string, unknown>>) => events.map(e => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
const usageStart = (u: Record<string, number>) => ({ type: 'message_start', message: { usage: u } });
const endTurn = (out: number) => [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Done.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: out } }, { type: 'message_stop' }];
const toolUse = (out: number) => [{ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_fixture', name: 'lookup', input: {} } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"q":"x"}' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: out } }, { type: 'message_stop' }];

export const LONG_SYSTEM = 'You are the LocAI implementation lead. Follow the repository conventions exactly. '.repeat(90);

export async function captureClaudeWires(model = 'claude-sonnet-5-5', budget?: Record<string, unknown>) {
  const out: Record<string, { bodies: unknown[]; receipt?: unknown; cost?: number }> = {};
  const scenarios: Array<{ name: string; messages: Array<{ role: string; content: string }>; system: string; tools?: boolean; responses: string[] }> = [
    { name: 'one-shot-short', messages: [{ role: 'user', content: 'Hello' }], system: 'Be brief.', responses: [sse([usageStart({ input_tokens: 12 }), ...endTurn(3)])] },
    { name: 'one-shot-long-system', messages: [{ role: 'user', content: 'Summarize.' }], system: LONG_SYSTEM, responses: [sse([usageStart({ input_tokens: 1800 }), ...endTurn(20)])] },
    { name: 'tool-loop-long-system', messages: [{ role: 'user', content: 'Look it up.' }], system: LONG_SYSTEM, tools: true, responses: [
      sse([usageStart({ input_tokens: 1900, cache_creation_input_tokens: 1700, cache_read_input_tokens: 0 }), ...toolUse(15)]),
      sse([usageStart({ input_tokens: 1950, cache_creation_input_tokens: 60, cache_read_input_tokens: 1700 }), ...endTurn(25)])] },
    { name: 'conversation-long-system', messages: [{ role: 'user', content: 'First.' }, { role: 'assistant', content: 'Answer.' }, { role: 'user', content: 'Second.' }], system: LONG_SYSTEM, responses: [sse([usageStart({ input_tokens: 1850 }), ...endTurn(10)])] },
  ];
  const original = globalThis.fetch;
  try {
    for (const s of scenarios) {
      const bodies: unknown[] = []; let i = 0;
      globalThis.fetch = (async (_u: RequestInfo | URL, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return new Response(s.responses[Math.min(i++, s.responses.length - 1)], { headers: { 'content-type': 'text/event-stream' } }); }) as typeof fetch;
      let receipt: unknown; let cost: number | undefined;
      await sendClaudeMessage('fixture', s.messages, { model, systemPrompt: s.system, maxTokens: 400, temperature: 1, ...(s.tools ? { clientTools: [{ name: 'lookup', description: 'Look a fact up in the project index.', parameters: { type: 'object', properties: { q: { type: 'string' } } } }], onClientTool: async () => 'fact: 42', maxToolRounds: 3 } : {}), trace: { surface: budget ? 'wire-capture-budgeted' : 'wire-capture', kind: 'initial', ...(budget ? { budget: { ...budget, id: `${budget.id}-${s.name}` } } : {}) } } as never,
        () => {}, () => {}, (u: { receipt?: unknown; cost: number }) => { receipt = u.receipt; cost = u.cost; });
      out[s.name] = { bodies, receipt, cost };
    }
  } finally { globalThis.fetch = original; }
  return out;
}
