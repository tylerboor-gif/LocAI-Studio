// ── knowing/shelf.ts (v6.8.6.5 Gate 6) — the Shelf: Ty's chosen folders, indexed on this Mac, searched by words ─────────
//
// Built only on the Gate 2–5 plumbing. No second memory store: the file on disk is the source of truth; what is kept here
// (extracted text per exact revision, line-range chunks with word counts) is a derived, replaceable index.
//
//   · Folders, consent, preview and every read go through the launcher (scripts/tai-store/shelf.mjs), which checks the
//     real path at use time and never follows a link. This module never touches the file system itself.
//   · Extraction is local, through the Gate 3 limits (`extractBounded`). Search is by words (BM25) on this Mac. No
//     embeddings in this build: the in-tab embedder downloads weights on first use, and nothing here may fetch.
//   · Every Shelf source is `shelf-file`, local-only, needs its own consent, untrusted text (sourceIdentity.ts). No cloud
//     model sees Shelf text; summaries and answers inherit that (sourcePolicy.ts).
//   · Publication is atomic per file: the new revision's text and chunks are written first, then the source record that
//     points at them, then the old revision is purged. A restart mid-index leaves either the old or the new revision.
//   · Revoke and delete remove a source from retrieval at once (lifecycle), before physical cleanup.
//   · Moves: the same file (device + inode, size and time unchanged) at a new path keeps its identity. Anything less
//     certain is a remove plus an add, never a guessed merge.
//   · Results are re-checked against the file (exact bytes) right before they are given to a model; changed, moved,
//     revoked, paused or offline sources are dropped and named.
//   · A citation resolves only to the exact revision it named. A purged revision is "unavailable"; it never redirects.
//   · Facts found in Shelf documents never become memories automatically.
import { idbDelete, idbGet, idbGetAll, idbKeys, idbPutStrict } from '../idb';
import { canonicalText, contentDigest, type SourcePermission, type SourceRevision, type SourceRange } from './sourceIdentity';
import { extractBounded, SHELF_LIMITS, type ShelfFileType, type ShelfLimits } from './extractionLimits';
import { yieldToOwner } from './workPriority';

export const SHELF_POLICY_REVISION = 'shelf@1';
export const SHELF_EXTRACTOR_VERSION = 'shelf-extract@1';
export const SHELF_CHUNKER_VERSION = 'shelf-lines@1';
export const SHELF_PERMISSION: SourcePermission = Object.freeze({ offDevice: 'blocked', restrictions: Object.freeze(['local-only', 'needs-own-consent', 'untrusted-text'] as const) as unknown as SourcePermission['restrictions'], policyRevision: SHELF_POLICY_REVISION, reason: 'Shelf documents stay on this Mac.' });
const CHUNK_LINES = 30, CHUNK_MAX_CHARS = 1800;

/* ── launcher transport ─────────────────────────────────────────────────────────────────────────────────────────── */
export interface ShelfFolder { id: string; label: string; path: string; state: 'active' | 'paused'; consentedAt: number; policyRevision: string; lastScanAt: number | null; availability: 'online' | 'offline' | 'replaced' }
export interface ShelfStatus { policyRevision: string; folders: ShelfFolder[]; limits: { maxFolders: number; maxFiles: number; maxFileBytes: number; maxTotalBytes: number }; loadError: string | null }
export interface ShelfPreview { path: string; policyRevision: string; digest: string; truncated: boolean; summary: { included: number; excluded: number; bytes: number; byType: Record<string, number>; byReason: Record<string, number> }; included: Array<{ rel: string; type: ShelfFileType; size: number }>; excluded: Array<{ rel: string; reason: string; dir?: boolean; size?: number }>; limits: { maxFiles: number; maxFileBytes: number; maxTotalBytes: number } }
export interface ShelfScanFile { rel: string; type: ShelfFileType; size: number; mtimeMs: number; ino: string; dev: string }
interface ShelfRead { rel: string; size: number; mtimeMs: number; ino: string; dev: string; sha256: string; base64: string }
export class ShelfRefusal extends Error { constructor(message: string, readonly reason: string, readonly status: number) { super(message); } }

