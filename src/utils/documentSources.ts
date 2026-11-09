import { idbDelete, idbGet, idbPut, idbPutStrict } from './idb';
import { readZipDetailed } from './archiveExport';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';

export type SourceProcessingState = 'ready' | 'text-only' | 'no-text' | 'failed' | 'stale';
export type StructuredBlockKind = 'heading' | 'paragraph' | 'list-item' | 'table' | 'footnote' | 'endnote' | 'page';

export interface StructuredSourceBlock {
  id: string;
  kind: StructuredBlockKind;
  text: string;
  level?: number;
  page?: number;
  rows?: string[][];
  style?: string;
  emphasis?: Array<{ start: number; end: number; bold?: boolean; italic?: boolean }>;
}

export interface StructuredSource {
  format: 'docx' | 'pdf' | 'text';
  version: 1;
  blocks: StructuredSourceBlock[];
  pageCount?: number;
  warnings?: string[];
}

export interface SourceLocator {
  sourceId: string;
  sourceName: string;
  blockId?: string;
  page?: number;
  lineStart?: number;
  lineEnd?: number;
}

export interface DerivedKnowledgeManifest {
  /** v6.8.6.5 Gate 3 (DOC05/DOC06): 2 = locators from the original line map and an untrimmed canonical source hash.
   *  A version-1 index is never trusted for locators: it falls back to the raw scan and is rebuilt locally on demand. */
  version: 1 | 2;
  /** v6.8.6.5: the chunker that produced the locators. */
  chunker?: string;
  sourceId: string;
  sourceHash: string;
  producedAt: number;
  producer: 'locai-deep-work';
  provider: 'local';
  model: 'deterministic-lexical-v1';
  authority: 'derived-observation';
  stale: boolean;
  profile: DeepWorkProfile;
  chunkCount: number;
}

export type DeepWorkProfile = 'general' | 'long-form' | 'research' | 'code' | 'custom';
export interface SourceChunk { id: string; sourceId: string; text: string; locator: SourceLocator; hash: string; terms: string[] }
export interface DeepWorkIndex { manifest: DerivedKnowledgeManifest; chunks: SourceChunk[] }

export const projectSourceBlobKey = (fileId: string) => `project-source:${fileId}`;
export const projectStructuredKey = (fileId: string) => `project-structured:${fileId}`;
export const projectDeepWorkKey = (fileId: string) => `project-deep-work:${fileId}`;

export async function storeProjectSource(fileId: string, blob: Blob): Promise<string> {
  const key = projectSourceBlobKey(fileId);
  await idbPut(key, blob);
  return key;
}

export async function loadProjectSource(fileId: string): Promise<Blob | null> {
  const value = await idbGet(projectSourceBlobKey(fileId));
  return value instanceof Blob ? value : null;
}

export async function removeProjectSourceAssets(fileId: string): Promise<void> {
  await idbDelete([projectSourceBlobKey(fileId), projectStructuredKey(fileId), projectDeepWorkKey(fileId)]);
}

