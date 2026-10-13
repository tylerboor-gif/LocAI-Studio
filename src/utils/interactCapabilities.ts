// ── interactCapabilities.ts (v6.6.5 §4/§5/§6) — ONE INTERACT CAPABILITY TRUTH ─
//
// THE THREE TRUTHS, AND WHY THEY ARE NOT ONE.
//
//   1. providerOffers      — what the provider's own documentation says the
//                            model can do. Sourced from modelProfile.ts and the
//                            research ledger (docs/INTERACT_CAPABILITY_RESEARCH.md),
//                            never inferred from LocAI source.
//   2. transportImplements — what LocAI's Interact transport ACTUALLY does for
//                            this exact provider/model today. Derived from
//                            reading our own code, never from provider docs.
//   3. uiExposes           — whether the Interact composer may render a control.
//
// The rule that makes the three stay synchronized:
//
//     uiExposes = transportImplements && providerOffers !== false
//
// A capability the provider offers but our transport drops is NOT exposed. That
// is the v6.6.4.2-era bug this file exists to end: `Chat.tsx` gated the
// paperclip on a catalog `supportsVision` flag while `onPaste` called
// `imageFromClipboard` unconditionally, so Cmd+V attached an image on models
// whose paperclip was hidden — and the Gemini Interact sender then silently
// dropped the image on the floor while still billing the turn.
//
// `providerOffers: 'unknown'` does NOT block exposure. Unknown means "we have
// not verified the provider's claim", and refusing to expose a capability our
// own transport demonstrably implements would be the opposite error. Only a
// documented `false` blocks.
//
// ⚠️ HOW TO CHANGE THIS FILE. `transportImplements` entries are assertions about
// LocAI source. Every non-obvious one carries a `where` pointing at the code
// that makes it true. If you change a transport, change the entry in the same
// commit — tests/v665-capabilities.ts reads the source to check several of them.

import type { ProviderKey, ToolId } from '../types';
import type { Tri } from './modelProfile';
import { toolsFor } from './toolCapabilities';
import { exactContractFor } from '../data/exactModelContracts';

export type { Tri };

/** §4 — the capability vocabulary. One name per capability, app-wide. */
export type InteractCapabilityId =
  // Input
  | 'inputText' | 'inputImage' | 'inputVideo' | 'inputAudio' | 'inputFile' | 'inputZipWorkspace'
  // Response behaviour
  | 'streamingText' | 'toolCallStreaming' | 'partialImages' | 'citations' | 'reasoningVisible'
  // Tool classes
  | 'functionCalling' | 'appTools' | 'providerWebSearch' | 'urlFetch' | 'fileSearch'
  | 'codeInterpreter' | 'computerUse' | 'remoteMcp' | 'mapsLocation'
  | 'imageGeneration' | 'imageEditing' | 'imageSearch' | 'providerRetrieval'
  // Conversation state
  | 'localContinuity' | 'providerContinuation'
  // Coding
  | 'codingMode' | 'containedWorkspace' | 'writeCapable' | 'verificationCompatible';

export interface CapabilityVerdict {
  id: InteractCapabilityId;
  /** What the provider's own docs say. `'unknown'` is never rendered as "no". */
  providerOffers: Tri;
  /** What LocAI's Interact transport does today, for this exact model. */
  transportImplements: boolean;
  /** Whether the Interact composer may render a control for this. */
  uiExposes: boolean;
  /** Plain sentence for a hidden or disabled control. Never a bare code. */
  why?: string;
  /** Where in LocAI source `transportImplements` is decided. */
  where?: string;
}

export type InteractCapabilities = Record<InteractCapabilityId, CapabilityVerdict>;

/**
 * §2.3 / owner decision (v6.6.5): a provider continuation id is an ACCELERATOR,
 * never an authority. LocAI's local record must always be able to reconstruct
 * every turn without it.
 */
