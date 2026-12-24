import {hubStartupSample} from './hubStartupMetrics';
// Tiny IndexedDB key-value store for full-resolution image data URIs.
// Rationale: keeping every history entry's full base64 image in the JS heap
// (React state) is the main cause of tab crashes after many generations. We move
// full images to IndexedDB and keep only small thumbnails in memory; full images
// load on demand (lightbox, download, send-to-another-tab, redo).
//
// All functions fail soft: on any error they resolve to a safe default rather
// than throwing, so the UI degrades to "no image" instead of crashing.

const DB_NAME = 'grok-studio';
const STORE = 'images';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);   // v6.8.8.13 s3: TIA Home is not a page; what she keeps is the launcher's (tai/macStore.ts)
  dbPromise = new Promise(resolve => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { console.warn('[idb] open failed', req.error); resolve(null); };
    } catch (e) {
      console.warn('[idb] open threw', e);
      resolve(null);
    }
  });
  return dbPromise;
}

/** v6.6.4.2 — a cached null from a transient open must not brick strict writes until reload. */
export function __resetIdbOpenForTests(): void { dbPromise = null; }
export function __forceIdbOpenNullForTests(): void { dbPromise = Promise.resolve(null); }

export type IdbValue = string | Blob;

/** Execution authority must distinguish an absent checkpoint from a failed read. */
export async function idbGetStrict(key: string): Promise<IdbValue | undefined> {
  let db = await openDb();
  if (!db) { dbPromise = null; db = await openDb(); }
  if (!db) throw new Error('IndexedDB is unavailable; checkpoint read failed.');
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      tx.oncomplete = () => resolve(req.result as IdbValue | undefined);
      tx.onabort = () => reject(tx.error ?? new Error('Checkpoint read aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('Checkpoint read failed.'));
      req.onerror = () => reject(req.error ?? new Error('Checkpoint read failed.'));
    } catch (error) { reject(error); }
  });
}

// ── The archive change bus (v5.2.2) ─────────────────────────────────────────
//
// THE BUG THIS EXISTS FOR. The Gallery reloaded on a `refreshKey` prop built as
// `archiveVersion * 100000 + history.length`. `history` is the session list,
// CAPPED AT 50 (useStorage.MAX_HISTORY) and restored from localStorage on
// boot — so for anyone who has generated fifty times, `history.length` is the
// constant 50 forever and the key never changes. Before v5.1.9 that did not
// matter: the Gallery was a conditional mount, so navigating to it remounted it
// and it re-read the archive from scratch. The keep-alive conversion removed
// the remount, and with it the only thing that was refreshing the page. Every
// generation still wrote its `meta:` record correctly; nothing ever told the
// Gallery to look again.
//
// A derived integer is a GUESS about whether the archive changed. This is the
// fact. `idbPut` is the one call every archive writer goes through — nine call
// sites today across useStorage, stars, archiveExport, MatchThumbnail and the
// Gallery itself — so announcing it here cannot be forgotten by a tenth.
//
// Coalesced, because a restore writes 4,200 records in a loop and no subscriber
// wants 4,200 reloads. The trailing edge fires once the burst stops.
type ArchiveListener = () => void;
const archiveListeners = new Set<ArchiveListener>();
let archiveTimer = 0;

/** Subscribe to "the archive changed". Returns an unsubscribe fn, so the whole
 *  React usage is `useEffect(() => subscribeArchive(onChange), [])`. */
export function subscribeArchive(fn: ArchiveListener): () => void {
  archiveListeners.add(fn);
  return () => { archiveListeners.delete(fn); };
}

/** Exported for a writer that bypasses idbPut (an import that rebuilds the
 *  store wholesale, say). Everything routed through idbPut is already covered. */
export function notifyArchiveChanged(): void {
  if (archiveTimer) return;
  archiveTimer = window.setTimeout(() => {
    archiveTimer = 0;
    for (const fn of [...archiveListeners]) {
      try { fn(); } catch { /* one bad subscriber must not stop the others */ }
    }
  }, 250);
}

