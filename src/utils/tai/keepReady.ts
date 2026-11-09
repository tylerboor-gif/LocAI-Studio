// ── keepReady.ts (v6.8.6.5 close) — "Keep TAI ready while LocAI is open" ─────────────────────────────────────────────
//
// TAI prepares himself in the background so the owner does not press Check Readiness and the first reply is not spoken by
// the Apple voice because Pocket was cold. This file is only the scheduler. The work is the existing coordinator
// (taiReadiness.checkTaiReadiness with `prepare`), which reuses the one voice warm path, Qwen's launch, the native apps
// and Apple's `appleModel prewarm`. It never opens the microphone, starts a session, changes a consent or contacts a cloud
// service (the coordinator's own guarantees, stated in every report).
//
//   start      a few seconds after LocAI opens (startup and the UI stay responsive), then
//   mode       after the owner switches the option or voice, and
//   watch      every minute a light recheck; only when a part is no longer ready (an unload, a restart, a failed load) it
//              prepares again, with a growing pause while something stays unavailable (no hammering).
// Off, or an option with nothing local to prepare, or a live session: it does nothing.
import { loadTtsPrefs } from './ttsPrefs';
import type { TaiSessionMode } from './sessionProtocol';
import type { ReadinessReport } from './taiReadiness';

export const KEEP_READY_START_DELAY_MS = 3_000;
export const KEEP_READY_MODE_DELAY_MS = 1_000;
export const KEEP_READY_WATCH_MS = 60_000;
export const KEEP_READY_WATCH_MAX_MS = 300_000;
/** The options with something local to prepare (cloud lanes, Notes and Rehearsal need nothing prepared). */
export const KEEP_READY_MODES: ReadonlySet<TaiSessionMode> = new Set<TaiSessionMode>(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'apple-local', 'macgpt']);

export interface KeepReadyTarget { mode: TaiSessionMode; voiceId: string | null | undefined }
export type KeepReadySkip = 'off' | 'no-target' | 'mode-not-local' | 'live' | 'running';
export type KeepReadyNote = { kind: 'skip'; why: KeepReadySkip; target: KeepReadyTarget | null } | { kind: 'pass'; prepared: boolean; target: KeepReadyTarget; report: ReadinessReport };
export interface KeepReadyDeps {
  enabled: () => boolean;
  target: () => KeepReadyTarget | null;
  /** True while a voice session is live or a manual check is running: the scheduler waits. */
  busy: () => boolean;
  check: (t: KeepReadyTarget, o: { prepare: boolean }) => Promise<ReadinessReport>;
  /** Checkpoint B: what the scheduler decided, for the launcher's trace (why it did nothing, or the pass it ran). Never throws into the cycle. */
  note?: (e: KeepReadyNote) => void;
  setTimer?: (f: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

/** The parts TAI needs that are not ready. Calendar consent (owner's choice), the microphone and "not needed" never count. */
export function partsNotReady(r: ReadinessReport): string[] {
  return r.items.filter(i => i.id !== 'calendar' && i.id !== 'microphone' && i.state !== 'ready' && i.state !== 'not-needed').map(i => i.id);
}

export function createKeepReady(d: KeepReadyDeps) {
  const set = d.setTimer ?? ((f: () => void, ms: number) => { const h = setTimeout(f, ms); (h as { unref?: () => void }).unref?.(); return h; }), clear = d.clearTimer ?? ((h: unknown) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let lastSkip: KeepReadySkip | null = null, timer: unknown = null, running = false, stopped = false, wantPrepare = false, watchMs = KEEP_READY_WATCH_MS, last: ReadinessReport | null = null;
  const arm = (ms: number) => { if (timer) clear(timer); timer = stopped ? null : set(() => { timer = null; void cycle(); }, ms); };
  async function cycle(): Promise<void> {
    if (stopped) return;
    const on = d.enabled(), t = on ? d.target() : null;
    const skip: KeepReadySkip | null = !on ? 'off' : !t ? 'no-target' : !KEEP_READY_MODES.has(t.mode) ? 'mode-not-local' : running ? 'running' : d.busy() ? 'live' : null;
    if (skip || !t) {
      if (skip !== lastSkip) { lastSkip = skip; try { d.note?.({ kind: 'skip', why: skip ?? 'no-target', target: t }); } catch { /* trace only */ } }
      arm(watchMs); return;
    }
    lastSkip = null;
    running = true;
    try {
      // A requested prepare (start, mode, switched on) goes straight to prepare; the watch only looks first.
      let r: ReadinessReport;
      let prepared = false;
      if (wantPrepare) { wantPrepare = false; prepared = true; r = await d.check(t, { prepare: true }); }
      else { r = await d.check(t, { prepare: false }); if (partsNotReady(r).length) { prepared = true; r = await d.check(t, { prepare: true }); } }
      last = r;
      try { d.note?.({ kind: 'pass', prepared, target: t, report: r }); } catch { /* trace only */ }
      watchMs = partsNotReady(r).length ? Math.min(KEEP_READY_WATCH_MAX_MS, watchMs * 2) : KEEP_READY_WATCH_MS;
    } catch { watchMs = Math.min(KEEP_READY_WATCH_MAX_MS, watchMs * 2); }   // a failed pass is retried later, never thrown at the page
    finally { running = false; arm(watchMs); }
  }
  return {
    /** Prepare soon: at start (delayed), after a mode or voice change, or when the setting is switched on. */
    kick(reason: 'start' | 'mode' | 'enabled'): void { if (stopped) return; wantPrepare = true; watchMs = KEEP_READY_WATCH_MS; arm(reason === 'start' ? KEEP_READY_START_DELAY_MS : reason === 'mode' ? KEEP_READY_MODE_DELAY_MS : 0); },
    stop(): void { stopped = true; if (timer) clear(timer); timer = null; },
    last: () => last,
    /** Test hook: run one cycle now. */
    cycleNow: cycle,
  };
}

/** Tell the launcher whether the voice's idle-unload timer is paused. The launcher also learns it from every spoken
 *  sentence, so a restarted launcher is told again; this makes the toggle take effect at once. Never throws. */
export async function syncKeepWarm(on: boolean, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<boolean> {
  try {
    const r = await fetchImpl('/launcher/tai/pocket/settings', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify({ keepWarm: on, preload: loadTtsPrefs().pocketPreload }) });
    return r.ok;
  } catch { return false; }
}

/** Tell the launcher (loopback) what keep-ready did: ids, enums and state words only. Never throws. */
export async function postKeepReadyTrace(body: Record<string, unknown>, fetchImpl: typeof fetch = (...a) => fetch(...a)): Promise<boolean> {
  try {
    const r = await fetchImpl('/launcher/tai/pocket/trace', { method: 'POST', headers: { 'X-LocAI-Client': 'locai-app', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return r.ok;
  } catch { return false; }
}
