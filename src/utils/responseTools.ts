/** Normalize app-native or Chat-Completions function schemas for Responses.
 * Hosted tool blocks are provider-specific and are not accepted here. */
export function normalizeResponseFunctionTools(input: unknown[] = []): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as Record<string, unknown>;
    if (t.type !== undefined && t.type !== 'function') continue;
    const fn = t.function && typeof t.function === 'object'
      ? t.function as Record<string, unknown>
      : t;
    if (typeof fn.name !== 'string' || !fn.name.trim()) continue;
    const parameters = fn.parameters && typeof fn.parameters === 'object'
      ? fn.parameters
      : { type: 'object', properties: {} };
    out.push({
      type: 'function',
      name: fn.name,
      ...(typeof fn.description === 'string' ? { description: fn.description } : {}),
      parameters,
    });
  }
  return out;
}
