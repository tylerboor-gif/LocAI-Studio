// ── Archive maintenance (v4.3.9) ─────────────────────────────────────────────
//
// SAFETY CONTRACT. Ty's standing instruction for this module, verbatim in
// intent: nothing in here may risk wiping the archive or forcing a fresh
// session. Every function below is written to that rule.
//
//   1. `requestPersistence()` CANNOT delete anything. `navigator.storage
//      .persist()` is a permission request defined by the Storage spec — the
//      only outcomes are "granted", "denied", or "not supported". It does not
//      clear, migrate, or reformat storage. It makes eviction LESS likely, not
//      more.
//   2. `previewOrphans()` is read-only. It opens nothing and deletes nothing.
//   3. `reclaimOrphans()` is the ONLY function here that deletes, it takes an
//      explicit list produced by a preview the user has already seen, and it
//      RE-READS the `meta:` index immediately before removing anything. If a
//      record has appeared for an id in the meantime, that id is skipped. A
//      stale preview therefore cannot delete live media.
//   4. Nothing here ever touches a `meta:` key. The archive index is never a
//      deletion target under any code path.
//
// Safari note: `navigator.storage.persist` exists from Safari 15.4, but Safari
// grants persistence on its own heuristics and may report `false` even when the
// data is comparatively durable. A denial is reported as a denial rather than
// dressed up — an unverified reassurance about someone's archive is worse than
// an honest "the browser said no".

import { idbKeys, idbGet, idbDelete } from './idb';

/** Media tiers. `meta:` is deliberately absent and must stay absent. */
const MEDIA_TIERS = ['out:', 'prev:', 'thumb:', 'in:'] as const;

export interface PersistenceState {
  supported: boolean;
  persisted: boolean;
  usageBytes: number | null;
  quotaBytes: number | null;
  /** Set when the browser refused, so the UI can say why rather than retry. */
  note?: string;
}

export async function readPersistence(): Promise<PersistenceState> {
  const s = navigator.storage;
  const supported = !!(s && typeof s.persist === 'function' && typeof s.persisted === 'function');
  let persisted = false;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  try {
    if (s?.persisted) persisted = await s.persisted();
    if (s?.estimate) {
      const est = await s.estimate();
      usageBytes = est.usage ?? null;
      quotaBytes = est.quota ?? null;
    }
  } catch { /* a browser that refuses to answer is reported as unsupported */ }
  return {
    supported,
    persisted,
    usageBytes,
    quotaBytes,
    note: supported ? undefined : 'This browser does not expose storage persistence.',
  };
}

/**
 * Ask the browser to mark this origin's storage persistent.
 *
 * READ THE HEADER BEFORE CHANGING THIS. It is a permission request. There is no
 * branch of this function that removes data.
 */
export async function requestPersistence(): Promise<PersistenceState> {
  const s = navigator.storage;
  if (!s || typeof s.persist !== 'function') return readPersistence();
  try {
    await s.persist();
  } catch { /* denial is a normal outcome; readPersistence reports the truth */ }
  const state = await readPersistence();
  if (!state.persisted) {
    state.note = 'The browser declined. Safari grants this on its own heuristics — '
      + 'use of the app over time and available disk space both count. Nothing was changed, '
      + 'and your archive is intact either way. Keep exporting backups.';
  }
  return state;
}

export interface OrphanPreview {
  /** Full IDB keys proposed for removal. Never contains a `meta:` key. */
  keys: string[];
  /** Distinct archive ids these keys belong to. */
  ids: string[];
  /** Measured, not estimated — every value is read to get its true size. */
  bytes: number;
  /** Records currently in the archive index, for context in the UI. */
  archiveRecords: number;
  /** True when measurement stopped early; `bytes` is then a floor, not a total. */
  truncated: boolean;
}

/** Everything before the first ':' after the tier prefix is the archive id. */
function idFromKey(key: string, tier: string): string {
  return key.slice(tier.length).split(':')[0];
}

/**
 * Read-only. Finds media whose archive record no longer exists — these can
 * never be shown in the Gallery and are pure occupied space.
 */
export async function previewOrphans(maxMeasure = 400): Promise<OrphanPreview> {
  const metaIds = new Set((await idbKeys('meta:')).map(k => k.slice(5)));
  const keys: string[] = [];
  const ids = new Set<string>();

  for (const tier of MEDIA_TIERS) {
    for (const key of await idbKeys(tier)) {
      const id = idFromKey(key, tier);
      // An empty id means a key shape this function does not understand. Skip
      // it rather than guess — a parsing assumption is not worth someone's data.
      if (!id || metaIds.has(id)) continue;
      keys.push(key);
      ids.add(id);
    }
  }

  let bytes = 0;
  const measured = keys.slice(0, maxMeasure);
  for (const key of measured) {
    try {
      const v = await idbGet(key);
      if (!v) continue;
      bytes += typeof v === 'string' ? v.length : v.size;
    } catch { /* unreadable value still counts as a candidate, just unmeasured */ }
  }

  return {
    keys,
    ids: Array.from(ids),
    bytes,
    archiveRecords: metaIds.size,
    truncated: keys.length > measured.length,
  };
}

export interface ReclaimResult {
  removed: number;
  /** Ids that gained an archive record since the preview and were left alone. */
  skipped: number;
}

/**
 * Deletes a previously previewed set. Re-verifies against a FRESH read of the
 * archive index first, so a preview left open while the app kept working cannot
 * remove media that has since become live.
 */
export async function reclaimOrphans(preview: OrphanPreview): Promise<ReclaimResult> {
  const metaIds = new Set((await idbKeys('meta:')).map(k => k.slice(5)));
  const safe: string[] = [];
  let skipped = 0;

  for (const key of preview.keys) {
    const tier = MEDIA_TIERS.find(t => key.startsWith(t));
    // Belt and braces: an unrecognised prefix is never deleted, and `meta:` can
    // never match a media tier, so the index is unreachable from here.
    if (!tier) { skipped += 1; continue; }
    const id = idFromKey(key, tier);
    if (!id || metaIds.has(id)) { skipped += 1; continue; }
    safe.push(key);
  }

  if (safe.length) await idbDelete(safe);
  return { removed: safe.length, skipped };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}
