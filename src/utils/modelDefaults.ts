/** Deliberate provider defaults. Catalog order has no decisioning authority. */
export const TEXT_MODEL_DEFAULTS: Readonly<Record<string, readonly string[]>> = {
  xai: ['grok-4.6'], grok: ['grok-4.6'],
  openai: ['gpt-6.1-sol', 'gpt-6-sol', 'gpt-6-luna'], gpt: ['gpt-6.1-sol', 'gpt-6-sol', 'gpt-6-luna'],
  anthropic: ['claude-sonnet-5'], claude: ['claude-sonnet-5'],
  gemini: ['gemini-3.8-flash', 'gemini-3.6-flash'],
  kimi: ['kimi-k2.6', 'kimi-k3'],
  deepseek: ['deepseek-flash', 'deepseek-v4-pro'],
  zai: ['glm-5.3-flash', 'glm-5.3'],
  alibaba: ['qwen3.8-flash'],
};
/**
 * Quick Ask is its OWN lane, decided separately from the normal Gemini default above (`gemini-3.8-flash`). v6.7 product
 * decision: its cheap/fast ask runs on a PINNED Flash-Lite, never a `*-latest` alias (an alias is re-pointed by Google, so it
 * has no exact contract or price and its spend would be unknown). Listed in preference order; the first id present in the live
 * catalogue wins. Its paid fallback (rate-limit retry) is the normal default. Surfaces do not share a model for consistency.
 */
export const QUICK_ASK_DEFAULTS: Readonly<{ lite: readonly string[]; flash: readonly string[] }> = {
  lite: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
  flash: ['gemini-3.8-flash', 'gemini-3.6-flash'],
};
/** Shared effective selection. Preserve every explicit model selection. */
export function defaultTextModel(provider: string, catalog: Array<{ id: string }> = []): string {
  const available = new Set(catalog.map(m => m.id));
  return TEXT_MODEL_DEFAULTS[provider]?.find(id => available.has(id)) ?? '';
}
