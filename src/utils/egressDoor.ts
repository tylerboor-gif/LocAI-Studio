// ── egressDoor.ts (v6.8.8.13 session 1, Gate 0.3) — with Zero-egress on, the page's one door to the network is shut ──
//
// Cause: Zero-egress was checked where TIA's abilities start, one check per ability, so whatever did not pass such a check
// (every provider call outside TIA, the model lists that refresh by themselves, an ability someone forgot) still left the
// Mac. Here it is kept at the network itself: `fetch`, XMLHttpRequest, WebSocket, EventSource and sendBeacon are wrapped once,
// before anything else in the page runs (egressDoorInstall.ts, main.tsx's first import), and each request reads the setting
// (cloudPrefs.ts zeroEgressBlocks: on, or unreadable) as it is made. Off, a request passes through untouched.
//
// What leaves: any address that is not this page's own or this Mac's (loopback), and this page's own paths that Vite forwards
// to a cloud (CLOUD_PATHS; tests/provider-wire/v68813-zero-egress.ts holds them equal to vite.config.ts). The launcher, the
// local image servers (Forge, ComfyUI) and data: and blob: addresses never leave. What the launcher itself sends is checked
// there (scripts/zero-egress.mjs). A WebRTC connection (v6.8.8.13 s5, GPT Live) has no address to read: it always leaves.
//
// Not covered: a picture, clip or frame an element loads by its `src` (message media has its own check, ChatMedia.tsx
// mediaLoadAllowed), and a link he clicks, which is his browser's.
import { zeroEgressBlocks } from './tai/cloudPrefs';
import { ZERO_EGRESS_CODE } from '../../scripts/zero-egress.mjs';

/** This page's own paths that a request leaves the Mac by: the cloud entries of vite.config.ts's proxy table, and Alibaba's
 *  mediation (scripts/alibaba-mediation.mjs). Matched as Vite matches them: by their start. */
export const CLOUD_PATHS = Object.freeze(['/mgmt', '/openai', '/anthropic', '/kimi', '/deepseek', '/zai', '/imgen', '/v1', '/gemini', '/alibaba-cdn', '/alibaba-cdn-cn', '/zai-cdn', '/xai-cdn', '/alibaba-api', '/alibaba-result', '/provider-asset']);

/** A request Zero-egress stopped before it was sent. `requestSent: false` keeps every retry from trying it again. */
export class ZeroEgressBlocked extends Error {
  readonly code = ZERO_EGRESS_CODE;
  readonly requestSent = false;
  constructor(why: string) { super(why); this.name = 'ZeroEgressBlocked'; }
}
const LOOPBACK = /^(?:localhost|(?:[\w-]+\.)+localhost|127(?:\.\d{1,3}){3}|\[::1\])$/i;
/** Whether a request to this address leaves the Mac. An address that cannot be read counts as leaving. */
export function leavesThisMac(address: unknown, here = globalThis.location?.href ?? 'http://localhost/'): boolean {
  let u: URL, page: URL;
  try { page = new URL(here); u = new URL(typeof address === 'string' ? address : address instanceof URL ? address.href : String((address as Request)?.url ?? address), page); } catch { return true; }
  if (u.protocol === 'data:' || u.protocol === 'blob:') return false;
  if (u.host === page.host && u.host) return CLOUD_PATHS.some(p => u.pathname.startsWith(p));
  return !LOOPBACK.test(u.hostname);
}
/** Stops here, with one sentence that says where to change it, when Zero-egress keeps this request on the Mac. */
export function refuseEgress(address: unknown): void {
  const why = zeroEgressBlocks();
  if (why && leavesThisMac(address)) throw new ZeroEgressBlocked(why);
}

type Door = { fetch?: typeof fetch; XMLHttpRequest?: typeof XMLHttpRequest; WebSocket?: typeof WebSocket; EventSource?: typeof EventSource; RTCPeerConnection?: typeof RTCPeerConnection; navigator?: { sendBeacon?: Navigator['sendBeacon'] } };
const shut = new WeakSet<object>();
/** Wrap every way a page's script can ask the network. Once per target. */
export function installEgressDoor(target: Door = globalThis as unknown as Door): void {
  if (shut.has(target)) return; shut.add(target);
  if (target.fetch) {
    const send = target.fetch.bind(target);
    target.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => { refuseEgress(input); return send(input, init); }) as typeof fetch;
  }
  for (const kind of ['WebSocket', 'EventSource'] as const) {
    const Real = target[kind];
    if (Real) (target as Record<string, unknown>)[kind] = new Proxy(Real, { construct(ctor, args, self) { refuseEgress(args[0]); return Reflect.construct(ctor, args, self); } });
  }
  const Peer = target.RTCPeerConnection;
  if (Peer) target.RTCPeerConnection = new Proxy(Peer, { construct(ctor, args, self) { const why = zeroEgressBlocks(); if (why) throw new ZeroEgressBlocked(why); return Reflect.construct(ctor, args, self); } });
  const xhr = target.XMLHttpRequest?.prototype;
  if (xhr) {
    const { open, send } = xhr, addresses = new WeakMap<object, unknown>();
    xhr.open = function (this: XMLHttpRequest, ...a: Parameters<XMLHttpRequest['open']>) { addresses.set(this, a[1]); return open.apply(this, a); } as XMLHttpRequest['open'];
    xhr.send = function (this: XMLHttpRequest, body) { refuseEgress(addresses.get(this)); return send.call(this, body); };
  }
  const nav = target.navigator, beacon = nav?.sendBeacon;
  if (nav && beacon) {
    const send = beacon.bind(nav);
    try { Object.defineProperty(nav, 'sendBeacon', { configurable: true, writable: true, value: (url: string | URL, data?: BodyInit | null) => { try { refuseEgress(url); } catch { return false; } return send(url, data); } }); } catch { /* a browser that will not have it replaced; LocAI sends none */ }
  }
}
