// Separate from archive storage: recovery updates must never refresh Gallery.
let db: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  return db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('locai-session-recovery', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('sessions');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { db = undefined; reject(req.error); };
  });
}
function report() { window.dispatchEvent(new CustomEvent('locai-recovery-error')); }

/* ── v6.6.5 §15 — SEALED SURFACES: EVIDENCE, NOT A SECOND SOURCE OF TRUTH ────
   Once a surface's legacy `{messages,input,config}` record has been adopted as
   conversation #1 (utils/conversationStore.ts `migrateLegacySurface`), that
   record must never be written again. It stays on disk, readable, as proof of
   what was migrated and from where — but a migrated surface that kept writing
   here would be dual-writing two divergent copies of the same conversation, and
   the older one would win the next time anyone read it.

   ⚠️ THE SEAL IS DURABLE AND ORDER-INDEPENDENT. The first version kept it in a
   module-level Set, which meant a restart left every surface unsealed until
   something happened to call `migrateLegacySurface` again — and any write that
   landed first went through. The seal now lives in this database beside the
   records it protects, and EVERY write waits for it to load before deciding.
   Nothing has to run in the right order for it to hold.

   Only the EXACT surface key is sealed: `<key>:transcript`, `<key>:image` and
   the other per-scope keys are owned by useRecoveredState and keep working. */
const SEAL_KEY = '__locai_sealed_surfaces__';
let seals: Set<string> | null = null;
let sealLoad: Promise<Set<string>> | null = null;

function loadSeals(): Promise<Set<string>> {
  if (seals) return Promise.resolve(seals);
  return sealLoad ??= (async () => {
    try {
      const d = await database();
      const stored = await new Promise<unknown>((resolve, reject) => {
        const r = d.transaction('sessions').objectStore('sessions').get(SEAL_KEY);
        r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
      });
      seals = new Set(Array.isArray(stored) ? stored.filter((k): k is string => typeof k === 'string') : []);
    } catch { seals = new Set(); }
    sealLoad = null;
    return seals;
  })();
}

async function writeRaw(key: string, value: unknown): Promise<void> {
  const d = await database();
  await new Promise<void>((resolve, reject) => {
    const t = d.transaction('sessions', 'readwrite');
    t.objectStore('sessions').put(value, key);
    t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
  });
}

/** Seal a surface permanently. Safe to call repeatedly and in any order. */
export async function sealLegacySurface(key: string): Promise<void> {
  const set = await loadSeals();
  if (set.has(key)) return;
  set.add(key);
  try { await writeRaw(SEAL_KEY, [...set]); } catch { report(); }
}

export async function isLegacySurfaceSealed(key: string): Promise<boolean> {
  return (await loadSeals()).has(key);
}

export function __unsealForTests(key?: string): void {
  if (!seals) seals = new Set();
  if (key) seals.delete(key); else seals.clear();
  void writeRaw(SEAL_KEY, [...seals]).catch(() => { /* tests only */ });
}
/** Force the next read to come from storage — used to prove durability. */
export function __forgetSealCacheForTests(): void { seals = null; sealLoad = null; }

export async function readRecovery(key: string): Promise<any> {
  try {
    const d = await database();
    return await new Promise((resolve, reject) => {
      const r = d.transaction('sessions').objectStore('sessions').get(key);
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
  } catch { report(); return undefined; }
}
export async function writeRecovery(key: string, value: unknown): Promise<void> {
  try {
    /* A sealed surface is migration evidence. Reads still work; writes stop.
       Awaited, not consulted from a cache that may not be populated yet — that
       race is exactly what made the first seal order-dependent. */
    if ((await loadSeals()).has(key)) return;
    await writeRaw(key, value);
  } catch { report(); }
}

/* ── v6.6.5 §16 — HARD DELETE MUST ACTUALLY DELETE ──────────────────────────
   A deleted conversation left its scoped keys behind: `<surface>::<id>:image`,
   `:attachments`, `:sources`, `:transcript`. Nothing read them, so it was not a
   correctness bug — until you ask whether a deleted conversation can be
   reconstructed. It could, from its own recovery keys. Delete now purges them.

   What is NOT purged: shared bytes. A Gallery image or a collection entry an
   attachment pointed at belongs to the Gallery and may be referenced by other
   conversations, notes or artifacts. Conversations hold REFERENCES
   (`attachmentRefs`), and deleting a reference never deletes the referent —
   that is the existing shared-asset semantics everywhere else in the app, and
   breaking it here would let deleting a chat silently destroy a picture used
   somewhere else. */
export async function deleteRecovery(key: string): Promise<void> {
  try {
    const d = await database();
    await new Promise<void>((resolve, reject) => {
      const t = d.transaction('sessions', 'readwrite');
      t.objectStore('sessions').delete(key);
      t.oncomplete = () => resolve(); t.onerror = () => reject(t.error); t.onabort = () => reject(t.error);
    });
  } catch { report(); }
}

/** Every recovery key currently stored. Used to purge a scope exhaustively. */
export async function listRecoveryKeys(): Promise<string[]> {
  try {
    const d = await database();
    return await new Promise<string[]>((resolve, reject) => {
      const r = d.transaction('sessions').objectStore('sessions').getAllKeys();
      r.onsuccess = () => resolve((r.result as IDBValidKey[]).filter((k): k is string => typeof k === 'string'));
      r.onerror = () => reject(r.error);
    });
  } catch { report(); return []; }
}

/**
 * Purge a conversation's own scope: the exact key and every `<scope>:field`
 * beneath it. Returns what it removed so a caller can prove the purge rather
 * than assume it.
 */
export async function purgeRecoveryScope(scope: string): Promise<string[]> {
  const keys = await listRecoveryKeys();
  const doomed = keys.filter(k => k === scope || k.startsWith(`${scope}:`));
  for (const k of doomed) await deleteRecovery(k);
  return doomed;
}
