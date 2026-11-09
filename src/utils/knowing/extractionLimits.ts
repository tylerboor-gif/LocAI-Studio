// ── knowing/extractionLimits.ts (v6.8.6.5 Gate 3) — bounded extraction for the file types the Shelf reads ─────────────
//
// Plain text and Markdown, plus PDF and DOCX through the existing extractors (`documentSources.parsePdf/parseDocx`).
// Every file gets a byte limit, PDFs a page limit, every parse a time limit and a cancellation signal, and the whole set a
// file-count and total-byte limit. A limit is an explicit refusal with a reason; a source is never silently truncated and
// presented as complete. Archives (ZIP and friends) are EXCLUDED in this build (Astra DOC02/DOC03 recorded not-enabled).
import { ExtractionLimitError, parseDocx, parsePdf, type StructuredSource } from '../documentSources';

export type ShelfFileType = 'text' | 'markdown' | 'pdf' | 'docx';
export interface ShelfLimits { maxFiles: number; maxFileBytes: number; maxTotalBytes: number; maxPages: number; maxParseMs: number; maxChunksPerFile: number }
export const SHELF_LIMITS: Readonly<ShelfLimits> = Object.freeze({ maxFiles: 2000, maxFileBytes: 25 * 1024 * 1024, maxTotalBytes: 500 * 1024 * 1024, maxPages: 1500, maxParseMs: 60_000, maxChunksPerFile: 2000 });

const TYPES: Record<string, ShelfFileType> = { txt: 'text', text: 'text', md: 'markdown', markdown: 'markdown', pdf: 'pdf', docx: 'docx' };
const ARCHIVES = /\.(zip|tar|gz|tgz|bz2|xz|7z|rar|zst|dmg|iso|jar)$/i;

export type Classified = { ok: true; type: ShelfFileType } | { ok: false; reason: 'archive-excluded' | 'unsupported-type'; detail: string };
export function classifyFile(name: string): Classified {
  if (ARCHIVES.test(name)) return { ok: false, reason: 'archive-excluded', detail: 'Archives are not read in this build.' };
  const ext = name.toLowerCase().split('.').pop() ?? '';
  const type = TYPES[ext];
  return type ? { ok: true, type } : { ok: false, reason: 'unsupported-type', detail: `.${ext || '(none)'} files are not read; the Shelf reads text, Markdown, PDF and Word (.docx).` };
}

export type ExtractFailure = 'too-large' | 'too-many-pages' | 'timeout' | 'cancelled' | 'unsupported' | 'parse-failed';
export type Extracted =
  | { ok: true; type: ShelfFileType; text: string; structured?: StructuredSource; ms: number }
  | { ok: false; reason: ExtractFailure; detail: string; ms: number };

/** Extract one file within the limits. Never throws; every refusal names its reason. */
export async function extractBounded(file: { name: string; size: number; blob: Blob }, limits: ShelfLimits = SHELF_LIMITS, signal?: AbortSignal): Promise<Extracted> {
  const t0 = Date.now();
  const ms = () => Date.now() - t0;
  const c = classifyFile(file.name);
  if (!c.ok) return { ok: false, reason: 'unsupported', detail: c.detail, ms: 0 };
  if (file.size > limits.maxFileBytes) return { ok: false, reason: 'too-large', detail: `${file.name} is ${file.size.toLocaleString()} bytes; the limit is ${limits.maxFileBytes.toLocaleString()}.`, ms: 0 };
  if (signal?.aborted) return { ok: false, reason: 'cancelled', detail: 'Cancelled before extraction.', ms: 0 };
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error('timeout')), limits.maxParseMs);
  const relay = () => ac.abort(new Error('cancelled'));
  signal?.addEventListener('abort', relay, { once: true });
  const why = () => (signal?.aborted ? 'cancelled' : 'timeout') as ExtractFailure;
  try {
    const work = (async (): Promise<Extracted> => {
      if (c.type === 'text' || c.type === 'markdown') {
        const text = new TextDecoder('utf-8', { fatal: false }).decode(await file.blob.arrayBuffer());
        return { ok: true, type: c.type, text, ms: ms() };
      }
      const bounds = { maxPages: limits.maxPages, maxEntryBytes: limits.maxFileBytes * 8, maxTotalBytes: limits.maxFileBytes * 16, signal: ac.signal };
      const out = c.type === 'pdf' ? await parsePdf(file.blob, bounds) : await parseDocx(file.blob, bounds);
      return { ok: true, type: c.type, text: out.text, structured: out.structured, ms: ms() };
    })();
    const stopped = new Promise<Extracted>(resolve => ac.signal.addEventListener('abort', () => resolve({ ok: false, reason: why(), detail: why() === 'timeout' ? `Extraction took longer than ${limits.maxParseMs.toLocaleString()} ms and was stopped.` : 'Extraction was cancelled.', ms: ms() }), { once: true }));
    const result = await Promise.race([work, stopped]);
    if (ac.signal.aborted && result.ok) return { ok: false, reason: why(), detail: 'Stopped before the result could be used.', ms: ms() };
    return result;
  } catch (e) {
    if (ac.signal.aborted) return { ok: false, reason: why(), detail: why() === 'timeout' ? 'Extraction took too long and was stopped.' : 'Extraction was cancelled.', ms: ms() };
    if (e instanceof ExtractionLimitError) return { ok: false, reason: /pages/.test(e.message) ? 'too-many-pages' : 'too-large', detail: e.message, ms: ms() };
    return { ok: false, reason: 'parse-failed', detail: e instanceof Error ? e.message : String(e), ms: ms() };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', relay);
  }
}