const entities = (s: string) => s
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'")
  .replace(/&#(\d+);/g, (_m, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_m, n) => String.fromCodePoint(parseInt(n, 16)));

const textRuns = (xml: string): string => entities(
  [...xml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(m => m[1]).join(''),
);

function parseDocxPart(xml: string, prefix: string, kind: StructuredBlockKind): StructuredSourceBlock[] {
  const blocks: StructuredSourceBlock[] = [];
  let ordinal = 0;
  for (const match of xml.matchAll(/<w:(p|tbl)(?:\s[^>]*)?>([\s\S]*?)<\/w:\1>/g)) {
    const body = match[2];
    if (match[1] === 'tbl') {
      const rows = [...body.matchAll(/<w:tr(?:\s[^>]*)?>([\s\S]*?)<\/w:tr>/g)].map(row =>
        [...row[1].matchAll(/<w:tc(?:\s[^>]*)?>([\s\S]*?)<\/w:tc>/g)].map(cell => textRuns(cell[1]).trim()),
      ).filter(row => row.some(Boolean));
      if (rows.length) blocks.push({ id: `${prefix}-${ordinal++}`, kind: 'table', text: rows.map(r => r.join('\t')).join('\n'), rows });
      continue;
    }
    const text = textRuns(body).trim();
    if (!text) continue;
    const style = body.match(/<w:pStyle[^>]*w:val="([^"]+)"/)?.[1];
    const heading = style?.match(/heading\s*([1-9])/i);
    const list = /<w:numPr[\s>]/.test(body);
    const blockKind: StructuredBlockKind = heading ? 'heading' : list ? 'list-item' : kind;
    const emphasis: StructuredSourceBlock['emphasis'] = [];
    let offset = 0;
    for (const run of body.matchAll(/<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g)) {
      const runText = textRuns(run[1]);
      if (!runText) continue;
      const bold = /<w:b(?:\s|\/|>)/.test(run[1]);
      const italic = /<w:i(?:\s|\/|>)/.test(run[1]);
      if (bold || italic) emphasis.push({ start: offset, end: offset + runText.length, bold, italic });
      offset += runText.length;
    }
    blocks.push({ id: `${prefix}-${ordinal++}`, kind: blockKind, text, ...(heading ? { level: Number(heading[1]) } : {}), ...(style ? { style } : {}), ...(emphasis.length ? { emphasis } : {}) });
  }
  return blocks;
}

/** v6.8.6.5 Gate 3: bounds for document extraction. Defaults keep today's Projects behaviour generous; the Shelf passes
 *  its own (see knowing/extractionLimits.ts). A limit is reported as an error, never as a silently truncated source. */
export interface ExtractionBounds { maxEntryBytes?: number; maxTotalBytes?: number; maxPages?: number; signal?: AbortSignal }
export class ExtractionLimitError extends Error {}
const DOCX_TEXT_PARTS = new Set(['word/document.xml', 'word/footnotes.xml', 'word/endnotes.xml']);

export async function parseDocx(blob: Blob, bounds: ExtractionBounds = {}): Promise<{ text: string; structured: StructuredSource }> {
  /* v6.8.6.5 Gate 3 (DOC02, DOCX path): only the three text parts are expanded (images and media never are), each and all
     together within the byte budget; the macro/external-link warnings read entry NAMES, which needs no expansion. */
  const names: string[] = [];
  const read = await readZipDetailed(blob, { select: n => { names.push(n); return DOCX_TEXT_PARTS.has(n); }, maxEntryBytes: bounds.maxEntryBytes ?? 64 * 1024 * 1024, maxTotalBytes: bounds.maxTotalBytes ?? 128 * 1024 * 1024, signal: bounds.signal });
  const over = read.failures.find(f => f.reason === 'over-limit');
  if (over) throw new ExtractionLimitError(`This Word file's text (${over.name}) is larger than the extraction limit; nothing was extracted.`);
  const entries = read.files;
  const decoder = new TextDecoder();
  const body = entries.find(e => e.name === 'word/document.xml');
  if (!body) throw new Error('This Word file has no document body. It may be corrupt or password-protected.');
  const blocks = parseDocxPart(decoder.decode(body.data), 'body', 'paragraph');
  for (const [name, kind] of [['word/footnotes.xml', 'footnote'], ['word/endnotes.xml', 'endnote']] as const) {
    const part = entries.find(e => e.name === name);
    if (part) blocks.push(...parseDocxPart(decoder.decode(part.data), kind, kind));
  }
  const warnings: string[] = [];
  if (names.some(n => /vbaProject\.bin$/i.test(n))) warnings.push('Macros were preserved in the original file but are never executed.');
  if (names.some(n => /externalLink/i.test(n))) warnings.push('External links were not loaded.');
  const text = blocks.map(b => b.text).join('\n\n').trim();
  return { text, structured: { format: 'docx', version: 1, blocks, warnings } };
}

/** Test seam (fixtures only): a PDF.js-shaped module, so teardown can be counted without a worker. */
type PdfModule = typeof import('pdfjs-dist/legacy/build/pdf.mjs');
let pdfModuleForTests: PdfModule | null = null;
export function setPdfModuleForTests(m: unknown): void { pdfModuleForTests = (m as PdfModule) ?? null; }

export async function parsePdf(blob: Blob, bounds: ExtractionBounds = {}): Promise<{ text: string; structured: StructuredSource }> {
  const pdfjs = pdfModuleForTests ?? await import('pdfjs-dist/legacy/build/pdf.mjs');
  // Bundled locally: Project PDF extraction never depends on a CDN/provider.
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const data = new Uint8Array(await blob.arrayBuffer());
  /* v6.8.6.5 Gate 3 (DOC01): this extraction owns its loading task and always destroys it (success, any failure,
     cancellation), so its worker and document are released. Cleanup is scoped to this task only; a cleanup failure
     never replaces the original error. Remote resources stay off (no fetch from document links). */
  const task = pdfjs.getDocument({ data, isEvalSupported: false, useSystemFonts: true, disableAutoFetch: true, disableStream: true });
  const onAbort = () => { void task.destroy(); };
  bounds.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    const doc = await task.promise;
    if (bounds.maxPages !== undefined && doc.numPages > bounds.maxPages) throw new ExtractionLimitError(`This PDF has ${doc.numPages} pages; the limit is ${bounds.maxPages}. Nothing was extracted.`);
    const blocks: StructuredSourceBlock[] = [];
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      if (bounds.signal?.aborted) throw new ExtractionLimitError('Extraction was cancelled.');
      const page = await doc.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const lines: string[] = [];
        let line = '';
        for (const item of content.items) {
          if (!('str' in item)) continue;
          line += item.str;
          if (item.hasEOL) { if (line.trim()) lines.push(line.trim()); line = ''; }
          else line += ' ';
        }
        if (line.trim()) lines.push(line.trim());
        blocks.push({ id: `page-${pageNumber}`, kind: 'page', page: pageNumber, text: lines.join('\n') });
      } finally { page.cleanup(); }
    }
    const text = blocks.map(b => b.text).filter(Boolean).join('\n\n').trim();
    const warnings = text ? [] : ['No extractable text was found. This may be a scanned PDF; OCR is not included in v6.4.6.'];
    return { text, structured: { format: 'pdf', version: 1, blocks, pageCount: doc.numPages, warnings } };
  } finally {
    bounds.signal?.removeEventListener('abort', onAbort);
    try { await task.destroy(); } catch { /* the extraction's own result or error stands */ }
  }
}

