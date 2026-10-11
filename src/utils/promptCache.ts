/** Canonicalize schema object keys and tool order only. Conversation/content
 * arrays retain semantic order. No provider-specific fake caching directive. */
function schema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(schema);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, v]) => [key, schema(v)]));
}
export function stableToolDefinitions<T extends object>(tools: readonly T[]): T[] {
  return tools.map(t => schema(t) as T).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}
/** Opaque, deterministic identity; never persist raw prompt content as a key. */
export function promptCacheKey(identity: string): string {
  let h = 2166136261;
  for (const ch of identity) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return `locai-${(h >>> 0).toString(16)}`;
}
export function openaiCacheOptions(model: string, identity: string | undefined, prefixChars: number): Record<string, unknown> {
  if (!/^gpt-(?:6(?:\.|-)|5\.6-)/.test(model) || !identity || prefixChars < 4096) return {};
  return { prompt_cache_key: promptCacheKey(`${model}:${identity}`), prompt_cache_options: { ttl: '30m' } };
}
