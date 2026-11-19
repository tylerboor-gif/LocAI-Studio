// ── hubJobStore.ts (v6.8.8 Gate S, part 2) — how the Hub's jobs are stored: one record per job ──
//
// THE CAUSE (part 1, from the code and Ty's hub-tai receipt on f99e2e5b). Every change to any job waited 250 ms, then
// serialised EVERY stored job into one block ('hub:jobs') on the page's thread and wrote it; flushJobs did the same,
// awaited. The cost grew with every job Ty had ever run: the five longest freezes (2.2 to 4.5 s) were that save.
//
// NOW. One record per job ('hub:job:<id>', the job's JSON exactly as before) and a small index ('hub:jobs:index': the
// ids in order, and the one-time move's numbers). A save writes only the jobs that changed: the store keeps every job
// as a new object when it changes (patchJob, setJobs), so a job whose object is the one last written is unchanged.
// Records, the index and deletes go in ONE IndexedDB transaction: all land or none do. What is stored is unchanged in
// content, only in how it is split up.
//
// THE MOVE, once. The old block is read and every job is written as its own record. The records are read back and
// compared with what was written; only then are the index written and the old block deleted, together, in one
// transaction. A crash before that leaves the old block (and no index), so the next start moves again; after it, the
// index and every record are there. If the move cannot be verified, the old block is kept and this run keeps saving
// the old way, so nothing is lost. An old block found beside an index was written by an older build after the move
// (a downgrade): its jobs win for their ids, the others are kept, and it is moved the same way.
import { idbReadKeysAndPrefix, idbWriteBatch, type IdbValue } from './idb';
import { noteHubMove, noteHubSave, noteHubSaveNothing, type MoveSample } from './hubSaveStats';
import type { HubJob } from './hub';

export const LEGACY_KEY = 'hub:jobs';
export const INDEX_KEY = 'hub:jobs:index';
export const RECORD_PREFIX = 'hub:job:';
export const recordKey = (id: string): string => RECORD_PREFIX + id;

type Job = { id: string };
interface StoredIndex { v: 1; ids: string[]; moved?: MoveSample & { at: number } }

/** What the store holds after load or the last save: per id, the job object written (identity) and its size. */
let saved = new Map<string, object>();
let sizes = new Map<string, number>();
let savedIds: string[] = [];
let moved: StoredIndex['moved'];
/** The old block exists and could not be moved: this run saves the old way (every job, one block), so nothing is lost. */
let legacyMode = false;
let chain: Promise<void> = Promise.resolve();
let stopMoveAfter: 'records' | 'verify' | null = null;

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const yieldToPage = () => new Promise<void>(r => setTimeout(r, 0));
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
const isJob = (v: unknown): v is Job => !!v && typeof v === 'object' && typeof (v as Job).id === 'string';
const asText = (v: IdbValue | undefined) => (typeof v === 'string' && v ? v : null);

function parseIndex(v: IdbValue | undefined): StoredIndex | null {
  const text = asText(v); if (!text) return null;
  try { const p = JSON.parse(text) as StoredIndex; return p && p.v === 1 && Array.isArray(p.ids) ? { v: 1, ids: p.ids.filter(id => typeof id === 'string'), moved: p.moved } : null; } catch { return null; }
}

export interface LoadedJobs {
  /** The stored jobs, raw (not normalised), in store order. */
  jobs: unknown[];
  /** 0 nothing stored; 1 the old block (kept: not moved); 2 one record per job. */
  format: 0 | 1 | 2;
  chars: number; readMs: number; parseMs: number;
  /** The record text's length per job (null for jobs that came from the old block and are not stored as records). */
  sizes: Array<number | null>;
}

