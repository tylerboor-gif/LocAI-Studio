// ── pocket/deviceKey.ts (v6.8.8.14 session 1, Gate A2) — the key that makes this phone this phone ──
//
// A P-256 key the browser makes and never gives out (`extractable: false`): it is kept in IndexedDB as the browser's own key object, so not
// even this page can read it. Home knows the public half (scripts/remote/link-identity.mjs) and takes nothing from this phone without a
// signature by the other. It belongs to the Home Screen app alone: Safari keeps its storage apart, which is why nothing is made there.
import { LINK, pairSealText, pairText, proofText, wordsOf } from '../../scripts/remote/tia-link-protocol.mjs';

export const KEY_DB = 'tia-pocket-keys';
const STORE = 'device';
/** What is kept: the paired phone, or a pairing that was begun (he may look at his Mac and come back to a page that was closed). */
export interface PocketDevice { state: 'paired' | 'pending'; id: string; name: string; keys: CryptoKeyPair; pairedAt: number; /** while pending */ words?: [string, string, string]; until?: number }

const text = new TextEncoder();
export const b64url = (b: ArrayBuffer | Uint8Array): string => { let s = ''; for (const x of b instanceof Uint8Array ? b : new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const sha256 = async (s: string): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(s)));
export const sha256Bytes = async (b: Uint8Array<ArrayBuffer>): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest('SHA-256', b));
export const hex = (b: Uint8Array): string => Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
export const random32 = (): string => b64url(crypto.getRandomValues(new Uint8Array(32)));

export const makeKeys = (): Promise<CryptoKeyPair> => crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
/** The public half, as Home takes it and as the pairing words are made of it. */
export async function publicHalf(keys: CryptoKeyPair): Promise<{ jwk: { kty: string; crv: string; x: string; y: string }; raw: string }> {
  const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', keys.publicKey);
  return { jwk: { kty: kty!, crv: crv!, x: x!, y: y! }, raw: b64url(await crypto.subtle.exportKey('raw', keys.publicKey)) };
}
/** ECDSA P-256 with SHA-256: base64url of the 64 raw bytes r||s, as the contract asks (`x-link.signing.signature`). */
export const signText = async (keys: CryptoKeyPair, what: string): Promise<string> => b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, keys.privateKey, text.encode(what)));
/** This phone's answer to Home's challenge. */
export const signProof = (d: Pick<PocketDevice, 'keys' | 'id'>, nonce: string, epoch: string): Promise<string> => signText(d.keys, proofText(nonce, d.id, epoch));

/** What the phone seals before it has seen anything of Home's, and the three words after. */
export const sealOf = async (rawKey: string, nonce: string): Promise<string> => b64url(await sha256(pairSealText(rawKey, nonce)));
export const wordsFor = async (p: { code: string; homeKey: string; deviceKey: string; homeNonce: string; deviceNonce: string }): Promise<[string, string, string]> => wordsOf(await sha256(pairText(p)));
export const PAIR_PATH = `${LINK.path.remote}/pair`;

/* ── kept in the browser's own store ── */
function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => { const r = indexedDB.open(KEY_DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore(STORE); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error ?? new Error('This phone’s storage did not open.')); r.onblocked = () => no(new Error('This phone’s storage is in use by another TIA page.')); });
}
async function inStore<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try { return await new Promise<T>((ok, no) => { const t = db.transaction(STORE, mode), r = f(t.objectStore(STORE)); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error ?? new Error('This phone could not store that.')); }); } finally { db.close(); }
}
export async function loadDevice(): Promise<PocketDevice | null> {
  const d = await inStore<PocketDevice | undefined>('readonly', s => s.get('me'));
  return d && typeof d.id === 'string' && d.keys?.privateKey ? d : null;
}
export const saveDevice = async (d: PocketDevice): Promise<void> => { await inStore('readwrite', s => s.put(d, 'me')); };
/** The key is gone for good: the whole store is deleted, not emptied. */
export function wipeDevice(): Promise<void> {
  return new Promise((ok, no) => { const r = indexedDB.deleteDatabase(KEY_DB); r.onsuccess = () => ok(); r.onerror = () => no(r.error ?? new Error('This phone could not delete its key.')); r.onblocked = () => no(new Error('Close TIA’s other page on this phone, then try again.')); });
}
