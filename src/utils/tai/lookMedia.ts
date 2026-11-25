/**
 * v6.8.5.2 (#59/#69) — the owner's optional LOCAL copy of a frame TIA was shown, kept with its conversation turn.
 *
 * One bounded media layer in LocAI's existing IndexedDB KV store (no new database): each retained frame is the exact
 * approved bytes as a Blob (`tai:media:<session>:<sha>`), never base64 inside a transcript record, plus one small JSON
 * index. Retention is an explicit per-frame opt-in at confirmation and is OFF by default. Nothing here exports, syncs,
 * copies to Gallery or sends anything anywhere.
 *
 * Ceilings, not targets (owner contract): one image ≤ 32 MiB, all images ≤ 128 MiB, ≤ 20 images, ≤ 4 per conversation.
 * Images follow the owner's TAI history preferences: none are saved while history is off; age expiry follows the days
 * preference (0 = no AGE expiry, the ceilings still apply); an image leaves with its conversation (deleted, pruned or
 * evicted by the transcript store). Eviction removes the oldest IMAGES only, never transcript text or receipts, and
 * leaves a small tombstone so an inspection can say what happened ("Image removed under retention policy").
 *
 * The Qwen worker's ~6 MiB transport limit and the owner's 32 MiB image acceptance limit are separate contracts and are
 * not changed here; a storage failure never affects an already-approved inference.
 */
import type { IdbValue } from '../idb';
import { taiStoreGetStrict as idbGetStrict, taiStoreAtomicUpdate as idbAtomicUpdate } from './macStore';   // v6.8.7.3 D3: on the Mac once imported

export const LOOK_MEDIA_INDEX = 'tai:media:index:v1';
export const lookMediaKey = (sessionId: string, sha256: string) => `tai:media:${sessionId}:${sha256}`;
const MiB = 1024 * 1024;
export const LOOK_MEDIA_LIMITS = Object.freeze({
  maxImageBytes: 32 * MiB, maxTotalBytes: 128 * MiB, maxImages: 20, maxPerConversation: 4,
  /** A frame saved before its conversation's first transcript checkpoint is not an orphan for this long. */
  orphanGraceMs: 10 * 60_000,
  maxTombstones: 200,
});
export type LookMediaType = 'image/jpeg' | 'image/png';
export interface LookMediaEntry { sessionId: string; sha256: string; responseId: string | null; source: 'camera' | 'screen' | 'given'; type: LookMediaType; bytes: number; savedAt: number }
export type LookMediaGone = 'expired' | 'evicted' | 'deleted' | 'not-retained';
export interface LookMediaTombstone { sessionId: string; sha256: string; state: LookMediaGone; reason: string; at: number }
export interface LookMediaIndex { version: 1; entries: LookMediaEntry[]; tombstones: LookMediaTombstone[] }
/** The slice of the transcript index the media policy follows. */
export interface LookMediaHistoryView { preferences: { enabled: boolean; maxSessions: number; maxAgeDays: number }; entries: Array<{ id: string }>; deletedIds: string[] }

const SHA = /^[a-f0-9]{64}$/, SID = /^[a-zA-Z0-9:_-]{1,200}$/;
const emptyIndex = (): LookMediaIndex => ({ version: 1, entries: [], tombstones: [] });
export function decodeLookMediaIndex(raw: IdbValue | undefined): LookMediaIndex {
  if (raw === undefined) return emptyIndex();
  if (typeof raw !== 'string') throw new Error('Unsupported TAI media index; existing images were preserved');
  const v = JSON.parse(raw) as LookMediaIndex;
  if (v.version !== 1 || !Array.isArray(v.entries) || !Array.isArray(v.tombstones)
    || v.entries.some(e => !SID.test(e.sessionId) || !SHA.test(e.sha256) || !Number.isFinite(e.bytes) || e.bytes < 0 || !Number.isFinite(e.savedAt)))
    throw new Error('Invalid TAI media index; no image was replaced or deleted');
  return v;
}
const bury = (index: LookMediaIndex, e: Pick<LookMediaEntry, 'sessionId' | 'sha256'>, state: LookMediaGone, reason: string, at: number) => {
  index.tombstones = [{ sessionId: e.sessionId, sha256: e.sha256, state, reason, at }, ...index.tombstones.filter(t => !(t.sessionId === e.sessionId && t.sha256 === e.sha256))].slice(0, LOOK_MEDIA_LIMITS.maxTombstones);
};

/**
 * Apply the retention policy to `index` (mutated), adding blob deletions to `writes`. Pure apart from those two.
 * Order: conversation gone → age → orphan → per-conversation ceiling → count and byte ceilings (oldest images first).
 */
