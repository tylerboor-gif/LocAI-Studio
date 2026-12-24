// ── launcherBase.ts (v6.8.8.13 session 3, Gate A2) — where the launcher is, for a page and for TIA Home ──
//
// In LocAI's window every call to the launcher is `/launcher/…`, on the page's own address: Vite passes it on. TIA Home is a process of
// its own with no page address, so the same call has to name the launcher (`http://127.0.0.1:8890/…`). Some forty files make such calls.
// Rather than teach each one, the address is settled once, at `fetch` itself, before anything in that process runs; every call made
// now or later is covered, and in a window nothing changes at all.
import { refuseEgress } from './egressDoor';

const CLIENT = 'X-LocAI-Client', CLIENT_VALUE = 'locai-app';
let origin: string | null = null;
/** The start of a launcher address in this process: `/launcher` in a window, `http://127.0.0.1:8890` in TIA Home. */
export const launcherBaseUrl = (): string => origin ?? '/launcher';
/** A launcher path ("/tai/store/status") as this process asks for it. */
export const launcherUrl = (path: string): string => `${launcherBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
/** An address as this process must ask for it: `/launcher/x` at the launcher itself when this is not a window. Pure over `base`. */
export function resolveLauncher(address: string, base: string | null = origin): string {
  return base && /^\/launcher(?:\/|$)/.test(address) ? `${base}${address.slice('/launcher'.length) || '/'}` : address;
}
/** For a process that is not a page: `at` is the launcher's own loopback address. Once, before anything asks the network. */
export function installLauncherBase(at: string, target: { fetch: typeof fetch } = globalThis): void {
  const u = new URL(at);
  if (u.protocol !== 'http:' || u.hostname !== '127.0.0.1') throw new Error('The launcher is on this Mac only (http://127.0.0.1).');
  origin = u.origin;
  const send = target.fetch.bind(target);
  target.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    refuseEgress(input);   // Zero-egress: the same door the page has (egressDoor.ts), read as each request is made
    const address = typeof input === 'string' ? resolveLauncher(input) : input;
    if (typeof address !== 'string' || !address.startsWith(`${origin}/`)) return send(address, init);
    const headers = new Headers(init?.headers);
    if (!headers.has(CLIENT)) headers.set(CLIENT, CLIENT_VALUE);
    return send(address, { ...init, headers });
  }) as typeof fetch;
}