export interface ProviderStatePolicy {
  /** The provider returns a reusable continuation id on this transport. */
  continuationAvailable: boolean;
  /** LocAI currently sends that id back. Never the only copy of anything. */
  continuationUsed: boolean;
  /**
   * Whether the provider retains conversation state server-side, as documented.
   * `'unknown'` means we have not verified it — which is NOT permission to let
   * a default like Gemini's `store=true` become LocAI policy by accident.
   */
  providerRetains: Tri;
  note: string;
}

const ALL_IDS: InteractCapabilityId[] = [
  'inputText', 'inputImage', 'inputVideo', 'inputAudio', 'inputFile', 'inputZipWorkspace',
  'streamingText', 'toolCallStreaming', 'partialImages', 'citations', 'reasoningVisible',
  'functionCalling', 'appTools', 'providerWebSearch', 'urlFetch', 'fileSearch',
  'codeInterpreter', 'computerUse', 'remoteMcp', 'mapsLocation',
  'imageGeneration', 'imageEditing', 'imageSearch', 'providerRetrieval',
  'localContinuity', 'providerContinuation',
  'codingMode', 'containedWorkspace', 'writeCapable', 'verificationCompatible',
];

/* ── What LocAI's Interact transport actually implements ─────────────────────
   Read from our own source, provider by provider. `false` here means "our code
   does not do this today", which is a statement about us and carries no opinion
   about the provider. */

interface TransportFacts {
  /** Capabilities the Interact transport implements for every model it serves. */
  implements: Partial<Record<InteractCapabilityId, boolean>>;
  /** Source pointers for the non-obvious claims. */
  where?: Partial<Record<InteractCapabilityId, string>>;
  /** Model-level narrowing: vision only on models the catalog marks capable. */
  visionModels?: (model: string) => boolean;
  state: ProviderStatePolicy;
}

const anyModel = () => true;

/** Vision id matching, kept conservative: an unrecognised id is not assumed. */
const matches = (model: string, ...needles: string[]) => {
  const id = (model || '').toLowerCase();
  return needles.some(n => id.includes(n));
};

const LOCAL_ONLY_STATE = (note: string): ProviderStatePolicy => ({
  continuationAvailable: false, continuationUsed: false, providerRetains: false, note,
});