/** `meta:` is the archive. Thumbnails, previews and full-res bytes live under
 *  other prefixes and are written constantly during a generation; firing on
 *  those would reload the whole index mid-stream for no new entries. */
const isArchiveKey = (k: string) => k.startsWith('meta:');

export async function idbPut(key: string, value: IdbValue): Promise<void> {
  if (!value) return;
  const db = await openDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => { if (isArchiveKey(key)) notifyArchiveChanged(); resolve(); };
      tx.onerror = () => { console.warn('[idb] put failed', key, tx.error); resolve(); };
    } catch (e) { console.warn('[idb] put threw', e); resolve(); }
  });
}

/**
 * v6.6.4.1 — trust-boundary write. Gallery/archive still use fail-soft idbPut.
 * Build Ledger checkpoints and artifact snapshot seals must REJECT when the
 * write did not actually land, or callers will treat a lost checkpoint as durable.
 */
export async function idbPutStrict(key: string, value: IdbValue): Promise<void> {
  if (!value) throw new Error('IndexedDB put refused: empty value.');
  let db = await openDb();
  if (!db) {
    dbPromise = null;
    db = await openDb();
  }
  if (!db) throw new Error('IndexedDB is unavailable.');
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (reason: unknown) => {
      if (settled) return;
      settled = true;
      reject(reason instanceof Error ? reason : new Error(String(reason ?? 'IndexedDB put failed')));
    };
    try {
      const tx = db.transaction(STORE, 'readwrite');
      const req = tx.objectStore(STORE).put(value, key);
      req.onerror = () => fail(req.error ?? new Error('IndexedDB request failed'));
      tx.onabort = () => fail(tx.error ?? new Error('IndexedDB transaction aborted'));
      tx.onerror = () => fail(tx.error ?? new Error('IndexedDB transaction failed'));
      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        if (isArchiveKey(key)) notifyArchiveChanged();
        resolve();
      };
    } catch (e) { fail(e); }
  });
}

/** v6.8.8 Gate S — the Hub's job store: puts and deletes in ONE readwrite transaction (all land or none do), strict.
 *  Resolves with how long the page's own thread spent handing the values to IndexedDB (`queueMs`: the put and delete
 *  calls, where the browser copies each value) and the wall time until the transaction committed (`commitMs`). */
export async function idbWriteBatch(puts: ReadonlyArray<readonly [string, IdbValue]>, deletes: readonly string[] = []): Promise<{ queueMs: number; commitMs: number }> {
  let db = await openDb();
  if (!db) { dbPromise = null; db = await openDb(); }
  if (!db) throw new Error('IndexedDB is unavailable.');
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (reason: unknown) => { if (settled) return; settled = true; reject(reason instanceof Error ? reason : new Error(String(reason ?? 'IndexedDB write failed'))); };
    try {
      const t0 = performance.now();
      const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE);
      for (const [key, value] of puts) { if (!value) throw new Error(`IndexedDB put refused: empty value for ${key}.`); store.put(value, key); }
      for (const key of deletes) store.delete(key);
      const queueMs = performance.now() - t0;
      tx.oncomplete = () => { if (settled) return; settled = true; resolve({ queueMs, commitMs: performance.now() - t0 }); };
      tx.onabort = () => fail(tx.error ?? new Error('IndexedDB transaction aborted'));
      tx.onerror = () => fail(tx.error ?? new Error('IndexedDB transaction failed'));
    } catch (e) { fail(e); }
  });
}

/** v6.8.8 Gate S — the Hub's job store, read in ONE readonly transaction: the named keys, and every record under
 *  `prefix` (key order; null reads only the named keys). Strict: a failed read rejects, so the caller never mistakes it for an empty store. */
