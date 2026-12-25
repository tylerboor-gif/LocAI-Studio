// ── pocket/notices.ts (v6.8.8.14 session 3, Gate B) — notices on this iPhone while TIA is closed ──
//
// iOS gives this app an address at its push service, sealed to this Mac's key; the Mac keeps it with this phone and sends there itself (scripts/remote/link-push.mjs). Each request
// is signed by this phone's own key: these are plain requests, with no line to prove itself on. What a notice says is written on this phone (sw.ts); none of it travels.
import { requestText } from '../utils/tai/link/protocol';
import { hex, sha256, signText, type PocketDevice } from './deviceKey';

export interface NoticeView { key: string; on: boolean; /** which address the Mac has, as the start of its SHA-256 */ endpoint?: string; last: { at: number; ok: boolean; kind?: string; reason?: string } | null }
type Me = Pick<PocketDevice, 'id' | 'keys'>;
type Reg = ServiceWorkerRegistration & { pushManager?: PushManager };
export class NoticeProblem extends Error { constructor(message: string, readonly code = '') { super(message); } }

/** One signed request to the Mac. */
async function ask<T>(d: Me, method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
  const text = body === undefined ? '' : JSON.stringify(body), at = Date.now();
  const signature = await signText(d.keys, requestText(d.id, at, `${method} ${path}`, hex(await sha256(text))));
  let r: Response; try { r = await fetch(path, { method, cache: 'no-store', headers: { 'X-TIA-Device': d.id, 'X-TIA-At': String(at), 'X-TIA-Signature': signature, ...(text ? { 'Content-Type': 'application/json' } : {}) }, ...(text ? { body: text } : {}) }); } catch { throw new NoticeProblem('Your Mac does not answer now.', 'unreachable'); }
  const b = await r.json().catch(() => ({})) as T & { error?: string; reason?: string };
  if (!r.ok) throw new NoticeProblem(b.error ?? 'Your Mac did not take that.', b.reason ?? String(r.status));
  return b;
}
export const readNotices = (d: Me): Promise<NoticeView> => ask(d, 'GET', '/link/v1/push/key');
export const testNotice = (d: Me): Promise<{ inMs: number }> => ask(d, 'POST', '/link/v1/push/test', {});

const bytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const same = (a: ArrayBuffer | null | undefined, b: Uint8Array) => { if (!a) return true; const x = new Uint8Array(a); return x.length === b.length && x.every((v, i) => v === b[i]); };   // a browser that does not say is taken at its word
const worker = async (): Promise<Reg | null> => (!('serviceWorker' in navigator) ? null : Promise.race([navigator.serviceWorker.ready as Promise<Reg>, new Promise<null>(r => setTimeout(() => r(null), 5000))]));
/** Why there can be none here, or null. */
export function noNotices(): string | null { return !('Notification' in globalThis) || !('PushManager' in globalThis) || !('serviceWorker' in navigator) ? 'This browser has none. Open TIA from the Home Screen.' : Notification.permission === 'denied' ? 'iOS holds them back. Allow them in Settings › Notifications › TIA.' : null; }

async function subscribe(reg: Reg, key: string): Promise<PushSubscription> {
  const k = bytes(key), had = await reg.pushManager!.getSubscription();
  if (had && same(had.options?.applicationServerKey, k)) return had;
  await had?.unsubscribe();   // it was made for another key of this Mac's
  return reg.pushManager!.subscribe({ userVisibleOnly: true, applicationServerKey: k });
}
/** He turned them on. iOS is asked first, in the tap itself. */
export async function noticesOn(d: Me): Promise<NoticeView> {
  const why = noNotices(); if (why) throw new NoticeProblem(why);
  if (await Notification.requestPermission() !== 'granted') throw new NoticeProblem('iOS did not allow them. You can change that in Settings › Notifications › TIA.');
  const reg = await worker(); if (!reg?.pushManager) throw new NoticeProblem('The part of TIA that shows notices did not start. Reload the app and try again.');
  const { key } = await readNotices(d);
  let sub: PushSubscription; try { sub = await subscribe(reg, key); } catch (e) { throw new NoticeProblem(`iOS gave no address for notices: ${String((e as Error)?.message ?? e).slice(0, 160)}`); }
  return ask(d, 'POST', '/link/v1/push/subscribe', { subscription: sub.toJSON() });
}
/** Off here at once; the Mac is told, and forgets the address. */
export async function noticesOff(d: Me): Promise<NoticeView> { try { await (await (await worker())?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* the Mac forgets it below */ } return ask(d, 'POST', '/link/v1/push/unsubscribe', {}); }
/** iOS may give another address by itself, and the Mac drops one that ended: while he wants notices, the Mac has the right one each time TIA opens. */
export async function keepNotices(d: Me): Promise<void> {
  if (noNotices() || Notification.permission !== 'granted') return;
  const reg = await worker(); if (!reg?.pushManager) return;
  const v = await readNotices(d), sub = await subscribe(reg, v.key);
  if (!v.on || v.endpoint !== hex(await sha256(sub.endpoint)).slice(0, 16)) await ask(d, 'POST', '/link/v1/push/subscribe', { subscription: sub.toJSON() });
}