export async function persistStructuredSource(fileId: string, structured: StructuredSource): Promise<string> {
  const key = projectStructuredKey(fileId);
  await idbPut(key, JSON.stringify(structured));
  return key;
}

export async function loadStructuredSource(fileId: string): Promise<StructuredSource | null> {
  const value = await idbGet(projectStructuredKey(fileId));
  if (typeof value !== 'string' || !value) return null;
  try { return JSON.parse(value) as StructuredSource; } catch { return null; }
}

/** v6.8.6.5 Gate 3 (DOC06): THE source-identity hash (CRLF→LF, NFC, never trimmed), used both when an index is built
 *  and when it is checked. Same function as knowing/sourceIdentity.contentDigest. */
export async function sha256Text(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text.replace(/\r\n?/g, '\n').normalize('NFC'));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const termsFor = (text: string) => [...new Set((text.toLowerCase().match(/[\p{L}\p{N}_-]{2,}/gu) ?? []))].sort();

export const DEEP_WORK_INDEX_VERSION = 2;
export const DEEP_WORK_CHUNKER = 'paragraph-lines@2';

/** v6.8.6.5 Gate 3 (DOC05): paragraphs with their REAL 1-based line ranges in the canonical (untrimmed) text. A blank
 *  line separates paragraphs; leading blank lines and long separators keep their place in the line count. */
export function paragraphsWithLines(canonical: string): Array<{ text: string; lineStart: number; lineEnd: number }> {
  const lines = canonical.split('\n');
  const out: Array<{ text: string; lineStart: number; lineEnd: number }> = [];
  let start = -1;
  for (let i = 0; i <= lines.length; i++) {
    const blank = i === lines.length || lines[i] === '';
    if (!blank && start < 0) start = i;
    if (blank && start >= 0) { out.push({ text: lines.slice(start, i).join('\n'), lineStart: start + 1, lineEnd: i }); start = -1; }
  }
  return out;
}

