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

// ── v6.8.8.5 session 4 (Gate G): what each image and video request builder sends ─────────────────────────────────────────
/* Cause: the table above is the chat transports only, so an image or video model was asked for a context window, thinking
   and tools, and never for the size, length or aspect ratio its request carries. These are the intake facts an image or
   video request needs, and per builder the body field that carries each one (read from the builder named beside it).
   The content of a request (the prompt, source images, source video) is not a fact to look up, so it is not listed. */
export const GENERATIVE_FIELDS = [
  'gen.price', 'gen.size', 'gen.resolution', 'gen.aspectRatio', 'gen.quality', 'gen.count', 'gen.outputFormat', 'gen.background',
  'gen.duration', 'gen.fps', 'gen.audio', 'gen.negativePrompt', 'gen.seed', 'gen.promptExtend', 'gen.thinking', 'gen.watermark',
] as const;
export type GenerativeField = typeof GENERATIVE_FIELDS[number];
export const isGenerativeField = (f: string): f is GenerativeField => (GENERATIVE_FIELDS as readonly string[]).includes(f);

export type GenerativeWireId = 'openai-images' | 'xai-image' | 'xai-video' | 'gemini-image' | 'gemini-veo' | 'alibaba-image' | 'alibaba-video' | 'zai-image' | 'zai-video';
export interface GenerativeWireParam { wire: string; field: GenerativeField }
export interface GenerativeWire { id: GenerativeWireId; label: string; provider: Provider; kind: 'image' | 'video'; builder: string; params: readonly GenerativeWireParam[] }

export const GENERATIVE_WIRES: Readonly<Record<GenerativeWireId, GenerativeWire>> = {
  'openai-images': {
    id: 'openai-images', label: 'OpenAI Images API', provider: 'openai', kind: 'image', builder: 'openaiImageRequest (src/utils/openaiImageRequest.ts)',
    params: [
      { wire: 'size', field: 'gen.size' }, { wire: 'quality', field: 'gen.quality' }, { wire: 'n', field: 'gen.count' },
      { wire: 'background', field: 'gen.background' }, { wire: 'output_format', field: 'gen.outputFormat' },
    ],
  },
  'xai-image': {
    id: 'xai-image', label: 'xAI image generation', provider: 'xai', kind: 'image', builder: 'buildImagineTextToImageBody (src/utils/xaiImagine.ts)',
    params: [
      { wire: 'resolution', field: 'gen.resolution' }, { wire: 'aspect_ratio', field: 'gen.aspectRatio' },
      { wire: 'quality', field: 'gen.quality' }, { wire: 'n', field: 'gen.count' },
    ],
  },
  'xai-video': {
    id: 'xai-video', label: 'xAI video generation', provider: 'xai', kind: 'video', builder: 'generateTextToVideo (src/utils/api.ts)',
    params: [
      { wire: 'duration', field: 'gen.duration' }, { wire: 'resolution', field: 'gen.resolution' },
      { wire: 'aspect_ratio', field: 'gen.aspectRatio' }, { wire: 'reference_audios', field: 'gen.audio' },
    ],
  },
  'gemini-image': {
    id: 'gemini-image', label: 'Gemini image (Interactions API)', provider: 'gemini', kind: 'image', builder: 'geminiImage (src/utils/gemini.ts)',
    params: [
      { wire: 'response_format.aspect_ratio', field: 'gen.aspectRatio' }, { wire: 'response_format.image_size', field: 'gen.size' },
      { wire: 'generation_config.thinking_level', field: 'gen.thinking' },
    ],
  },
  'gemini-veo': {
    id: 'gemini-veo', label: 'Veo (predictLongRunning)', provider: 'gemini', kind: 'video', builder: 'buildVeoRequestBody (src/utils/gemini.ts)',
    params: [
      { wire: 'parameters.aspectRatio', field: 'gen.aspectRatio' }, { wire: 'parameters.resolution', field: 'gen.resolution' },
      { wire: 'parameters.durationSeconds', field: 'gen.duration' }, { wire: 'parameters.negativePrompt', field: 'gen.negativePrompt' },
    ],
  },
  'alibaba-image': {
    id: 'alibaba-image', label: 'Qwen and Wan image', provider: 'alibaba', kind: 'image', builder: 'buildQwenImageSubmit (src/utils/alibaba.ts)',
    params: [
      { wire: 'n / parameters.n', field: 'gen.count' }, { wire: 'size / parameters.size', field: 'gen.size' },
      { wire: 'negative_prompt / parameters.negative_prompt', field: 'gen.negativePrompt' }, { wire: 'seed / parameters.seed', field: 'gen.seed' },
      { wire: 'prompt_extend / parameters.prompt_extend', field: 'gen.promptExtend' }, { wire: 'prompt_extend_mode', field: 'gen.promptExtend' },
      { wire: 'enable_thinking', field: 'gen.thinking' }, { wire: 'watermark / parameters.watermark', field: 'gen.watermark' },
    ],
  },
  'alibaba-video': {
    id: 'alibaba-video', label: 'Wan video', provider: 'alibaba', kind: 'video', builder: 'buildWanSubmit (src/utils/alibaba.ts)',
    params: [
      { wire: 'parameters.resolution', field: 'gen.resolution' }, { wire: 'parameters.ratio', field: 'gen.aspectRatio' },
      { wire: 'parameters.duration', field: 'gen.duration' }, { wire: 'parameters.audio', field: 'gen.audio' }, { wire: 'input.audio_url', field: 'gen.audio' },
      { wire: 'input.negative_prompt', field: 'gen.negativePrompt' }, { wire: 'parameters.seed', field: 'gen.seed' },
      { wire: 'parameters.prompt_extend', field: 'gen.promptExtend' }, { wire: 'parameters.watermark', field: 'gen.watermark' },
    ],
  },
  'zai-image': {
    id: 'zai-image', label: 'Z.ai image', provider: 'zai', kind: 'image', builder: 'glmImage (src/utils/zai.ts)',
    params: [{ wire: 'quality', field: 'gen.quality' }, { wire: 'size', field: 'gen.size' }],
  },
  'zai-video': {
    id: 'zai-video', label: 'Z.ai video', provider: 'zai', kind: 'video', builder: 'submitZaiVideo (src/utils/zai.ts)',
    params: [
      { wire: 'quality', field: 'gen.quality' }, { wire: 'with_audio', field: 'gen.audio' }, { wire: 'size', field: 'gen.resolution' },
      { wire: 'fps', field: 'gen.fps' }, { wire: 'duration', field: 'gen.duration' },
    ],
  },
};

/** The image or video request builders a provider's models of that kind are sent through. */
export const generativeWiresFor = (provider: Provider | string, kind: 'image' | 'video'): GenerativeWire[] =>
  Object.values(GENERATIVE_WIRES).filter(w => w.provider === (provider === 'gpt' ? 'openai' : provider) && w.kind === kind);
/** The intake facts an image or video model's request sends, each with the body fields that carry it ("size (OpenAI Images API)"). */
export function generativeSentFields(provider: Provider | string, kind: 'image' | 'video'): Array<{ field: GenerativeField; wires: string[] }> {
  const out = new Map<GenerativeField, Set<string>>();
  for (const w of generativeWiresFor(provider, kind)) for (const p of w.params) {
    if (!out.has(p.field)) out.set(p.field, new Set());
    out.get(p.field)!.add(`${p.wire} (${w.label})`);
  }
  return [...out].map(([field, wires]) => ({ field, wires: [...wires] }));
}