const H = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
let transport: typeof fetch = (...a) => fetch(...a);
export function setShelfTransportForTests(x: typeof fetch | null): void { transport = x ?? ((...a) => fetch(...a)); }
async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await transport(`/launcher/tai/shelf/${path}`, body === undefined ? { headers: H } : { method: 'POST', headers: H, body: JSON.stringify(body) });
  const b = await r.json().catch(() => ({})) as T & { error?: string; reason?: string };
  if (!r.ok) throw new ShelfRefusal(b.error ?? `HTTP ${r.status}`, b.reason ?? 'unavailable', r.status);
  return b;
}
export const shelfStatus = () => call<ShelfStatus>('status').then(s => { if (!s || !Array.isArray(s.folders)) throw new ShelfRefusal('The launcher does not know the Shelf yet (restart LocAI after updating).', 'unavailable', 0); return s; });
export const previewShelfFolder = (path: string) => call<ShelfPreview>('preview', { path });
export const addShelfFolder = (path: string, previewDigest: string) => call<{ folder: ShelfFolder }>('add', { path, previewDigest }).then(r => r.folder);
export const pauseShelfFolder = (id: string) => call<{ folder: ShelfFolder }>('pause', { id }).then(r => r.folder);
export const resumeShelfFolder = (id: string) => call<{ folder: ShelfFolder }>('resume', { id }).then(r => r.folder);
const scanFolder = (id: string) => call<{ files: ShelfScanFile[]; excluded: ShelfPreview['excluded']; truncated: boolean; scannedAt: number }>('scan', { id });
const readFile = (id: string, rel: string) => call<ShelfRead>('read', { id, rel });
const bytesOf = (b64: string): Uint8Array => Uint8Array.from(atob(b64), c => c.charCodeAt(0));

/* ── the derived index (IndexedDB) ──────────────────────────────────────────────────────────────────────────────── */
export interface ShelfSourceRecord {
  sourceId: string; folderId: string; rel: string; type: ShelfFileType;
  file: { size: number; mtimeMs: number; ino: string; dev: string; rawDigest: string };
  revision: SourceRevision;
  chunks: number; indexedAt: number;
  /** Set when this file could not be indexed (failed parser, limit). Such a source is listed, never retrieved. */
  failure?: { reason: string; detail: string; at: number };
}
interface Chunk { n: number; range: SourceRange; len: number; tf: Record<string, number> }
const SRC = 'shelf-src:', TEXT = 'shelf-text:', IDX = 'shelf-idx:', JOB = 'shelf-job:', ANSWERS = 'shelf-answer:', REVOKED = 'shelf-revoked';
const revKey = (sourceId: string, digest: string) => `${sourceId}@${digest}`;
const parse = <T>(v: unknown): T | null => { try { return typeof v === 'string' ? JSON.parse(v) as T : null; } catch { return null; } };

export async function shelfSources(folderId?: string): Promise<ShelfSourceRecord[]> {
  const rows = (await idbGetAll(SRC)).map(r => parse<ShelfSourceRecord>(r.value)).filter((x): x is ShelfSourceRecord => !!x);
  return rows.filter(r => !folderId || r.folderId === folderId).sort((a, b) => a.rel.localeCompare(b.rel));
}
const putRecord = (r: ShelfSourceRecord) => idbPutStrict(`${SRC}${r.sourceId}`, JSON.stringify(r));
async function purgeRevision(sourceId: string, digest: string): Promise<void> { if (digest) await idbDelete([`${TEXT}${revKey(sourceId, digest)}`, `${IDX}${revKey(sourceId, digest)}`]); }

/* Revoked folders are refused here at once, even before the launcher has answered (and across a restart). */
let revokedCache: Set<string> | null = null;
async function revokedFolders(): Promise<Set<string>> { if (!revokedCache) revokedCache = new Set(parse<string[]>(await idbGet(REVOKED)) ?? []); return revokedCache; }

/** The retrievable state of a source: active, with an indexed revision, in a folder that is not revoked. */
const retrievableRecord = (r: ShelfSourceRecord, revoked: Set<string>) => r.revision.lifecycle === 'active' && !r.failure && !!r.revision.digest && !revoked.has(r.folderId);

/* ── words ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
const STOP = new Set('a an and are as at be but by can could did do does for from had has have how i if in into is it its me my of on or our shelf so than that the their them then there these they this to was we were what when where which who why will with would you your about any documents document doc docs tell say says said please check look find according'.split(' '));
export const words = (text: string): string[] => (text.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+(?:'[a-z]+)?/g) ?? []).map(w => w.replace(/'s$/, '')).filter(w => w.length > 1 && !STOP.has(w));

/** Line-range chunks over the canonical text (1-based inclusive), so a citation names exact lines of an exact revision. */
export function chunkLines(text: string, maxChunks = SHELF_LIMITS.maxChunksPerFile): Chunk[] | null {
  const lines = text.split('\n'), out: Chunk[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = start, chars = 0;
    while (end < lines.length && end - start < CHUNK_LINES && (chars + lines[end].length <= CHUNK_MAX_CHARS || end === start)) { chars += lines[end].length + 1; end++; }
    const body = lines.slice(start, end).join('\n');
    if (body.trim()) {
      const ws = words(body), tf: Record<string, number> = {};
      for (const w of ws) tf[w] = (tf[w] ?? 0) + 1;
      out.push({ n: out.length, range: { unit: 'lines', start: start + 1, end }, len: ws.length, tf });
      if (out.length > maxChunks) return null;
    }
    start = end;
  }
  return out;
}
export const linesOf = (text: string, range: SourceRange): string => text.split('\n').slice(range.start - 1, range.end).join('\n');

/* ── indexing ───────────────────────────────────────────────────────────────────────────────────────────────────── */
export interface ShelfIndexReport { folderId: string; added: number; updated: number; unchanged: number; moved: number; removed: number; failed: Array<{ rel: string; reason: string; detail: string }>; stopped?: 'cancelled' | 'paused' | 'revoked' | 'offline' | 'not-local'; scannedAt?: number }
export interface ShelfIndexOptions { signal?: AbortSignal; limits?: ShelfLimits; onProgress?: (done: number, total: number, rel: string) => void;
  /** Test seam: runs before each file is read (fixtures change the folder mid-index). */
  beforeFile?: (rel: string) => Promise<void> | void }
const inFlight = new Map<string, Promise<ShelfIndexReport>>();
const listeners = new Set<() => void>();
export function onShelfChange(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); }
const changed = () => { for (const fn of listeners) { try { fn(); } catch { /* one listener */ } } };
export const shelfIndexing = (folderId: string) => inFlight.has(folderId);

/** Scan, reconcile and (re)index one folder. One job per folder at a time. A call made while a job runs gets ONE fresh
 *  run after it (shared by every such call), so a change made after the running job's scan is never missed. */
const queued = new Map<string, Promise<ShelfIndexReport>>();
export function indexShelfFolder(folderId: string, opts: ShelfIndexOptions = {}): Promise<ShelfIndexReport> {
  const running = inFlight.get(folderId);
  if (running) {
    let next = queued.get(folderId);
    if (!next) {
      next = running.catch(() => undefined).then(() => { queued.delete(folderId); return indexShelfFolder(folderId, opts); });
      queued.set(folderId, next);
    }
    return next;
  }
  const job = runIndex(folderId, opts).finally(() => { inFlight.delete(folderId); changed(); });
  inFlight.set(folderId, job); changed();
  return job;
}