export async function buildDeepWorkIndex(
  file: { id: string; name: string; text: string; sourceHash?: string },
  profile: DeepWorkProfile = 'general',
  customChunkChars?: number,
): Promise<DeepWorkIndex> {
  const canonical = file.text.replace(/\r\n?/g, '\n').normalize('NFC');
  const target = customChunkChars ?? (profile === 'code' ? 5000 : profile === 'long-form' ? 9000 : profile === 'research' ? 7000 : 6000);
  const raw: Array<{ text: string; lineStart: number; lineEnd: number }> = [];
  let buffer = ''; let start = 0; let end = 0;
  for (const para of paragraphsWithLines(canonical)) {
    if (buffer && buffer.length + para.text.length + 2 > target) {
      raw.push({ text: buffer, lineStart: start, lineEnd: end }); buffer = '';
    }
    if (!buffer) start = para.lineStart;
    buffer += `${buffer ? '\n\n' : ''}${para.text}`; end = para.lineEnd;
  }
  if (buffer) raw.push({ text: buffer, lineStart: start, lineEnd: end });
  const chunks: SourceChunk[] = [];
  for (let i = 0; i < raw.length; i++) {
    const row = raw[i];
    chunks.push({ id: `${file.id}:chunk:${i + 1}`, sourceId: file.id, text: row.text, locator: { sourceId: file.id, sourceName: file.name, lineStart: row.lineStart, lineEnd: row.lineEnd }, hash: await sha256Text(row.text), terms: termsFor(row.text) });
  }
  // DOC06: the supplied hash, or the canonical UNTRIMMED text's hash, exactly what loadValidPreparedIndex computes.
  const sourceHash = file.sourceHash ?? await sha256Text(file.text);
  const index: DeepWorkIndex = { manifest: { version: DEEP_WORK_INDEX_VERSION, chunker: DEEP_WORK_CHUNKER, sourceId: file.id, sourceHash, producedAt: Date.now(), producer: 'locai-deep-work', provider: 'local', model: 'deterministic-lexical-v1', authority: 'derived-observation', stale: false, profile, chunkCount: chunks.length }, chunks };
  await idbPutStrict(projectDeepWorkKey(file.id), JSON.stringify(index));
  return index;
}

export interface SourceSearchHit { locator: SourceLocator; snippet: string; score: number; reason: string }

export function searchSourceIndexes(indexes: DeepWorkIndex[], query: string, limit = 20): SourceSearchHit[] {
  const terms = termsFor(query);
  if (!terms.length) return [];
  return indexes.flatMap(index => index.chunks.map(chunk => {
    const lower = chunk.text.toLowerCase();
    const matches = terms.filter(term => lower.includes(term));
    const phrase = lower.includes(query.trim().toLowerCase());
    const score = matches.length / terms.length + (phrase ? 1 : 0);
    const first = Math.max(0, Math.min(...matches.map(term => lower.indexOf(term)).filter(n => n >= 0)) - 120);
    return { locator: chunk.locator, snippet: chunk.text.slice(first, first + 420).trim(), score, reason: phrase ? 'exact phrase + lexical terms' : `${matches.length}/${terms.length} lexical terms` };
  })).filter(hit => hit.score > 0).sort((a, b) => b.score - a.score || a.locator.sourceName.localeCompare(b.locator.sourceName)).slice(0, limit);
}

/* ── v6.4.7 (§5) — PREPARED RETRIEVAL IS THE PRODUCTION PATH ─────────────────
   v6.4.6 built Deep Work indexes, persisted them under
   `project-deep-work:${file.id}`, and shipped `searchSourceIndexes` — and then
   every production `search_sources` in Projects, Roundtable and Hub kept calling
   the older raw line-scan.

   The owner's smoke still looked right, because local search plus exact
   `read_file` really does avoid ingesting the whole document. But the *profile*
   the user chose — General versus Long-form — had no influence on what the model
   could actually retrieve. Preparation was real and inert.

   One seam now answers for all three surfaces. It is deliberately conservative:

     · a prepared index is used only when it MATCHES THE CURRENT SOURCE HASH.
       A stale index must never quietly win over the live text, because the whole
       value of the index is that it points at something that is still there.
     · a missing or stale index falls back to the raw lexical scan, so preparation
       stays optional for ordinary Projects use.
     · which path answered is REPORTED, not hidden. "Prepared" and "fell back to
       raw scan" are different facts about how much to trust a locator, and the
       owner asked for provenance rather than a silent pretence of preparation.

   `read_file` remains the exact read authority. This is the navigation layer. */

