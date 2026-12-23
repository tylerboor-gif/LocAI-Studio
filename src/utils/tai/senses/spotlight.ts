// ── senses/spotlight.ts (v6.8.5 M6) — file names and details in folders the owner chose; contents are never read ──
import { nativeInvoke } from '../nativeClient';
import { registerCapabilityExecutor } from '../capabilities/dispatch';

export interface SpotlightResult { path: string; name: string; size?: number; modified?: string; contentType?: string; /** v6.8.8.6 5A */ tags?: string[] }
/** v6.8.8.6 session 5A (Gate F3): filters beside the name, all inside the chosen folders. A date is a file's last change
 *  (ISO); a type is a content type, a parent type taking all of its kinds ("public.image"); a tag is a Finder tag name. */
export interface SpotlightFilters { modifiedAfter?: string; modifiedBefore?: string; types?: string[]; tags?: string[] }
const ISO = /^\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})$/;
/** The filters in some args, kept only when well formed (as LocAI Senses checks them). Pure. */
export function spotlightFilterArgs(a: Record<string, unknown>): SpotlightFilters {
  const date = (v: unknown) => (typeof v === 'string' && ISO.test(v) && Number.isFinite(Date.parse(v)) ? v : undefined);
  const list = (v: unknown, ok: (s: string) => boolean) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && ok(x)).slice(0, 8) : []);
  const types = list(a.types, t => /^[A-Za-z0-9.-]{1,80}$/.test(t)), tags = list(a.tags, t => t.length > 0 && t.length <= 60 && !/[\u0000-\u001f]/.test(t));
  const after = date(a.modifiedAfter), before = date(a.modifiedBefore);
  return { ...(after ? { modifiedAfter: after } : {}), ...(before && (!after || Date.parse(before) >= Date.parse(after)) ? { modifiedBefore: before } : {}), ...(types.length ? { types } : {}), ...(tags.length ? { tags } : {}) };
}
const hasFilter = (f: SpotlightFilters) => !!(f.modifiedAfter || f.modifiedBefore || f.types?.length || f.tags?.length);
/** Search the chosen folders (the launcher fills them in from the consent ledger when `scopes` is omitted). */
export async function spotlightSearch(query: string, opts: { scopes?: string[]; limit?: number; signal?: AbortSignal } & SpotlightFilters = {}): Promise<{ results: SpotlightResult[]; complete: boolean; hiddenScopes?: number; ms: number }> {
  const filters = spotlightFilterArgs(opts as Record<string, unknown>);
  const { result, receipt } = await nativeInvoke<{ results: SpotlightResult[]; complete: boolean; hiddenScopes?: number }>('senses', 'spotlight', 'search', { query, limit: opts.limit ?? 25, ...filters, ...(opts.scopes ? { scopes: opts.scopes } : {}) }, { signal: opts.signal, deadlineMs: 20000 });
  return { ...result, ms: receipt.ms };
}

/* v6.8.6.2 — the default binding of capability `sense.spotlight.search` (the Apple model's tool path; the Qwen conductor
   injects its own, behind its card). The launcher fills in exactly the folders the owner armed. */
registerCapabilityExecutor('sense.spotlight.search', async (args, { signal }) => {
  const query = String(args.query ?? '').trim().slice(0, 100), filters = spotlightFilterArgs(args);
  // F3: a filter (a date, a type or a tag) may stand in for the name.
  if (query.length < 2 && !hasFilter(filters)) throw new Error('A file search needs at least two letters of a name, or a date, type or tag.');
  const r = await spotlightSearch(query.length < 2 ? '' : query, { limit: 20, signal, ...filters });
  return { value: r, evidence: { count: r.results.length } };
});

/** v6.8.5.1 (D1) — the approval card's tool name for a Spotlight search (names and details only). */
export const SPOTLIGHT_TOOL_ID = 'tai_spotlight_search';

/* v6.8.5.1 (Gate D1) — finding files in conversation. Qwen's existing app-directed retrieval (qwenConductor) runs this
   on the owner's approval card; the model never calls it itself. This only notices that a turn asks for a file and
   proposes a name fragment, which the owner can correct on the card before anything runs. */
const FILE_NOUN = /\b(files?|folders?|documents?|docs?|pdfs?|songs?|tracks?|sessions?|projects?|bounces?|stems?|mix(?:es)?|recordings?|photos?|pictures?|images?|videos?|spreadsheets?|presentations?|spotlight)\b/i;
const FIND_VERB = /\b(find|search|look(?:ing)? for|locate|where(?:'s| is| are| did i (?:put|save|leave))|which folder|show me)\b/i;
const STOP = new Set(['find', 'search', 'look', 'looking', 'for', 'locate', 'where', "where's", 'is', 'are', 'did', 'i', 'put', 'save', 'saved', 'leave', 'left', 'which', 'folder', 'show', 'me',
  'my', 'the', 'a', 'an', 'that', 'this', 'some', 'any', 'all', 'of', 'in', 'on', 'from', 'with', 'about', 'please', 'can', 'you', 'could', 'tai', 'hey', 'to', 'it', 'its', 'our', 'your',
  'yesterday', 'today', 'recent', 'recently', 'last', 'latest', 'new', 'old', 'week', 'month', 'year', 'mac', 'computer', 'drive', 'disk', 'spotlight']);
/** A file-finding turn and the name fragment to search for, or null. */
/** v6.8.8.11 s3 (Gate C): words about the file already open with her ("find the typo in this document"), not a file to look for
 *  ("find the file called Budget"). Read only on a turn with a document in play. Pure. */
export const aboutOpenDocument = (text: string): boolean => /\b(?:this|that|the)\s+(?:document|doc|file|pdf|spreadsheet|sheet|deck|presentation)\b(?!\s+(?:named|called|titled)\b)/i.test(text);
export function fileSearchRequest(text: string): { query: string } | null {
  if (!FILE_NOUN.test(text) || !FIND_VERB.test(text)) return null;
  const quoted = /["“'‘]([^"”'’]{2,60})["”'’]/.exec(text)?.[1];
  const named = /\b(?:named|called|titled)\s+([\w .&()-]{2,60}?)(?=[,.?!;]|$|\s+(?:from|in|on|that|which|last|yesterday|today)\b)/i.exec(text)?.[1];
  const words = text.toLowerCase().replace(/[^\p{L}\p{N}' -]+/gu, ' ').split(/\s+/).filter(w => w && !STOP.has(w) && !FILE_NOUN.test(w));
  const query = (quoted ?? named ?? words.slice(0, 3).join(' ')).trim().slice(0, 60);
  return query.length >= 2 ? { query } : null;
}
