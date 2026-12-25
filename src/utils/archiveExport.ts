// ── Archive backup (v3.6) ────────────────────────────────────────────────────
// Until this file existed, "Export backup.json" serialized the IN-MEMORY history
// only — the sidebar working set, capped at MAX_HISTORY (50). The archive itself
// (meta:/thumb:/prev:/out:/coll:/emb: in IndexedDB, thousands of records) was
// never read, so the backup restored an index of a library whose contents were
// gone. The spine is the product; it now has a real export.
//
// Design constraints that shaped this:
//   • zip.ts is store-only and builds the whole Blob in memory, and ZIP32 offset
//     fields are uint32 — past 4 GB it produces a CORRUPT archive rather than an
//     error, which is the worst possible failure mode for a backup. So we measure
//     first, then split into parts under a conservative cap.
//   • Safari cancels concurrent programmatic downloads. Parts are therefore built
//     and handed over ONE AT A TIME, driven by the user clicking through; nothing
//     here ever fires two downloads at once.
//   • Memory: only one part is ever materialised. Sizes are measured in a scan
//     pass that reads values sequentially and keeps only their byte counts.

import { idbGet, idbKeys, idbPutStrict } from './idb';
import { GALLERY_FILING_KEY, HISTORY_KEY, filingAfterRestoredList } from './galleryRecords';
import { createZip } from './zip';
import { APP_VERSION } from '../types';

/** Conservative per-part ceiling. The zip builder holds the part's bytes in the
 *  JS heap while assembling, so the real peak is roughly 2x this. 700 MB keeps
 *  the peak comfortably inside a 16 GB machine that is also running a browser. */
export const MAX_PART_BYTES = 700 * 1024 * 1024;

/** Tiers that belong in a backup, in the order they are written. `emb:` is
 *  recomputable for about half a cent but costs little to carry, so full exports
 *  include it and incrementals do too. */
const TIER_PREFIXES = ['meta', 'thumb', 'prev', 'prev-in', 'out', 'in', 'emb', 'star'] as const;
type Tier = typeof TIER_PREFIXES[number];

/** Tiers that carry pixels or frames. A records-only export drops exactly these
 *  and keeps everything that describes a generation. On a 3,300-entry archive
 *  that is the difference between gigabytes and a few megabytes. */
/* ⚠️ v5.5.0.2 — EXCLUDE SECRETS PRECISELY, NOT BY THE WORD "KEY".
   `/key|token|secret|auth/i` matched anything whose NAME contained those
   letters, so lifetime spend totals — which Ty specifically wanted to survive a
   migration — were filtered out with the API keys. Spend is not a secret.
   An API key in this app is stored under a name ending in `-key` or `-api-key`;
   nothing else is. Anchored, not substring. */
/* v6.8.6.4 Gate 4 (P05): the anchored rule only knew `-key`, so the real names `grok_mgmt_key` (xAI management key),
   `grok_studio_kimi_key` (Kimi) and `xai_api_key` went into backups. Now: the real credential names by name, any name
   ending in key/token/secret/password/credential after `-`, `_`, `.` or a camelCase boundary, and any VALUE shaped like
   a provider key. Spend totals (`…spend…`, `…total…`) still travel. Every PROVIDER_CONNECTIONS credentialKey is
   checked against this in tests. */
export const KNOWN_CREDENTIAL_STORAGE_NAMES: readonly string[] = [
  'grok_mgmt_key', 'xai_api_key', 'grok_studio_kimi_key', 'grok-studio-openai-key', 'grok-studio-gemini-key', 'locai-anthropic-key',
  'locai-provider-deepseek-key', 'locai-provider-zai-key', 'locai-provider-alibaba-key',
];
export function isSecretKeyName(k: string): boolean {
  if (KNOWN_CREDENTIAL_STORAGE_NAMES.includes(k) || k.startsWith('locai:vault:')) return true;   // v6.8.8.13 s3: what this Mac's Keychain has says nothing on another
  if (/(^|[-_.:])(api[-_]?)?key$/i.test(k) || /[a-z0-9](Api)?Key$/.test(k)) return true;
  return /(^|[-_.:]|[a-z0-9](?=[A-Z]))(token|secret|password|passwd|credentials?|bearer)$/i.test(k) || /-auth$/i.test(k);
}
/** P05: a value that is itself a provider credential, whatever it is stored under. */
export function looksLikeSecretValue(v: string): boolean {
  const t = v.trim();
  return /^(?:xai-|sk-|sk-ant-|AIza|ghp_|gho_|github_pat_|xoxb-|xoxp-)[A-Za-z0-9_-]{16,}$/.test(t);
}

const MEDIA_TIERS: Tier[] = ['thumb', 'prev', 'prev-in', 'out', 'in'];
/** What appstate.json must never contain — written into inventory.json so a
 *  bloated part can be diagnosed by opening the zip. Same derivation as the
 *  gather in planExport. */
const HANDLED_FOR_INVENTORY: readonly string[] = ['coll:', 'chatproj:', 'project-source:', GALLERY_FILING_KEY, ...TIER_PREFIXES.map(t => `${t}:`)];   // what THIS browser filed and deleted is no other browser's business

interface ProjectSourceAsset { key: string; bytes: number; mime: string }

interface AssetRef {
  key: string;
  tier: Tier;
  /** id plus any :index suffix, e.g. "abc123" or "abc123:2" */
  slug: string;
  bytes: number;
  isBlob: boolean;
}

export interface EntryPlan {
  id: string;
  timestamp: number;
  assets: AssetRef[];
  bytes: number;
}

export interface PartPlan {
  index: number;      // 1-based
  ids: string[];
  bytes: number;
}