export type PreparedSearchPath = 'prepared' | 'raw-fallback' | 'mixed';

export interface PreparedSearchOutcome {
  /** Rendered text for the tool result. */
  text: string;
  path: PreparedSearchPath;
  /** Sources answered from a validated prepared index. */
  preparedSources: string[];
  /** Sources that fell back, with the reason. */
  fallbackSources: Array<{ name: string; reason: 'no-index' | 'stale-index' | 'unreadable-index' }>;
}

/** The minimum a source must expose to be searchable. Structural, so Projects,
 *  Roundtable and Hub can all pass their own file type without a cast. */
export interface PreparedSearchFile { id: string; name: string; text: string; sourceHash?: string }

/**
 * Load a file's prepared index, but only if it still describes the live text.
 *
 * Returns `null` with a reason rather than a half-trusted index.
 */
export async function loadValidPreparedIndex(
  file: PreparedSearchFile,
): Promise<{ index: DeepWorkIndex } | { index: null; reason: 'no-index' | 'stale-index' | 'unreadable-index' }> {
  let raw: unknown;
  try {
    raw = await idbGet(projectDeepWorkKey(file.id));
  } catch {
    return { index: null, reason: 'unreadable-index' };
  }
  if (!raw) return { index: null, reason: 'no-index' };
  let parsed: DeepWorkIndex;
  try {
    parsed = (typeof raw === 'string' ? JSON.parse(raw) : raw) as DeepWorkIndex;
  } catch {
    return { index: null, reason: 'unreadable-index' };
  }
  if (!parsed?.manifest || !Array.isArray(parsed.chunks)) return { index: null, reason: 'unreadable-index' };

  /* ⚠️ STALENESS IS DECIDED AGAINST THE CURRENT TEXT, NOT THE STORED FLAG.
     `manifest.stale` is a hint someone set earlier; the hash is the fact. A
     source edited after preparation must not be navigated by an index that
     describes the old bytes. */
  const liveHash = file.sourceHash ?? await sha256Text(file.text);
  // v6.8.6.5 DOC05: a version-1 index's locators can be wrong even when its hash matches; it is never navigated.
  if ((parsed.manifest.version ?? 1) < DEEP_WORK_INDEX_VERSION) return { index: null, reason: 'stale-index' };
  if (parsed.manifest.sourceHash !== liveHash) return { index: null, reason: 'stale-index' };
  if (parsed.manifest.stale === true) return { index: null, reason: 'stale-index' };
  return { index: parsed };
}

/**
 * The one prepared-source search seam. Projects, Roundtable and Hub all use it.
 *
 * `rawSearch` is injected so this module does not import the Project model and
 * create a cycle — and so the fallback is demonstrably the SAME raw scan the
 * three surfaces used before, not a second implementation of it.
 */
