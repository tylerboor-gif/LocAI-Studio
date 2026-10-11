// ── interactPresets.ts (v6.6.5.1 §7) — PRESETS FOLLOW THE MODE ──────────────
//
// The standalone Code pages are gone (v6.6.5 §19), and their useful prompt
// presets nearly went with them. They did not have to: `utils/systemPrompts.ts`
// already resolves a preset group per provider AND per surface, and the Code
// surfaces passed `'code'`. The surface argument used to come from the page id.
// Now it comes from the CONVERSATION'S MODE, which is the same decision made in
// the place that still exists.
//
// Nothing here is rewritten from memory. `OPENAI_CODE_PRESETS` — Engineer,
// Reviewer, Debugger, Architect, Refactor, Concise — is the original constant
// the GPT Code tab used, still in `utils/openai.ts`, still worded as it was.
//
// Switching a conversation to Coding changes which group is OFFERED. It does not
// touch the transcript and does not change the system prompt already in effect;
// the owner picks a preset if they want one.

import { presetsFor, type PromptPreset } from './systemPrompts';
import type { ConversationMode } from './conversationStore';

export interface PresetSets {
  generic: PromptPreset[];
  openaiChat: PromptPreset[];
  openaiCode: PromptPreset[];
  claude: PromptPreset[];
}

/**
 * The preset group for a conversation, given its provider and current mode.
 *
 * `'coding'` maps to the `'code'` surface the Code pages used, so a provider
 * that had a distinct coding voice keeps it, and a provider that never had one
 * gets its ordinary group rather than a borrowed one — the same honesty
 * `presetsFor` already applied to xAI, Gemini and Kimi.
 */
export function presetsForConversation(
  provider: string,
  mode: ConversationMode,
  sets: PresetSets,
): PromptPreset[] {
  return presetsFor(provider, mode === 'coding' ? 'code' : 'chat', sets);
}

/** True where switching mode actually changes the offered group. */
export function modeChangesPresets(provider: string, sets: PresetSets): boolean {
  const chat = presetsForConversation(provider, 'chat', sets);
  const coding = presetsForConversation(provider, 'coding', sets);
  return chat !== coding;
}
