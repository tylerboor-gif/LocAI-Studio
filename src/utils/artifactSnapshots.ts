// ── artifactSnapshots.ts (v6.6.3 §2.1) — PINNED BYTES PER ARTIFACT REVISION ──
// An artifact manifest names Project files, and Project files are shared by
// name. Without a snapshot, accepted r1 silently showed r2's bytes once a
// linked revision rewrote the same filenames. Every finalized revision now
// pins its exact bytes under its own key; viewers, lineage and Create revision
// read the pinned snapshot. Legacy revisions without one fall back to the
// current Project files and say so.

import { idbGet, idbPutStrict } from './idb';

let writeSnapshot: (key: string, text: string) => Promise<void> = (key, text) => idbPutStrict(key, text);
/** Test seam: force durable-storage failure. */
export function __setSnapshotWriterForTests(fn: ((key: string, text: string) => Promise<void>) | null): void {
  writeSnapshot = fn ?? ((key, text) => idbPutStrict(key, text));
}

export type SnapshotFile = import('./executionFiles').ExecutionFile;
const key = (artifactId: string, revision: number) => `artifact-snap:${artifactId}:r${revision}`;
const cache = new Map<string, SnapshotFile[] | null>();
const listeners = new Set<() => void>();

/* v6.6.4 §5 — DURABLE SUCCESS OR NO CLAIM. The in-memory cache is only
   populated after IndexedDB confirms the write, so nothing can present itself
   as pinned/sealed on the strength of a write that failed. A failed write is
   remembered so it can be retried. */
const pendingPins = new Map<string, SnapshotFile[]>();

export async function pinArtifactSnapshot(artifactId: string, revision: number, files: SnapshotFile[]): Promise<boolean> {
  const k = key(artifactId, revision);
  const copy = files.map(f => ({ name: f.name, text: f.text, ...(f.encoding ? { encoding: f.encoding, dataBase64: f.dataBase64 } : {}), ...(f.mimeType ? { mimeType: f.mimeType } : {}) }));
  try {
    await writeSnapshot(k, JSON.stringify(copy));
  } catch (e) {
    pendingPins.set(k, copy);
    cache.delete(k);
    console.warn('[artifact] snapshot storage failed; revision is NOT sealed', e);
    for (const fn of [...listeners]) fn();
    return false;
  }
  pendingPins.delete(k);
  cache.set(k, copy);
  for (const fn of [...listeners]) fn();
  return true;
}

/** Revisions whose bytes are held in memory only because storage failed. */
export function pendingSnapshotCount(): number { return pendingPins.size; }

/** Retry every snapshot whose durable write failed. True when none remain. */
export async function retryPendingSnapshots(): Promise<boolean> {
  for (const [k, files] of [...pendingPins]) {
    try {
      await writeSnapshot(k, JSON.stringify(files));
      pendingPins.delete(k);
      cache.set(k, files);
    } catch { /* keep it pending */ }
  }
  for (const fn of [...listeners]) fn();
  return pendingPins.size === 0;
}

/** Synchronous view: pinned files, `null` = known legacy (no snapshot), `undefined` = not loaded yet. */
export function peekArtifactSnapshot(artifactId: string, revision: number): SnapshotFile[] | null | undefined {
  return cache.get(key(artifactId, revision));
}

export async function loadArtifactSnapshot(artifactId: string, revision: number): Promise<SnapshotFile[] | null> {
  const k = key(artifactId, revision);
  if (cache.has(k)) return cache.get(k) ?? null;
  let files: SnapshotFile[] | null = null;
  try {
    const raw = await idbGet(k);
    if (typeof raw === 'string' && raw) files = JSON.parse(raw) as SnapshotFile[];
  } catch { files = null; }
  if (!cache.has(k)) { cache.set(k, files); for (const fn of [...listeners]) fn(); }
  return cache.get(k) ?? null;
}

export function subscribeArtifactSnapshots(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