export async function idbReadKeysAndPrefix(keys: readonly string[], prefix: string | null): Promise<{ values: Record<string, IdbValue | undefined>; rows: Array<{ key: string; value: IdbValue }> }> {
  let db = await openDb();
  if (!db) { dbPromise = null; db = await openDb(); }
  if (!db) throw new Error('IndexedDB is unavailable.');
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, 'readonly'), store = tx.objectStore(STORE);
      const values: Record<string, IdbValue | undefined> = {};
      for (const key of new Set(keys)) { const req = store.get(key); req.onsuccess = () => { values[key] = req.result as IdbValue | undefined; }; }
      const range = prefix === null ? null : IDBKeyRange.bound(prefix, prefix + '\uffff', false, true);
      const kReq = range ? store.getAllKeys(range) : null, vReq = range ? store.getAll(range) : null;
      tx.oncomplete = () => {
        const k = (kReq?.result ?? []) as IDBValidKey[], v = (vReq?.result ?? []) as IdbValue[], rows: Array<{ key: string; value: IdbValue }> = [];
        for (let i = 0; i < Math.min(k.length, v.length); i++) if (typeof k[i] === 'string') rows.push({ key: k[i] as string, value: v[i] });
        resolve({ values, rows });
      };
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB read aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB read failed.'));
    } catch (e) { reject(e); }
  });
}

/** Related metadata flags change together; observers never see a half-write. `dropPrefixes`: every key under these goes
 *  in the same transaction, before the writes. */
export async function idbAtomicUpdate(keys: string[], update: (values: Record<string, IdbValue | undefined>) => Record<string, IdbValue | null>, dropPrefixes: readonly string[] = []): Promise<void> {
  const db = await openDb(); if (!db) throw new Error('Archive storage is unavailable.');
  return new Promise((resolve,reject) => {
    const done=hubStartupSample('atomicWrite');
    const tx=db.transaction(STORE,'readwrite'), store=tx.objectStore(STORE);
    const values:Record<string,IdbValue|undefined>={};let remaining=keys.length;
    tx.oncomplete=()=>{done();if(keys.some(isArchiveKey)||dropPrefixes.some(isArchiveKey))notifyArchiveChanged();resolve();};
    tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error('Archive update aborted.'));
    for(const key of keys){const req=store.get(key);req.onsuccess=()=>{values[key]=req.result;if(--remaining===0){try{const writes=update(values);for(const p of dropPrefixes)store.delete(IDBKeyRange.bound(p,p+'\uffff',false,true));for(const[k,v]of Object.entries(writes)){if(v===null)store.delete(k);else store.put(v,k);}}catch(e){tx.abort();reject(e);}}};}
  });
}

export async function idbGet(key: string): Promise<IdbValue | ''> {
  const db = await openDb();
  if (!db) return '';
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === 'string' || req.result instanceof Blob ? req.result : '');
      req.onerror = () => resolve('');
    } catch { resolve(''); }
  });
}

export async function idbDelete(keys: string | string[]): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const list = Array.isArray(keys) ? keys : [keys];
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const k of list) store.delete(k);
      tx.oncomplete = () => { if (list.some(isArchiveKey)) notifyArchiveChanged(); resolve(); };
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

// List all keys with the given prefix (e.g. 'meta:' for the gallery archive).
export async function idbKeys(prefix: string): Promise<string[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAllKeys();
      req.onsuccess = () => {
        const keys = (req.result as IDBValidKey[])
          .filter((k): k is string => typeof k === 'string' && k.startsWith(prefix));
        resolve(keys);
      };
      req.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

/**
 * v4.8.4 — every value under a key prefix, in ONE transaction.
 *
 * The chunked `idbKeys(prefix)` + `Promise.all(map(idbGet))` pattern opens a
 * fresh transaction per record; over a 4,000-entry archive that is 4,000 round
 * trips to read an index that IndexedDB can hand back in a single `getAll()`
 * over a bound key range. Keys and values come back in the same ascending key
 * order, so the pairs line up positionally.
 */
export async function idbGetAll(prefix: string): Promise<Array<{ key: string; value: IdbValue }>> {
  const db = await openDb();
  if (!db) return [];
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      // '\uffff' is above every character that can appear in our keys, so the
      // range is "everything starting with prefix".
      const range = IDBKeyRange.bound(prefix, prefix + '\uffff', false, true);
      const kReq = store.getAllKeys(range);
      const vReq = store.getAll(range);
      let keys: string[] | null = null;
      let values: IdbValue[] | null = null;
      const settle = () => {
        if (!keys || !values) return;
        const n = Math.min(keys.length, values.length);
        const out: Array<{ key: string; value: IdbValue }> = [];
        for (let i = 0; i < n; i++) out.push({ key: keys[i], value: values[i] });
        resolve(out);
      };
      kReq.onsuccess = () => {
        keys = (kReq.result as IDBValidKey[]).filter((k): k is string => typeof k === 'string');
        settle();
      };
      vReq.onsuccess = () => { values = vReq.result as IdbValue[]; settle(); };
      kReq.onerror = () => resolve([]);
      vReq.onerror = () => resolve([]);
    } catch { resolve([]); }
  });
}

