/**
 * v6.8.6.1 Gate B — taiLibrary: TAI's own artifact storage, first piece.
 *
 * Designed as TAI's future artifact home; in this build it holds ONLY raw meeting transcripts (segments with their
 * audio offsets and wall-clock times, meeting metadata, the microphone used, gaps and interruptions). Minutes, Projects,
 * Hub artifacts and Gallery live where they always lived and never expire.
 *
 * Same storage backend and pattern as the look-media layer (`../lookMedia.ts`): LocAI's existing IndexedDB KV store
 * (no new database), one small JSON index plus per-item keys, days-based expiry applied on a schedule and at startup,
 * and bounded tombstones so a minutes card can say what happened ("Transcript removed after 30 days"). Segments are
 * stored in fixed-size chunks so a four-hour meeting appends to its last chunk instead of rewriting one growing record.
 *
 * Transcript text is never logged or sent to telemetry: callers get counts and timings only.
 */
import { idbAtomicUpdate, idbGetStrict, idbReadManyStrict, type IdbValue } from '../../idb';

export const TAI_LIBRARY_INDEX = 'tai:library:index:v1';
const PREFIX = 'tai:library:transcript:';
export const transcriptChunkKey = (id: string, n: number) => `${PREFIX}${id}:${n}`;
export const TAI_LIBRARY_LIMITS = Object.freeze({ segmentsPerChunk: 200, maxTombstones: 200, maxTranscripts: 500 });
/** Owner choices for "Keep raw meeting transcripts for" (0 = forever). */
export const TRANSCRIPT_RETENTION_DAYS = [7, 30, 90, 0] as const;
export type TranscriptRetentionDays = typeof TRANSCRIPT_RETENTION_DAYS[number];
export const DEFAULT_TRANSCRIPT_RETENTION_DAYS: TranscriptRetentionDays = 30;

export type ScribeSegmentKind = 'speech' | 'gap' | 'interruption';
export interface ScribeSegment {
  seq: number; kind: ScribeSegmentKind; text?: string; reason?: string; note?: string;
  audioStartSec: number; audioEndSec: number; wallStart: number; wallEnd: number;
}
export type TranscriptState = 'recording' | 'complete' | 'cancelled';
export interface TranscriptEntry {
  kind: 'transcript'; id: string; title: string; state: TranscriptState;
  startedAt: number; endedAt: number | null; savedAt: number;
  segments: number; words: number; chunks: number; gaps: number; interruptions: number;
  mic: string | null; stopReason?: string;
}
export type TranscriptGone = 'expired' | 'deleted' | 'discarded';
export interface TaiLibraryTombstone { id: string; kind: 'transcript'; state: TranscriptGone; reason: string; at: number; retentionDays?: number }
export interface TaiLibraryIndex { version: 1; entries: TranscriptEntry[]; tombstones: TaiLibraryTombstone[] }

const ID = /^[a-zA-Z0-9_-]{1,80}$/;
const emptyIndex = (): TaiLibraryIndex => ({ version: 1, entries: [], tombstones: [] });
export function decodeTaiLibraryIndex(raw: IdbValue | undefined): TaiLibraryIndex {
  if (raw === undefined) return emptyIndex();
  if (typeof raw !== 'string') throw new Error('Unsupported TAI library index; nothing was replaced or deleted');
  const v = JSON.parse(raw) as TaiLibraryIndex;
  if (v.version !== 1 || !Array.isArray(v.entries) || !Array.isArray(v.tombstones)
    || v.entries.some(e => e.kind !== 'transcript' || !ID.test(e.id) || !Number.isFinite(e.startedAt) || !Number.isInteger(e.chunks) || e.chunks < 0))
    throw new Error('Invalid TAI library index; nothing was replaced or deleted');
  return v;
}
const bury = (index: TaiLibraryIndex, t: TaiLibraryTombstone) => {
  index.tombstones = [t, ...index.tombstones.filter(x => x.id !== t.id)].slice(0, TAI_LIBRARY_LIMITS.maxTombstones);
};
const dropChunks = (e: TranscriptEntry, writes: Record<string, IdbValue | null>) => { for (let n = 0; n < e.chunks; n++) writes[transcriptChunkKey(e.id, n)] = null; };

/** The tombstone text for a retention expiry ("Transcript removed under retention policy after 30 days"). */
export const expiredReason = (days: number) => `Transcript removed under retention policy after ${days} day${days === 1 ? '' : 's'}.`;

/**
 * Apply the transcript retention policy to `index` (mutated), adding chunk deletions to `writes`. Pure apart from those
 * two. ONLY transcript entries in this index are ever considered: no other key, store or artifact type is read or written.
 * A transcript's age counts from when it ended (or started, if it never ended). `days` 0 = keep forever.
 */
export function pruneTaiLibrary(index: TaiLibraryIndex, days: number, at: number, writes: Record<string, IdbValue | null>) {
  if (!(days > 0)) return;
  const limit = at - days * 86_400_000;
  index.entries = index.entries.filter(e => {
    if ((e.endedAt ?? e.startedAt) >= limit) return true;
    dropChunks(e, writes);
    bury(index, { id: e.id, kind: 'transcript', state: 'expired', reason: expiredReason(days), at, retentionDays: days });
    return false;
  });
}