async function runIndex(folderId: string, opts: ShelfIndexOptions): Promise<ShelfIndexReport> {
  const report: ShelfIndexReport = { folderId, added: 0, updated: 0, unchanged: 0, moved: 0, removed: 0, failed: [] };
  const revoked = await revokedFolders();
  if (revoked.has(folderId)) return { ...report, stopped: 'revoked' };
  let scan;
  try { scan = await scanFolder(folderId); }
  catch (e) { const r = e instanceof ShelfRefusal ? e.reason : 'offline'; return { ...report, stopped: r === 'paused' ? 'paused' : r === 'revoked' ? 'revoked' : NOT_LOCAL.has(r) ? 'not-local' : 'offline' }; }
  report.scannedAt = scan.scannedAt;
  const existing = await shelfSources(folderId);
  const byRel = new Map(existing.map(r => [r.rel, r]));
  const seen = new Set(scan.files.map(f => f.rel));
  const fresh = scan.files.filter(f => !byRel.has(f.rel));
  const gone = existing.filter(r => !seen.has(r.rel) && r.revision.lifecycle !== 'deleted');
  // Moves: only the same file (device + inode) with size and time unchanged, matched one-to-one.
  for (const g of gone) {
    const matches = fresh.filter(f => f.dev === g.file.dev && f.ino === g.file.ino);
    const f = matches.length === 1 && matches[0].size === g.file.size && matches[0].mtimeMs === g.file.mtimeMs && existing.filter(e => e.file.dev === g.file.dev && e.file.ino === g.file.ino).length === 1 ? matches[0] : null;
    if (f) {
      await putRecord({ ...g, rel: f.rel, revision: { ...g.revision, locationRef: `${folderId}:${f.rel}` } });
      fresh.splice(fresh.indexOf(f), 1); report.moved++;
    } else {
      await removeSource(g, 'deleted'); report.removed++;
    }
  }
  const todo: Array<{ f: ShelfScanFile; prior?: ShelfSourceRecord }> = [];
  for (const f of scan.files) {
    const prior = byRel.get(f.rel);
    if (!prior && fresh.indexOf(f) < 0) continue;   // moved above (identity and revision kept)
    if (prior && !prior.failure && prior.file.size === f.size && prior.file.mtimeMs === f.mtimeMs && prior.file.ino === f.ino && prior.revision.lifecycle === 'active') { report.unchanged++; continue; }
    todo.push({ f, ...(prior ? { prior } : {}) });
  }
  await idbPutStrict(`${JOB}${folderId}`, JSON.stringify({ startedAt: Date.now(), pending: todo.map(t => t.f.rel) }));
  let done = 0;
  for (const { f, prior } of todo) {
    if (opts.signal?.aborted) { report.stopped = 'cancelled'; break; }
    if ((await revokedFolders()).has(folderId)) { report.stopped = 'revoked'; break; }
    await opts.beforeFile?.(f.rel);
    opts.onProgress?.(done, todo.length, f.rel);
    const out = await indexOne(folderId, f, prior, opts);
    if (out === 'stop:paused' || out === 'stop:revoked' || out === 'stop:offline' || out === 'stop:not-local') { report.stopped = out.slice(5) as ShelfIndexReport['stopped']; break; }
    if (out === 'stop:cancelled') { report.stopped = 'cancelled'; break; }
    if (typeof out === 'object') report.failed.push(out);
    else if (out === 'added') report.added++; else if (out === 'updated') report.updated++; else if (out === 'removed') report.removed++;
    done++;
    // v6.8.6.6 Gate 1e: between two files is the index's safe point: while the owner speaks or types it waits here,
    // then carries on with the next file (the files already indexed are kept, never redone).
    await yieldToOwner(opts.signal);
  }
  if (!report.stopped) await idbDelete([`${JOB}${folderId}`]);
  return report;
}

type IndexOutcome = 'added' | 'updated' | 'removed' | `stop:${'paused' | 'revoked' | 'offline' | 'cancelled' | 'not-local'}` | { rel: string; reason: string; detail: string };
/** v6.8.6.6 Gate 3a: the launcher refused the folder's drive (network, or not confirmed local). The index stops; nothing
 *  already indexed is removed for it (the files did not change), and search drops those passages at verification. */