/** Read the store in one transaction; move the old block once if it is there. Rejects only when IndexedDB cannot be read. */
export async function loadStoredJobs(): Promise<LoadedJobs> {
  const r0 = now();
  const { values, rows } = await idbReadKeysAndPrefix([INDEX_KEY, LEGACY_KEY], RECORD_PREFIX);
  const readMs = now() - r0, p0 = now();
  const index = parseIndex(values[INDEX_KEY]);
  const records = new Map<string, { job: Job; size: number }>();
  let chars = 0;
  for (const { key, value } of rows) {
    const text = asText(value); if (!text) continue;
    try { const job = JSON.parse(text); if (isJob(job) && recordKey(job.id) === key) { records.set(job.id, { job, size: text.length }); chars += text.length; } } catch { /* an unreadable record is left as it is */ }
  }
  const legacyText = asText(values[LEGACY_KEY]);
  let legacy: unknown[] | null = null;
  if (legacyText) { chars += legacyText.length; try { const p = JSON.parse(legacyText); if (Array.isArray(p)) legacy = p; } catch { /* unreadable: kept, never deleted */ } }
  // Store order: the index's ids, then any record the index does not list (never dropped: nothing is lost).
  const order: string[] = [];
  const seen = new Set<string>();
  for (const id of index?.ids ?? []) if (records.has(id) && !seen.has(id)) { seen.add(id); order.push(id); }
  for (const id of records.keys()) if (!seen.has(id)) { seen.add(id); order.push(id); }
  const parseMs = now() - p0;
  moved = index?.moved;
  noteHubMove(moved ? { jobs: moved.jobs, chars: moved.chars, serializeMs: moved.serializeMs, writeMs: moved.writeMs, verifyMs: moved.verifyMs, merged: moved.merged } : null);

  if (!legacy) {
    saved = new Map(order.map(id => [id, records.get(id)!.job]));
    sizes = new Map(order.map(id => [id, records.get(id)!.size]));
    savedIds = index ? order : [];
    return { jobs: order.map(id => records.get(id)!.job), format: index || order.length ? 2 : 0, chars, readMs, parseMs, sizes: order.map(id => records.get(id)!.size) };
  }

  // The move. The old block's jobs win for their ids (it is the newer copy when it is beside an index); the rest stay.
  const legacyJobs = legacy.filter(isJob);
  const merged: Job[] = index ? order.map(id => records.get(id)!.job) : [];
  const at = new Map(merged.map((j, i) => [j.id, i]));
  for (const j of legacyJobs) { const i = at.get(j.id); if (i === undefined) { at.set(j.id, merged.length); merged.push(j); } else merged[i] = j; }
  if (!index) for (const id of order) if (!at.has(id)) { at.set(id, merged.length); merged.push(records.get(id)!.job); }
  try {
    const s0 = now(), texts: string[] = [];
    let slice = now();
    for (const j of legacyJobs) { texts.push(JSON.stringify(j)); if (now() - slice > 25) { await yieldToPage(); slice = now(); } }
    const serializeMs = now() - s0, w0 = now();
    await idbWriteBatch(legacyJobs.map((j, i) => [recordKey(j.id), texts[i]] as const));
    const writeMs = now() - w0;
    if (stopMoveAfter === 'records') throw new Error('move stopped after the records (test)');
    const v0 = now();
    const back = await idbReadKeysAndPrefix(legacyJobs.map(j => recordKey(j.id)), null);
    const mismatch = legacyJobs.findIndex((j, i) => back.values[recordKey(j.id)] !== texts[i]);
    if (mismatch >= 0) throw new Error('the moved records did not read back as written');
    const verifyMs = now() - v0;
    if (stopMoveAfter === 'verify') throw new Error('move stopped after the check (test)');
    const ids = merged.map(j => j.id);
    moved = { at: Date.now(), jobs: legacyJobs.length, chars: legacyText!.length, serializeMs, writeMs, verifyMs, merged: !!index };
    await idbWriteBatch([[INDEX_KEY, JSON.stringify({ v: 1, ids, moved } satisfies StoredIndex)]], [LEGACY_KEY]);
    noteHubMove({ jobs: moved.jobs, chars: moved.chars, serializeMs, writeMs, verifyMs, merged: moved.merged });
    const size = new Map<string, number>(legacyJobs.map((j, i) => [j.id, texts[i].length]));
    for (const j of merged) if (!size.has(j.id)) size.set(j.id, records.get(j.id)?.size ?? 0);
    saved = new Map(merged.map(j => [j.id, j])); sizes = size; savedIds = ids; legacyMode = false;
    return { jobs: merged, format: 2, chars, readMs, parseMs, sizes: merged.map(j => size.get(j.id) ?? null) };
  } catch (e) {
    console.warn('[hub] the jobs were not moved to one record per job; the old block is kept and saved as before', e);
    legacyMode = true; saved = new Map(); sizes = new Map(); savedIds = [];
    return { jobs: merged, format: 1, chars, readMs, parseMs, sizes: merged.map(() => null) };
  }
}

/** After load: the jobs as the Hub holds them (normalised). A job normalisation changed is left out, so the next save
 *  writes it (as the whole-block save used to, on its next save). */
