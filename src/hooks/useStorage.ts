import React, { useState, useEffect } from 'react';
import type { SavedSystemPrompt } from '../types';
import type { HistoryEntry, SavedPrompt, GenerationMode } from '../types';
import { idbPut, idbGet, idbDelete, idbKeys, makeThumbnail, idbKeyOut, idbKeyIn } from '../utils/idb';
import { HISTORY_KEY, beginFiling, fileRecentList, fileRecord, isRemoved, removeGalleryItems, subscribeGalleryRemovals } from '../utils/galleryRecords';
import { vaultKeyFor } from '../utils/vaultClient';   // v6.8.8.13 s3 (Gate B2)

const API_KEY_COOKIE = 'xai_api_key';
const SYSTEM_PROMPTS_KEY = 'grok_studio_system_prompts';
const PROMPTS_KEY = 'grok_studio_prompts';
const MAX_HISTORY = 50;
/** Modes whose output is a video clip — used by eviction and the load tier chain. */
export const VIDEO_MODES_GLOBAL = ['image-to-video', 'text-to-video', 'video-edit', 'video-extend', 'reference-to-video'];

// ── API key in cookie ─────────────────────────────────────────────────────────

/** xAI's key: LocAI Vault's mark when the Mac's Keychain has it (utils/vaultClient.ts), else this browser's cookie. */
export function getApiKey(): string { return vaultKeyFor('xai') || readApiKeyCookie(); }
/** The key this browser itself holds, whatever the Keychain has; '' where there is no browser (TIA Home). */
export function readApiKeyCookie(): string {
  const match = (typeof document === 'undefined' ? '' : document.cookie ?? '').match(new RegExp(`${API_KEY_COOKIE}=([^;]+)`));
  return match ? decodeURIComponent(match[1]) : '';
}

export function setApiKey(key: string) {
  document.cookie = `${API_KEY_COOKIE}=${encodeURIComponent(key)}; path=/; max-age=${60 * 60 * 24 * 30}; SameSite=Strict`;
}

export function clearApiKey() {
  document.cookie = `${API_KEY_COOKIE}=; path=/; max-age=0`;
}

// ── History (persistent across sessions, per-mode filterable) ─────────────────

/** `readable: false` is not an empty list: nothing may be filed from it, taken for filed, or saved over it. */
function loadHistory(): { entries: HistoryEntry[]; readable: boolean } {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? { entries: list as HistoryEntry[], readable: true } : { entries: [], readable: false };
  } catch { return { entries: [], readable: false }; }
}

/** The Gallery's record of an entry.
 *  v3.9.1: THIS OBJECT IS A WHITELIST. A field that is not named here does not reach the archive, however carefully the
 *  generating page set it, and lives only until the next reload. That dropped negativePrompt and settings for four
 *  versions (a prompt without its parameters is a note, not a recipe), then the seed lab's grid fields. Keep it in
 *  lock-step with HistoryEntry. v6.8.8.13: the one list for a new item, an import and the old Recent list. */
function archiveMeta(e: HistoryEntry, stored = { video: !!e.inputVideoUrl, audio: !!e.inputAudioUrl }) {
  return {
    id: e.id, mode: e.mode, prompt: e.prompt,
    model: e.model, aspectRatio: e.aspectRatio,
    imageResolution: e.imageResolution, count: e.count,
    duration: e.duration, resolution: e.resolution,
    timestamp: e.timestamp, estimatedCost: e.estimatedCost,
    inputCount: (e.inputImageUrls?.length ?? (e.inputImageUrl ? 1 : 0)),
    provider: e.provider ?? 'xai', // provider-neutral posture: every record declares its origin
    negativePrompt: e.negativePrompt, settings: e.settings,
    // Pre-designated at generation time, so a themed run files itself.
    collections: e.collections?.length ? e.collections : undefined,
    gridId: e.gridId, gridCoordinate: e.gridCoordinate,
    compareId: e.compareId, compareRole: e.compareRole,
    resultSetId: e.resultSetId, resultSetIndex: e.resultSetIndex, resultSetCount: e.resultSetCount,
    originSurface: e.originSurface, referenceSets: e.referenceSets,
    providerRecipe: e.providerRecipe,
    editSessionId: e.editSessionId, editParentId: e.editParentId, editSequence: e.editSequence,
    editSessionTitle: e.editSessionTitle, editReferenceCollectionId: e.editReferenceCollectionId,
    referenceCollectionId: e.referenceCollectionId, referenceGuidance: e.referenceGuidance,
    voiceIds: e.voiceIds, imageQuality: e.imageQuality,
    videoComposition: e.videoComposition, videoInputRoles: e.videoInputRoles,
    generateAudio: e.generateAudio, videoContinuationOf: e.videoContinuationOf,
    hasInputVideo: stored.video || undefined,
    hasInputAudio: stored.audio || undefined,
  };
}
const archiveRow = (e: HistoryEntry) => ({
  id: e.id, meta: JSON.stringify(archiveMeta(e)),
  ...(e.thumbnailUrl?.startsWith('data:') ? { thumb: e.thumbnailUrl } : {}),
});