export async function idbClear(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch { resolve(); }
  });
}

// Downscale a base64 image data URI to a small JPEG thumbnail for in-memory display.
// Returns the original if it's not an image or downscaling fails.
export function makeThumbnail(dataUri: string, maxDim = 240, quality = 0.7): Promise<string> {
  return new Promise(resolve => {
    if (!dataUri || !dataUri.startsWith('data:image')) { resolve(dataUri); return; }
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { resolve(dataUri); return; }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch { resolve(dataUri); }
      };
      img.onerror = () => resolve(dataUri);
      img.src = dataUri;
    } catch { resolve(dataUri); }
  });
}

// Keys for a history entry's stored images
export const idbKeyOut = (id: string) => `out:${id}`;
export const idbKeyIn = (id: string) => `in:${id}`;

/** Read-only prefix walk in one consistent IndexedDB transaction. No schema or data writes.
 * Cursor traversal yields to the browser between records; callers keep only bounded read models.
 * Unlike the fail-soft Gallery helpers, a failure rejects so analytics cannot claim complete history. */
export async function idbVisitPrefixStrict(prefix: string, visit: (key: string, value: IdbValue) => void): Promise<void> {
  let db = await openDb();
  if (!db) { dbPromise = null; db = await openDb(); }
  if (!db) throw new Error('IndexedDB is unavailable; historical coverage is unknown.');
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error('Historical read aborted.'));
      tx.onerror = () => reject(tx.error ?? new Error('Historical read failed.'));
      const batch = (after?: string) => {
        const range = IDBKeyRange.bound(after ?? prefix, prefix + '\uffff', after !== undefined);
        const values = store.getAll(range, 256), keys = store.getAllKeys(range, 256);
        let ready = 0;
        const finish = () => {
          if (++ready !== 2) return;
          try {
            for (let i = 0; i < keys.result.length; i++) visit(String(keys.result[i]), values.result[i] as IdbValue);
            if (keys.result.length === 256) batch(String(keys.result.at(-1)));
          } catch (error) { tx.abort(); reject(error); }
        };
        values.onsuccess = finish; keys.onsuccess = finish;
        values.onerror = () => reject(values.error ?? new Error('Historical values failed.'));
        keys.onerror = () => reject(keys.error ?? new Error('Historical keys failed.'));
      };
      batch();
    } catch (error) { reject(error); }
  });
}

/** Strict consistent read of explicit wallet keys. No writes, notifications or schema changes. */
export async function idbReadManyStrict(keys:string[]):Promise<Record<string,IdbValue|undefined>> {
 const db=await openDb();if(!db)throw new Error('Archive storage is unavailable.');
 return new Promise((resolve,reject)=>{
  const done=hubStartupSample('walletRead'),values:Record<string,IdbValue|undefined>={};
  const tx=db.transaction(STORE,'readonly'),store=tx.objectStore(STORE);
  for(const key of new Set(keys)){const request=store.get(key);request.onsuccess=()=>{values[key]=request.result;};}
  tx.oncomplete=()=>{done();resolve(values);};tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error??new Error('Wallet read aborted.'));
 });
}
