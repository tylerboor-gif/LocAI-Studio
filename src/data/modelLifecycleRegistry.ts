// ── data/modelLifecycleRegistry.ts (v6.6.6.6 Gate D) — WHAT LOCAI KNOWS ──────
//
// Four facts are kept DISTINCT for every raw provider id:
//
//   provider offers it   ← the raw catalog listed it (modelDiscovery records)
//   LocAI knows it       ← a lifecycle record exists (this seed, the roster, or
//                          a durable tombstone written at runtime)
//   LocAI supports it    ← lifecycle 'supported' (in the curated roster / exact contract)
//   eligible here        ← support + the surface's capability gate (not decided here)
//
// Only an id LocAI does NOT know becomes 'new'. A retired id is a TOMBSTONE:
// a provider that keeps listing a retired slug cannot resurrect it as New or
// offer Learn & Integrate. Tombstones are also persisted at runtime, so a seed
// entry dropped from a later build still stays dead.

import { generativeContractFor } from './generativeModelContracts';

export type LifecycleState =
  | 'supported'           // in LocAI's curated roster / exact contracts
  | 'known-unsupported'   // intentionally not integrated
  | 'alias'               // points at another id (resolved or not)
  | 'deprecated'          // still callable, scheduled for shutdown
  | 'retired'             // sunset: tombstone
  | 'ignored'             // non-candidate (embeddings, moderation, legacy families)
  | 'new';                // genuinely unknown → New / Unqualified

/** Modality class of a raw id. Non-chat classes are RECORDED, never Hub candidates. */
/**
 * v6.6.6.6 Gate D (owner amendment) — the classes that ALERT when genuinely
 * new. Image, video, audio and realtime are LocAI-relevant modality families
 * (Generate spaces, audio workers, live voice) even though they are not Hub
 * chat candidates. Embedding, moderation and internal/other ids are recorded
 * and never alert.
 */
export const ALERTING_CLASSES: readonly ModelClass[] = ['chat', 'image', 'video', 'audio', 'realtime'];
export const HUB_CANDIDATE_CLASSES: readonly ModelClass[] = ['chat'];
export type ModelClass = 'chat' | 'image' | 'video' | 'audio' | 'realtime' | 'embedding' | 'moderation' | 'other';

export interface LifecycleSeed {
  provider: string;
  /** Exact id, or a pattern for a family. */
  model: string | RegExp;
  state: Exclude<LifecycleState, 'supported' | 'new'>;
  aliasOf?: string;
  replacement?: string;
  sunsetAt?: string;
  source: string;
  note?: string;
}

export const LIFECYCLE_SEED: LifecycleSeed[] = [
  { provider: 'gemini', model: 'gemini-3.1-flash-image-preview', state: 'retired', sunsetAt: '2026-06-25', replacement: 'gemini-3.1-flash-image', source: 'Google lifecycle facts frozen 2026-09-30' },
  { provider: 'gemini', model: 'gemini-3-pro-image-preview', state: 'retired', sunsetAt: '2026-06-25', replacement: 'gemini-3-pro-image', source: 'Google lifecycle facts frozen 2026-09-30' },
  { provider: 'gemini', model: 'gemini-omni-flash-preview', state: 'retired', sunsetAt: '2026-09-30', replacement: 'gemini-omni-1.1-flash', source: 'Google lifecycle facts frozen 2026-09-30' },
  { provider: 'gemini', model: 'gemini-2.5-flash-image', state: 'deprecated', sunsetAt: '2026-10-02', replacement: 'gemini-3.1-flash-image', source: 'https://ai.google.dev/gemini-api/docs/pricing', note: 'Migrate to Gemini 3.1 Flash Image / Flash Lite Image.' },
  { provider: 'gemini', model: /^gemini-[\w.-]*-latest$/, state: 'alias', source: 'Google alias convention', note: 'Rolling alias; pricing follows the resolved model or shows unresolved.' },
  { provider: 'kimi', model: 'kimi-k2.5', state: 'retired', sunsetAt: '2026-08-31', replacement: 'kimi-k2.6', source: 'Moonshot sunset notice (recorded in src/utils/kimi.ts)' },
  { provider: 'kimi', model: /^moonshot-v1(?:-|$)/, state: 'retired', sunsetAt: '2026-08-31', replacement: 'kimi-k2.6', source: 'Moonshot sunset notice (recorded in src/utils/kimi.ts)' },
  { provider: 'xai', model: 'grok-code-fast-1', state: 'retired', sunsetAt: '2026-05-15', replacement: 'grok-4.3', source: 'xAI retirement (recorded in src/utils/api.ts pricing)' },
  /* v6.6.6.9 reissue K3 — Codex shutdowns: tombstoned, never resurrected by raw discovery. */
  { provider: 'openai', model: /^gpt-5\.(?:1-codex-(?:max|mini)|2-codex)$/, state: 'retired', sunsetAt: '2026-07-23', replacement: 'gpt-5.3-codex', source: 'OpenAI shutdown 2026-07-23 (historical prices kept in utils/openai.ts OPENAI_RETIRED_CODEX_PRICING)' },
  { provider: 'openai', model: /^sora-2(?:-pro)?$/, state: 'retired', sunsetAt: '2026-09-24', source: 'OpenAI Sora 2 / Videos API shutdown recorded in src/pages/GptVideo.tsx', note: 'Retired video models; raw catalog discovery retains this tombstone.' },
  { provider: 'openai', model: /^(?:gpt-3\.5|gpt-4(?:-|$)|gpt-4o|o1-|davinci|babbage|text-)/, state: 'ignored', source: 'Legacy families LocAI does not offer' },
  { provider: 'openai', model: /^(?:tts-1|whisper-1|dall-e-[23])(?:-|$)/, state: 'ignored', source: 'Legacy OpenAI media models superseded before LocAI supported the modality' },
  { provider: 'gemini', model: /^(?:gemma|learnlm|aqa|text-bison|chat-bison|embedding-gecko)/, state: 'ignored', source: 'Legacy / non-candidate families' },
];

