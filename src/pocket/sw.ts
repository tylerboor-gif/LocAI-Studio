// ── pocket/sw.ts (v6.8.8.14 session 1, Gate A1) — what is there of TIA's app while it is closed ──
//
// Two things only. It keeps the app's own files (never an answer, a message or a key), so opening TIA without a line to the Mac shows her and
// says why, not a browser's error. And it shows a notice and opens the app at what it is about. What reaches a lock screen are fixed
// words: what waits is read in the app, over the line, and one that was answered meanwhile says "Already handled" there.
interface Client { focus(): Promise<unknown>; postMessage(m: unknown): void; url: string }
interface Notice { tag: string; close(): void; data?: { id?: string } }
interface Waits { waitUntil(p: Promise<unknown>): void }
interface Self {
  addEventListener(t: 'install' | 'activate', f: (e: Waits) => void): void;
  addEventListener(t: 'fetch', f: (e: { request: Request; respondWith(r: Promise<Response>): void } & Waits) => void): void;
  addEventListener(t: 'push', f: (e: Waits & { data: { json(): unknown } | null }) => void): void;
  addEventListener(t: 'notificationclick', f: (e: Waits & { notification: Notice }) => void): void;
  addEventListener(t: 'message', f: (e: Waits & { data: unknown; source: { postMessage(m: unknown): void } | null }) => void): void;
  skipWaiting(): Promise<void>; location: Location;
  clients: { claim(): Promise<void>; matchAll(o: object): Promise<Client[]>; openWindow(u: string): Promise<unknown> };
  registration: { showNotification(t: string, o: object): Promise<void>; getNotifications(o?: object): Promise<Notice[]> };
}
const me = globalThis as unknown as Self, BUILD = '%BUILD%', CACHE = `tia-app-${BUILD}`, PAGE = '/remote/';
const FILES = [PAGE, `/remote/app.js?v=${BUILD}`, `/remote/app.css?v=${BUILD}`, '/remote/ears.js', '/remote/manifest.webmanifest', '/remote/icon-180.png', '/remote/icon-192.png'];
const OURS: ReadonlySet<string> = new Set(FILES.map(f => f.split('?')[0]!));
export const NOTICE_WORDS: Readonly<Record<string, string>> = { approval: 'TIA needs your yes', review: 'A Hub result is ready for you', need: 'TIA has something for you', check: 'This is what a notice from TIA looks like' };
const WAIT_MS = 4000;

me.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => undefined).then(() => me.skipWaiting())); });
me.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tia-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => me.clients.claim())); });
me.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== me.location.origin || !OURS.has(u.pathname)) return;   // everything else is between the app and the Mac
  e.respondWith((async () => {
    const held = async () => (await caches.match(r, { ignoreSearch: true })) ?? Response.error();
    try {
      const fresh = await Promise.race([fetch(r), new Promise<null>(ok => setTimeout(() => ok(null), WAIT_MS))]);
      if (!fresh || !fresh.ok) return await held();   // the Mac is away, or Zero-egress is on: the app opens and says so itself
      const copy = fresh.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(u.pathname + u.search, copy)).catch(() => undefined));
      return fresh;
    } catch { return held(); }
  })());
});

const show = (id: string, kind: string) => me.registration.showNotification('TIA', { body: NOTICE_WORDS[kind] ?? 'TIA has something for you', tag: id, icon: '/remote/icon-192.png', badge: '/remote/icon-192.png', data: { id } });
const settle = async (ids: unknown[]) => { for (const n of await me.registration.getNotifications()) if (ids.includes(n.data?.id ?? n.tag)) n.close(); };
/** v6.8.8.14 s3 (Gate B): what still waits, as the open app knows it. A notice about anything else has been dealt with. */
const keepOnly = async (ids: unknown[]) => { for (const n of await me.registration.getNotifications()) { const id = n.data?.id ?? n.tag; if (!ids.includes(id) && !(id === 'tia' && ids.length) && id !== 'mac-test' && id !== 'phone-check') n.close(); } };
me.addEventListener('push', e => { let m: { id?: unknown; kind?: unknown } = {}; try { m = e.data?.json() as typeof m; } catch { /* an empty one */ } e.waitUntil(show(typeof m?.id === 'string' ? m.id.slice(0, 200) : 'tia', String(m?.kind ?? ''))); });
me.addEventListener('message', e => { const m = e.data as { tia?: string; id?: string; kind?: string; ids?: unknown[] } | null; if (m?.tia === 'notify') e.waitUntil(show(String(m.id ?? 'tia'), String(m.kind ?? ''))); else if (m?.tia === 'settled' && Array.isArray(m.ids)) e.waitUntil(settle(m.ids)); else if (m?.tia === 'standing' && Array.isArray(m.ids)) e.waitUntil(keepOnly(m.ids)); else if (m?.tia === 'build?') e.source?.postMessage({ tia: 'build', build: BUILD }); });
me.addEventListener('notificationclick', e => {
  const id = e.notification.data?.id ?? e.notification.tag; e.notification.close();
  e.waitUntil(me.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => { const c = cs.find(x => new URL(x.url).pathname === PAGE); if (c) { c.postMessage({ tia: 'open', id }); await c.focus(); } else await me.clients.openWindow(`${PAGE}#need=${encodeURIComponent(id)}`); }));
});