const NOT_LOCAL = new Set(['network-volume', 'unknown-volume']);
async function indexOne(folderId: string, f: ShelfScanFile, prior: ShelfSourceRecord | undefined, opts: ShelfIndexOptions): Promise<IndexOutcome> {
  let read: ShelfRead;
  try { read = await readFile(folderId, f.rel); }
  catch (e) {
    const reason = e instanceof ShelfRefusal ? e.reason : 'offline';
    if (reason === 'paused' || reason === 'revoked' || reason === 'offline' || reason === 'replaced') return `stop:${reason === 'replaced' ? 'offline' : reason}`;
    if (NOT_LOCAL.has(reason)) return 'stop:not-local';
    // The file went away, became a link, or is now excluded between the scan and the read: it is not a source any more.
    if (prior) { await removeSource(prior, 'deleted'); return 'removed'; }
    return { rel: f.rel, reason, detail: (e as Error).message };
  }
  const sourceId = prior?.sourceId ?? `shelf:${folderId}:${crypto.randomUUID()}`;
  const file = { size: read.size, mtimeMs: read.mtimeMs, ino: read.ino, dev: read.dev, rawDigest: read.sha256 };
  const base = { sourceId, folderId, rel: f.rel, type: f.type, file };
  const ex = await extractBounded({ name: f.rel.split('/').pop()!, size: read.size, blob: new Blob([bytesOf(read.base64) as unknown as BlobPart]) }, opts.limits ?? SHELF_LIMITS, opts.signal);
  if (opts.signal?.aborted) return 'stop:cancelled';
  const failRecord = async (reason: string, detail: string): Promise<IndexOutcome> => {
    if ((await revokedFolders()).has(folderId)) return 'stop:revoked';
    await putRecord({ ...base, revision: { sourceId, kind: 'shelf-file', digest: '', parents: [], locationRef: `${folderId}:${f.rel}`, extractorVersion: SHELF_EXTRACTOR_VERSION, chunkerVersion: SHELF_CHUNKER_VERSION, permission: SHELF_PERMISSION, lifecycle: 'unavailable', verified: true }, chunks: 0, indexedAt: Date.now(), failure: { reason, detail, at: Date.now() } });
    if (prior?.revision.digest) await purgeRevision(sourceId, prior.revision.digest);
    return { rel: f.rel, reason, detail };
  };
  if (!ex.ok) return ex.reason === 'cancelled' ? 'stop:cancelled' : failRecord(ex.reason, ex.detail);
  const text = canonicalText(ex.text);
  const digest = await contentDigest(text);
  const chunks = chunkLines(text, (opts.limits ?? SHELF_LIMITS).maxChunksPerFile);
  if (!chunks) return failRecord('too-many-chunks', `${f.rel} has more text than the Shelf indexes for one file.`);
  if (!chunks.length) return failRecord('no-text', `${f.rel} has no text the Shelf can read (a scanned PDF needs OCR, which this build doesn't do).`);
  // Publish atomically: revision data first, then the record that points at it, then purge the old revision.
  await idbPutStrict(`${TEXT}${revKey(sourceId, digest)}`, text);
  await idbPutStrict(`${IDX}${revKey(sourceId, digest)}`, JSON.stringify(chunks));
  if ((await revokedFolders()).has(folderId)) { await purgeRevision(sourceId, digest); return 'stop:revoked'; }
  const revision: SourceRevision = { sourceId, kind: 'shelf-file', digest, parents: [], locationRef: `${folderId}:${f.rel}`, extractorVersion: SHELF_EXTRACTOR_VERSION, chunkerVersion: SHELF_CHUNKER_VERSION, permission: SHELF_PERMISSION, lifecycle: 'active', verified: true };
  await putRecord({ ...base, revision, chunks: chunks.length, indexedAt: Date.now() });
  if (prior?.revision.digest && prior.revision.digest !== digest) await purgeRevision(sourceId, prior.revision.digest);
  return prior ? 'updated' : 'added';
}

async function removeSource(r: ShelfSourceRecord, lifecycle: 'deleted' | 'revoked'): Promise<void> {
  // Out of retrieval first (the record says so), then the physical cleanup.
  await putRecord({ ...r, revision: { ...r.revision, lifecycle } });
  await purgeRevision(r.sourceId, r.revision.digest);
  await idbDelete([`${SRC}${r.sourceId}`]);
}

/** Remove a folder from the Shelf: out of retrieval at once, then the launcher forgets consent, then cleanup. */
export async function revokeShelfFolder(folderId: string): Promise<{ removed: number; launcher: 'removed' | 'unreachable' }> {
  const revoked = await revokedFolders();
  revoked.add(folderId);
  await idbPutStrict(REVOKED, JSON.stringify([...revoked].slice(-100)));
  changed();
  let launcher: 'removed' | 'unreachable' = 'removed';
  try { await call('revoke', { id: folderId }); } catch (e) { if (!(e instanceof ShelfRefusal && e.status === 404)) launcher = 'unreachable'; }
  await inFlight.get(folderId)?.catch(() => undefined);
  const rows = await shelfSources(folderId);
  for (const r of rows) await removeSource(r, 'revoked');
  await idbDelete([`${JOB}${folderId}`]);
  changed();
  return { removed: rows.length, launcher };
}