export function pruneLookMedia(index: LookMediaIndex, history: LookMediaHistoryView, at: number, writes: Record<string, IdbValue | null>) {
  const kept = new Set(history.entries.map(e => e.id)), deleted = new Set(history.deletedIds);
  const drop = (e: LookMediaEntry, state: LookMediaGone, reason: string) => { writes[lookMediaKey(e.sessionId, e.sha256)] = null; bury(index, e, state, reason, at); return false; };
  const days = history.preferences.maxAgeDays;
  index.entries = index.entries.filter(e =>
    deleted.has(e.sessionId) ? drop(e, 'deleted', 'Image deleted with its conversation.')
    : days > 0 && e.savedAt < at - days * 86_400_000 ? drop(e, 'expired', `Image removed under retention policy (older than ${days} days).`)
    : !kept.has(e.sessionId) && e.savedAt < at - LOOK_MEDIA_LIMITS.orphanGraceMs ? drop(e, 'evicted', 'Image removed under retention policy: its conversation is no longer retained.')
    : true);
  index.entries.sort((a, b) => b.savedAt - a.savedAt);   // newest first; eviction walks from the end
  const perSession = new Map<string, number>();
  index.entries = index.entries.filter(e => {
    const n = (perSession.get(e.sessionId) ?? 0) + 1; perSession.set(e.sessionId, n);
    return n <= LOOK_MEDIA_LIMITS.maxPerConversation || drop(e, 'evicted', `Image removed under retention policy (more than ${LOOK_MEDIA_LIMITS.maxPerConversation} images in this conversation; oldest removed).`);
  });
  index.entries = index.entries.filter((e, i) => i < LOOK_MEDIA_LIMITS.maxImages || drop(e, 'evicted', `Image removed under retention policy (more than ${LOOK_MEDIA_LIMITS.maxImages} saved images; oldest removed).`));
  // Byte budget: remove the OLDEST images until the rest fit (never skip an old small one to keep a newer large one).
  let total = index.entries.reduce((n, e) => n + e.bytes, 0);
  while (total > LOOK_MEDIA_LIMITS.maxTotalBytes && index.entries.length) {
    const oldest = index.entries.pop()!; total -= oldest.bytes;
    drop(oldest, 'evicted', 'Image removed under retention policy (128 MiB image budget; oldest removed).');
  }
}

export interface LookMediaSaveRequest { sessionId: string; responseId: string | null; sha256: string; source: 'camera' | 'screen' | 'given'; type: LookMediaType; bytes: Uint8Array }
export type LookMediaSaveResult = { state: 'retained'; bytes: number } | { state: 'not-retained'; reason: string; bytes: number };

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer));
  return Array.from(d, b => b.toString(16).padStart(2, '0')).join('');
}
const quota = (e: unknown) => /quota/i.test(String((e as { name?: string })?.name ?? '') + String((e as Error)?.message ?? e));

/**
 * Save the exact approved bytes for one look turn, inside ONE IndexedDB transaction with the transcript index (so the
 * history preference, deleted conversations and ceilings are read and applied together). Never throws: every outcome is
 * returned truthfully, and a failure leaves the conversation and its receipts untouched.
 */
export async function saveLookImage(req: LookMediaSaveRequest, historyKey: string, decodeHistory: (raw: IdbValue | undefined) => LookMediaHistoryView, at = Date.now()): Promise<LookMediaSaveResult> {
  const n = req.bytes.byteLength;
  const refuse = async (reason: string): Promise<LookMediaSaveResult> => {
    // Record why, so a later inspection says "not retained" with the reason; failure to record is not fatal.
    await idbAtomicUpdate([LOOK_MEDIA_INDEX], v => { const index = decodeLookMediaIndex(v[LOOK_MEDIA_INDEX]); bury(index, req, 'not-retained', reason, at); return { [LOOK_MEDIA_INDEX]: JSON.stringify(index) }; }).catch(() => undefined);
    return { state: 'not-retained', reason, bytes: n };
  };
  if (!SID.test(req.sessionId) || !SHA.test(req.sha256)) return { state: 'not-retained', reason: 'Invalid conversation or image identity; nothing was saved.', bytes: n };
  if (n < 1) return refuse('The approved image had no bytes; nothing was saved.');
  if (n > LOOK_MEDIA_LIMITS.maxImageBytes) return refuse(`Not retained: the image (${(n / MiB).toFixed(1)} MiB) exceeds the 32 MiB archival limit. TIA's answer is unaffected.`);
  if (await sha256Hex(req.bytes) !== req.sha256) return refuse('Not retained: the bytes did not match the approved image hash.');
  let outcome: LookMediaSaveResult = { state: 'not-retained', reason: 'Not retained.', bytes: n };
  try {
    await idbAtomicUpdate([historyKey, LOOK_MEDIA_INDEX], values => {
      const history = decodeHistory(values[historyKey]), index = decodeLookMediaIndex(values[LOOK_MEDIA_INDEX]);
      const writes: Record<string, IdbValue | null> = {};
      if (!history.preferences.enabled) { bury(index, req, 'not-retained', 'Not retained: local TIA history is turned off.', at); outcome = { state: 'not-retained', reason: 'Not retained: local TIA history is turned off.', bytes: n }; return { [LOOK_MEDIA_INDEX]: JSON.stringify(index) }; }
      if (history.deletedIds.includes(req.sessionId)) { outcome = { state: 'not-retained', reason: 'Not retained: this conversation was deleted.', bytes: n }; return {}; }
      index.entries = [{ sessionId: req.sessionId, sha256: req.sha256, responseId: req.responseId, source: req.source, type: req.type, bytes: n, savedAt: at },
        ...index.entries.filter(e => !(e.sessionId === req.sessionId && e.sha256 === req.sha256))];
      index.tombstones = index.tombstones.filter(t => !(t.sessionId === req.sessionId && t.sha256 === req.sha256));
      writes[lookMediaKey(req.sessionId, req.sha256)] = new Blob([req.bytes as unknown as ArrayBuffer], { type: req.type });
      pruneLookMedia(index, history, at, writes);
      const kept = index.entries.some(e => e.sessionId === req.sessionId && e.sha256 === req.sha256);
      if (!kept) { delete writes[lookMediaKey(req.sessionId, req.sha256)]; bury(index, req, 'not-retained', 'Not retained: it does not fit within the image ceilings.', at); }
      outcome = kept ? { state: 'retained', bytes: n } : { state: 'not-retained', reason: 'Not retained: it does not fit within the image ceilings.', bytes: n };
      writes[LOOK_MEDIA_INDEX] = JSON.stringify(index);
      return writes;
    });
  } catch (e) {
    return refuse(quota(e) ? 'Not retained: browser storage is full (quota exceeded). TIA\'s answer is unaffected.' : `Not retained: local storage failed (${String((e as Error)?.message ?? e).slice(0, 120)}).`);
  }
  const result = outcome as LookMediaSaveResult;
  if (result.state === 'retained') changed();
  return result;
}

