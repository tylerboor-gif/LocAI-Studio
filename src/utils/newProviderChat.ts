// ── newProviderChat.ts (v6.4.2 §18/§23/§25) ──────────────────────────────────
//
// Session defaults and transport bases for the three v6.4.2 providers.
//
// These speak OpenAI-dialect chat/completions, so they reuse `sendChatMessage`
// rather than each duplicating a streaming parser. §18 permits sharing the
// compatibility code; what it forbids is labelling the provider "OpenAI".
// `compatProvider` in utils/api.ts resolves identity from the base, so pricing,
// the work log and the request trace all name the real provider.

import type React from 'react';
import type { ChatConfig } from '../components/ChatConfigPanel';
import type { AlibabaContext } from './alibaba';
import { adapterStreams, profileFor } from './modelProfile';
import { seedProviderProfiles } from './providerProfiles';

/** Dev-proxy bases. Alibaba has none — its host is derived per connection. */
export const DEEPSEEK_API_BASE = '/deepseek/v1';
export const ZAI_API_BASE = '/zai/api/paas/v4';

/** Alibaba's OpenAI-compatible base, built from the connected workspace. */
export function alibabaChatBase(ctx: AlibabaContext | null): string {
  // sendChatMessage appends /v1/chat/completions. Keep the base at the
  // compatible-mode root so the version segment appears exactly once.
  return ctx ? `${ctx.deployment.baseUrl}/compatible-mode` : '';
}

const BASE_DEFAULTS: Pick<ChatConfig, 'systemPrompt' | 'temperature' | 'webSearch' | 'reasoningEffort'> = {
  systemPrompt: '',
  temperature: 1,
  webSearch: false,
  /* Provider-neutral base. DeepSeek overrides this to its Responses default of
     high; Qwen has no effort parameter here and GLM reasons unconditionally. */
  reasoningEffort: 'none',
};

/**
 * DeepSeek V4.1 Flash.
 *
 * 1M context, so the output ceiling is the only figure worth defaulting high.
 * `webSearch` stays off: DeepSeek's hosted search exists but costs money per
 * call, and a default-on paid tool is not a default.
 */
export const DEEPSEEK_CHAT_DEFAULTS: ChatConfig = {
  ...BASE_DEFAULTS,
  model: 'deepseek-flash',
  maxTokens: 8192,
  reasoningEffort: 'high',
};

/**
 * GLM-5.3-Flash.
 *
 * Thinking is always on at the provider and cannot be disabled, so no effort or
 * thinking control is defaulted here — offering one would be a control that
 * cannot work (C5.6).
 */
export const ZAI_CHAT_DEFAULTS: ChatConfig = {
  ...BASE_DEFAULTS,
  model: 'glm-5.3-flash',
  maxTokens: 8192,
};

/** Qwen3.8-Flash. Max output is 131,072; 8,192 is a sane session default. */
export const ALIBABA_CHAT_DEFAULTS: ChatConfig = {
  ...BASE_DEFAULTS,
  model: 'qwen3.8-flash',
  maxTokens: 8192,
};

/** Code tabs start at temperature 0.2, matching the other spaces' Code tabs. */
export const codeDefaults = (c: ChatConfig): ChatConfig => ({ ...c, temperature: 0.2 });

/** Pricing-registry key for a v6.4.2 provider. Same id in both vocabularies. */
export function newProviderKey(space: 'deepseek' | 'zai' | 'alibaba'): 'deepseek' | 'zai' | 'alibaba' {
  return space;
}

/**
 * Intro tips per provider.
 *
 * Every line states something documented and load-bearing — the kind of thing
 * that otherwise surfaces as a surprising bill or a control that does nothing.
 */
export function newProviderTips(
  space: 'deepseek' | 'zai' | 'alibaba',
  connection?: { connected: boolean; configSummary: string },
): React.ReactNode[] {
  if (space === 'deepseek') {
    return [
      'DeepSeek reasoning defaults to High. Use Off for quick direct replies, Low for routine work, and Max only when the problem earns the added output spend.',
      'Pricing doubles at peak — 01:00–04:00 and 06:00–10:00 UTC, Monday to Friday. Weekends are always off-peak, and every receipt records which tier it was charged at.',
      'The API is stateless: it keeps no copy of this conversation. What you see here is the only record, which is why Projects is the place for work you need to keep.',
      'Only function tools and DeepSeek\'s own web search are accepted. Any other hosted tool type is ignored without an error, so this app does not offer one.',
    ];
  }
  if (space === 'zai') {
    return [
      'GLM-5.3-Flash reasons on every turn and cannot be told not to, so there is no thinking control here. That reasoning is billed at the output rate.',
      'List pricing is $0.15 in / $0.50 out per million, with cached input at $0.03. The lower rates quoted on third-party aggregators were a launch promotion that ended on 9 September 2026.',
      'GLM-Image generates from text only — there is no edit path — and returns exactly one image per call, so result sets do not apply.',
      'Video is 5 or 10 seconds, nothing in between. First and last frame guidance works only at speed quality.',
    ];
  }
  return [
    connection?.connected
      ? `Calls resolve on your connected deployment — ${connection.configSummary}. The key must belong to that same region.`
      : 'Alibaba needs a region and a Workspace ID before it can be called at all. Add both on the Connections page.',
    'Region decides both price and availability. Singapore is the most expensive of the six, and Qwen Image 3.0 is not offered in US (Virginia) at all.',
    'Qwen Image 3.0 does generation and editing, takes up to three reference images, and can return up to six results at once.',
    'Wan 3.0 runs 2–30 seconds and is in preview. First and last frame guidance cannot be combined with reference media — the app blocks that combination rather than letting the request fail.',
  ];
}

/**
 * Transport truth for a ChatPage mount (§23).
 *
 * Read from the Model Profile's `adapter` record rather than from
 * `tools.streaming` — the provider streams, this app's DeepSeek adapter does
 * not, and a loader must reflect the second. Returns props so a mount cannot
 * accidentally describe one transport while using another.
 */
export function newProviderTransport(space: 'deepseek' | 'zai' | 'alibaba', model: string): { streams: boolean; transportNote?: string } {
  seedProviderProfiles();
  const profile = profileFor(space, model);
  const streams = adapterStreams(profile);
  return streams ? { streams: true } : { streams: false, transportNote: profile?.adapter?.note };
}