export function rememberLoaded(jobs: readonly Job[], unchanged: (index: number) => boolean): void {
  if (legacyMode) return;
  const next = new Map<string, object>();
  jobs.forEach((j, i) => { if (saved.has(j.id) && unchanged(i)) next.set(j.id, j); });
  saved = next;
}

/** Save what changed, in order behind any save already running. `list` is read when this save starts. */
export function saveJobs(list: () => readonly Job[]): Promise<void> {
  const run = chain.then(() => saveNow(list()));
  chain = run.catch(() => undefined);
  return run;
}

async function saveNow(list: readonly Job[]): Promise<void> {
  if (legacyMode) {
    const t0 = now(), block = JSON.stringify(list), serializeMs = now() - t0;
    try {
      const w = await idbWriteBatch([[LEGACY_KEY, block]]);
      noteHubSave({ format: 1, serializeMs, queueMs: w.queueMs, commitMs: w.commitMs, chars: block.length, records: 1, deleted: 0, jobsStored: list.length, storedChars: block.length, ok: true });
    } catch (e) { noteHubSave({ format: 1, serializeMs, queueMs: 0, commitMs: 0, chars: block.length, records: 0, deleted: 0, jobsStored: list.length, storedChars: block.length, ok: false }); throw e; }
    return;
  }
  const ids = list.map(j => j.id), present = new Set(ids);
  const changed = list.filter(j => saved.get(j.id) !== j);
  const gone = savedIds.filter(id => !present.has(id));
  const indexChanged = !sameIds(ids, savedIds);
  if (!changed.length && !gone.length && !indexChanged) { noteHubSaveNothing(); return; }
  const t0 = now();
  const puts: Array<readonly [string, string]> = changed.map(j => [recordKey(j.id), JSON.stringify(j)] as const);
  if (indexChanged) puts.push([INDEX_KEY, JSON.stringify({ v: 1, ids, ...(moved ? { moved } : {}) } satisfies StoredIndex)]);
  const serializeMs = now() - t0, written = puts.reduce((n, [, t]) => n + t.length, 0);
  const total = () => { let n = 0; for (const id of ids) n += sizes.get(id) ?? 0; return n; };
  try {
    const w = await idbWriteBatch(puts, gone.map(recordKey));
    changed.forEach((j, i) => { saved.set(j.id, j); sizes.set(j.id, puts[i][1].length); });
    for (const id of gone) { saved.delete(id); sizes.delete(id); }
    savedIds = ids;
    noteHubSave({ format: 2, serializeMs, queueMs: w.queueMs, commitMs: w.commitMs, chars: written, records: puts.length, deleted: gone.length, jobsStored: ids.length, storedChars: total(), ok: true });
  } catch (e) {
    // Nothing was marked written, so the next save writes these jobs again.
    noteHubSave({ format: 2, serializeMs, queueMs: 0, commitMs: 0, chars: written, records: 0, deleted: 0, jobsStored: ids.length, storedChars: total(), ok: false });
    throw e;
  }
}

/** Tests: what is stored now, in store order (records under the index, or the old block when there is no index). */
export async function readStoredJobsForTests(): Promise<HubJob[]> {
  const { values, rows } = await idbReadKeysAndPrefix([INDEX_KEY, LEGACY_KEY], RECORD_PREFIX);
  const index = parseIndex(values[INDEX_KEY]);
  if (!index) { const t = asText(values[LEGACY_KEY]); return t ? JSON.parse(t) as HubJob[] : []; }
  const byId = new Map(rows.map(r => { const j = JSON.parse(String(r.value)) as HubJob; return [j.id, j] as const; }));
  return index.ids.filter(id => byId.has(id)).map(id => byId.get(id)!);
}
/** Tests: forget what was loaded or written (an app reload), and optionally stop the next move after a step (a crash). */
export function resetJobStoreForTests(opts: { stopMoveAfter?: 'records' | 'verify' | null } = {}): void {
  saved = new Map(); sizes = new Map(); savedIds = []; moved = undefined; legacyMode = false;
  if ('stopMoveAfter' in opts) stopMoveAfter = opts.stopMoveAfter ?? null;
}
export function jobStoreStateForTests(): { legacyMode: boolean; savedIds: string[]; remembered: number } { return { legacyMode, savedIds: [...savedIds], remembered: saved.size }; }