const CLASS_RULES: Array<[ModelClass, RegExp]> = [
  ['embedding', /embed/i],
  ['moderation', /moderation/i],
  ['realtime', /realtime|-live\b|native-audio/i],
  ['audio', /tts|whisper|transcribe|audio|speech/i],
  ['video', /veo|video|sora|^gemini-omni-/i],
  ['image', /image|imagen|dall-e|imagine/i],
];

/** The kind of model by its name alone. For a caller with nothing else to go on; modelClassFrom reads what is known first. */
export function modelClassOf(id: string): ModelClass {
  for (const [cls, re] of CLASS_RULES) if (re.test(id)) return cls;
  return /computer-use|search-/i.test(id) ? 'other' : 'chat';
}

/**
 * v6.8.8.5 session 4 (Gate G): the kind of model from what is known about it first, its name second. Cause: the kind was
 * read from the name only, so an image or video id whose name did not say so was classed as chat, and the intake asked it
 * for a context window, thinking and tools.
 *
 * In order:
 *   1. LocAI's own record for an image or video model (data/generativeModelContracts.ts) says its kind.
 *   2. What the provider's model list said, where it says anything about kind:
 *      · Google (Gemini) returns each model's `supportedGenerationMethods`. `predictLongRunning` is Veo's video call;
 *        `predict` or `generateImages` without `generateContent` is an image model (Imagen); only embedding methods mean an
 *        embedding model; `bidiGenerateContent` alone is a live (realtime) model. `generateContent` serves chat, image
 *        (Nano Banana), speech and Omni models alike, so with it the name decides among them.
 *      · Anthropic's model list serves Messages models only, so every Anthropic id is chat.
 *   3. The name (modelClassOf). OpenAI, xAI, Kimi, DeepSeek and Z.ai list bare ids, and Alibaba's capability words are not
 *      read as a kind (their meaning is not documented here), so for them the name decides.
 */
export function modelClassFrom(provider: string, id: string, facts?: { capabilities?: readonly string[] }): ModelClass {
  const record = generativeContractFor(provider, id);
  if (record) return record.kind;
  const byName = modelClassOf(id);
  if (provider === 'anthropic') return 'chat';
  const methods = provider === 'gemini' ? new Set(facts?.capabilities ?? []) : new Set<string>();
  if (!methods.size) return byName;
  if (methods.has('generateContent')) return byName;
  if (methods.has('predictLongRunning')) return 'video';
  /* An embedding method decides before `predict` (an id listing both is an embedding model, not an image one). */
  if ([...methods].some(m => /embed/i.test(m))) return 'embedding';
  if (methods.has('predict') || methods.has('generateImages')) return 'image';
  if ([...methods].every(m => /embed/i.test(m) || m === 'countTokens' || m === 'countTextTokens')) return [...methods].some(m => /embed/i.test(m)) ? 'embedding' : byName;
  if (methods.has('bidiGenerateContent')) return byName === 'chat' ? 'realtime' : byName;
  return byName;
}

export function seedFor(provider: string, id: string): LifecycleSeed | undefined {
  return LIFECYCLE_SEED.find(s => s.provider === provider && (typeof s.model === 'string' ? s.model === id : s.model.test(id)));
}
