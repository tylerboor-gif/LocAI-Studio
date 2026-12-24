// v6.8.8.13 session 2, Gate B.3: every switch a surface shows reaches the serialized provider request. The switches come from the
// real registry (toolSwitchesFor / effortFor / thinkingFor), so a tool added there is covered with no edit here. Real senders;
// the only stand-in is global `fetch`, which keeps the body it is handed and answers 400 (nothing after the request matters).
// Made-up keys, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createElement, act } from 'react';
import TestRenderer from 'react-test-renderer';
import { GeminiChatConfigPanel } from '../../src/components/GeminiChatConfigPanel';
import { makeClaudeSender, makeClaudeProjectSender, makeGeminiSender, makeGeminiProjectSender, makeOpenAiCompatSenderFactory, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { sendChatMessage } from '../../src/utils/api';
import { hostedToolOptions, toolSwitchesFor } from '../../src/utils/modelRequestOptions';
import { toolsFor } from '../../src/utils/toolCapabilities';
import { effortFor, effortWire, thinkingFor, resolveTemperature, type Effort } from '../../src/utils/modelCapabilities';
import type { ProviderKey, ToolSpec } from '../../src/types';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type Surface = 'interact' | 'projects' | 'roundtable';
type Choice = { on?: Record<string, unknown>; effort?: Effort; thinking?: 'adaptive' | 'off' };
type Case = { model: string; provider: ProviderKey; speaker: string; base: string };
const CASES: Case[] = [
  { model: 'claude-opus-5-6', provider: 'anthropic', speaker: 'anthropic', base: '/anthropic' },
  { model: 'claude-sonnet-5-6', provider: 'anthropic', speaker: 'anthropic', base: '/anthropic' },
  { model: 'gpt-6.2-sol', provider: 'openai', speaker: 'gpt', base: '/openai' },
  { model: 'gemini-4-argon', provider: 'gemini', speaker: 'gemini', base: '/gemini' },
  { model: 'grok-4.7', provider: 'xai', speaker: 'xai', base: '' },
];
const messages = [{ role: 'user' as const, content: 'hi' }];
const signal = () => new AbortController().signal;
const no = () => {};

/** The first request body the real sender hands `fetch`. */
async function bodyOf(what: string, run: () => Promise<unknown>): Promise<any> {
  const original = globalThis.fetch; const sent: any[] = []; let failure: unknown;
  const { warn, error } = console; console.warn = console.error = no;   // the senders print every body the stand-in refuses
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    if (init?.body) sent.push(JSON.parse(String(init.body)));
    return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'stand-in stop' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try { await run(); } catch (e) { failure = e; } finally { globalThis.fetch = original; Object.assign(console, { warn, error }); }
  assert.ok(sent.length, `${what}: no request left the sender (${failure instanceof Error ? failure.message : String(failure)})`);
  return sent[0];
}

/** Gemini's Interact switches are saved by its own settings panel under its own names, and its sender reads that object. So the
 *  object is built the way the owner builds it: by pressing the switch the panel draws. */
async function geminiRailConfig(model: string, choice: Choice): Promise<Record<string, unknown>> {
  const config: Record<string, unknown> = { model, systemPrompt: '', temperature: 1, maxTokens: 512 };
  const specs = toolSwitchesFor('gemini', model, 'interact');
  for (const s of specs) if (s.requiresConfig) config[s.requiresConfig] = `fileSearchStores/fixture`;
  let r!: TestRenderer.ReactTestRenderer;
  const element = () => createElement(GeminiChatConfigPanel, { models: [{ id: model, label: model, role: 'Chat' }] as never, config: { ...config } as never, onChange: (patch: object) => { Object.assign(config, patch); }, onNewConversation: no });
  await act(async () => { r = TestRenderer.create(element()); });
  const switches = () => r.root.findAll(n => n.type === 'button' && n.props.role === 'switch');
  for (const id of Object.keys(choice.on ?? {}).filter(k => (choice.on as Record<string, unknown>)[k] === true)) {
    const spec = specs.find(s => s.id === id)!;
    const button = switches().find(n => String(n.props['aria-label']).startsWith(`${spec.label}: `));
    assert.ok(button && !button.props.disabled, `gemini settings panel: the "${spec.label}" switch is missing or disabled`);
    await act(async () => button.props.onClick());
    await act(async () => r.update(element()));
  }
  await act(async () => r.unmount());
  if (choice.effort) config.thinkingLevel = choice.effort;
  return config;
}

async function send(c: Case, surface: Surface, choice: Choice, what: string): Promise<any> {
  const on = choice.on ?? {};
  if (surface === 'roundtable') {
    const run = makeRunRoundtableSpeaker({ apiKey: 'made-up', openaiKey: 'made-up', geminiKey: 'made-up', claudeKey: 'made-up', kimiKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '', mcpServers: [], xaiPriceFor: () => null });
    return bodyOf(what, () => run({ speaker: c.speaker, model: c.model, system: '', messages, tools: on, maxTokens: 512, effort: choice.effort, thinkingMode: choice.thinking, onChunk: no, onCost: no, signal: signal() } as never));
  }
  if (surface === 'projects') {
    // ProjectWorkspace spreads the project's saved switches onto the send, and folds Gemini's second name for code into one.
    const args = { model: c.model, system: '', messages, maxTokens: 512, reasoningEffort: choice.effort, thinkingMode: choice.thinking, onChunk: no, signal: signal(),
      ...on, codeInterpreter: !!(on.codeInterpreter || on.codeExecution) } as never;
    const sender = c.provider === 'anthropic' ? makeClaudeProjectSender({ claudeKey: 'made-up', mcpServers: [] })
      : c.provider === 'gemini' ? makeGeminiProjectSender({ geminiKey: 'made-up' })
      : makeOpenAiCompatSenderFactory({ mcpServers: [] })('made-up', c.base);
    return bodyOf(what, () => sender(args));
  }
  // Interact: the option object Chat.tsx builds for its sender.
  const gemini = c.provider === 'gemini' ? await geminiRailConfig(c.model, choice) : undefined;
  const sender = c.provider === 'anthropic' ? makeClaudeSender({ runAppToolRef: { current: null } })
    : gemini ? makeGeminiSender({ geminiChatConfig: gemini as never, runAppToolRef: { current: null } })
    : sendChatMessage;
  const opts = {
    model: c.model, systemPrompt: '', temperature: resolveTemperature(c.provider, c.model, 1), maxTokens: c.provider === 'anthropic' ? undefined : 512,
    webSearch: false, ...hostedToolOptions(c.provider, c.model, on as never, 'interact'),
    reasoningEffort: choice.effort, thinkingMode: choice.thinking,
    supportsReasoning: effortFor(c.provider, c.model).levels.length > 0, apiBase: c.base || undefined,
  };
  return bodyOf(what, () => sender('made-up', messages, opts as never, no, no, no, signal()));
}

/* The whole entry each switch must put on the wire, as the provider documents it (OpenAI: the SDK's `Tool` types, openai 7.82.1
   responses.d.ts). Written per switch, not per type string: Skills and Hosted shell are both a `shell` tool, told apart only by
   what its container holds. A file attachment search travels as a part of the user's turn, not as a tool. */
const ID = 'fixture-id';
const claude: Record<string, object> = {
  toolSearch: { type: 'tool_search_tool_regex_20251119', name: 'tool_search_tool_regex' },
  webSearch: { type: 'web_search_20260318', name: 'web_search', max_uses: 5 },
  urlContext: { type: 'web_fetch_20260318', name: 'web_fetch', max_uses: 5, max_content_tokens: 6000 },
  codeInterpreter: { type: 'code_execution_20260521', name: 'code_execution' },
  computerUse: { type: 'computer_toolset_20260801' }, browserUse: { type: 'browser_toolset_20260801' },
};
const SHAPES: Record<string, Record<string, object>> = {
  anthropic: claude,
  openai: {
    webSearch: { type: 'web_search' }, codeInterpreter: { type: 'code_interpreter', container: { type: 'auto' } },
    imageGeneration: { type: 'image_generation' }, fileSearch: { type: 'file_search', vector_store_ids: [ID], max_num_results: 10 },
    computerUse: { type: 'computer' }, applyPatch: { type: 'apply_patch' }, toolSearch: { type: 'tool_search' },
    hostedShell: { type: 'shell', environment: { type: 'container_auto' } },
    skills: { type: 'shell', environment: { type: 'container_auto', skills: [{ type: 'skill_reference', skill_id: ID }] } },
  },
  gemini: {
    webSearch: { type: 'google_search' }, codeInterpreter: { type: 'code_execution' }, urlContext: { type: 'url_context' },
    mapsGrounding: { type: 'google_maps' }, computerUse: { type: 'computer_use', environment: 'browser', enable_prompt_injection_detection: true },
    fileSearch: { type: 'file_search', file_search_store_names: [ID] },
  },
  xai: {
    webSearch: { type: 'web_search' }, xSearch: { type: 'x_search' }, codeInterpreter: { type: 'code_interpreter' },
    imageGeneration: { type: 'image_generation' }, fileSearch: { type: 'file_search', vector_store_ids: [ID], max_num_results: 10 },
    attachmentSearch: { type: 'input_file', file_id: ID },
  },
};
function expected(c: Case, surface: Surface, id: string): object {
  const shape = SHAPES[c.provider]?.[id];
  assert.ok(shape, `${c.provider}: the registry shows a switch "${id}" whose documented wire shape this test does not state`);
  // Gemini's Interact panel is where the store's name is typed; this test types the name a store really has.
  return c.provider === 'gemini' && surface === 'interact' && id === 'fileSearch' ? { ...shape, file_search_store_names: ['fileSearchStores/fixture'] } : shape;
}
/** Every provider-tool entry of the request, whole. */
function wireEntries(body: any): any[] {
  const parts = (Array.isArray(body.input) ? body.input : []).flatMap((m: any) => Array.isArray(m?.content) ? m.content : []).filter((p: any) => p?.type === 'input_file');
  return [...(body.tools ?? []), ...parts];
}
const sorted = (entries: object[]) => entries.map(e => JSON.stringify(e, Object.keys(flat(e)).sort())).sort();
function flat(v: unknown, keys: Record<string, true> = {}): Record<string, true> {
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { keys[k] = true; flat(x, keys); }
  return keys;
}
const settingsFor = (spec: ToolSpec, extra: Record<string, unknown> = {}) => ({ ...extra, [spec.id]: true, ...(spec.requiresConfig ? { [spec.requiresConfig]: 'fixture-id' } : {}) });

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const prove = (id: string, sourceRef: string, check: (failures: string[]) => Promise<void>) =>
  provesAsync({ ...C, id: `v68813.s2b.${id}`, sourceRef }, async () => {
    const failures: string[] = [];
    await check(failures);
    assert.equal(failures.length, 0, `switches that did not reach the request as shown:\n  ${failures.join('\n  ')}`);
  });
const attempt = async (failures: string[], run: () => Promise<void>) => { try { await run(); } catch (e) { failures.push(e instanceof Error ? e.message : String(e)); } };

for (const c of CASES) for (const surface of ['interact', 'projects', 'roundtable'] as Surface[]) {
  await prove(`tools.${c.model}.${surface}`, 'modelRequestOptions.toolSwitchesFor → the surface sender → provider body', async failures => {
    const shown = toolSwitchesFor(c.provider, c.model, surface);
    assert.ok(shown.length, `${c.model} ${surface}: the registry shows no switch at all, so this check would prove nothing`);
    await attempt(failures, async () => {
      const off = wireEntries(await send(c, surface, {}, `${c.model} ${surface} all off`));
      assert.deepEqual(off, [], `${c.model} ${surface}: every switch is off, yet the request carries ${JSON.stringify(off)}`);
    });
    for (const spec of shown) await attempt(failures, async () => {
      const what = `${c.model} ${surface}, only "${spec.label}" on`;
      const got = wireEntries(await send(c, surface, { on: settingsFor(spec) }, what));
      assert.deepEqual(got, [expected(c, surface, spec.id)], `${what}: the request carries ${JSON.stringify(got)}`);
      assert.equal((expected(c, surface, spec.id) as { type: string }).type, spec.wire, `${what}: the registry names a wire type the documented shape does not have`);
    });
  });

  await prove(`effort.${c.model}.${surface}`, 'modelCapabilities.effortFor levels → the surface sender → the wire effort field', async failures => {
    const { levels } = effortFor(c.provider, c.model);
    assert.ok(levels.length, `${c.model}: no effort level, so this check would prove nothing`);
    const seen: string[] = [];
    for (const effort of levels) await attempt(failures, async () => {
      const what = `${c.model} ${surface} effort ${effort}`;
      const body = await send(c, surface, { effort }, what);
      const got = c.provider === 'anthropic' ? body.output_config?.effort
        : c.provider === 'gemini' ? body.generation_config?.thinking_level
        : body.reasoning?.effort ?? body.reasoning_effort;
      if (effort === 'none') assert.ok(got === undefined || got === 'none', `${what}: Off was chosen, the request says ${got}`);
      else { assert.equal(got, effortWire(effort), `${what}: the request's effort field is ${got}`); seen.push(got); }
    });
    assert.equal(new Set(seen).size, seen.length, `${c.model} ${surface}: two effort levels sent the same value (${seen.join(', ')})`);
  });

  const thinking = thinkingFor(c.provider, c.model);
  if (thinking.supported) await prove(`thinking.${c.model}.${surface}`, 'modelCapabilities.thinkingFor → the surface sender → body.thinking', async failures => {
    const modes: Array<['adaptive' | 'off', string]> = [['adaptive', thinking.style === 'budget' ? 'enabled' : 'adaptive'], ...(thinking.canDisable ? [['off', 'disabled'] as ['off', string]] : thinking.lowest ? [['off', thinking.lowest] as ['off', string]] : [])];
    for (const [mode, wire] of modes) await attempt(failures, async () => {
      const body = await send(c, surface, { thinking: mode, effort: 'medium' }, `${c.model} ${surface} thinking ${mode}`);
      assert.equal(body.thinking?.type ?? 'disabled', wire, `${c.model} ${surface} thinking ${mode}: the request says ${JSON.stringify(body.thinking)}`);
    });
  });
}

/* A Roundtable seat runs through the crew's sender: no computer, no browser, no file edits (hubToolPolicy.ts says why). */
for (const c of CASES) {
  const withheld = toolsFor(c.provider, c.model).filter(t => ['computerUse', 'browserUse', 'applyPatch'].includes(t.id));
  if (!withheld.length) continue;
  await prove(`roundtable_withholds.${c.model}`, 'modelRequestOptions.toolExclusion → makeRunRoundtableSpeaker', async failures => {
    const shown = toolSwitchesFor(c.provider, c.model, 'roundtable').map(t => t.id);
    for (const s of withheld) assert.ok(!shown.includes(s.id), `${c.model}: a Roundtable seat shows "${s.label}"`);
    // Even a seat whose saved settings carry them (an older table, a copied config) sends none of them.
    const all = toolsFor(c.provider, c.model).reduce((on, s) => settingsFor(s, on), {} as Record<string, unknown>);
    await attempt(failures, async () => {
      const got = wireEntries(await send(c, 'roundtable', { on: all }, `${c.model} roundtable all on`));
      for (const s of withheld) assert.ok(!got.some(e => e.type === s.wire), `${c.model}: a Roundtable seat sent ${s.wire} (${s.label})`);
      // Skills live inside the shell's container, so the two switches are one entry: the one that holds the skills.
      const ids = toolSwitchesFor(c.provider, c.model, 'roundtable').map(t => t.id);
      const want = ids.filter(id => !(id === 'hostedShell' && ids.includes('skills'))).map(id => expected(c, 'roundtable', id));
      // With tool search and no function of LocAI's own at the table, nothing else is added.
      assert.deepEqual(sorted(got), sorted(want), `${c.model} roundtable all on: the request carries ${JSON.stringify(got)}`);
    });
  });
}
finishEvidenceSuite('Every visible effort, thinking and tool switch asserted on the provider request body through the real senders; no live provider call');