const listeners = new Set<() => void>(); let version = 0;
function changed() { version++; for (const f of listeners) { try { f(); } catch { /* keep going */ } } }
export const taiLibraryVersion = () => version;
export const subscribeTaiLibrary = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

export async function readTaiLibraryIndex(): Promise<TaiLibraryIndex> { return decodeTaiLibraryIndex(await idbGetStrict(TAI_LIBRARY_INDEX)); }

/** Open a transcript for a meeting that is starting. */
export async function createTranscript(meta: { id: string; title: string; startedAt: number; mic: string | null }): Promise<TranscriptEntry> {
  if (!ID.test(meta.id)) throw new Error('Invalid transcript id');
  const entry: TranscriptEntry = { kind: 'transcript', id: meta.id, title: meta.title.slice(0, 200), state: 'recording', startedAt: meta.startedAt, endedAt: null, savedAt: Date.now(),
    segments: 0, words: 0, chunks: 0, gaps: 0, interruptions: 0, mic: meta.mic ? meta.mic.slice(0, 120) : null };
  await idbAtomicUpdate([TAI_LIBRARY_INDEX], v => {
    const index = decodeTaiLibraryIndex(v[TAI_LIBRARY_INDEX]);
    index.entries = [entry, ...index.entries.filter(e => e.id !== entry.id)].slice(0, TAI_LIBRARY_LIMITS.maxTranscripts);
    index.tombstones = index.tombstones.filter(t => t.id !== entry.id);
    return { [TAI_LIBRARY_INDEX]: JSON.stringify(index) };
  });
  changed();
  return entry;
}

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Append finalized segments (in order). Writes only the chunks they land in, inside one transaction with the index. */
export async function appendSegments(id: string, segs: readonly ScribeSegment[]): Promise<void> {
  if (!segs.length) return;
  const per = TAI_LIBRARY_LIMITS.segmentsPerChunk;
  const index = await readTaiLibraryIndex();
  const entry = index.entries.find(e => e.id === id);
  if (!entry) throw new Error('No such transcript (it may have been removed)');
  const first = Math.floor(entry.segments / per), last = Math.floor((entry.segments + segs.length - 1) / per);
  const keys = Array.from({ length: last - first + 1 }, (_, i) => transcriptChunkKey(id, first + i));
  await idbAtomicUpdate([TAI_LIBRARY_INDEX, ...keys], v => {
    const idx = decodeTaiLibraryIndex(v[TAI_LIBRARY_INDEX]);
    const e = idx.entries.find(x => x.id === id);
    if (!e) return {};
    const writes: Record<string, IdbValue | null> = {};
    const chunks = new Map<number, ScribeSegment[]>();
    for (const k of keys) { const n = Number(k.slice(k.lastIndexOf(':') + 1)); const raw = v[k]; chunks.set(n, typeof raw === 'string' ? JSON.parse(raw) as ScribeSegment[] : []); }
    let count = e.segments;
    for (const s of segs) {
      const n = Math.floor(count / per);
      // Appends are serialized by the scribe session; a chunk outside the ones read here means another append raced
      // this one, so the transaction aborts rather than overwrite a chunk it did not read.
      const list = chunks.get(n);
      if (!list) throw new Error('Transcript append raced another write; nothing was written');
      list.push(s); count++;
      if (s.kind === 'gap') e.gaps++; else if (s.kind === 'interruption') e.interruptions++; else e.words += wordCount(s.text ?? '');
    }
    e.segments = count; e.chunks = Math.max(e.chunks, Math.ceil(count / per)); e.savedAt = Date.now();
    for (const [n, list] of chunks) writes[transcriptChunkKey(id, n)] = JSON.stringify(list);
    writes[TAI_LIBRARY_INDEX] = JSON.stringify(idx);
    return writes;
  });
  changed();
}

/** The meeting ended: record its end and why. A cancelled meeting is discarded (its words are deleted). */
export async function finishTranscript(id: string, facts: { endedAt: number; reason: string; discard?: boolean }): Promise<void> {
  await idbAtomicUpdate([TAI_LIBRARY_INDEX], v => {
    const index = decodeTaiLibraryIndex(v[TAI_LIBRARY_INDEX]), writes: Record<string, IdbValue | null> = {};
    const e = index.entries.find(x => x.id === id);
    if (!e) return {};
    if (facts.discard) {
      dropChunks(e, writes);
      index.entries = index.entries.filter(x => x.id !== id);
      bury(index, { id, kind: 'transcript', state: 'discarded', reason: 'You cancelled these minutes; the transcript was discarded.', at: facts.endedAt });
    } else { e.state = 'complete'; e.endedAt = facts.endedAt; e.stopReason = facts.reason.slice(0, 40); }
    writes[TAI_LIBRARY_INDEX] = JSON.stringify(index);
    return writes;
  });
  changed();
}

