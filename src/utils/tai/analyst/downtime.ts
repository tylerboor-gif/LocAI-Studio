// ── analyst/downtime.ts (v6.8.8 Gate A, item 2) — when the clean-up look runs by itself ──
//
// On a TIMER heartbeat only (never the start-up or wake beat, which is when Ty is arriving), at most once every
// CLEANUP_EVERY_MS, and only when TIA's own idle work may run: no conversation live, "Idle work" on in What TIA may do
// without asking, and the Mac idle and not under memory pressure (the same checks the memory noticer and the handover
// note use: standing/client.ts heavyIdleAllowed and the launcher's idle check, Apple kind). It stops between questions
// if a conversation starts. GitHub not connected: nothing more is read and no model is woken. Everything is read-only.
import { CLEANUP_EVERY_MS } from './finding';
import type { CleanupDeps, CleanupResult } from './cleanup';
import type { BeatReason } from '../standing/heartbeat';

export interface DowntimeGate {
  now(): number;
  /** synchronous: no conversation live, idle work allowed (standing/client heavyIdleAllowed, Apple kind) */
  idleAllowed(now: number): boolean;
  /** the launcher's idle check (Mac idle, memory pressure, power) */
  macIdle(): Promise<boolean>;
  lastRunAt(): Promise<number | null>;
  setLastRunAt(at: number): Promise<void>;
  run(d: Pick<CleanupDeps, 'mayContinue'>): Promise<CleanupResult>;
  count?(name: string): void;
}
export type DowntimeOutcome = { ran: false; why: 'zero-egress' | 'not-a-timer-beat' | 'busy-already' | 'not-due' | 'conversation-or-idle-off' | 'mac-busy' | 'github-not-connected' | 'github-unavailable' } | { ran: true; result: CleanupResult };

let running = false;
export async function cleanupInDowntime(reason: BeatReason, g: DowntimeGate): Promise<DowntimeOutcome> {
  if (reason !== 'timer') return { ran: false, why: 'not-a-timer-beat' };
  if (running) return { ran: false, why: 'busy-already' };
  const now = g.now();
  const last = await g.lastRunAt().catch(() => null);
  if (last != null && now - last < CLEANUP_EVERY_MS) return { ran: false, why: 'not-due' };
  if (!g.idleAllowed(now)) return { ran: false, why: 'conversation-or-idle-off' };
  if (!(await g.macIdle().catch(() => false))) return { ran: false, why: 'mac-busy' };
  running = true;
  try {
    const result = await g.run({ mayContinue: () => g.idleAllowed(g.now()) });
    if (result.skipped) { g.count?.(result.skipped === 'github-not-connected' ? 'analystNoGitHub' : 'analystGitHubUnavailable'); return { ran: false, why: result.skipped }; }
    await g.setLastRunAt(now).catch(() => undefined);
    g.count?.('analystCleanupRuns');
    if (result.asked) g.count?.('analystModelAsks');
    if (result.written.length) g.count?.('analystProposals');
    return { ran: true, result };
  } finally { running = false; }
}
