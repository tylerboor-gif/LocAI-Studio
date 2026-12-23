// ── sleep/sleepWork.ts (v6.8.8.6 Gate V, V1; v6.8.8.11 s2 Gate A) — the sleep pass shows as Dreaming while the page is open ──
// The pass (and practice, one of its steps) runs in the launcher (scripts/tai-store/sleep.mjs); the page can only ask.
// While the page is visible it asks every `everyMs`, and marks the pass as her background work (jobs/background.ts, its own
// Dreaming look and node) while it says it runs. Until v6.8.8.11 it was one of her "working" marks and read "processing".
// A hidden page does not ask; it asks once as soon as it is shown again. Nothing is stored. TIA appearing reads nothing
// from the launcher (v6.8.5.3 round 2): the first ask waits `firstMs`, as long as the standing layer's first read.
import { endBackground, markBackground } from '../jobs/background';
import { sleepStatus, type SleepStatus } from './client';

export const SLEEP_POLL_MS = 20_000;
/** The first ask waits as long as the standing layer's first read (standing/live.ts STANDING_START_DELAY_MS). */
export const SLEEP_FIRST_ASK_MS = 30_000;
type Read = Pick<SleepStatus, 'state' | 'open'> & Partial<Pick<SleepStatus, 'runningSince'>>;
/** Where the pass is, for a status: its step in words, how far it is, and when it began (the launcher's word; an older
 *  launcher does not say). Null when it is not running. Pure. */
export function sleepWorkOf(s: Read | null | undefined): { line: string; level?: number; since: number | null } | null {
  if (s?.state !== 'running') return null;
  const o = s.open, since = typeof s.runningSince === 'number' ? s.runningSince : null;
  return o && o.steps > 0 ? { line: `Step ${Math.min(o.done + 1, o.steps)} of ${o.steps}`, level: o.done / o.steps, since } : { line: 'Starting.', since };
}
export function watchSleepWork(o: { everyMs?: number; firstMs?: number; read?: () => Promise<Read>; visible?: () => boolean } = {}): () => void {
  const everyMs = o.everyMs ?? SLEEP_POLL_MS, firstMs = o.firstMs ?? SLEEP_FIRST_ASK_MS, read = o.read ?? sleepStatus;
  const visible = o.visible ?? (() => typeof document === 'undefined' || document.visibilityState === 'visible');
  let live = true, busy = false, started = false, t: ReturnType<typeof setInterval> | undefined;
  const ask = async () => {
    if (!live || busy || !started || !visible()) return;
    busy = true;
    try { const w = sleepWorkOf(await read()); if (!live) return; if (w) markBackground('dreaming', w); else endBackground('dreaming'); }
    catch { if (live) endBackground('dreaming'); }   // the launcher did not answer: nothing is known to be running
    finally { busy = false; }
  };
  const first = setTimeout(() => { started = true; void ask(); t = setInterval(() => { void ask(); }, everyMs); }, firstMs);
  const shown = () => { void ask(); };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', shown);
  return () => { live = false; clearTimeout(first); if (t) clearInterval(t); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', shown); endBackground('dreaming'); };
}