/** What an inspection can truthfully say about one look's original image. */
export type LookImageStatus = { state: 'retained'; entry: LookMediaEntry } | { state: LookMediaGone; reason: string; at: number } | { state: 'never-saved' };
export async function lookImageStatus(sessionId: string, sha256: string): Promise<LookImageStatus> {
  const index = decodeLookMediaIndex(await idbGetStrict(LOOK_MEDIA_INDEX));
  const entry = index.entries.find(e => e.sessionId === sessionId && e.sha256 === sha256);
  if (entry) return { state: 'retained', entry };
  const t = index.tombstones.find(x => x.sessionId === sessionId && x.sha256 === sha256);
  return t ? { state: t.state, reason: t.reason, at: t.at } : { state: 'never-saved' };
}
/** Lazy load for inspection only. The caller owns any object URL it makes and revokes it on close. */
export async function loadLookImage(sessionId: string, sha256: string): Promise<Blob | null> {
  if (!SID.test(sessionId) || !SHA.test(sha256)) return null;
  const v = await idbGetStrict(lookMediaKey(sessionId, sha256));
  return v instanceof Blob ? v : null;
}
export async function lookMediaUsage(): Promise<{ images: number; bytes: number; limits: typeof LOOK_MEDIA_LIMITS }> {
  const index = decodeLookMediaIndex(await idbGetStrict(LOOK_MEDIA_INDEX));
  return { images: index.entries.length, bytes: index.entries.reduce((n, e) => n + e.bytes, 0), limits: LOOK_MEDIA_LIMITS };
}
/** Owner deletion of one image, or every saved image. Transcript text and receipts stay. */
export async function deleteLookImages(scope: { sessionId: string; sha256: string } | 'all', at = Date.now()) {
  await idbAtomicUpdate([LOOK_MEDIA_INDEX], values => {
    const index = decodeLookMediaIndex(values[LOOK_MEDIA_INDEX]), writes: Record<string, IdbValue | null> = {};
    index.entries = index.entries.filter(e => {
      if (scope !== 'all' && !(e.sessionId === scope.sessionId && e.sha256 === scope.sha256)) return true;
      writes[lookMediaKey(e.sessionId, e.sha256)] = null; bury(index, e, 'deleted', 'You deleted this image. The conversation and its receipts are kept.', at); return false;
    });
    writes[LOOK_MEDIA_INDEX] = JSON.stringify(index); return writes;
  });
  changed();
}

const listeners = new Set<() => void>(); let version = 0;
function changed() { version++; for (const f of listeners) f(); }
export const lookMediaVersion = () => version;
export const subscribeLookMedia = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** Called by the transcript store after it pruned images inside its own transaction. */
export const notifyLookMediaChanged = () => changed();

/** Exact bytes from the preview data URI the owner confirmed (the same decode `previewSha256` hashes). */
export function previewBytes(dataUri: string): { bytes: Uint8Array; type: LookMediaType } | null {
  const m = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(dataUri);
  if (!m) return null;
  const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, type: m[1] as LookMediaType };
}