/** At startup (first use): finish an index interrupted by a restart, and catch file changes missed while LocAI was closed. */
let reconciled: Promise<void> | null = null;
export function reconcileShelfOnce(): Promise<void> {
  reconciled ??= (async () => {
    let s: ShelfStatus; try { s = await shelfStatus(); } catch { return; }
    for (const f of s.folders) if (f.state === 'active' && f.availability === 'online') void indexShelfFolder(f.id).catch(() => undefined);
  })();
  return reconciled;
}
export async function interruptedShelfJobs(): Promise<string[]> { return (await idbKeys(JOB)).map(k => k.slice(JOB.length)); }

/* ── search, verification and citations ─────────────────────────────────────────────────────────────────────────── */
export interface ShelfPassage { sourceId: string; folderId: string; rel: string; digest: string; rawDigest: string; range: SourceRange; text: string; score: number }

/** Word search (BM25) over retrievable sources. Revoked, deleted, failed and paused-by-record sources never appear. */
export async function searchShelf(query: string, o: { limit?: number; perSource?: number; folders?: readonly string[] } = {}): Promise<ShelfPassage[]> {
  const q = [...new Set(words(query))];
  if (!q.length) return [];
  const revoked = await revokedFolders();
  const sources = (await shelfSources()).filter(r => retrievableRecord(r, revoked) && (!o.folders || o.folders.includes(r.folderId)));
  const all: Array<{ r: ShelfSourceRecord; c: Chunk }> = [];
  for (const r of sources) for (const c of parse<Chunk[]>(await idbGet(`${IDX}${revKey(r.sourceId, r.revision.digest)}`)) ?? []) all.push({ r, c });
  if (!all.length) return [];
  const N = all.length, avg = all.reduce((n, x) => n + x.c.len, 0) / N || 1;
  const df = new Map(q.map(w => [w, all.filter(x => x.c.tf[w]).length]));
  const scored = all.map(x => ({ ...x, score: q.reduce((s, w) => { const tf = x.c.tf[w] ?? 0; if (!tf) return s; const d = df.get(w)!; return s + Math.log(1 + (N - d + 0.5) / (d + 0.5)) * (tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * x.c.len / avg)); }, 0) }))
    .filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  const per = new Map<string, number>(), out: ShelfPassage[] = [];
  for (const x of scored) {
    if (out.length >= (o.limit ?? 5)) break;
    if ((per.get(x.r.sourceId) ?? 0) >= (o.perSource ?? 2)) continue;
    const text = await idbGet(`${TEXT}${revKey(x.r.sourceId, x.r.revision.digest)}`);
    if (typeof text !== 'string') continue;
    per.set(x.r.sourceId, (per.get(x.r.sourceId) ?? 0) + 1);
    out.push({ sourceId: x.r.sourceId, folderId: x.r.folderId, rel: x.r.rel, digest: x.r.revision.digest, rawDigest: x.r.file.rawDigest, range: x.c.range, text: linesOf(text, x.c.range), score: Math.round(x.score * 1000) / 1000 });
  }
  return out;
}

export type DropReason = 'changed' | 'missing' | 'symlink' | 'excluded' | 'outside' | 'paused' | 'revoked' | 'offline' | 'replaced' | 'unavailable' | 'network-volume' | 'unknown-volume';
export const DROP_COPY: Readonly<Record<DropReason, string>> = Object.freeze({
  changed: 'changed since it was indexed', missing: 'no longer there', symlink: 'replaced by a link', excluded: 'now left out by the Shelf rules', outside: 'not inside the folder any more',
  paused: 'its folder is paused', revoked: 'its folder was removed from the Shelf', offline: 'its drive isn’t available', replaced: 'its folder was replaced', unavailable: 'couldn’t be checked',
  'network-volume': 'its folder is on a network volume', 'unknown-volume': 'its drive couldn’t be confirmed as local',
});
/** Right before a model sees them: each passage's file is read again (containment at use time) and must still be the
 *  exact bytes that were indexed. Anything else is dropped and named; a changed file is re-indexed in the background. */
