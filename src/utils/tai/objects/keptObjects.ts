// ── objects/keptObjects.ts (v6.8.7.3 D8) — the page's side of the objects Ty keeps ──
// The launcher's store under .locai/tai/objects/ (scripts/tai-store/objects.mjs), reached at /launcher/tai/objects/*.
// Pictures travel as PNG blobs here and base64 on the wire. Every call throws a KeptObjectsError with the launcher's own
// words and code when it refuses (not a PNG, over 8 MB, unknown id, nothing to match), and code `unreachable` when no
// launcher answers. Nothing is cached in the browser; the Mac is the only copy.

export interface KeptPicture { bytes: number; width: number; height: number }
/** v6.8.8 D1: `views`: the object's turntable beyond its front, in capture order (`over`: the turned-over set). */
export interface KeptView extends KeptPicture { over: boolean }
/** v6.8.8.1 C5: a kept object's 3D copy (shape.ply in its folder). */
export interface KeptShape { bytes: number; gaussians: number; sourceView: 'at-rest'; scannedAt: number }
export interface KeptObjectMeta { id: string; name: string; notes: string; keptAt: number; updatedAt: number; front: KeptPicture; back: KeptPicture | null; views?: KeptView[]; shape?: KeptShape }
export interface KeptObject { object: KeptObjectMeta; front: Blob; back: Blob | null; views: Array<{ png: Blob; over: boolean }> }
/** `shape`: a scratch scan (its file name only): the Mac moves the file into the kept object's folder. */
export interface KeepInput { name: string; notes?: string; front: Blob; back?: Blob | null; views?: Array<{ png: Blob; over: boolean }>; shape?: { file: string; scannedAt: number } | null }
/** What one kept object's turntable may weigh (the launcher's store refuses more: scripts/tai-store/objects.mjs): at
 *  most KEPT_VIEWS_MAX views beyond the front, and KEPT_OBJECT_MAX_BYTES for all its pictures together. */
export const KEPT_VIEWS_MAX = 11, KEPT_OBJECT_MAX_BYTES = 12 * 1024 * 1024;
/** The views that fit the cap, and how many were dropped. Dropped first: the round view kept last, then the one before
 *  it, until it fits; then the turned-over views, last first. The front is never dropped. */
export function fitKeptViews<T extends { png: { size: number } | { length: number }; over: boolean }>(frontBytes: number, views: readonly T[]): { views: T[]; dropped: number } {
  const size = (v: T) => 'size' in v.png ? v.png.size : v.png.length, keep = [...views];
  const total = () => frontBytes + keep.reduce((a, v) => a + size(v), 0);
  while (keep.length && (keep.length > KEPT_VIEWS_MAX || total() > KEPT_OBJECT_MAX_BYTES)) {
    let at = -1;
    for (let i = keep.length - 1; i >= 0; i--) if (!keep[i]!.over) { at = i; break; }
    keep.splice(at >= 0 ? at : keep.length - 1, 1);
  }
  return { views: keep, dropped: views.length - keep.length };
}
export interface FindResult { found: true; object: KeptObjectMeta; by: 'name' | 'notes' }

export class KeptObjectsError extends Error {
  constructor(message: string, readonly code: string, readonly status: number) { super(message); this.name = 'KeptObjectsError'; }
}

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
/** Tests and the probe harness hand in their own fetch. */
export function setKeptObjectsFetch(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }

const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function call<T>(path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetchImpl(`/launcher/tai/objects/${path}`, body === undefined ? { headers: HEADERS } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) }); }
  catch (e) { throw new KeptObjectsError(`LocAI is not answering, so kept objects can't be reached (${String((e as Error)?.message ?? e).slice(0, 120)}).`, 'unreachable', 0); }
  const out = await r.json().catch(() => ({})) as { error?: string; code?: string };
  if (!r.ok) throw new KeptObjectsError(String(out?.error ?? `Kept objects answered HTTP ${r.status}.`), String(out?.code ?? `http-${r.status}`), r.status);
  return out as T;
}

async function toBase64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer()); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
const pngBlob = (b64: string) => new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' });

/** Keep an object: its cut-out (PNG), optional other side (PNG), name and TIA's notes. Returns what was stored. */
export async function keepObject(input: KeepInput): Promise<KeptObjectMeta> {
  const views = await Promise.all((input.views ?? []).map(async v => ({ png: await toBase64(v.png), over: v.over })));
  const body = { name: input.name, notes: input.notes ?? '', front: await toBase64(input.front), back: input.back ? await toBase64(input.back) : null, ...(views.length ? { views } : {}), ...(input.shape ? { shape: input.shape } : {}) };
  return (await call<{ object: KeptObjectMeta }>('keep', body)).object;
}
/** v6.8.8.1 C5: a scan made after the object was kept moves into its folder. */
export async function attachKeptShape(id: string, shape: { file: string; scannedAt: number }): Promise<KeptObjectMeta> {
  return (await call<{ object: KeptObjectMeta }>('attach-shape', { id, shape })).object;
}
/** Every kept object, newest first (no pictures). */
export async function listKeptObjects(): Promise<KeptObjectMeta[]> { return (await call<{ objects: KeptObjectMeta[] }>('list')).objects; }
/** One kept object with its pictures, or null when it is not there. */
export async function getKeptObject(id: string): Promise<KeptObject | null> {
  try {
    const r = await call<{ object: KeptObjectMeta; front: string; back: string | null; views?: Array<{ png: string; over: boolean }> }>('get', { id });
    return { object: r.object, front: pngBlob(r.front), back: r.back ? pngBlob(r.back) : null, views: (r.views ?? []).map(v => ({ png: pngBlob(v.png), over: v.over === true })) };
  } catch (e) { if (e instanceof KeptObjectsError && e.code === 'not-found') return null; throw e; }
}
/** Rename it or change TIA's notes. */
export async function updateKeptObject(id: string, change: { name?: string; notes?: string }): Promise<KeptObjectMeta> {
  return (await call<{ object: KeptObjectMeta }>('update', { id, ...change })).object;
}
/** "Show me my capo": the best match by name or notes, or null when nothing kept matches. */
export async function findKeptObject(query: string): Promise<FindResult | null> {
  const r = await call<{ found: boolean; object?: KeptObjectMeta; by?: 'name' | 'notes' }>('find', { query });
  return r.found && r.object ? { found: true, object: r.object, by: r.by ?? 'name' } : null;
}
/** Delete one: its files are removed. `removed` is false when it was already gone. */
export async function deleteKeptObject(id: string): Promise<{ removed: boolean; filesLeft: number }> { return call('delete', { id }); }
/** "Clear all": every kept object and its files. */
export async function clearKeptObjects(): Promise<{ removed: number; filesLeft: number }> { return call('clear', { all: true }); }