const TRANSPORT: Record<ProviderKey, TransportFacts> = {
  openai: {
    implements: {
      inputText: true, inputImage: true, inputFile: true,
      streamingText: true, toolCallStreaming: true, citations: true,
      functionCalling: true, appTools: true, imageGeneration: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: {
      inputImage: 'utils/api.ts sendChatMessage — image_url parts survive to both the chat-completions and Responses bodies',
      imageGeneration: 'utils/api.ts openaiGenerateImage + the Responses image_generation tool',
    },
    visionModels: anyModel,
    state: {
      continuationAvailable: true, continuationUsed: true, providerRetains: 'unknown',
      note: 'Responses returns previous_response_id. LocAI may reuse it while valid, but the local transcript stays canonical and is always sufficient to rebuild the turn.',
    },
  },
  xai: {
    implements: {
      inputText: true, inputImage: true, inputFile: true,
      streamingText: true, toolCallStreaming: true, citations: true,
      functionCalling: true, appTools: true, imageGeneration: true, imageEditing: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: { imageGeneration: 'utils/api.ts Responses hosted-tool path (xAI); utils/xaiImagine.ts for the Generate spaces' },
    visionModels: anyModel,
    state: {
      continuationAvailable: true, continuationUsed: true, providerRetains: 'unknown',
      note: 'xAI Responses is stateful where responsesAreStateful() says so (utils/api.ts:53). Treated as a cache hint only.',
    },
  },
  anthropic: {
    implements: {
      inputText: true, inputImage: true, inputFile: true,
      streamingText: true, toolCallStreaming: true, citations: true,
      functionCalling: true, appTools: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: { inputImage: 'utils/anthropic.ts sendClaudeMessage — base64 AND hosted-url image sources (v6.6.5 §31; the url branch was missing and dropped hosted images silently)' },
    visionModels: anyModel,
    state: LOCAL_ONLY_STATE('Anthropic Messages is stateless per request; LocAI replays its own windowed transcript.'),
  },
  gemini: {
    implements: {
      /* v6.6.6 — audio input on the existing generateContent worker path only
         (utils/senders.ts `geminiParts`), proven by tests/v666-audio-wire.ts.
         Not a claim about Interact, and not the deferred Interactions work. */
      inputAudio: true,
      inputText: true,
      /* v6.6.5 §11 — REPAIRED. The Interact sender built `parts: [{ text }]` and
         dropped every image part on the floor while the model, the composer and
         the bill all said otherwise. makeGeminiSender now converts image_url
         parts to inlineData exactly as makeGeminiProjectSender already did. */
      inputImage: true, inputFile: true,
      /* v6.7 — TRUE on the Interactions lane (`geminiTurn` → SSE, incl. server-side tools). The one exception is the
         deliberate compatibility lane — a dynamic `*-latest` alias, or a capability Interactions lacks — which
         settles once; the sender then emits the text a single time (`GeminiTurnResult.streamed` is false), so a
         loader or Cancel affordance never promises tokens that are not coming on that lane. */
      streamingText: true,
      citations: true, functionCalling: true, appTools: true,
      providerWebSearch: true, urlFetch: true, fileSearch: true, codeInterpreter: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: {
      inputImage: 'utils/senders.ts makeGeminiSender — image_url → inlineData',
      streamingText: 'utils/geminiTurn.ts geminiTurn → geminiInteractionsEngine (SSE); the dynamic-alias compat lane settles once',
      providerWebSearch: 'utils/senders.ts makeGeminiSender passes googleSearch through geminiTurn (Interactions google_search tool, v1)',
    },
    visionModels: anyModel,
    state: {
      continuationAvailable: false, continuationUsed: false, providerRetains: 'unknown',
      note: 'Interact uses Google Interactions with store:false — Google keeps no interaction object. Reasoning continuity is kept LOCALLY as signed provider steps (geminiEnvelopeStore), tied to each turn and dropped on edit or prompt trimming. Provider-stateful continuation (previous_interaction_id) is a separate, explicit opt-in and is not enabled here.',
    },
  },
  deepseek: {
    implements: {
      inputText: true,
      /* DeepSeek accepts images only in user messages; buildDeepSeekInput drops
         them elsewhere and reports the count. */
      inputImage: true, inputFile: true,
      /* ⚠️ v6.6.5.1 §21 — CORRECTED. v6.6.5 recorded streaming as implemented
         because `deepSeekStreamDelta` exists. It is never reached: the
         production sender sends `stream: false` (utils/senders.ts, in
         `makeDeepSeekSender`), so every DeepSeek turn settles in one block. A
         parser without a caller is not an implementation, and the registry
         exists precisely to stop that kind of claim. Real SSE needs the
         continuation loop below it to consume events rather than a settled
         body, which is more than a corrective pass should change. Recorded
         false; carried forward. */
      streamingText: false,
      functionCalling: true, appTools: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: {
      inputImage: 'utils/deepseek.ts buildDeepSeekInput — DEEPSEEK_INPUT_TYPES; images in user turns only',
      streamingText: 'utils/senders.ts makeDeepSeekSender sends stream:false — deepSeekStreamDelta is unreached',
    },
    visionModels: (m: string) => matches(m, 'vl', 'vision', 'flash'),
    state: LOCAL_ONLY_STATE('DeepSeek Responses is STATELESS by documentation: no previous_response_id, no stored conversation, `store` unsupported. LocAI replays its own transcript, which is the only copy there has ever been.'),
  },
  kimi: {
    implements: {
      inputText: true, inputImage: true, inputFile: true,
      streamingText: true, functionCalling: true, appTools: true, providerWebSearch: true, urlFetch: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: {
      providerWebSearch: 'utils/toolCapabilities.ts → serviceToolExecution → inferenceBroker; authorized standalone Search Basic/Pro and Fetch',
    },
    /* v6.6.5 §32 — Kimi K3 has native vision and K2.6 takes image and video.
       The Moonshot transport is OpenAI-shaped and carries `image_url` parts
       unchanged, so this is real, not assumed. Non-vision ids stay excluded. */
    visionModels: (m: string) => matches(m, 'k3', 'k2.6', 'k2-6', 'vision', '-vl'),
    state: LOCAL_ONLY_STATE('Moonshot chat/completions is stateless per request.'),
  },
  zai: {
    implements: {
      /* §32 — CORRECTED IN CP3 BY A WIRE TEST. CP1 read `utils/zai.ts`, saw
         images only in `/images/generations`, and concluded the Chat transport
         dropped them. It does not: GLM Chat goes through the OpenAI-compatible
         sender, which carries `image_url` parts unchanged. tests/v665-cp3.ts
         drives the real sender and inspects the outgoing body — reading the
         helper was the mistake, and the body is the evidence. */
      inputText: true, inputImage: true, inputFile: true,
      providerWebSearch: true,
      streamingText: true, functionCalling: true, appTools: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    /* Model-specific, not provider-wide (research rule 7). GLM marks vision
       with a trailing `v` — `glm-4v`, `glm-4.6v` — so match the suffix rather
       than a substring: `matches(m, '-v')` missed `glm-4.6v` entirely, and a
       bare 'v' would have caught every model with a v in its name. */
    visionModels: (m: string) => /v$/.test((m || '').toLowerCase()) || matches(m, 'vision'),
    state: LOCAL_ONLY_STATE('LocAI replays its own transcript; no continuation id is used.'),
  },
  alibaba: {
    implements: {
      /* §32 — real multimodal transport, added in v6.6.5: buildQwenTextRequest
         now carries image_url parts through the OpenAI-compatible endpoint. */
      inputText: true, inputImage: true, inputFile: true,
      providerWebSearch: true, fileSearch: true,
      streamingText: true, functionCalling: true, appTools: true,
      codingMode: true, containedWorkspace: true, writeCapable: true, verificationCompatible: true,
    },
    where: { functionCalling: 'utils/alibaba.ts qwenFunctionTools — note QWEN_RESERVED_TOOL_NAMES' },
    visionModels: (m: string) => matches(m, '-vl', 'omni'),
    state: LOCAL_ONLY_STATE('LocAI replays its own transcript; no continuation id is used.'),
  },
};

/** Hosted tool ids map onto capability ids; everything else stays a function tool. */
const TOOL_TO_CAPABILITY: Partial<Record<ToolId, InteractCapabilityId>> = {
  webSearch: 'providerWebSearch',
  urlContext: 'urlFetch',
  fileSearch: 'fileSearch',
  codeInterpreter: 'codeInterpreter',
  imageGeneration: 'imageGeneration',
};

/**
 * §5 — the provider-offers column. Deliberately thin: it carries only what the
 * research ledger has actually verified against first-party documentation, and
 * everything else stays `'unknown'`. Do NOT populate this from LocAI source.
 * See docs/INTERACT_CAPABILITY_RESEARCH.md for URLs and retrieval dates.
 */
const PROVIDER_OFFERS: Partial<Record<ProviderKey, Partial<Record<InteractCapabilityId, Tri>>>> = {
  /* All rows below: first-party provider documentation, accessed 2026-09-18.
     See docs/INTERACT_CAPABILITY_RESEARCH.md for the source URL per capability.
     A `false` here is a DOCUMENTED refusal, not an absence of evidence. */
  openai: {
    inputText: true, inputImage: true, inputFile: true,
    streamingText: true, toolCallStreaming: true, partialImages: true, citations: true,
    functionCalling: true, providerWebSearch: true, fileSearch: true, codeInterpreter: true,
    computerUse: true, remoteMcp: true,
    imageGeneration: true, imageEditing: true,
    providerContinuation: true,
  },
  xai: {
    inputText: true, inputImage: true, inputFile: true,
    streamingText: true, toolCallStreaming: true, citations: true,
    functionCalling: true, providerWebSearch: true, fileSearch: true, codeInterpreter: true,
    remoteMcp: true, imageGeneration: true, imageEditing: true, imageSearch: true,
    providerContinuation: true,
  },
  gemini: {
    inputText: true, inputImage: true, inputVideo: true, inputAudio: true, inputFile: true,
    streamingText: true, citations: true,
    functionCalling: true, providerWebSearch: true, urlFetch: true, fileSearch: true,
    codeInterpreter: true, computerUse: true, mapsLocation: true,
    providerContinuation: true,
  },
  anthropic: {
    inputText: true, inputImage: true, inputFile: true,
    streamingText: true, toolCallStreaming: true, citations: true,
    functionCalling: true, providerWebSearch: true, urlFetch: true,
    codeInterpreter: true, computerUse: true, remoteMcp: true,
  },
  deepseek: {
    inputText: true, inputImage: true, inputFile: true,
    streamingText: true, functionCalling: true,
    /* ⚠️ DOCUMENTED FALSE, not unknown. DeepSeek Responses is OpenAI-SHAPED but
       not OpenAI-CAPABLE: its docs state the hosted built-ins are IGNORED, and
       a request carrying them succeeds while silently doing nothing. Exposing
       them because the request shape is familiar is the "Responses
       compatibility ≠ Responses tool parity" trap named in the research. */
    providerWebSearch: false, fileSearch: false, codeInterpreter: false,
    computerUse: false, remoteMcp: false,
    /* Stateless: no previous_response_id, no stored conversation, `store` unsupported. */
    providerContinuation: false,
  },
  zai: {
    inputText: true, inputFile: true,
    /* GLM-V families take image input; model-specific, so the registry narrows
       it by id and the transport was confirmed by a wire test, not by docs. */
    inputImage: true,
    streamingText: true, functionCalling: true,
    providerWebSearch: true, remoteMcp: true,
  },
  alibaba: {
    inputText: true, inputImage: true, inputVideo: true, inputFile: true,
    streamingText: true, functionCalling: true,
    providerWebSearch: true, fileSearch: true, urlFetch: true, codeInterpreter: true,
    remoteMcp: true, imageSearch: true,
    providerContinuation: true,
  },
  kimi: {
    inputText: true, inputImage: true, inputVideo: true, inputFile: true,
    streamingText: true, toolCallStreaming: true, functionCalling: true,
    providerWebSearch: true, urlFetch: true,
  },
};

export interface ResolveOptions {
  /** Hosted tools the owner has switched off for this conversation. */
  disabledTools?: ToolId[];
  /** Coding mode is off by default: Chat is the everyday surface (§18). */
  codingMode?: boolean;
}

/**
 * §4 — the one resolver. Every Interact surface asks this and nothing else.
 */
export function resolveInteractCapabilities(
  provider: ProviderKey,
  model: string,
  opts: ResolveOptions = {},
): InteractCapabilities {
  const facts = TRANSPORT[provider];
  const hosted = new Set(toolsFor(provider, model).map(t => t.id));
  const disabled = new Set(opts.disabledTools ?? []);
  const exact = exactContractFor(provider, model);
  const defaultOnly = exact?.thinking === 'adaptive-default' && exact.functionCalling !== 'supported';
  const unverifiedForDefault: InteractCapabilityId[] = ['functionCalling', 'appTools', 'toolCallStreaming', 'remoteMcp', 'codingMode', 'containedWorkspace', 'writeCapable', 'verificationCompatible', 'inputFile', 'inputZipWorkspace', 'providerRetrieval'];

  const out = {} as InteractCapabilities;
  for (const id of ALL_IDS) {
    let transportImplements = facts?.implements[id] ?? false;
    let why: string | undefined;

    /* Hosted tool capabilities are implemented only where the tool registry
       admits the exact model — that registry is already the allow-list. */
    const toolId = (Object.keys(TOOL_TO_CAPABILITY) as ToolId[]).find(t => TOOL_TO_CAPABILITY[t] === id);
    if (toolId) {
      const admitted = hosted.has(toolId);
      if(provider==='anthropic' && model==='claude-haiku-5-5' && admitted && ['webSearch','urlContext','codeInterpreter'].includes(toolId))transportImplements=true;
      transportImplements = transportImplements && admitted;
      if (!admitted) why = `${provider} does not offer this hosted tool for ${model || 'this model'} in LocAI.`;
      else if (disabled.has(toolId)) why = 'Switched off for this conversation.';
    }

    /* Image input narrows to models the transport has actually been verified
       against. An unrecognised id is not assumed capable. */
    if (id === 'inputImage' && transportImplements && facts?.visionModels && !facts.visionModels(model)) {
      transportImplements = false;
      why = `LocAI's ${provider} transport does not send images for ${model || 'this model'}.`;
    }

    /* Coding capabilities describe eligibility, and are only live in Coding
       mode (§18: Chat is the default and carries no workspace chrome). */
    if ((id === 'containedWorkspace' || id === 'writeCapable' || id === 'verificationCompatible')
      && transportImplements && !opts.codingMode) {
      why = 'Available once this conversation is switched to Coding mode.';
    }

    if (id === 'localContinuity') transportImplements = true;
    if (id === 'providerContinuation') transportImplements = facts?.state.continuationUsed ?? false;

    if (defaultOnly && unverifiedForDefault.includes(id)) { transportImplements = false; why = 'Exact Haiku 5.5 compatibility for this feature is unverified; the standard text/image path does not authorize it.'; }
    const providerOffers = defaultOnly ? (id === 'inputText' ? exact.input.includes('text') : id === 'inputImage' ? exact.input.includes('image') : 'unknown') : PROVIDER_OFFERS[provider]?.[id] ?? 'unknown';
    /* THE RULE. Unknown does not block; a documented `false` does. */
    const uiExposes = transportImplements && providerOffers !== false;
    if (providerOffers === false) {
      /* A documented refusal needs its OWN sentence. Saying "we have not built
         it" would be false and would invite someone to build it. */
      why = `${provider} documents that it does not support this, so LocAI does not offer it. `
        + 'A request carrying it would be accepted and silently ignored.';
    } else if (!transportImplements && !why) {
      why = `LocAI's ${provider} Interact transport does not implement this yet.`;
    }

    out[id] = {
      id, providerOffers, transportImplements, uiExposes,
      ...(why ? { why } : {}),
      ...(facts?.where?.[id] ? { where: facts.where[id] } : {}),
    };
  }
  return out;
}

/** Convenience for the composer: may this control render at all? */
export function exposes(caps: InteractCapabilities, id: InteractCapabilityId): boolean {
  return caps[id].uiExposes;
}

/**
 * §8 — what to do with a pasted or dropped image. The paperclip and Cmd+V must
 * agree, and an unsupported paste must say so rather than vanish.
 */
export function imageIntakeVerdict(caps: InteractCapabilities): { accept: boolean; message?: string } {
  const v = caps.inputImage;
  if (v.uiExposes) return { accept: true };
  return { accept: false, message: v.why ?? 'This model does not accept images.' };
}

/** §2.3 — the conversation's provider-state policy, for the receipts surface. */
export function providerStatePolicy(provider: ProviderKey): ProviderStatePolicy {
  return TRANSPORT[provider]?.state
    ?? LOCAL_ONLY_STATE('Unknown provider: LocAI replays its own transcript.');
}

/** Every capability whose UI is exposed, for tests and the receipts panel. */
export function exposedCapabilities(caps: InteractCapabilities): InteractCapabilityId[] {
  return ALL_IDS.filter(id => caps[id].uiExposes);
}

export const INTERACT_CAPABILITY_IDS = ALL_IDS;
