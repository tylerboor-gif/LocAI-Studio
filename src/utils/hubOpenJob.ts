// ── hubOpenJob.ts (v6.8.8 Gate 0, issue 33) — which Hub job is open on Mission Control ──
//
// Mission Control owns its selection; the settings rail's spend chip lives outside it, in the app shell. This tiny store
// lets the chip read the open job without the shell re-rendering on every job change. It holds an id only.

let openId: string | null = null;
const listeners = new Set<() => void>();

export function setOpenHubJob(id: string | null): void {
  if (id === openId) return;
  openId = id;
  for (const fn of [...listeners]) fn();
}
export function getOpenHubJob(): string | null { return openId; }
export function subscribeOpenHubJob(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }
