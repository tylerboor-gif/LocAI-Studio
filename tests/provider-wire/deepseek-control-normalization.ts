import '../support/setup';
import { strict as assert } from 'node:assert';
import { deepSeekNormalizedOutput } from '../../src/utils/deepseek';
import { toolsFor } from '../../src/utils/toolCapabilities';
import { applyCompatHostedSearch } from '../../src/utils/compatHostedSearch';
import { makeDeepSeekSender } from '../../src/utils/senders';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'roundtable.deepseek_wire', id: 'v6667.rt.dsml_is_diagnostic', evidence: 'production-behavior', sourceRef: 'deepseek.deepSeekNormalizedOutput → senders.makeDeepSeekSender' }, () => {
  const normalized = deepSeekNormalizedOutput({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'Checking.\n<｜tool▁calls｜>{"name":"search","arguments":{}}' }] }] });
  assert.equal(normalized.text, 'Checking.');
  assert.equal(normalized.diagnostics.length, 1);
  assert.match(normalized.diagnostics[0], /search/);
  const normal = deepSeekNormalizedOutput({ output_text: 'Use <code> and a search() placeholder; no tool ran.' });
  assert.equal(normal.text, 'Use <code> and a search() placeholder; no tool ran.');
  assert.deepEqual(normal.diagnostics, []);
  const custom = deepSeekNormalizedOutput({ output: [{ type: 'custom_tool_call', call_id: 'c1', name: 'search', input: '{"q":"hello"}' }] });
  assert.equal(custom.text, '');
  assert.match(custom.diagnostics[0], /custom_tool_call/);
});

proves({ claim: 'roundtable.web_truth', id: 'v6667.rt.qwen_web_unknown', evidence: 'production-behavior', sourceRef: 'toolCapabilities.toolsFor → RoundtableWorkspace and senders' }, () => {
  assert.equal(toolsFor('alibaba', 'qwen3.8-flash').some(t => t.id === 'webSearch'), false);
  assert.deepEqual(applyCompatHostedSearch('alibaba', { model: 'qwen3.8-flash' }, true), { model: 'qwen3.8-flash' }, 'provider-level helper cannot grant Unknown Web');
});

await provesAsync({ claim: 'roundtable.tool_receipts', id: 'v6667.rt.executed_not_narrated', evidence: 'wire-request', sourceRef: 'senders.makeDeepSeekSender → DeepSeek function_call → onClientTool → onToolEvent' }, async () => {
  const old = globalThis.fetch;
  const events: Array<{ status?: string; tool: string }> = [];
  let calls = 0, executed = 0;
  globalThis.fetch = (async () => {
    calls++;
    const output = calls === 1
      ? [{ type: 'function_call', call_id: 'real-call-1', name: 'read_file', arguments: '{"name":"a.txt"}' }]
      : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'I read the file.' }] }];
    return new Response(JSON.stringify({ output, usage: { input_tokens: 10, output_tokens: 4 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    await makeDeepSeekSender()('fixture', [{ role: 'user', content: 'read it' }], { model: 'deepseek-v4-pro', appTools: [{ type: 'function', name: 'read_file', description: '', parameters: {} }], onClientTool: async () => { executed++; return 'actual file bytes'; }, onToolEvent: ev => events.push(ev) } as never, () => {}, () => {}, () => {}, new AbortController().signal);
    assert.equal(executed, 1);
    assert.equal(calls, 2);
    assert.equal(events[0].status, 'executed');
    assert.equal(events[0].tool, 'function_call');
  } finally { globalThis.fetch = old; }
});

finishEvidenceSuite('v6.6.6.7 provider wire control normalization');
