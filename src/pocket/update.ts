// ── pocket/update.ts (v6.8.8.14 session 3, Gate 0.1) — a new TIA from the Mac, without closing the app twice ──
//
// Cause: iOS keeps a Home Screen app as it was opened. LocAI on the Mac could be a new one for days while the page here was the old one, until he closed it twice. The part
// that runs while TIA is closed (sw.ts) is looked at again whenever he comes back; when another build of it takes over, and this page is not that build, he is told.
export const APP_BUILD: string = (() => { try { return new URL(document.querySelector<HTMLScriptElement>('script[src*="/app.js"]')!.src).searchParams.get('v') ?? ''; } catch { return ''; } })();
export function watchUpdates(onNew: () => void): () => void {
  const w = (globalThis.navigator as Navigator | undefined)?.serviceWorker; if (!w) return () => undefined;
  const ask = () => w.controller?.postMessage({ tia: 'build?' });
  // Asked a little after he comes back, when a newer worker has had time to take over; never as the page opens, when the page can be newer than the worker that is still there.
  let timer: ReturnType<typeof setTimeout> | undefined; const look = () => { if (document.visibilityState === 'hidden') return; void w.getRegistration('/remote/').then(r => r?.update()).catch(() => undefined); clearTimeout(timer); timer = setTimeout(ask, 3000); };
  const told = (e: MessageEvent) => { const m = e.data as { tia?: string; build?: string } | null; if (m?.tia === 'build' && m.build && APP_BUILD && m.build !== APP_BUILD) onNew(); };
  w.addEventListener('controllerchange', ask); w.addEventListener('message', told); document.addEventListener('visibilitychange', look);
  return () => { clearTimeout(timer); w.removeEventListener('controllerchange', ask); w.removeEventListener('message', told); document.removeEventListener('visibilitychange', look); };
}
/** The newest one, now: what runs behind the page is fetched first, so the next page is not the old one again. */
export async function reloadApp(): Promise<void> { try { await Promise.race([navigator.serviceWorker?.getRegistration('/remote/').then(r => r?.update()), new Promise(r => setTimeout(r, 2500))]); } catch { /* the page itself still comes from the Mac */ } location.reload(); }
