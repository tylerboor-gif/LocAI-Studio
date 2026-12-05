// ── sleep/sleepWork.ts (v6.8.8.6 Gate V, V1) — the sleep pass shows as her working while the page is open ──
// The pass (and practice, one of its steps) runs in the launcher (scripts/tai-store/sleep.mjs); the page can only ask.
// While the page is visible it asks every `everyMs`, and marks the pass working (hands/events.ts) while it says it runs.
// A hidden page does not ask; it asks once as soon as it is shown again. Nothing is stored. TIA appearing reads nothing
// from the launcher (v6.8.5.3 round 2): the first ask waits `firstMs`, as long as the standing layer's first read.
import { beginWork, endWork } from '../hands/events';
import { sleepStatus, type SleepStatus } from './client';

export const SLEEP_WORK_ID = 'sleep-pass';
export const SLEEP_POLL_MS = 20_000;
/** The first ask waits as long as the standing layer's first read (standing/live.ts STANDING_START_DELAY_MS). */
export const SLEEP_FIRST_ASK_MS = 30_000;
/** The working line for a status. Null when the pass is not running. Pure. */
export function sleepWorkCaption(s: Pick<SleepStatus, 'state' | 'open'> | null | undefined): string | null {
  if (s?.state !== 'running') return null;
  const o = s.open;
  return o && o.steps > 0 ? `Sleep pass · step ${Math.min(o.done + 1, o.steps)} of ${o.steps}` : 'Sleep pass';
}
export function watchSleepWork(o: { everyMs?: number; firstMs?: number; read?: () => Promise<Pick<SleepStatus, 'state' | 'open'>>; visible?: () => boolean } = {}): () => void {
  const everyMs = o.everyMs ?? SLEEP_POLL_MS, firstMs = o.firstMs ?? SLEEP_FIRST_ASK_MS, read = o.read ?? sleepStatus;
  const visible = o.visible ?? (() => typeof document === 'undefined' || document.visibilityState === 'visible');
  let live = true, busy = false, started = false, t: ReturnType<typeof setInterval> | undefined;
  const ask = async () => {
    if (!live || busy || !started || !visible()) return;
    busy = true;
    try { const c = sleepWorkCaption(await read()); if (!live) return; if (c) beginWork(SLEEP_WORK_ID, c); else endWork(SLEEP_WORK_ID); }
    catch { if (live) endWork(SLEEP_WORK_ID); }   // the launcher did not answer: nothing is known to be running
    finally { busy = false; }
  };
  const first = setTimeout(() => { started = true; void ask(); t = setInterval(() => { void ask(); }, everyMs); }, firstMs);
  const shown = () => { void ask(); };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', shown);
  return () => { live = false; clearTimeout(first); if (t) clearInterval(t); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', shown); endWork(SLEEP_WORK_ID); };
}