export async function searchPreparedProjectSources<F extends PreparedSearchFile>(
  files: F[],
  query: string,
  limit: number,
  rawSearch: (files: F[], query: string, limit?: number) => string,
  /* `loadIndex` is injectable so this seam can be proven without IndexedDB.
     Production passes nothing and gets the real loader; a fixture supplies a
     stub and can therefore exercise stale/missing/mixed paths deterministically
     — which is the only way to test staleness without editing a real file
     between two real reads. */
  opts: { loadIndex?: (file: F) => Promise<Awaited<ReturnType<typeof loadValidPreparedIndex>>> } = {},
): Promise<PreparedSearchOutcome> {
  const loadIndex = opts.loadIndex ?? ((file: F) => loadValidPreparedIndex(file));
  const trimmed = (query ?? '').trim();
  if (!trimmed) {
    return { text: 'search_sources needs a word or phrase.', path: 'raw-fallback', preparedSources: [], fallbackSources: [] };
  }

  const indexes: DeepWorkIndex[] = [];
  const preparedSources: string[] = [];
  const fallbackSources: PreparedSearchOutcome['fallbackSources'] = [];
  const unprepared: F[] = [];

  for (const file of files) {
    const loaded = await loadIndex(file);
    if (loaded.index) {
      indexes.push(loaded.index);
      preparedSources.push(file.name);
    } else {
      fallbackSources.push({ name: file.name, reason: loaded.reason });
      unprepared.push(file);
    }
  }

  const hits = indexes.length ? searchSourceIndexes(indexes, trimmed, limit) : [];
  // Anything without a usable index is searched exactly as it was before.
  const rawText = unprepared.length ? rawSearch(unprepared, trimmed, limit) : '';

  const path: PreparedSearchPath = preparedSources.length && unprepared.length
    ? 'mixed'
    : preparedSources.length ? 'prepared' : 'raw-fallback';

  const sections: string[] = [];
  if (hits.length) {
    sections.push(hits.map(hit => {
      const l = hit.locator;
      const where = [
        l.sourceName,
        l.page !== undefined ? `page ${l.page}` : '',
        l.lineStart !== undefined ? `lines ${l.lineStart}-${l.lineEnd ?? l.lineStart}` : '',
        l.blockId ? `block ${l.blockId}` : '',
      ].filter(Boolean).join(' · ');
      return `${where}\n  ${hit.snippet.replace(/\s+/g, ' ').trim()}\n  [prepared index · ${hit.reason}]`;
    }).join('\n\n'));
  }
  if (rawText && rawText !== 'No matches in the available sources.') sections.push(rawText);

  if (!sections.length) {
    sections.push('No matches in the available sources.');
  }

  /* Provenance, stated. A locator from a prepared index and one from a raw scan
     are not equally precise, and the model should know which it is holding. */
  const provenance: string[] = [];
  if (preparedSources.length) provenance.push(`prepared index: ${preparedSources.join(', ')}`);
  for (const f of fallbackSources) {
    provenance.push(`${f.name}: ${f.reason === 'no-index' ? 'not prepared — raw text search' : f.reason === 'stale-index' ? 'prepared index is out of date, raw text search used' : 'prepared index unreadable, raw text search used'}`);
  }
  if (provenance.length) sections.push(`[retrieval: ${provenance.join(' · ')}]`);

  return { text: sections.join('\n\n'), path, preparedSources, fallbackSources };
}

/* ── v6.8.6.5 Gate 3 (DOC04–DOC06) — a citation resolves to the text actually supplied, or says it can't ────────────────
   A locator is only meaningful for the revision it was made from. `resolveCitation` returns the exact lines when the live
   source still hashes to that revision; otherwise it reports the citation unavailable and never redirects to new text. */
export type CitationResolution =
  | { ok: true; text: string; lineStart: number; lineEnd: number }
  | { ok: false; reason: 'source-changed' | 'source-missing' | 'out-of-range'; detail: string };
export async function resolveCitation(
  locator: { lineStart: number; lineEnd: number },
  citedHash: string,
  live: { text: string; sourceHash?: string } | null,
): Promise<CitationResolution> {
  if (!live) return { ok: false, reason: 'source-missing', detail: 'The cited source is no longer available.' };
  const liveHash = live.sourceHash ?? await sha256Text(live.text);
  if (liveHash !== citedHash) return { ok: false, reason: 'source-changed', detail: 'The source has changed since this citation was made; the cited revision is unavailable.' };
  const lines = live.text.replace(/\r\n?/g, '\n').normalize('NFC').split('\n');
  if (locator.lineStart < 1 || locator.lineEnd > lines.length || locator.lineEnd < locator.lineStart) return { ok: false, reason: 'out-of-range', detail: 'The cited lines are outside the source.' };
  return { ok: true, text: lines.slice(locator.lineStart - 1, locator.lineEnd).join('\n'), lineStart: locator.lineStart, lineEnd: locator.lineEnd };
}
