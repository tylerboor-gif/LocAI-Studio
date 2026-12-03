// ── wireFields.ts (v6.8.8.5 session 2, Gate B, B5) — what each transport sends, as intake facts ────────────────────────
//
// Ty: "any parameter that can be sent on the transport should be included. That way we don't end up patching it as I notice
// later, which happened with Gemini Hydrogen." A model is ready to wire in only when every intake fact its transport sends is
// known. This table names, per request builder, the parameters it puts on the wire and the intake fact each one needs. It is
// read from the builders (named beside each row) and held to them by tests/hub-execution/v6885-gate-b-wire-fields.ts, which
// builds a request with each builder and finds every parameter named here in the body it sends.
//
// Pure data; no imports of the builders (a probe build bundles this file through modelIntake).
import type { PacketField } from './modelDiscovery';
import type { Provider } from './modelCapabilities';

export type WireId = 'responses' | 'chat-completions' | 'anthropic-messages' | 'gemini-interactions' | 'qwen-chat';
export interface WireParam { /** the parameter as the builder writes it (dotted for a nested key) */ wire: string; /** the intake fact it needs */ field: PacketField }
export interface Wire { id: WireId; label: string; /** the function that builds the body */ builder: string; params: readonly WireParam[] }

export const WIRES: Readonly<Record<WireId, Wire>> = {
  responses: {
    id: 'responses', label: 'Responses API', builder: 'sendChatViaResponses (src/utils/api.ts)',
    params: [
      { wire: 'max_output_tokens', field: 'limits.maxOutput' },
      { wire: 'reasoning.effort', field: 'reasoning.effortLevels' },
      { wire: 'reasoning.effort', field: 'reasoning.defaultEffort' },
      { wire: 'temperature', field: 'temperature' },
      { wire: 'tools', field: 'tools.functionCalling' },
      { wire: 'tools', field: 'tools.hosted' },
      { wire: 'text.format', field: 'tools.structuredOutput' },
    ],
  },
  'chat-completions': {
    id: 'chat-completions', label: 'Chat Completions', builder: 'sendChatMessage (src/utils/api.ts)',
    params: [
      { wire: 'max_tokens', field: 'limits.maxOutput' },
      { wire: 'reasoning_effort', field: 'reasoning.effortLevels' },
      { wire: 'reasoning_effort', field: 'reasoning.defaultEffort' },
      { wire: 'temperature', field: 'temperature' },
      { wire: 'tools', field: 'tools.functionCalling' },
      { wire: 'response_format', field: 'tools.structuredOutput' },
    ],
  },
  'anthropic-messages': {
    id: 'anthropic-messages', label: 'Messages API', builder: 'sendClaudeMessage (src/utils/anthropic.ts)',
    params: [
      { wire: 'max_tokens', field: 'limits.maxOutput' },
      { wire: 'thinking', field: 'thinking' },
      { wire: 'output_config.effort', field: 'reasoning.effortLevels' },
      { wire: 'output_config.effort', field: 'reasoning.defaultEffort' },
      { wire: 'temperature', field: 'temperature' },
      { wire: 'tools', field: 'tools.functionCalling' },
      { wire: 'tools', field: 'tools.hosted' },
    ],
  },
  'gemini-interactions': {
    id: 'gemini-interactions', label: 'Interactions API', builder: 'buildInteractionsBody (src/utils/geminiInteractionsEngine.ts)',
    params: [
      { wire: 'generation_config.max_output_tokens', field: 'limits.maxOutput' },
      { wire: 'generation_config.thinking_level', field: 'thinking' },
      { wire: 'generation_config.thinking_level', field: 'reasoning.effortLevels' },
      { wire: 'generation_config.thinking_level', field: 'reasoning.defaultEffort' },
      { wire: 'generation_config.temperature', field: 'temperature' },
      { wire: 'tools', field: 'tools.functionCalling' },
      { wire: 'tools', field: 'tools.hosted' },
      { wire: 'response_format', field: 'tools.structuredOutput' },
    ],
  },
  'qwen-chat': {
    id: 'qwen-chat', label: 'Qwen chat', builder: 'buildQwenTextRequest (src/utils/alibaba.ts)',
    params: [
      { wire: 'max_tokens', field: 'limits.maxOutput' },
      { wire: 'enable_thinking', field: 'thinking' },
      { wire: 'reasoning_effort', field: 'reasoning.effortLevels' },
      { wire: 'reasoning_effort', field: 'reasoning.defaultEffort' },
      { wire: 'temperature', field: 'temperature' },
      { wire: 'tools', field: 'tools.functionCalling' },
    ],
  },
};

/** The wires a provider's models are called on, on any surface (senders.ts routes: Hub, Roundtable, Interact, Projects). */
export const WIRES_BY_PROVIDER: Readonly<Record<Provider, readonly WireId[]>> = {
  openai: ['responses', 'chat-completions'],
  xai: ['responses', 'chat-completions'],
  anthropic: ['anthropic-messages'],
  gemini: ['gemini-interactions'],
  kimi: ['chat-completions', 'responses'],
  deepseek: ['responses'],
  zai: ['chat-completions'],
  alibaba: ['qwen-chat', 'responses'],
};

/** The intake facts a provider's transports send, each with the parameters that carry it. */
export function sentFields(provider: Provider | string): Array<{ field: PacketField; wires: string[] }> {
  const ids = WIRES_BY_PROVIDER[provider as Provider] ?? [];
  const out = new Map<PacketField, Set<string>>();
  for (const id of ids) for (const p of WIRES[id].params) {
    if (!out.has(p.field)) out.set(p.field, new Set());
    out.get(p.field)!.add(`${p.wire} (${WIRES[id].label})`);
  }
  return [...out].map(([field, wires]) => ({ field, wires: [...wires] }));
}
export const isSentField = (provider: Provider | string, field: PacketField): boolean => sentFields(provider).some(x => x.field === field);