/** Owner deletion of one transcript. Minutes and everything else stay. */
export async function deleteTranscript(id: string, at = Date.now()): Promise<void> {
  await idbAtomicUpdate([TAI_LIBRARY_INDEX], v => {
    const index = decodeTaiLibraryIndex(v[TAI_LIBRARY_INDEX]), writes: Record<string, IdbValue | null> = {};
    const e = index.entries.find(x => x.id === id);
    if (!e) return {};
    dropChunks(e, writes);
    index.entries = index.entries.filter(x => x.id !== id);
    bury(index, { id, kind: 'transcript', state: 'deleted', reason: 'You deleted this transcript. The minutes are kept.', at });
    writes[TAI_LIBRARY_INDEX] = JSON.stringify(index);
    return writes;
  });
  changed();
}

/** The whole transcript, in order (inspection, minutes writing and Markdown export only). */
export async function loadTranscript(id: string): Promise<{ entry: TranscriptEntry; segments: ScribeSegment[] } | null> {
  const index = await readTaiLibraryIndex();
  const entry = index.entries.find(e => e.id === id);
  if (!entry) return null;
  const keys = Array.from({ length: entry.chunks }, (_, n) => transcriptChunkKey(id, n));
  const values = keys.length ? await idbReadManyStrict(keys) : {};
  const segments = keys.flatMap(k => { const raw = values[k]; return typeof raw === 'string' ? JSON.parse(raw) as ScribeSegment[] : []; });
  return { entry, segments };
}

/** What a minutes card can truthfully say about its transcript. */
export type TranscriptStatus = { state: 'retained'; entry: TranscriptEntry } | { state: TranscriptGone; reason: string; at: number; retentionDays?: number } | { state: 'never-saved' };
export async function transcriptStatus(id: string): Promise<TranscriptStatus> {
  const index = await readTaiLibraryIndex();
  const entry = index.entries.find(e => e.id === id);
  if (entry) return { state: 'retained', entry };
  const t = index.tombstones.find(x => x.id === id);
  return t ? { state: t.state, reason: t.reason, at: t.at, ...(t.retentionDays ? { retentionDays: t.retentionDays } : {}) } : { state: 'never-saved' };
}

/** Apply the owner's retention setting now (on a schedule and at startup). Returns how many transcripts expired. */
export async function runTaiLibraryRetention(days: number, at = Date.now()): Promise<number> {
  let expired = 0;
  await idbAtomicUpdate([TAI_LIBRARY_INDEX], v => {
    if (v[TAI_LIBRARY_INDEX] === undefined) return {};
    const index = decodeTaiLibraryIndex(v[TAI_LIBRARY_INDEX]), writes: Record<string, IdbValue | null> = {};
    const before = index.entries.length;
    pruneTaiLibrary(index, days, at, writes);
    expired = before - index.entries.length;
    if (!expired) return {};
    writes[TAI_LIBRARY_INDEX] = JSON.stringify(index);
    return writes;
  });
  if (expired) changed();
  return expired;
}

/** TEMPORARY Gate S: expire only a newly-created smoke transcript. Never ages/deletes the owner's other records. */
export async function expireSmokeTranscript(id: string, at: number): Promise<void> {
  if (!/^v6861-smoke-[a-z0-9-]+$/.test(id)) throw new Error('Only a smoke transcript may use the test clock.');
  await idbAtomicUpdate([TAI_LIBRARY_INDEX], v => {
    const index = decodeTaiLibraryIndex(v[TAI_LIBRARY_INDEX]);
    const isolated: TaiLibraryIndex = { version: 1, entries: index.entries.filter(e => e.id === id), tombstones: [] };
    const writes: Record<string, IdbValue | null> = {};
    pruneTaiLibrary(isolated, 30, at, writes);
    if (!isolated.tombstones.length) return {};
    index.entries = index.entries.filter(e => e.id !== id);
    index.tombstones = [...isolated.tombstones, ...index.tombstones.filter(t => t.id !== id)].slice(0, TAI_LIBRARY_LIMITS.maxTombstones);
    writes[TAI_LIBRARY_INDEX] = JSON.stringify(index); return writes;
  });
  changed();
}

let timer: ReturnType<typeof setInterval> | null = null, first: ReturnType<typeof setTimeout> | null = null;
/** Start the retention schedule: shortly after startup (off the first paint, so it never delays the stores the app loads
 *  first), then hourly. Idempotent; returns a stop function. */
export function startTaiLibraryRetention(days: () => number, everyMs = 3_600_000, startupDelayMs = 5000): () => void {
  const tick = () => { void runTaiLibraryRetention(days()).catch(() => undefined); };
  if (!timer) {
    first = setTimeout(tick, startupDelayMs); (first as { unref?: () => void }).unref?.();
    timer = setInterval(tick, everyMs); (timer as { unref?: () => void }).unref?.();
  }
  return () => { if (first) { clearTimeout(first); first = null; } if (timer) { clearInterval(timer); timer = null; } };
}