export interface ArchivePlan {
  /** v6.8.6.5 Gate 2 (B04): one id for every part of this export, so a restore can tell parts of different backups apart. */
  setId?: string;
  /** v5.5.0.3 — 'state' carries NO archive entries at all: collections,
   *  projects, memory, settings, spend. A few MB. The "everything that is not a
   *  picture" export, importable on its own. */
  mode: 'full' | 'incremental' | 'records' | 'state';
  sinceTs: number;
  entries: EntryPlan[];
  totalBytes: number;
  parts: PartPlan[];
  /** Entries skipped because they predate sinceTs (incremental only) */
  skipped: number;
  /** Collections and localStorage state ride along in part 1 */
  collections: Array<{ key: string; value: string }>;
  /** v3.7: per-provider chat projects (chatproj:<provider>), also part 1 */
  chatProjects: Array<{ key: string; value: string }>;
  /**
   * ⚠️ v5.5.0.1 — EVERYTHING ELSE. THIS IS WHY THE EXPORT WAS INCOMPLETE.
   *
   * The gather loop above skips any key that does not parse as an archive entry,
   * and the two named buckets cover `coll:` and `chatproj:` only. Everything
   * added since — tiered MEMORY (`mem:` and `mem-prov:`), embeddings, favourites,
   * reference builds — was silently dropped, because a key nobody wrote a bucket
   * for was a key nobody noticed missing.
   * This bucket is the inverse: every IndexedDB key that is not an archive entry
   * and not already handled. A future feature that stores something is captured
   * WITHOUT anyone remembering to come back here, which is the only version of
   * "full export" that stays true.
   */
  appState: Array<{ key: string; value: string }>;
  /** v5.5.0.1 — browser-local settings: notes, stances, board layouts, prompts,
   *  spend tallies. API KEYS ARE DELIBERATELY EXCLUDED — see the gather. */
  settings: Array<{ key: string; value: string }>;
  /** Original Project source bytes. Omitted only by the explicitly state-only mode. */
  projectSources: ProjectSourceAsset[];
}

export interface StorageReadout {
  usage: number;
  quota: number;
  /** null when the browser does not implement navigator.storage.estimate */
  supported: boolean;
  persisted: boolean;
}

// ── Sizing helpers ───────────────────────────────────────────────────────────

/** Byte length of what we will actually WRITE for a value. Data URIs are decoded
 *  to binary before they go in the zip (base64 is 4/3 the size of the bytes it
 *  carries), so measuring the string length would overstate every image by a
 *  third and split parts that did not need splitting. */
function measure(value: string | Blob): { bytes: number; isBlob: boolean } {
  if (value instanceof Blob) return { bytes: value.size, isBlob: true };
  const comma = value.indexOf(',');
  if (value.startsWith('data:') && comma > -1) {
    const b64 = value.length - comma - 1;
    let pad = 0;
    if (value.endsWith('==')) pad = 2; else if (value.endsWith('=')) pad = 1;
    return { bytes: Math.max(0, Math.floor((b64 * 3) / 4) - pad), isBlob: false };
  }
  return { bytes: value.length, isBlob: false };
}

function extFor(value: string | Blob, tier: Tier): string {
  if (tier === 'meta' || tier === 'emb') return 'json';
  const mime = value instanceof Blob ? value.type : (value.match(/^data:([^;,]+)/)?.[1] ?? '');
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('quicktime') || mime.includes('mov')) return 'mov';
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  if (mime.includes('gif')) return 'gif';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  return value instanceof Blob ? 'bin' : 'jpg';
}

function dataUriToBytes(uri: string): Uint8Array {
  const comma = uri.indexOf(',');
  const meta = uri.slice(0, comma);
  const body = uri.slice(comma + 1);
  if (!meta.includes('base64')) return new TextEncoder().encode(decodeURIComponent(body));
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function blobToBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer());
}

/** Split "prev-in:abc:2" → { tier:'prev-in', slug:'abc:2', id:'abc' }.
 *  Generation ids never contain a colon, so the first segment after the tier is
 *  always the id and anything further is a source index. */
function parseKey(key: string): { tier: Tier; slug: string; id: string } | null {
  for (const tier of TIER_PREFIXES) {
    const p = `${tier}:`;
    if (key.startsWith(p)) {
      // 'in:' must not swallow keys that are really 'prev-in:' — startsWith on the
      // full prefix handles that, but 'in' is checked after 'prev-in' in the list.
      const slug = key.slice(p.length);
      if (!slug) return null;
      return { tier, slug, id: slug.split(':')[0] };
    }
  }
  return null;
}

// ── Storage readout (item 2) ─────────────────────────────────────────────────

export async function readStorage(): Promise<StorageReadout> {
  let usage = 0, quota = 0, supported = false, persisted = false;
  try {
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usage = est.usage ?? 0;
      quota = est.quota ?? 0;
      supported = true;
    }
    if (navigator.storage?.persisted) persisted = await navigator.storage.persisted();
  } catch { /* fail soft — a missing readout must never block an export */ }
  return { usage, quota, supported, persisted };
}

export function formatBytes(n: number): string {
  if (n <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / Math.pow(1024, i);
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

// ── Scan + plan ──────────────────────────────────────────────────────────────

/**
 * Walk IndexedDB, measure every asset, and lay out the parts.
 * `onProgress(done, total)` fires during the measure pass — this is the slow
 * part on a large archive (one IDB read per asset), so the UI shows it rather
 * than appearing hung.
 */
export async function planExport(
  sinceTs = 0,
  onProgress?: (done: number, total: number) => void,
  opts: { includeMedia?: boolean; stateOnly?: boolean } = {},
): Promise<ArchivePlan> {
  const stateOnly = opts.stateOnly === true;
  const includeMedia = !stateOnly && opts.includeMedia !== false;
  const allKeys = await idbKeys('');
  const byId = new Map<string, AssetRef[]>();
  const collections: Array<{ key: string; value: string }> = [];

  for (const key of allKeys) {
    if (key.startsWith('coll:')) continue;      // handled separately, always in part 1
    if (key.startsWith('chatproj:')) continue;  // ditto — global, not per-entry
    const parsed = parseKey(key);
    if (!parsed) continue;
    if (stateOnly) continue;                    // v5.5.0.3 — no entries at all
    if (!includeMedia && MEDIA_TIERS.includes(parsed.tier)) continue;
    const list = byId.get(parsed.id) ?? [];
    list.push({ key, tier: parsed.tier, slug: parsed.slug, bytes: 0, isBlob: false });
    byId.set(parsed.id, list);
  }

  // Collections are tiny and global — read them whole.
  for (const key of allKeys.filter(k => k.startsWith('coll:'))) {
    const v = await idbGet(key);
    if (typeof v === 'string' && v) collections.push({ key, value: v });
  }
  // Chat projects carry extracted file text, so they can be a few MB — still
  // small next to media, and losing a project's instruction and files is not
  // something the user can reconstruct. Included in EVERY mode, records-only
  // included, since they contain no pixels.
  /* ⚠️ v5.3.2 — THIS IS WHERE PROJECTS **AND** ROUNDTABLES LIVE.
     Ty asked for the export to capture both. Reading the code: it already does,
     and the reason is not obvious from the key name. `RoundtableWorkspace` uses
     the same store as Projects with `PROVIDER = 'compare'`, so a roundtable —
     its seats, its per-seat parameters, its sessions and their transcripts — is
     persisted at `chatproj:compare` and swept up by the same loop as
     `chatproj:xai`, `chatproj:gpt` and the rest.
     Recorded here because "the export misses roundtables" is a reasonable thing
     to believe from the outside, and the next person to check should find the
     answer next to the code rather than re-deriving it.
     TO CONFIRM AT RUNTIME: unzip an export and look for `chatproj:compare` in
     part 1's chat-projects file. If it is absent, the fault is upstream in
     `allKeys`, not here. */
  const chatProjects: Array<{ key: string; value: string }> = [];
  for (const key of allKeys.filter(k => k.startsWith('chatproj:'))) {
    const v = await idbGet(key);
    if (typeof v === 'string' && v) chatProjects.push({ key, value: v });
  }

  /* v5.5.0.1 — see `appState`. Anything in IndexedDB that is not an archive
     entry and not already bucketed rides along, so tiered memory and everything
     after it survives a migration. */
  /* ⚠️ v5.5.0.3 — THIS LIST WAS TYPED BY HAND AND IT COST THE MIGRATION.
     v5.5.0.1 wrote `['coll:', 'chatproj:', 'meta:', 'thumb:', 'prev:', 'out:']`
     — six prefixes, when the archive has eight tiers. `prev-in:`, `in:`, `emb:`
     and `star:` fell through into appState, so part 1's appstate.json carried a
     SECOND COPY of every reference-input image and every embedding in the whole
     archive: 1.06 GB of JSON inside a part planned at 700 MB. JSON.parse died on
     it ("Unexpected end of JSON input") after records.json had been written and
     before any media was, which is why everything newer than the part-1 boundary
     arrived as a record with no picture.
     The exclusion is now DERIVED from TIER_PREFIXES. A tier added to the
     registry is excluded here without anyone remembering to come back.
     (Fourth instance of the v5.5.0.1 clause: spread the registry, never list
     its keys.) */
  const HANDLED = HANDLED_FOR_INVENTORY;
  const appState: Array<{ key: string; value: string }> = [];
  for (const key of allKeys) {
    if (HANDLED.some(p => key.startsWith(p))) continue;
    const v = await idbGet(key);
    if (typeof v === 'string' && v) appState.push({ key, value: v });
  }

  const projectSources: ProjectSourceAsset[] = [];
  if (!stateOnly) {
    for (const key of allKeys.filter(k => k.startsWith('project-source:'))) {
      const value = await idbGet(key);
      if (value instanceof Blob) projectSources.push({ key, bytes: value.size, mime: value.type || 'application/octet-stream' });
    }
  }

  /* Browser-local settings. API KEYS ARE EXCLUDED ON PURPOSE: an export is a
     file that gets emailed, dropped in a folder and forgotten, and a key in it
     is a key you cannot rotate out of someone else's download. Everything else
     that makes the app yours travels. */
  const settings: Array<{ key: string; value: string }> = [];
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || isSecretKeyName(key)) continue;
      const v = localStorage.getItem(key);
      if (v && !looksLikeSecretValue(v)) settings.push({ key, value: v });
    }
  } catch { /* storage unavailable — the rest of the export is still valid */ }

  const total = Array.from(byId.values()).reduce((n, l) => n + l.length, 0);
  let done = 0;
  const entries: EntryPlan[] = [];
  let skipped = 0;

  for (const [id, assets] of byId) {
    // Timestamp comes from the meta record; entries without one (an orphaned
    // media tier) are treated as timestamp 0 so a FULL export still carries them
    // and an incremental one leaves them alone.
    let timestamp = 0;
    const metaAsset = assets.find(a => a.tier === 'meta');
    if (metaAsset) {
      const raw = await idbGet(metaAsset.key);
      if (typeof raw === 'string' && raw) {
        try { timestamp = Number(JSON.parse(raw)?.timestamp) || 0; } catch { /* keep 0 */ }
        const m = measure(raw);
        metaAsset.bytes = m.bytes; metaAsset.isBlob = m.isBlob;
      }
      done++;
      onProgress?.(done, total);
    }

    if (sinceTs > 0 && timestamp > 0 && timestamp <= sinceTs) {
      skipped++;
      done += assets.length - (metaAsset ? 1 : 0);
      onProgress?.(done, total);
      continue;
    }

    let bytes = metaAsset?.bytes ?? 0;
    for (const a of assets) {
      if (a === metaAsset) continue;
      const v = await idbGet(a.key);
      if (v === '' || v === undefined || v === null) { done++; onProgress?.(done, total); continue; }
      const m = measure(v);
      a.bytes = m.bytes; a.isBlob = m.isBlob;
      bytes += m.bytes;
      done++;
      onProgress?.(done, total);
    }

    entries.push({ id, timestamp, assets: assets.filter(a => a.bytes > 0), bytes });
  }

  // Newest first so a truncated restore still gives you your recent work.
  entries.sort((a, b) => b.timestamp - a.timestamp);

  const totalBytes = entries.reduce((n, e) => n + e.bytes, 0);
  const parts: PartPlan[] = [];
  let current: PartPlan = { index: 1, ids: [], bytes: 0 };
  for (const e of entries) {
    // An entry's assets are never split across parts — a half-restored generation
    // is worse than a large part. A single entry over the cap gets its own part.
    if (current.ids.length && current.bytes + e.bytes > MAX_PART_BYTES) {
      parts.push(current);
      current = { index: parts.length + 1, ids: [], bytes: 0 };
    }
    current.ids.push(e.id);
    current.bytes += e.bytes;
  }
  if (current.ids.length || parts.length === 0) parts.push(current);

  return {
    setId: typeof crypto?.randomUUID === 'function' ? crypto.randomUUID() : `set-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
    mode: stateOnly ? 'state' : !includeMedia ? 'records' : sinceTs > 0 ? 'incremental' : 'full',
    sinceTs,
    entries,
    totalBytes,
    parts,
    skipped,
    collections,
    chatProjects,
    appState,
    settings,
    projectSources,
  };
}

// ── Build one part ───────────────────────────────────────────────────────────

export interface BuiltPart {
  blob: Blob;
  filename: string;
  index: number;
  of: number;
  bytes: number;
}

/**
 * Materialise a single part as a zip Blob. Only one part exists in memory at a
 * time; the caller downloads it, releases it, then asks for the next.
 */
export async function buildPart(
  plan: ArchivePlan,
  partIndex: number,
  stateBundle: unknown,
  onProgress?: (done: number, total: number) => void,
): Promise<BuiltPart> {
  const part = plan.parts[partIndex - 1];
  if (!part) throw new Error(`No part ${partIndex} in this plan`);

  const stamp = new Date().toISOString().slice(0, 10);
  const base = plan.mode === 'state'
    ? `locai-library-state_${stamp}`
    : plan.mode === 'records'
    ? `locai-archive_${stamp}_records-only`
    : plan.mode === 'incremental'
      ? `locai-archive_${stamp}_since-${new Date(plan.sinceTs).toISOString().slice(0, 10)}`
      : `locai-archive_${stamp}_full`;
  const filename = plan.parts.length > 1
    ? `${base}_part${part.index}of${plan.parts.length}.zip`
    : `${base}.zip`;

  const files: Array<{ name: string; data: Uint8Array }> = [];
  const enc = new TextEncoder();
  const records: unknown[] = [];
  const idSet = new Set(part.ids);
  const inPart = plan.entries.filter(e => idSet.has(e.id));
  const totalAssets = inPart.reduce((n, e) => n + e.assets.length, 0);
  let done = 0;

  for (const entry of inPart) {
    for (const asset of entry.assets) {
      const value = await idbGet(asset.key);
      done++;
      onProgress?.(done, totalAssets);
      if (value === '' || value === undefined || value === null) continue;

      if (asset.tier === 'meta') {
        if (typeof value === 'string') {
          try { records.push(JSON.parse(value)); } catch { records.push({ id: entry.id, raw: value }); }
        }
        continue; // meta rides in records.json, not as a loose file
      }
      if (asset.tier === 'emb') {
        if (typeof value === 'string') files.push({ name: `embeddings/${asset.slug}.json`, data: enc.encode(value) });
        continue;
      }
      if (asset.tier === 'star') {
        if (typeof value === 'string') files.push({ name: `starred/${asset.slug}.json`, data: enc.encode(value) });
        continue;
      }

      const ext = extFor(value, asset.tier);
      const safeSlug = asset.slug.replace(/:/g, '-');
      const data = value instanceof Blob ? await blobToBytes(value) : dataUriToBytes(value);
      files.push({ name: `media/${asset.tier}/${safeSlug}.${ext}`, data });
    }
  }

  files.push({
    name: 'records.json',
    data: enc.encode(JSON.stringify(records, null, 1)),
  });

  const manifest = {
    format: 'locai-archive',
    formatVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    mode: plan.mode,
    ...(plan.setId ? { setId: plan.setId } : {}),
    sinceTs: plan.sinceTs,
    part: part.index,
    parts: plan.parts.length,
    entriesInPart: part.ids.length,
    entriesTotal: plan.entries.length,
    bytesInPart: part.bytes,
    bytesTotal: plan.totalBytes,
  };
  files.push({ name: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 2)) });

  // Prompts, projects, sidebar history and collections are small and belong with
  // the FIRST part, so a single-part export is self-contained and a multi-part
  // one puts them in the file you are guaranteed to have.
  if (part.index === 1) {
    files.push({ name: 'state.json', data: enc.encode(JSON.stringify(stateBundle, null, 2)) });
    files.push({
      name: 'collections.json',
      data: enc.encode(JSON.stringify(plan.collections, null, 2)),
    });
    files.push({
      name: 'chatprojects.json',
      data: enc.encode(JSON.stringify(plan.chatProjects, null, 2)),
    });
    /* v5.5.0.1 — everything else, and a manifest saying what "everything" was
       on the day this was written. The next person asking "does the export
       include X" should be able to answer it by opening the zip. */
    files.push({
      name: 'appstate.json',
      data: enc.encode(JSON.stringify(plan.appState, null, 2)),
    });
    files.push({
      name: 'settings.json',
      data: enc.encode(JSON.stringify(plan.settings, null, 2)),
    });
    const sourceManifest: Array<{ key: string; file: string; mime: string; bytes: number }> = [];
    for (const source of plan.projectSources) {
      const value = await idbGet(source.key);
      if (!(value instanceof Blob)) continue;
      const id = source.key.slice('project-source:'.length).replace(/[^A-Za-z0-9_-]/g, '_');
      const file = `project-sources/${id}.bin`;
      files.push({ name: file, data: await blobToBytes(value) });
      sourceManifest.push({ ...source, file });
    }
    files.push({ name: 'project-sources.json', data: enc.encode(JSON.stringify(sourceManifest, null, 2)) });
    files.push({
      /* ⚠️ v5.5.0.2 — RENAMED. v5.5.0.1 added `MANIFEST.json` beside the
         `manifest.json` this file has written since v3: two names differing only
         in case, in a zip, on a case-insensitive filesystem. One can overwrite
         the other on extraction, which is a coin flip nobody should be running
         during a migration. */
      name: 'inventory.json',
      data: enc.encode(JSON.stringify({
        app: 'LocAI Studio',
        version: APP_VERSION,
        exportedAt: new Date().toISOString(),
        contains: {
          archiveEntries: plan.entries.length,
          collections: plan.collections.length,
          chatProjects: plan.chatProjects.length,
          appStateKeys: plan.appState.length,
          settingsKeys: plan.settings.length,
          projectSourceOriginals: plan.projectSources.length,
        },
        excluded: ['API keys — never exported; re-enter them after importing.', ...(plan.mode === 'state' ? ['Project source originals — choose a records/full export to include them.'] : [])],
        appStateExcludesTiers: HANDLED_FOR_INVENTORY,
        note: 'appstate.json holds every IndexedDB key that is not an archive entry, '
          + 'which includes tiered memory (mem:, mem-prov:). settings.json holds '
          + 'browser-local preferences: notes, stances, board layouts, prompts.',
      }, null, 2)),
    });
  }

  const blob = createZip(files);
  return { blob, filename, index: part.index, of: plan.parts.length, bytes: blob.size };
}

// ── Reading a backup back in ─────────────────────────────────────────────────
// Our own exports are STORE-only (method 0), but this reader is also what the
// Projects file drop uses, and a zip made by Finder, Windows or `zip` is almost
// always DEFLATE (method 8). v3.9.6 adds inflate via the browser's own
// DecompressionStream, so "drop a zip of your code into a project" actually
// works on real-world archives instead of reporting "no text files inside".

interface ZipFile { name: string; data: Uint8Array }

/** Raw DEFLATE via the platform. No dependency, and Safari has had it since 16.4. */
/** v6.8.6.5 Gate 3 (DOC02, DOCX path): thrown when an entry's ACTUAL expanded bytes pass the caller's budget. */
export class ZipLimitError extends Error {}

async function inflateRaw(data: Uint8Array, maxBytes = Infinity, signal?: AbortSignal): Promise<Uint8Array> {
  const DS = (globalThis as { DecompressionStream?: typeof DecompressionStream }).DecompressionStream;
  if (!DS) throw new Error('This browser cannot decompress zip entries (no DecompressionStream)');
  // Copy out of the shared buffer — a subarray view would pin the whole zip.
  const stream = new Blob([new Uint8Array(data)]).stream().pipeThrough(new DS('deflate-raw'));
  if (maxBytes === Infinity && !signal) return new Uint8Array(await new Response(stream).arrayBuffer());
  // Count what is really emitted (declared sizes are not trusted) and stop as soon as the budget is passed.
  const reader = stream.getReader();
  const parts: Uint8Array[] = []; let total = 0;
  try {
    for (;;) {
      if (signal?.aborted) throw new ZipLimitError('cancelled');
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) throw new ZipLimitError(`expands past ${maxBytes.toLocaleString()} bytes`);
      parts.push(value);
    }
  } catch (e) { await reader.cancel().catch(() => undefined); throw e; }
  const out = new Uint8Array(total); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Caller-specific reading: which entries to expand at all, and how many expanded bytes are allowed. */
export interface ZipReadOptions { select?: (name: string) => boolean; maxEntryBytes?: number; maxTotalBytes?: number; signal?: AbortSignal }

/** v6.8.6.5 Gate 2 (B03): an entry the reader could not read, and why. */
export interface ZipEntryFailure { name: string; reason: 'corrupt' | 'unsupported-method' | 'over-limit' }
export interface ZipReadResult { files: ZipFile[]; failures: ZipEntryFailure[]; /** The central directory ended early: later entries were never seen. */ partial: boolean; declared: number }

/** Every entry the archive declares, with the ones that could not be read named (never dropped silently). */
export async function readZipDetailed(blob: Blob, opts: ZipReadOptions = {}): Promise<ZipReadResult> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  const dv = new DataView(buf.buffer);

  // Locate End Of Central Directory (scan back over the max comment length).
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 22 - 65535; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Not a zip file (no end-of-central-directory record)');

  const count = dv.getUint16(eocd + 10, true);
  let ptr = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out: ZipFile[] = [];
  const failures: ZipEntryFailure[] = [];
  let seen = 0, expanded = 0;
  const entryMax = opts.maxEntryBytes ?? Infinity, totalMax = opts.maxTotalBytes ?? Infinity;

  for (let i = 0; i < count; i++) {
    if (dv.getUint32(ptr, true) !== 0x02014b50) break;
    seen++;
    const ptr0 = ptr;
    const method = dv.getUint16(ptr + 10, true);
    const size = dv.getUint32(ptr + 24, true);
    const nameLen = dv.getUint16(ptr + 28, true);
    const extraLen = dv.getUint16(ptr + 30, true);
    const commentLen = dv.getUint16(ptr + 32, true);
    const localOff = dv.getUint32(ptr + 42, true);
    const name = dec.decode(buf.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (opts.select && !opts.select(name)) continue;   // never expanded (DOC02: filter BEFORE expansion)
    if (opts.signal?.aborted) throw new ZipLimitError('cancelled');
    const lNameLen = dv.getUint16(localOff + 26, true);
    const lExtraLen = dv.getUint16(localOff + 28, true);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const room = Math.min(entryMax, totalMax - expanded);

    if (method === 0) {
      if (size > room) { failures.push({ name, reason: 'over-limit' }); continue; }
      out.push({ name, data: buf.subarray(start, start + size) }); expanded += size;
    } else if (method === 8) {
      const compSize = dv.getUint32(ptr0 + 20, true);
      try {
        const data = await inflateRaw(buf.subarray(start, start + compSize), room, opts.signal);
        out.push({ name, data }); expanded += data.length;
      } catch (e) {
        if (e instanceof ZipLimitError && e.message === 'cancelled') throw e;
        failures.push({ name, reason: e instanceof ZipLimitError ? 'over-limit' : 'corrupt' });
      }
    } else {
      failures.push({ name, reason: 'unsupported-method' });
    }
  }
  return { files: out, failures, partial: seen < count, declared: count };
}

/** The readable entries only (Projects, DOCX and artifact callers). Restore uses `readZipDetailed`. */
export async function readZip(blob: Blob): Promise<ZipFile[]> {
  return (await readZipDetailed(blob)).files;
}

function bytesToDataUri(data: Uint8Array, ext: string): string {
  const mime =
    ext === 'png' ? 'image/png' :
    ext === 'webp' ? 'image/webp' :
    ext === 'gif' ? 'image/gif' :
    ext === 'mp4' ? 'video/mp4' :
    ext === 'webm' ? 'video/webm' :
    ext === 'mov' ? 'video/quicktime' :
    'image/jpeg';
  let bin = '';
  const CH = 0x8000; // chunked to avoid blowing the argument limit on large files
  for (let i = 0; i < data.length; i += CH) {
    bin += String.fromCharCode(...data.subarray(i, i + CH));
  }
  return `data:${mime};base64,${btoa(bin)}`;
}

export interface ImportResult {
  entries: number;
  media: number;
  collections: number;
  part: number;
  parts: number;
  mode: string;
  state?: unknown;
  /**
   * ⚠️ v5.5.0.2 — WHAT THIS FILE ACTUALLY CONTAINED AND WHAT WAS RESTORED.
   *
   * Ty imported a full backup, some of it arrived and some did not, and there
   * was no way to tell which — the import reported a count of entries and
   * nothing about memory, settings or app state. Worse, re-importing the same
   * part twice was silent, so a mistake looked like the app breaking.
   * Every bucket is reported whether or not it was present. "memory: 0" and
   * "memory: absent" are different sentences and the second one is the answer
   * to "why didn't my memory come back".
   */
  restored: {
    appStateKeys: number;
    settingsKeys: number;
    memoryFiles: number;
    chatProjects: number;
    projectSourceOriginals?: number;
  };
  /** Buckets the zip did not carry at all — usually an export from an older
   *  build than the importer. */
  absent: string[];
  /** v5.5.0.2 — the file's own name, so the UI can say what was last taken. */
  sourceName?: string;
  /** v5.5.0.3 — buckets or files that were present and could NOT be restored,
   *  each with the error. Everything else in the part still landed. */
  failed: string[];
  /** v6.8.6.5 Gate 2 (B01): sha256 of the part's bytes, the identity a duplicate check uses. */
  digest: string;
  /** v6.8.6.5 Gate 2 (B04): the export's set id; absent in exports from before v6.8.6.5. */
  setId?: string;
  /** v6.8.6.5 Gate 2 (B03): the zip's directory ended early; some entries were never seen. */
  partialRead: boolean;
  /** v6.8.6.5 Gate 2 (B04): state buckets are written only into part 1. Later parts never carry them. */
  carriesStateBuckets: boolean;
}

/** v6.8.6.5 Gate 2 (B01/B03): what a part contains, read without writing anything. */
export interface InspectedPart {
  manifest: { format?: string; part?: number; parts?: number; mode?: string; setId?: string; exportedAt?: string };
  digest: string;
  files: ZipFile[];
  entryFailures: ZipEntryFailure[];
  partialRead: boolean;
}

/** Read-only inspection: the manifest, the content digest and every unreadable entry. Never writes. */
export async function inspectArchivePart(blob: Blob): Promise<InspectedPart> {
  const read = await readZipDetailed(blob);
  const dec = new TextDecoder();
  const manifestFile = read.files.find(f => f.name === 'manifest.json');
  if (!manifestFile) throw new Error('Not a LocAI archive — manifest.json is missing');
  const manifest = JSON.parse(dec.decode(manifestFile.data)) as InspectedPart['manifest'];
  if (manifest.format !== 'locai-archive') throw new Error('Not a LocAI archive backup');
  const hash = await crypto.subtle.digest('SHA-256', new Uint8Array(await blob.arrayBuffer()));
  const digest = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  return { manifest, digest, files: read.files, entryFailures: read.failures, partialRead: read.partial };
}

/** How a restore writes. Every write must REJECT when it did not land (B02); a count rises only after it resolves. */
export interface RestoreWriter { put(key: string, value: string | Blob): Promise<void>; setLocal(key: string, value: string): void }
export const strictRestoreWriter: RestoreWriter = {
  put: (key, value) => idbPutStrict(key, value),
  setLocal: (key, value) => localStorage.setItem(key, value),
};

/**
 * Restore one part into IndexedDB. Idempotent by key, so parts may be imported
 * in any order. Duplicate handling happens BEFORE this is called (`admitPart`).
 */
export async function importArchivePart(
  blob: Blob,
  onProgress?: (done: number, total: number) => void,
  writer: RestoreWriter = strictRestoreWriter,
): Promise<ImportResult> {
  return restoreInspectedPart(await inspectArchivePart(blob), onProgress, writer);
}

export async function restoreInspectedPart(
  inspected: InspectedPart,
  onProgress?: (done: number, total: number) => void,
  writer: RestoreWriter = strictRestoreWriter,
): Promise<ImportResult> {
  const { manifest, files } = inspected;
  const byName = new Map(files.map(f => [f.name, f]));
  const dec = new TextDecoder();
  const idbPut = writer.put;

  let entries = 0, media = 0, collections = 0;
  const total = files.length;
  let done = 0;
  /* ⚠️ v5.5.0.3 — EVERY BUCKET IS ISOLATED, AND MEDIA GOES FIRST.
     The old order was records → projects → appstate → settings → collections →
     media, with no try/catch between them. One unparseable appstate.json (see
     planExport) threw after the records were written and before the media loop
     ran, so the failure looked like "the newest entries have no thumbnails" and
     the collections and memory that came AFTER it were never even attempted.
     Now: a bucket that fails is named in `failed`, the rest still restore, and
     media — the only bucket that cannot be re-exported cheaply — is written
     before anything that can throw. Re-importing the SAME broken part 1 with
     this build recovers its media. */
  const failed: string[] = inspected.entryFailures.map(f => `${f.name}: ${f.reason === 'corrupt' ? 'could not be read (damaged entry), not restored' : 'uses a compression LocAI cannot read, not restored'}`);
  if (inspected.partialRead) failed.push('the backup file ends early: some entries were never read');
  const bucket = async (name: string, label: string, fn: () => Promise<void>) => {
    try { await fn(); } catch (e) {
      failed.push(`${label} (${name}): ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const parseRows = (f: ZipFile) =>
    JSON.parse(dec.decode(f.data)) as Array<{ key: string; value: string }>;

  // 1. Media, embeddings, stars — per file, so one bad file costs one file.
  for (const f of files) {
    try {
      if (f.name.startsWith('media/')) {
        const [, tier, file] = f.name.split('/');
        const dot = file.lastIndexOf('.');
        const slug = file.slice(0, dot).replace(/-(\d+)$/, ':$1');
        const ext = file.slice(dot + 1);
        const key = `${tier}:${slug}`;
        // Video is stored as a Blob (that is what the tier chain expects and what
        // eviction exempts); images go back as data: URIs.
        if (ext === 'mp4' || ext === 'webm' || ext === 'mov') {
          const mime = ext === 'mp4' ? 'video/mp4' : ext === 'webm' ? 'video/webm' : 'video/quicktime';
          // Copy out of the shared buffer — subarray views keep the whole zip alive.
          await idbPut(key, new Blob([new Uint8Array(f.data)], { type: mime }));
        } else {
          await idbPut(key, bytesToDataUri(f.data, ext));
        }
        media++;
      } else if (f.name.startsWith('embeddings/')) {
        const id = f.name.slice('embeddings/'.length).replace(/\.json$/, '');
        await idbPut(`emb:${id}`, dec.decode(f.data));
      } else if (f.name.startsWith('starred/')) {
        const id = f.name.slice('starred/'.length).replace(/\.json$/, '');
        await idbPut(`star:${id}`, dec.decode(f.data));
      }
    } catch (e) {
      failed.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
    }
    done++;
    onProgress?.(done, total);
  }

  // 2. Records (meta) — the index the Gallery reads.
  const recordsFile = byName.get('records.json');
  if (recordsFile) await bucket('records.json', 'records', async () => {
    const recs = JSON.parse(dec.decode(recordsFile.data)) as Array<{ id?: string }>;
    for (const r of recs) {
      if (!r?.id) continue;
      await idbPut(`meta:${r.id}`, JSON.stringify(r));
      entries++;
    }
  });

  // 3. Part-1 buckets, each on its own.
  let restoredProjects = 0;
  const projFile = byName.get('chatprojects.json');
  if (projFile) await bucket('chatprojects.json', 'projects and roundtables', async () => {
    for (const r of parseRows(projFile)) {
      if (r?.key?.startsWith('chatproj:')) { await idbPut(r.key, r.value); restoredProjects += 1; }
    }
  });

  let restoredProjectSources = 0;
  const sourceManifest = byName.get('project-sources.json');
  if (sourceManifest) await bucket('project-sources.json', 'Project source originals', async () => {
    const rows = JSON.parse(dec.decode(sourceManifest.data)) as Array<{ key?: string; file?: string; mime?: string }>;
    for (const row of rows) {
      if (!row.key?.startsWith('project-source:') || !row.file) continue;
      const entry = byName.get(row.file);
      if (!entry) throw new Error(`Missing ${row.file}`);
      await idbPut(row.key, new Blob([new Uint8Array(entry.data)], { type: row.mime || 'application/octet-stream' }));
      restoredProjectSources += 1;
    }
  });

  let restoredAppState = 0;
  let restoredMemory = 0;
  const appStateFile = byName.get('appstate.json');
  if (appStateFile) await bucket('appstate.json', 'app state (memory, references)', async () => {
    for (const r of parseRows(appStateFile)) {
      if (r?.key && typeof r.value === 'string') {
        await idbPut(r.key, r.value);
        restoredAppState += 1;
        if (r.key.startsWith('mem:')) restoredMemory += 1;
      }
    }
  });

  let restoredSettings = 0;
  const settingsFile = byName.get('settings.json');
  if (settingsFile) await bucket('settings.json', 'settings', async () => {
    for (const r of parseRows(settingsFile)) {
      // Belt and braces: the export excludes secrets, and the import refuses
      // them too, in case an older or hand-edited zip carries one.
      if (r?.key && !isSecretKeyName(r.key) && typeof r.value === 'string' && !looksLikeSecretValue(r.value)) {
        try {
          writer.setLocal(r.key, r.value); restoredSettings += 1;
          if (r.key === HISTORY_KEY) await writer.put(GALLERY_FILING_KEY, filingAfterRestoredList(await idbGet(GALLERY_FILING_KEY)));
        } catch (e) { failed.push(`setting ${r.key}: ${e instanceof Error ? e.message : String(e)}`); }
      }
    }
  });

  const collFile = byName.get('collections.json');
  if (collFile) await bucket('collections.json', 'collections and favourites', async () => {
    for (const c of parseRows(collFile)) {
      if (c?.key?.startsWith('coll:')) { await idbPut(c.key, c.value); collections++; }
    }
  });

  const stateFile = byName.get('state.json');
  let state: unknown = undefined;
  if (stateFile) {
    try { state = JSON.parse(dec.decode(stateFile.data)); }
    catch (e) { failed.push(`sidebar state (state.json): ${e instanceof Error ? e.message : String(e)}`); }
  }

  /* v6.8.6.5 Gate 2 (B03/B04): a bucket is "absent" only when this part was meant to carry it (part 1) and its entry
     is neither present nor unreadable. A damaged entry is reported in `failed`, never as "not in the backup". */
  const carriesStateBuckets = (manifest.part ?? 1) === 1;
  const unreadable = new Set(inspected.entryFailures.map(f => f.name));
  const absent: string[] = [];
  if (carriesStateBuckets) {
    for (const [file, label] of STATE_BUCKETS) if (!byName.get(file) && !unreadable.has(file)) absent.push(label);
  }

  return {
    entries, media, collections,
    part: manifest.part ?? 1,
    parts: manifest.parts ?? 1,
    mode: manifest.mode ?? 'full',
    state,
    restored: {
      appStateKeys: restoredAppState,
      settingsKeys: restoredSettings,
      memoryFiles: restoredMemory,
      chatProjects: restoredProjects,
      projectSourceOriginals: restoredProjectSources,
    },
    absent,
    failed,
    digest: inspected.digest,
    ...(manifest.setId ? { setId: manifest.setId } : {}),
    partialRead: inspected.partialRead,
    carriesStateBuckets,
  };
}

