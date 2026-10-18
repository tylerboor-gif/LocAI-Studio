// ── senses/spotlight.ts (v6.8.5 M6) — file names and details in folders the owner chose; contents are never read ──
import { nativeInvoke } from '../nativeClient';

export interface SpotlightResult { path: string; name: string; size?: number; modified?: string; contentType?: string }
/** Search the chosen folders (the launcher fills them in from the consent ledger when `scopes` is omitted). */
export async function spotlightSearch(query: string, opts: { scopes?: string[]; limit?: number; signal?: AbortSignal } = {}): Promise<{ results: SpotlightResult[]; complete: boolean; hiddenScopes?: number; ms: number }> {
  const { result, receipt } = await nativeInvoke<{ results: SpotlightResult[]; complete: boolean; hiddenScopes?: number }>('senses', 'spotlight', 'search', { query, limit: opts.limit ?? 25, ...(opts.scopes ? { scopes: opts.scopes } : {}) }, { signal: opts.signal, deadlineMs: 20000 });
  return { ...result, ms: receipt.ms };
}
