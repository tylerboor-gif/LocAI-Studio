import type { ProviderKey } from './toolCapabilities';
import type { CloudProviderId } from '../globalNavigation';
// ── utils/providerNames.ts (v5.2.8) ──────────────────────────────────────────
//
// ONE NAME PER PROVIDER, FOR EVERYTHING THE USER READS.
//
// Ty's Memory panel showed `Core_Memories_GPT.md` "last by **Grok**", and
// `Core_Memories_Grok.md` "started by **xAI**", and `Core_Memories_Kimi.md`
// "last by **this provider**". Three different wrong names in one list.
//
// The cause is that three tables named the same providers and none of them knew
// about the others: `WRITER_NAME` in Chat.tsx (which the memory FILENAMES are
// built from), `SPACE_WRITER` in App.tsx (which stamps provenance on the
// reporting route), and `providerLabel`, a prop each mount passes by hand and
// Kimi's never did. A file, its signature and its panel row could each be
// written by a different table, so they disagreed.
//
// This app has FOUR vocabularies for the same five providers — speaker
// (`anthropic`), space (`claude`), provider key (`openai`) and display name
// (`Claude`) — and every previous attempt to bridge them has been a local
// lookup that missed a case. This one accepts all of them.

/** The display name. The only spelling the user should ever see. */
export const PROVIDER_DISPLAY: Record<string, string> = {
  // speaker / provider keys
  xai: 'Grok',
  gpt: 'GPT',
  openai: 'GPT',
  gemini: 'Gemini',
  kimi: 'Kimi',
  anthropic: 'Claude',
  // v6.4.2 — display names are the PROVIDER's, not the model family's, except
  // where the product name is what the user actually recognises.
  deepseek: 'DeepSeek',
  zai: 'GLM',
  alibaba: 'Qwen',
  // space ids, which differ from the speaker for exactly one provider
  claude: 'Claude',
  // already-display names, so a caller that has one can pass it through
  Grok: 'Grok',
  GPT: 'GPT',
  Gemini: 'Gemini',
  Kimi: 'Kimi',
  Claude: 'Claude',
  DeepSeek: 'DeepSeek',
  GLM: 'GLM',
  Qwen: 'Qwen',
};

/** The company that lists a provider's models ("Google listed a new model"), where the product name above would read
 *  wrong. v6.8.8.5 session 4 (Gate D): moved here from modelIntake.ts so TIA's new-model line and the intake share one
 *  table; cause: live.ts spelled out four companies by hand and said "deepseek", "zai" and "alibaba" raw for the rest. */
export const PROVIDER_COMPANY: Record<string, string> = { anthropic: 'Anthropic', openai: 'OpenAI', gpt: 'OpenAI', gemini: 'Google', xai: 'xAI', kimi: 'Moonshot', deepseek: 'DeepSeek', zai: 'Z.ai', alibaba: 'Alibaba' };
export function providerCompanyName(key: string): string { return PROVIDER_COMPANY[key] ?? key; }

/**
 * Resolve any of this app's four vocabularies to the one display name.
 *
 * Falls back to a capitalised form of whatever it was given rather than to a
 * placeholder: "Moonshot" is a worse answer than "Kimi" but a far better one
 * than "this provider", which is what Ty actually saw. A name we half-recognise
 * is still a name.
 */
/**
 * ⚠️ v5.3.1 — THE APPROVAL BROKER'S KEY FOR A SPEAKER.
 *
 * Two vocabularies exist and both are load-bearing. `SPEAKER_META` and the
 * roundtable call the OpenAI seat `gpt`; the wire, the proxy prefix and every
 * `runClientTool({ provider })` call say `openai`. A card is matched by string
 * equality, so a surface that mixes them shows no card and reports nothing —
 * which is exactly what Compare did in 5.3.0.
 *
 * Written once here rather than as a `=== 'gpt' ? 'openai'` ternary at each
 * call site, because that ternary already exists in four places and a fifth
 * copy is how the next one drifts.
 */
export function approvalScopeFor(speaker: string): string {
  return speaker === 'gpt' ? 'openai' : speaker;
}

/**
 * ⚠️ v5.3.2.2 — ProviderId → ProviderKey. THE ONLY PLACE THAT CONVERTS.
 *
 * Two spellings exist and both are load-bearing. The project surfaces call
 * Anthropic `'claude'` (ProviderId, from projectChat.ts) and OpenAI `'gpt'`;
 * the tool and capability registries call them `'anthropic'` and `'openai'`.
 *
 * `ProjectWorkspace` handled `gpt → openai` and cast `'claude'` STRAIGHT
 * THROUGH behind an `as ProviderKey`, producing a key no registry has heard of.
 * In the Claude space that made `toolsFor` return nothing — "this model has no
 * built-in tools" on a model with five — silently no-op'd `snapToolFlags`, gave
 * `ChatTips` an unknown provider, and put the approval scope out of step with
 * every other surface. Four reported bugs, one cast.
 *
 * A cast from a wider string union to an identity union is this bug's signature.
 * Convert here instead.
 */
export function registryKeyFor(p: string): ProviderKey {
  if (p === 'gpt') return 'openai';
  if (p === 'claude') return 'anthropic';
  return p as ProviderKey;
}

export function providerName(key: string | undefined): string {
  if (!key) return 'A model';
  return PROVIDER_DISPLAY[key]
    ?? PROVIDER_DISPLAY[key.toLowerCase()]
    ?? (key.charAt(0).toUpperCase() + key.slice(1));
}

/**
 * v6.4.2 — Speaker → CloudProviderId, for the connection registry.
 *
 * A sixth conversion in a file that exists because five already disagreed, so
 * it lives HERE rather than as a local map in whichever component needed it
 * first. Only two ids actually differ between the vocabularies.
 */
export function providerIdForSpeaker(speaker: string): CloudProviderId {
  if (speaker === 'gpt') return 'openai';
  if (speaker === 'claude') return 'anthropic';
  return speaker as CloudProviderId;
}