const STATE_BUCKETS: ReadonlyArray<readonly [string, string]> = [
  ['appstate.json', 'app state (memory, embeddings, references)'],
  ['settings.json', 'settings (notes, stances, layouts, spend)'],
  ['collections.json', 'collections and favourites'],
  ['chatprojects.json', 'projects and roundtables'],
];

/* ── v6.8.6.5 Gate 2 — restore a selection honestly (B01, B04) ───────────────────────────────────────────────────────── */

/** A part restored completely in this session (no failures). An attempted-but-failed part stays retryable. */
export interface CompletedPart { digest: string; mode: string; part: number; parts: number; setId?: string; fileName: string }

export type Admission = { action: 'restore' } | { action: 'skip'; reason: string } | { action: 'refuse'; reason: string };

/** Decide BEFORE any write. Identical bytes are skipped; the same part number of a DIFFERENT backup is refused. */
export function admitPart(done: readonly CompletedPart[], inspected: InspectedPart, fileName: string): Admission {
  const m = inspected.manifest;
  const tag = `${m.mode ?? 'full'} ${m.part ?? 1}/${m.parts ?? 1}`;
  const same = done.find(d => d.digest === inspected.digest);
  if (same) return { action: 'skip', reason: `${fileName} is the same file as ${same.fileName} (part ${tag}), already restored; nothing was written again` };
  const clash = done.find(d => d.mode === (m.mode ?? 'full') && d.part === (m.part ?? 1) && d.parts === (m.parts ?? 1) && (d.setId !== undefined && m.setId !== undefined ? d.setId !== m.setId : true));
  if (clash) return { action: 'refuse', reason: `${fileName} is part ${tag} of a different backup than ${clash.fileName}; nothing from it was written. Restore one backup at a time.` };
  return { action: 'restore' };
}