export async function verifyPassages(passages: readonly ShelfPassage[]): Promise<{ kept: ShelfPassage[]; dropped: Array<{ rel: string; reason: DropReason }> }> {
  const kept: ShelfPassage[] = [], dropped: Array<{ rel: string; reason: DropReason }> = [];
  const checked = new Map<string, DropReason | 'ok'>();
  const revoked = await revokedFolders();
  for (const p of passages) {
    let verdict = checked.get(p.sourceId);
    if (!verdict) {
      if (revoked.has(p.folderId)) verdict = 'revoked';
      else {
        try { const r = await readFile(p.folderId, p.rel); verdict = r.sha256 === p.rawDigest ? 'ok' : 'changed'; }
        catch (e) { const reason = e instanceof ShelfRefusal ? e.reason : 'unavailable'; verdict = (reason in DROP_COPY ? reason : 'unavailable') as DropReason; }
      }
      checked.set(p.sourceId, verdict);
      if (verdict === 'changed' || verdict === 'missing' || verdict === 'symlink') void indexShelfFolder(p.folderId).catch(() => undefined);
    }
    if (verdict === 'ok') kept.push(p);
    else if (!dropped.some(d => d.rel === p.rel)) dropped.push({ rel: p.rel, reason: verdict });
  }
  return { kept, dropped };
}

export interface ShelfCitation { label: string; sourceId: string; rel: string; digest: string; range: SourceRange }
export type CitationResolution = { ok: true; rel: string; text: string; range: SourceRange } | { ok: false; reason: 'unavailable'; detail: string };
/** A citation opens the exact lines of the exact revision it named, or says unavailable. It never redirects to new text. */
export async function resolveShelfCitation(c: Pick<ShelfCitation, 'sourceId' | 'digest' | 'range'>): Promise<CitationResolution> {
  const revoked = await revokedFolders();
  const rec = parse<ShelfSourceRecord>(await idbGet(`${SRC}${c.sourceId}`));
  if (!rec || !retrievableRecord(rec, revoked)) return { ok: false, reason: 'unavailable', detail: 'That document is no longer on your Shelf.' };
  if (rec.revision.digest !== c.digest) return { ok: false, reason: 'unavailable', detail: 'That document changed after this answer; the cited version is gone. Ask again to cite the current one.' };
  const text = await idbGet(`${TEXT}${revKey(c.sourceId, c.digest)}`);
  if (typeof text !== 'string') return { ok: false, reason: 'unavailable', detail: 'The cited version is no longer kept.' };
  return { ok: true, rel: rec.rel, text: linesOf(text, c.range), range: c.range };
}

/* Recent Shelf answers' citations, so they can be opened later (ids, paths, line ranges; never the answer or question). */
export interface ShelfAnswerRecord { turnId: string; at: number; citations: ShelfCitation[]; dropped: Array<{ rel: string; reason: DropReason }> }
export async function rememberShelfAnswer(a: ShelfAnswerRecord): Promise<void> {
  try {
    await idbPutStrict(`${ANSWERS}${String(a.at).padStart(15, '0')}:${a.turnId}`, JSON.stringify(a));
    const keys = (await idbKeys(ANSWERS)).sort(); if (keys.length > 20) await idbDelete(keys.slice(0, keys.length - 20));
    changed();
  } catch { /* the answer stands; only its later "open citation" is lost */ }
}
export async function recentShelfAnswers(): Promise<ShelfAnswerRecord[]> {
  return (await idbGetAll(ANSWERS)).map(r => parse<ShelfAnswerRecord>(r.value)).filter((x): x is ShelfAnswerRecord => !!x).sort((a, b) => b.at - a.at);
}

/** Test seam. */
export function resetShelfForTests(): void { revokedCache = null; reconciled = null; inFlight.clear(); queued.clear(); }