export function useHistory() {
  const [boot] = useState(loadHistory);
  const [history, setHistory] = useState<HistoryEntry[]>(boot.entries);
  /** The entries this start found on the list, with any small picture stored inside it, until the Gallery has them all.
   *  While an id is here the list may be its only copy: it is neither cut off at the cap nor saved without its picture. */
  const unfiled = React.useRef<Map<string, string> | null>(null);
  unfiled.current ??= new Map(boot.entries.filter(e => e?.id).map(e => [e.id, e.thumbnailUrl?.startsWith('data:') ? e.thumbnailUrl : '']));

  // Persist METADATA ONLY to localStorage (~1KB/entry — quota failure is
  // effectively impossible). All image data lives in IndexedDB: thumbnails at
  // thumb:<id>, previews at prev:<id>, full-res at out:/in:. The old version
  // saved raw thumbnails here; large legacy thumbs could blow the ~5MB quota,
  // every fallback ALSO kept the thumbnails, and the last resort DELETED the
  // whole history key — which is why the sidebar "de-populated" after the next
  // reload. Data-URI fields are stripped; small remote URLs are kept.
  useEffect(() => {
    if (!boot.readable && history === boot.entries) return;   // nothing new yet: never save an empty list over one that would not read
    const stripDataUri = (v?: string) => (v && v.startsWith('data:') ? '' : (v ?? ''));
    const slim = (pictures: Map<string, string>) => JSON.stringify(history.map(entry => ({
      ...entry,
      outputUrl: stripDataUri(entry.outputUrl),
      inputImageUrl: '',
      inputImageUrls: entry.inputImageUrls ? entry.inputImageUrls.map(() => '') : undefined,
      thumbnailUrl: pictures.get(entry.id) ?? '',
      lastFrameUrl: '',
    })));
    try {
      try { localStorage.setItem(HISTORY_KEY, slim(unfiled.current!)); }
      catch { localStorage.setItem(HISTORY_KEY, slim(new Map())); }   // no room for the old pictures too: the entries come first
    } catch (e) {
      // Never delete the key — a failed save just means the last snapshot stays.
      console.warn('[history] localStorage save failed (metadata only!):', e);
    }
  }, [history, boot]);

  // What the owner deletes or wipes in the Gallery, here or in another tab, leaves this list too. The list is saved on
  // every change, so an entry kept here would be written back over the delete.
  useEffect(() => subscribeGalleryRemovals(r =>
    setHistory(prev => prev.some(e => isRemoved(r, e.id)) ? prev.filter(e => !isRemoved(r, e.id)) : prev)), []);

  // On startup, re-attach thumbnails from IndexedDB (thumb:<id>) to the metadata
  // loaded above. This also heals histories whose thumbnails were stripped by the
  // old quota fallbacks.
  const hydratedRef = React.useRef(false);
  useEffect(() => {
    if (hydratedRef.current) return;
    hydratedRef.current = true;
    void (async () => {
      const missing = history.filter(e => !e.thumbnailUrl);
      if (missing.length === 0) return;
      const loaded = await Promise.all(missing.map(e => idbGet(`thumb:${e.id}`)));
      const byId = new Map<string, string>();
      missing.forEach((e, i) => {
        const v = loaded[i];
        if (typeof v === 'string' && v) byId.set(e.id, v);
      });
      if (byId.size === 0) return;
      setHistory(prev => prev.map(e => byId.has(e.id) ? { ...e, thumbnailUrl: byId.get(e.id)! } : e));
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offload an entry's full-resolution base64 images to IndexedDB, then slim the
  // in-memory copy down to a small thumbnail. This keeps the JS heap small (the
  // main crash cause) while full images remain available on demand via loadFull().
  async function offloadEntry(entry: HistoryEntry) {
    const begun = beginFiling(entry.id).catch(() => { /* the store is unavailable: filing below says so */ });
    // v3.2.4: was strictly 'data:image'. A backend that serves a PNG as
    // application/octet-stream produced a data URI that matched NOTHING — so
    // out:, prev: and thumb: were all skipped and the Gallery card came up
    // blank while the image sat in memory perfectly intact. Any non-video data
    // URI is treated as a still image, because we are holding the bytes either
    // way and a blank card is the one outcome with no upside.
    // v3.5.5: blob: image URLs (object URLs) were never persisted — Gallery cards
    // showed "?" after reload. Convert blob: → data: before the data: check so
    // Gemini (and any future provider that hands back object URLs) archives correctly.
    if (entry.outputUrl?.startsWith('blob:')) {
      try {
        const res = await fetch(entry.outputUrl);
        const blob = await res.blob();
        if (blob.type.startsWith('image/') || !blob.type.startsWith('video/')) {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(String(r.result));
            r.onerror = () => reject(r.error);
            r.readAsDataURL(blob);
          });
          entry = { ...entry, outputUrl: dataUrl, thumbnailUrl: entry.thumbnailUrl?.startsWith('blob:') ? dataUrl : (entry.thumbnailUrl || dataUrl) };
        }
      } catch (e) {
        console.warn('[history] blob→data conversion failed:', e);
      }
    }
    const isDataVideoEarly = !!entry.outputUrl && entry.outputUrl.startsWith('data:video');
    const isImageOutput = !!entry.outputUrl
      && entry.outputUrl.startsWith('data:')
      && !isDataVideoEarly;
    const isImageInput = !!entry.inputImageUrl && entry.inputImageUrl.startsWith('data:image');
    // Video outputs are remote CDN URLs that expire in ~30 minutes. Persist the
    // clip locally as a Blob (fetched while the URL is still fresh) so video
    // history keeps playing after expiry — the same durability images get.
    const VIDEO_MODES = ['image-to-video', 'text-to-video', 'video-edit', 'video-extend', 'reference-to-video'];
    // v3.0: also covers data:video outputs — Sora hands back a data URI, which
    // matched neither branch, so GPT video clips were never persisted at all.
    const isRemoteVideo = !!entry.outputUrl && /^https?:\/\//.test(entry.outputUrl) && VIDEO_MODES.includes(entry.mode);
    const isDataVideo = !!entry.outputUrl && entry.outputUrl.startsWith('data:video');
    const isVideoOutput = isRemoteVideo || isDataVideo;
    const isVideoInput = !!entry.inputVideoUrl && (/^(https?:|blob:)/.test(entry.inputVideoUrl) || entry.inputVideoUrl.startsWith('data:video'));
    const isAudioInput = !!entry.inputAudioUrl && (/^(https?:|blob:)/.test(entry.inputAudioUrl) || entry.inputAudioUrl.startsWith('data:audio'));
    try {
      const puts: Promise<void>[] = [];
      if (isImageOutput) puts.push(idbPut(idbKeyOut(entry.id), entry.outputUrl));
      if (isImageInput) puts.push(idbPut(idbKeyIn(entry.id), entry.inputImageUrl!));
      if (isVideoInput) {
        puts.push((async () => {
          try {
            const proxied = entry.inputVideoUrl!.startsWith('https://vidgen.x.ai')
              ? entry.inputVideoUrl!.replace('https://vidgen.x.ai', '/xai-cdn')
              : entry.inputVideoUrl!;
            const res = await fetch(proxied);
            if (res.ok) await idbPut(idbKeyIn(entry.id), await res.blob());
          } catch (e) {
            console.warn('[history] input video persist failed:', e);
          }
        })());
      }
      if (isAudioInput) {
        puts.push((async () => {
          try {
            const res = await fetch(entry.inputAudioUrl!);
            if (res.ok) await idbPut(`audio:${entry.id}`, await res.blob());
          } catch (e) {
            console.warn('[history] input audio persist failed:', e);
          }
        })());
      }
      if (isVideoOutput) {
        puts.push((async () => {
          try {
            const proxied = entry.outputUrl.startsWith('https://vidgen.x.ai')
              ? entry.outputUrl.replace('https://vidgen.x.ai', '/xai-cdn')
              : entry.outputUrl;
            // fetch() reads data: URIs too, so one path covers both providers.
            const res = await fetch(proxied);
            if (res.ok) await idbPut(idbKeyOut(entry.id), await res.blob());
          } catch (e) {
            console.warn('[history] video persist failed (clip will expire with its URL):', e);
          }
        })());
      }
      // Multi-image inputs: store EACH source at in:<id>:<idx> so redo/welcome-card
      // can restore all of them (previously only the first survived). The in-memory
      // array is slimmed to empty strings — length preserved so we know the count.
      const multiInputs = (entry.inputImageUrls ?? []).filter(u => u && u.startsWith('data:image'));
      multiInputs.forEach((uri, i) => puts.push(idbPut(`${idbKeyIn(entry.id)}:${i}`, uri)));

      await Promise.all(puts);

      // Always derive a SMALL thumbnail for the in-memory copy. Previously a full
      // JPEG output passed the "is jpeg" check and was kept at full size in memory,
      // defeating the whole point and keeping the heap large. makeThumbnail downscales
      // to ~240px; the full-resolution original stays in IndexedDB (loaded on demand).
      // 480px: crisp on Retina gallery cards; lives in IDB (thumb:) + in-memory
      // only — localStorage no longer stores any image data, so size is safe.
      let thumb = '';
      // v2.9.9: for VIDEO entries the source image is never acceptable card art.
      // Captured frame if we have one; otherwise leave the archive thumb EMPTY —
      // the sidebar's lazy capture heals it via updateThumbnail's idbPut, and an
      // empty placeholder beats confidently showing the wrong image.
      if (isVideoOutput || VIDEO_MODES.includes(entry.mode)) {
        thumb = entry.thumbnailUrl?.startsWith('data:') ? entry.thumbnailUrl : '';
      }
      else if (isImageOutput) thumb = await makeThumbnail(entry.outputUrl, 480, 0.72);
      else if (isImageInput) thumb = await makeThumbnail(entry.inputImageUrl!, 480, 0.72);
      else thumb = entry.thumbnailUrl || '';

      // Preview tier (archive-class, ~640px): full-resolution images are evicted
      // once an entry ages past the 50-entry cap, but these mid-size previews are
      // kept permanently — so send-to, redo, and the lightbox degrade to a usable
      // 640px image instead of silently failing when full-res is gone.
      if (isImageOutput) {
        const prev = await makeThumbnail(entry.outputUrl, 640, 0.78);
        if (prev) void idbPut(`prev:${entry.id}`, prev);
      }
      if (isImageInput) {
        const prevIn = await makeThumbnail(entry.inputImageUrl!, 640, 0.78);
        if (prevIn) void idbPut(`prev-in:${entry.id}`, prevIn);
      }
      // Per-source archive-class previews for MULTI entries. The indexed full-res
      // inputs (in:<id>:<i>) are deleted at the 50-entry cap — which is why older
      // multi redos only restored source 1 (the singular prev-in above holds just
      // previews[0]). These 640px copies survive forever, one per source.
      for (let i = 0; i < multiInputs.length; i++) {
        try {
          const p = await makeThumbnail(multiInputs[i], 640, 0.78);
          if (p) void idbPut(`prev-in:${entry.id}:${i}`, p);
        } catch { /* fail-soft per source */ }
      }

      // Gallery archive: prompt + settings + a small thumbnail are kept PERMANENTLY
      // (a few KB per generation) even after the entry ages out of the 50-entry
      // full-resolution cap. This is what the Gallery tab reads.
      await begun;
      const filed = await fileRecord({ id: entry.id, meta: JSON.stringify(archiveMeta(entry, { video: isVideoInput, audio: isAudioInput })), thumb });
      if (!filed) { await removeGalleryItems([entry.id]); return; }   // deleted while it was being saved: take back what was just stored

      // Slim the in-memory entry: drop full base64 (kept in IDB), keep video URLs.
      setHistory(prev => prev.map(e => e.id === entry.id ? {
        ...e,
        archivePending: undefined,
        outputUrl: isImageOutput ? '' : e.outputUrl,
        inputImageUrl: '',
        inputImageUrls: e.inputImageUrls ? e.inputImageUrls.map(() => '') : e.inputImageUrls,
        inputVideoUrl: isVideoInput ? '' : e.inputVideoUrl,
        inputAudioUrl: isAudioInput ? '' : e.inputAudioUrl,
        thumbnailUrl: thumb || e.thumbnailUrl || '',
      } : e));
    } catch (err) {
      console.warn('[history] offload failed (keeping in-memory copy):', err);
    }
  }

  // Load a full-resolution image for an entry. Prefers IndexedDB (always full-res)
  // over the in-memory copy, which may be a small thumbnail or a compressed legacy
  // value. Falls back to memory/'' so callers degrade gracefully.
  // Tiered resolution chain. Order:
  //   1. full-res / video blob (out:/in:) — newest 50 entries
  //   2. 640px preview (prev:/prev-in:) — permanent, archive-class
  //   3. whatever the in-memory entry still holds
  //   4. (output only) the permanent gallery thumbnail (~240px)
  // Every send-to / redo / lightbox call goes through this, so the buttons always
  // deliver the BEST copy that still exists instead of silently no-op'ing.
  const loadFull = async (
    entry: HistoryEntry,
    kind: 'output' | 'input',
    opts?: { mediaOnly?: boolean },
  ): Promise<string> => {
    const key = kind === 'output' ? idbKeyOut(entry.id) : idbKeyIn(entry.id);
    const fromIdb = await idbGet(key);
    // Videos are stored as Blobs — hand back a playable object URL. (Callers use
    // these transiently for playback/download; the browser reclaims them on unload.)
    if (fromIdb instanceof Blob) return URL.createObjectURL(fromIdb);
    if (fromIdb) return fromIdb;
    // v3.0: for a VIDEO entry the image tiers below are stills, not the media.
    // Returning one made the lightbox show a frozen frame that looked like a
    // broken video. mediaOnly callers get '' instead and can say so honestly.
    if (opts?.mediaOnly && kind === 'output' && VIDEO_MODES_GLOBAL.includes(entry.mode)) {
      const mem = entry.outputUrl;
      return mem && !mem.startsWith('data:image') ? mem : '';
    }
    const prevKey = kind === 'output' ? `prev:${entry.id}` : `prev-in:${entry.id}`;
    const preview = await idbGet(prevKey);
    if (typeof preview === 'string' && preview) return preview;
    const mem = kind === 'output' ? entry.outputUrl : entry.inputImageUrl;
    if (mem) return mem;
    if (kind === 'output') {
      const thumb = await idbGet(`thumb:${entry.id}`);
      if (typeof thumb === 'string' && thumb) return thumb;
      return entry.thumbnailUrl || '';
    }
    return '';
  };

  // Load ALL source images for a multi-image entry (in:<id>:0..n-1), falling back
  // to the singular input for older/single-source entries.
  const loadFullInputs = async (entry: HistoryEntry): Promise<string[]> => {
    const n = entry.inputImageUrls?.length ?? 0;
    if (n > 0) {
      const loaded = await Promise.all(
        Array.from({ length: n }, async (_, i) => {
          const full = await idbGet(`${idbKeyIn(entry.id)}:${i}`);
          if (typeof full === 'string' && full) return full;
          // Full-res evicted at the 50-cap — use the permanent 640px per-source copy
          const prev = await idbGet(`prev-in:${entry.id}:${i}`);
          return typeof prev === 'string' && prev ? prev : '';
        })
      );
      const uris = loaded.filter((v): v is string => typeof v === 'string' && !!v);
      if (uris.length > 0) return uris;
      // Legacy multi entries (pre-archive): the array may still hold live data URIs.
      const live = (entry.inputImageUrls ?? []).filter(u => u && u.startsWith('data:'));
      if (live.length > 0) return live;
    }
    const single = await loadFull(entry, 'input');
    return single ? [single] : [];
  };

  const loadFullAudio = async (entry: HistoryEntry): Promise<string> => {
    const stored = await idbGet(`audio:${entry.id}`);
    if (stored instanceof Blob) return URL.createObjectURL(stored);
    if (typeof stored === 'string' && stored) return stored;
    return entry.inputAudioUrl ?? '';
  };

  // Write archive records (meta:/thumb:) for imported entries that have none. The owner chose the file, so an entry he
  // had deleted comes back: this never asks what was removed.
  const ensureArchived = async (entries: HistoryEntry[]): Promise<void> => {
    const archiveOne = async (e: HistoryEntry) => {
      try {
        if (await idbGet(`meta:${e.id}`)) return;
        const row = archiveRow(e);
        await idbPut(`meta:${e.id}`, row.meta);
        if (row.thumb) await idbPut(`thumb:${e.id}`, row.thumb);
      } catch { /* fail-soft per entry */ }
    };
    // Chunks of 20 keep large imports fast without hammering IDB all at once.
    for (let i = 0; i < entries.length; i += 20) {
      await Promise.all(entries.slice(i, i + 20).map(archiveOne));
    }
  };

  // Once per start: give the Gallery what this list still owes it. The list from before the Gallery is filed a single
  // time, ever; after that only an entry whose saving was cut short. A failure changes nothing and the next start retries.
  const backfilledRef = React.useRef(false);
  React.useEffect(() => {
    if (backfilledRef.current || !boot.readable) return;
    backfilledRef.current = true;
    const owed = boot.entries.filter(e => typeof e?.id === 'string' && e.id);
    void fileRecentList(owed.map(e => ({ id: e.id, pending: !!e.archivePending, row: () => archiveRow(e) }))).then(deleted => {
      const tidy = deleted.size > 0 || owed.some(e => e.archivePending || e.thumbnailUrl);
      const known = new Set(unfiled.current!.keys());
      unfiled.current!.clear();
      if (tidy) setHistory(prev => prev.filter(e => !deleted.has(e.id)).map(e => e.archivePending && known.has(e.id) ? { ...e, archivePending: undefined } : e));
    }, err => console.warn('[history] the Gallery could not be updated from the Recent list; the next start tries again:', err));
  }, [boot]);

  const addEntry = (entry: HistoryEntry) => {
    setHistory(prev => {
      // An entry the Gallery has no record of stays past the cap: dropping it here would lose it.
      const next = [{ ...entry, archivePending: true as const }, ...prev].filter((e, i) => i < MAX_HISTORY || e.archivePending || unfiled.current!.has(e.id));
      // Entries that aged out of the cap: delete their IDB images so storage
      // doesn't grow without bound over long sessions.
      const keep = new Set(next.map(e => e.id));
      const dropped = prev.filter(e => !keep.has(e.id));
      // Note: only the HEAVY keys (full-res out:/in:) are deleted — the gallery
      // archive (meta:/thumb:) is permanent and tiny.
      // v3.0: VIDEO outputs are EXEMPT. An image evicted from out: still has its
      // permanent 640px prev: copy, but a video has no permanent tier — the blob
      // IS the only copy, and the CDN URL it came from expired long ago. Deleting
      // it destroyed the clip silently. Videos now persist until explicitly purged
      // (Gallery → maintenance shows the footprint and offers a purge).
      if (dropped.length) void idbDelete(dropped.flatMap(e => [
        ...(VIDEO_MODES_GLOBAL.includes(e.mode) ? [] : [idbKeyOut(e.id)]),
        idbKeyIn(e.id), `audio:${e.id}`,
        ...Array.from({ length: e.inputImageUrls?.length ?? 0 }, (_, i) => `${idbKeyIn(e.id)}:${i}`),
      ]));
      return next;
    });
    // Fire-and-forget: move heavy images to IDB and slim the in-memory entry.
    void offloadEntry(entry);
  };

  const removeEntry = (id: string) => {
    setHistory(prev => {
      const target = prev.find(e => e.id === id);
      void idbDelete([
        idbKeyOut(id), idbKeyIn(id), `audio:${id}`,
        ...Array.from({ length: target?.inputImageUrls?.length ?? 0 }, (_, i) => `${idbKeyIn(id)}:${i}`),
      ]);
      return prev.filter(e => e.id !== id);
    });
    // The gallery archive record (meta:/thumb:) intentionally survives a sidebar
    // remove — delete it from the Gallery tab instead.
  };

  const updateThumbnail = (id: string, thumbnailUrl: string, lastFrameUrl?: string) => {
    setHistory(prev => prev.map(e => e.id === id
      ? { ...e, thumbnailUrl, ...(lastFrameUrl ? { lastFrameUrl } : {}) }
      : e));
    // Keep the permanent gallery thumbnail in sync (videos capture theirs late).
    if (thumbnailUrl) void idbPut(`thumb:${id}`, thumbnailUrl);
  };

  const clearHistory = () => {
    setHistory([]);
    // Delete only the heavy session keys (out:/in:) — the gallery archive
    // (meta:/thumb:) is the permanent record and survives a history clear.
    void (async () => {
      const all = await idbKeys('');
      const heavy = all.filter(k => k.startsWith('out:') || k.startsWith('in:') || k.startsWith('audio:'));
      if (heavy.length) await idbDelete(heavy);
    })();
  };

  // Filter helpers — each transport mode keeps its own working history.
  // Continue has a dedicated page even though the persisted transport mode
  // remains `video-extend` for archive compatibility.
  const MODE_GROUPS: Partial<Record<GenerationMode, GenerationMode[]>> = {};
  const historyForMode = (mode: GenerationMode): HistoryEntry[] => {
    const group = MODE_GROUPS[mode] ?? [mode];
    return history.filter(e => group.includes(e.mode));
  };

  // sessionSpend is independent of history — clears only on page reload, never on history clear.
  // addSpend is called at generation start so failed generations still count.
  const [sessionSpend, setSessionSpend] = useState(0);
  const addSpend = (amount: number) => setSessionSpend(s => s + amount);
  const resetSpend = () => setSessionSpend(0);

  return { history, historyForMode, addEntry, removeEntry, updateThumbnail, clearHistory, loadFull, loadFullInputs, loadFullAudio, ensureArchived, sessionSpend, addSpend, resetSpend };
}

// ── Saved prompts ─────────────────────────────────────────────────────────────

function loadPrompts(): SavedPrompt[] {
  try {
    const raw = localStorage.getItem(PROMPTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function useSavedPrompts() {
  const [prompts, setPrompts] = useState<SavedPrompt[]>(() => loadPrompts());

  useEffect(() => {
    try { localStorage.setItem(PROMPTS_KEY, JSON.stringify(prompts)); } catch { /* Keep the in-memory prompt collection usable when browser storage is unavailable. */ }
  }, [prompts]);

  const savePrompt = (
    text: string,
    mode: GenerationMode,
    title?: string,
    extras?: { negativePrompt?: string; settings?: string; target?: 'positive' | 'negative' },
  ) => {
    if (!text.trim()) return;
    setPrompts(prev => [{
      id: crypto.randomUUID(), text: text.trim(), mode, savedAt: Date.now(),
      ...(title ? { title } : {}),
      ...(extras?.negativePrompt ? { negativePrompt: extras.negativePrompt } : {}),
      ...(extras?.settings ? { settings: extras.settings } : {}),
      ...(extras?.target && extras.target !== 'positive' ? { target: extras.target } : {}),
    }, ...prev]);
  };

  const deletePrompt = (id: string) => {
    setPrompts(prev => prev.filter(p => p.id !== id));
  };

  // Edit a saved prompt's text, title, or starred flag in place
  const updatePrompt = (id: string, patch: { text?: string; title?: string; starred?: boolean }) => {
    setPrompts(prev => prev.map(p => p.id === id ? {
      ...p,
      ...(patch.text !== undefined ? { text: patch.text } : {}),
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.starred !== undefined ? { starred: patch.starred } : {}),
    } : p));
  };

  // Move a prompt up/down among its OWN mode's cards (the sidebar shows one
  // mode at a time, so we swap with the adjacent same-mode neighbor in the
  // global array — other modes' relative order is untouched).
  const movePrompt = (id: string, dir: -1 | 1) => {
    setPrompts(prev => {
      const idx = prev.findIndex(p => p.id === id);
      if (idx === -1) return prev;
      const mode = prev[idx].mode;
      let j = idx + dir;
      while (j >= 0 && j < prev.length && prev[j].mode !== mode) j += dir;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  };

  // Drag-and-drop reorder: move the dragged prompt to the drop target's position.
  const reorderPrompt = (dragId: string, targetId: string) => {
    setPrompts(prev => {
      const from = prev.findIndex(p => p.id === dragId);
      const to = prev.findIndex(p => p.id === targetId);
      if (from === -1 || to === -1 || from === to) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  // v2.6: save an edited copy as the NEXT VERSION of an existing prompt family.
  // The original stays in history; the library surfaces the newest version.
  const savePromptVersion = (rootId: string, text: string) => {
    if (!text.trim()) return;
    setPrompts(prev => {
      const fam = prev.filter(p => (p.rootId ?? p.id) === rootId);
      if (fam.length === 0) return prev;
      const latest = fam.reduce((a, b) => ((b.version ?? 1) > (a.version ?? 1) ? b : a));
      const ver = Math.max(...fam.map(p => p.version ?? 1)) + 1;
      return [{
        id: crypto.randomUUID(), rootId, version: ver,
        text: text.trim(), mode: latest.mode,
        ...(latest.title ? { title: latest.title } : {}),
        savedAt: Date.now(),
      }, ...prev];
    });
  };

  return { prompts, savePrompt, deletePrompt, updatePrompt, movePrompt, reorderPrompt, savePromptVersion };
}

// ── Saved system prompts (chat tab) ─────────────────────────────────────────

function loadSystemPrompts(): SavedSystemPrompt[] {
  try {
    const raw = localStorage.getItem(SYSTEM_PROMPTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function useSavedSystemPrompts() {
  const [prompts, setPrompts] = useState<SavedSystemPrompt[]>(() => loadSystemPrompts());

  useEffect(() => {
    try { localStorage.setItem(SYSTEM_PROMPTS_KEY, JSON.stringify(prompts)); } catch { /* Keep the in-memory prompt collection usable when browser storage is unavailable. */ }
  }, [prompts]);

  const saveSystemPrompt = (name: string, content: string) => {
    if (!content.trim()) return;
    const id = crypto.randomUUID();
    setPrompts(prev => [{
      id,
      name: name.trim() || content.trim().slice(0, 40) + (content.length > 40 ? '…' : ''),
      content: content.trim(),
      savedAt: Date.now(),
    }, ...prev]);
  };

  const deleteSystemPrompt = (id: string) => {
    setPrompts(prev => prev.filter(p => p.id !== id));
  };

  return { systemPrompts: prompts, saveSystemPrompt, deleteSystemPrompt };
}

// ── Comprehensive backup (history + all prompt libraries) ────────────────────

export function exportAllData(inMemoryHistory?: unknown[]): string {
  // Prefer in-memory history — it has full images; localStorage strips large ones for quota
  const backup = {
    version: '1.2',
    exportedAt: new Date().toISOString(),
    history: inMemoryHistory ?? JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'),
    savedPrompts: JSON.parse(localStorage.getItem('grok_studio_prompts') || '[]'),
    systemPrompts: JSON.parse(localStorage.getItem(SYSTEM_PROMPTS_KEY) || '[]'),
  };
  return JSON.stringify(backup, null, 2);
}

export function parseImportData(json: string): {
  history: unknown[];
  savedPrompts: unknown[];
  systemPrompts: unknown[];
} {
  const parsed = JSON.parse(json);
  // Support both old format (bare array) and new format (object with keys)
  if (Array.isArray(parsed)) {
    return { history: parsed, savedPrompts: [], systemPrompts: [] };
  }
  return {
    history: Array.isArray(parsed.history) ? parsed.history : [],
    savedPrompts: Array.isArray(parsed.savedPrompts) ? parsed.savedPrompts : [],
    systemPrompts: Array.isArray(parsed.systemPrompts) ? parsed.systemPrompts : [],
  };
}

// ── Management API key + team ID ─────────────────────────────────────────────

export const MGMT_KEY_STORAGE = 'grok_mgmt_key';
/** xAI's account-page key: LocAI Vault's mark when the Keychain has it (a slot of its own, `xai-mgmt`), else this browser's. */
export function getMgmtKey(): string {
  return vaultKeyFor('xai-mgmt') || (localStorage.getItem(MGMT_KEY_STORAGE) ?? '');
}
export function saveMgmtKey(key: string) {
  localStorage.setItem(MGMT_KEY_STORAGE, key);
}
export function getTeamId(): string {
  return localStorage.getItem('grok_team_id') ?? '';
}
export function saveTeamId(id: string) {
  localStorage.setItem('grok_team_id', id);
}
/** Fired when the management key is removed, wherever that was asked: the Account page stays mounted and holds what it read with it. */
export const MGMT_CLEARED_EVENT = 'locai:xai-management-cleared';
export function clearMgmtCredentials() {
  localStorage.removeItem(MGMT_KEY_STORAGE);
  localStorage.removeItem('grok_team_id');
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(MGMT_CLEARED_EVENT));
}

// ── Last export timestamp (auto & manual) ───────────────────────────────────

export function getLastExportAt(): number {
  const v = localStorage.getItem('grok_last_export_at');
  return v ? parseInt(v, 10) : 0;
}
export function setLastExportAt(ts: number) {
  localStorage.setItem('grok_last_export_at', String(ts));
}

// ── Last ARCHIVE export (v3.6) ──────────────────────────────────────────────
// Deliberately a separate clock from grok_last_export_at. That one tracks the
// small JSON settings/prompt dump (and auto-fires every 10 generations); this
// one tracks a real backup of the IndexedDB archive, which is the thing whose
// loss is unrecoverable. The staleness nag and the "Since last export" filter
// both read THIS value, so they can never disagree with each other.
const ARCHIVE_EXPORT_KEY = 'grok_last_archive_export_at';
/** Days after which the topbar starts nagging. */
export const ARCHIVE_STALE_DAYS = 5;

export function getLastArchiveExportAt(): number {
  const v = localStorage.getItem(ARCHIVE_EXPORT_KEY);
  return v ? parseInt(v, 10) : 0;
}
export function setLastArchiveExportAt(ts: number) {
  localStorage.setItem(ARCHIVE_EXPORT_KEY, String(ts));
}
/** True when no archive backup exists, or the newest is older than the threshold. */
export function isArchiveExportStale(ts = getLastArchiveExportAt()): boolean {
  if (!ts) return true;
  return Date.now() - ts > ARCHIVE_STALE_DAYS * 24 * 60 * 60 * 1000;
}

/** Everything small enough to ride along in part 1 of an archive backup. */
export function collectStateBundle(inMemoryHistory?: unknown[]): Record<string, unknown> {
  return {
    version: '2.0',
    exportedAt: new Date().toISOString(),
    history: inMemoryHistory ?? JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'),
    savedPrompts: JSON.parse(localStorage.getItem(PROMPTS_KEY) || '[]'),
    systemPrompts: JSON.parse(localStorage.getItem(SYSTEM_PROMPTS_KEY) || '[]'),
    // NB: hyphens, not underscores — this key does not follow the same convention
    // as the prompt keys above, and guessing it would have silently exported [].
    projects: JSON.parse(localStorage.getItem('grok-studio-projects') || '[]'),
  };
}


// ── Projects (v2.6) ──────────────────────────────────────────────────────────
// Small structured data (names, goals, notes, id references) — localStorage is
// the right home. Never stores images; pins reference the archive by id only.
export interface StoredProject {
  id: string; name: string; goal: string; notes: string;
  pinnedPrompts: string[]; pinnedGenerations: string[];
  createdAt: number; updatedAt: number;
}
const PROJECTS_KEY = 'grok-studio-projects';

export function useProjects() {
  const [projects, setProjects] = useState<StoredProject[]>(() => {
    try {
      const raw = localStorage.getItem(PROJECTS_KEY);
      return raw ? (JSON.parse(raw) as StoredProject[]) : [];
    } catch { return []; }
  });
  useEffect(() => {
    try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); }
    catch { /* quota — keep in-memory */ }
  }, [projects]);

  const createProject = (name: string) => {
    const now = Date.now();
    setProjects(prev => [{ id: crypto.randomUUID(), name, goal: '', notes: '', pinnedPrompts: [], pinnedGenerations: [], createdAt: now, updatedAt: now }, ...prev]);
  };
  const updateProject = (id: string, patch: Partial<StoredProject>) => {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p));
  };
  const deleteProject = (id: string) => setProjects(prev => prev.filter(p => p.id !== id));
  const togglePinGeneration = (projId: string, recId: string) => {
    setProjects(prev => prev.map(p => {
      if (p.id !== projId) return p;
      const has = p.pinnedGenerations.includes(recId);
      return { ...p, updatedAt: Date.now(), pinnedGenerations: has ? p.pinnedGenerations.filter(x => x !== recId) : [...p.pinnedGenerations, recId] };
    }));
  };
  return { projects, createProject, updateProject, deleteProject, togglePinGeneration };
}