export interface RestoreSummary {
  entries: number; media: number; collections: number; memoryFiles: number; appStateKeys: number; settingsKeys: number;
  restoredFiles: string[]; skipped: string[]; refused: string[]; failed: string[];
  /** Parts of a set that were expected and not restored, named ("part 2 of 3 (full)"). */
  missingParts: string[];
  /** State buckets part 1 should have carried and did not (an older export). Only judged when part 1 was restored. */
  absent: string[];
  /** Part 1 (which carries settings, memory, projects and collections) was not among the restored parts. */
  part1Missing: boolean;
  completed: CompletedPart[];
  stateToApply: unknown[];
}

/**
 * Restore a selection of backup files, in name order. Inspection is read-only; duplicates and clashes are decided
 * before the first write (B01); counts include committed writes only (B02); unreadable entries are named (B03); and
 * completeness is judged across the set, not per part (B04).
 */
export async function restoreArchiveFiles(
  files: ReadonlyArray<{ name: string; blob: Blob }>,
  alreadyDone: readonly CompletedPart[] = [],
  opts: { writer?: RestoreWriter; onFile?: (name: string) => void; onProgress?: (done: number, total: number) => void } = {},
): Promise<RestoreSummary> {
  const s: RestoreSummary = { entries: 0, media: 0, collections: 0, memoryFiles: 0, appStateKeys: 0, settingsKeys: 0, restoredFiles: [], skipped: [], refused: [], failed: [], missingParts: [], absent: [], part1Missing: false, completed: [...alreadyDone], stateToApply: [] };
  const attempted: Array<{ mode: string; part: number; parts: number; setId?: string; absent: string[] }> = [];
  for (const f of [...files].sort((a, b) => a.name.localeCompare(b.name))) {
    opts.onFile?.(f.name);
    let inspected: InspectedPart;
    try { inspected = await inspectArchivePart(f.blob); }
    catch (e) { s.failed.push(`${f.name} → ${e instanceof Error ? e.message : String(e)}`); continue; }
    const admission = admitPart(s.completed, inspected, f.name);
    if (admission.action === 'skip') { s.skipped.push(admission.reason); continue; }
    if (admission.action === 'refuse') { s.refused.push(admission.reason); continue; }
    const res = await restoreInspectedPart(inspected, opts.onProgress, opts.writer);
    for (const x of res.failed) s.failed.push(`${f.name} → ${x}`);
    s.entries += res.entries; s.media += res.media; s.collections += res.collections;
    s.appStateKeys += res.restored.appStateKeys; s.settingsKeys += res.restored.settingsKeys; s.memoryFiles += res.restored.memoryFiles;
    s.restoredFiles.push(`${f.name} · part ${res.mode} ${res.part}/${res.parts}`);
    if (res.state !== undefined) s.stateToApply.push(res.state);
    attempted.push({ mode: res.mode, part: res.part, parts: res.parts, setId: res.setId, absent: res.absent });
    if (!res.failed.length) s.completed.push({ digest: res.digest, mode: res.mode, part: res.part, parts: res.parts, ...(res.setId ? { setId: res.setId } : {}), fileName: f.name });
  }
  // Completeness across the set: every part number 1..parts of each (mode, parts, set) seen in this session.
  const sets = new Map<string, { mode: string; parts: number; have: Set<number> }>();
  for (const p of [...s.completed, ...attempted]) {
    const k = `${p.mode}|${p.parts}|${p.setId ?? 'legacy'}`;
    const e = sets.get(k) ?? { mode: p.mode, parts: p.parts, have: new Set<number>() };
    e.have.add(p.part); sets.set(k, e);
  }
  for (const e of sets.values()) for (let i = 1; i <= e.parts; i++) if (!e.have.has(i)) s.missingParts.push(`part ${i} of ${e.parts} (${e.mode})`);
  const part1 = attempted.filter(p => p.part === 1);
  s.part1Missing = attempted.length > 0 && !part1.length && !s.completed.some(p => p.part === 1);
  s.absent = [...new Set(part1.flatMap(p => p.absent))];
  return s;
}
