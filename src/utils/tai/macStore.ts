// ── macStore.ts (v6.8.7.3 D3) — TAI's saved conversations and preferences live on the Mac, not in the browser ──
// The launcher's store under .locai/tai/store/ (scripts/tai-store/browser-store.mjs). Two things moved:
//   · Transcripts with their retained look images (transcriptStore.ts, lookMedia.ts): `taiStoreGetStrict` and
//     `taiStoreAtomicUpdate` have the same shape as the IndexedDB calls they replace; a write is compare-and-swap on the
//     Mac, retried when another write got in first, so read–decide–write stays atomic.
//   · TAI's `locai:tai:*` preferences (prefsStore.ts).
// First run: everything is copied from the browser, counts are verified, and from then on the Mac side is read and
// written. The browser copy is left untouched for one build as a fallback and is no longer written. Until the Mac-side
// store is attached (or when no launcher answers) the browser copy is used, so nothing is lost either way.
import { idbGetStrict, idbAtomicUpdate, idbGetAll, type IdbValue } from '../idb';
import { attachMacPrefs, browserTaiPrefs, macPrefsAttached, prefOnMac, prefsNotOnMac } from './prefsStore';

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
const HEADERS = { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' };
async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetchImpl(`/launcher/tai/store/${path}`, body === undefined ? { headers: HEADERS } : { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(String(out?.error ?? `TAI store HTTP ${r.status}`)), { code: out?.code ?? `http-${r.status}` });
  return out as T;
}

type Wire = { found: boolean; rev: number | null; kind?: 'text' | 'blob'; value?: string; base64?: string; mime?: string };
type WireWrite = { kind: 'text'; value: string } | { kind: 'blob'; base64: string; mime: string } | null;
const fromWire = (w: Wire): IdbValue | undefined => !w.found ? undefined : w.kind === 'blob' ? new Blob([Uint8Array.from(atob(w.base64 ?? ''), c => c.charCodeAt(0))], { type: w.mime ?? '' }) : w.value ?? '';
async function toWire(v: IdbValue | null): Promise<WireWrite> {
  if (v === null) return null;
  if (typeof v === 'string') return { kind: 'text', value: v };
  const bytes = new Uint8Array(await v.arrayBuffer()); let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { kind: 'blob', base64: btoa(bin), mime: v.type };
}

let onMac = false;
/** Whether TAI's records are read from and written to the Mac (after the one-time import). */
export const taiStoreOnMac = () => onMac;

export async function taiStoreGetStrict(key: string): Promise<IdbValue | undefined> {
  if (!onMac) return idbGetStrict(key);
  return fromWire((await call<{ values: Record<string, Wire> }>('kv/read', { keys: [key] })).values[key]!);
}
/** Same contract as idbAtomicUpdate: `update` sees the current values and returns the writes (null deletes). */
export async function taiStoreAtomicUpdate(keys: string[], update: (values: Record<string, IdbValue | undefined>) => Record<string, IdbValue | null>): Promise<void> {
  if (!onMac) return idbAtomicUpdate(keys, update);
  for (let attempt = 0; ; attempt++) {
    const read = (await call<{ values: Record<string, Wire> }>('kv/read', { keys })).values;
    const writes = update(Object.fromEntries(keys.map(k => [k, fromWire(read[k]!)])));
    const wire: Record<string, WireWrite> = {};
    for (const [k, v] of Object.entries(writes)) wire[k] = await toWire(v);
    try { await call('kv/update', { expect: Object.fromEntries(keys.map(k => [k, read[k]!.rev])), writes: wire }); return; }
    catch (e) { if ((e as { code?: string }).code !== 'conflict' || attempt >= 5) throw e; }
  }
}

/** One preference to the Mac. A choice kept in both copies (Zero-egress's record) is sent again until the Mac has it, or he
 *  has changed it again; any other is as it was: sent once. */
const PREF_RETRY_MS = 5000;
async function sendPref(key: string, value: string | null): Promise<void> {
  try { await call('prefs/set', { key, value }); prefOnMac(key, value); }
  catch {
    if (prefsNotOnMac()[key] !== value) return;
    const again = setTimeout(() => { if (prefsNotOnMac()[key] === value) void sendPref(key, value); }, PREF_RETRY_MS);
    (again as { unref?: () => void }).unref?.();
  }
}

export interface MacStoreStart { onMac: boolean; imported?: { prefs: number; records: number }; verified?: boolean; reason?: string }
const KV_PREFIXES = ['tai:transcript', 'tai:media:'];
/** Start of the app: attach the Mac-side store, importing the browser's copy once (copy, verify counts, then read from
 *  the Mac). Never throws: when the launcher does not answer, TIA keeps using the browser copy and says so. */
export async function startMacStore(opts: { fetch?: Fetch; timeoutMs?: number } = {}): Promise<MacStoreStart> {
  if (opts.fetch) fetchImpl = opts.fetch;
  try {
    const timed = <T,>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, j) => setTimeout(() => j(new Error('TIA’s store on the Mac did not answer in time')), opts.timeoutMs ?? 4000))]);
    const status = await timed(call<{ import: { verified?: boolean } | null }>('status'));
    let result: MacStoreStart = { onMac: true };
    if (!status.import?.verified) {
      const prefs = browserTaiPrefs();
      const records = (await Promise.all(KV_PREFIXES.map(p => idbGetAll(p)))).flat();
      let sent = 0;
      for (const r of records) { await call('import', { kv: { [r.key]: await toWire(r.value) } }); sent++; }   // one at a time: a look image can be large
      const done = await call<{ verified: boolean; have: { prefs: number; records: number }; expected: { prefs: number; records: number } }>('import', { prefs, finish: { prefKeys: Object.keys(prefs), recordKeys: records.map(r => r.key) } });
      if (!done.verified) return { onMac: false, verified: false, reason: `The copy to the Mac did not verify (${done.have.records} of ${done.expected.records} conversations records, ${done.have.prefs} of ${done.expected.prefs} settings), so TIA is still using the browser copy.` };
      result = { onMac: true, imported: { prefs: Object.keys(prefs).length, records: sent }, verified: true };
    }
    const all = (await call<{ prefs: Record<string, string> }>('prefs')).prefs;
    // v6.8.8.13 s1 (Gate 0.3): a Zero-egress choice the Mac never took (the launcher was away) wins over its older copy.
    const waiting = prefsNotOnMac();
    for (const [key, value] of Object.entries(waiting)) { if (value === null) delete all[key]; else all[key] = value; }
    attachMacPrefs(all, (key, value) => { void sendPref(key, value); });
    for (const [key, value] of Object.entries(waiting)) void sendPref(key, value);
    onMac = true;
    return result;
  } catch (e) { return { onMac: false, reason: `TIA’s store on the Mac is not reachable (${String((e as Error)?.message ?? e).slice(0, 120)}); using the browser copy for now.` }; }
}
export function resetMacStoreForTests(): void { onMac = false; fetchImpl = (...a) => fetch(...a); }
export { macPrefsAttached };
