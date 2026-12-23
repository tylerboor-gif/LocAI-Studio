// ── jobs/background.ts (v6.8.8.11 session 2, Gate A; Ty 12-22, locked) — the background work she shows on her stage ──
// Three kinds of work have a look and a lit node of their own: the sleep pass (Dreaming), a check-up or a conversation
// replay (Check-up running), and her note for next time (Handover note). Each is marked here by whoever already knows it
// runs, from what it already reads: the sleep watcher's status (sleep/sleepWork.ts), the Check-up page's run
// (insights/useCheckRun.ts), and the job queue (`noteJob`, below). Nothing here asks, polls or guesses.
// Before, the sleep pass was one of her "working" marks (hands/events.ts), so a sleeping TIA read "processing", and it hid
// whatever else she was working on. In memory only.
import type { Job } from './queue';

export type BackgroundKind = 'dreaming' | 'checkup-running' | 'handover-note';
/** In the order one look is chosen when several run. */
export const BACKGROUND_KINDS: readonly BackgroundKind[] = ['dreaming', 'checkup-running', 'handover-note'];
export interface BackgroundWork {
  kind: BackgroundKind;
  /** where it is, in words ("Step 2 of 9", "Writing the note.") */ line: string;
  /** when it began, as the work itself says; when it does not say, when this page first saw it (`sinceSeen`) */ since: number; sinceSeen?: boolean;
  /** how far it is, 0..1, only when the work counts its own steps */ level?: number;
  /** ends it (absent: it cannot be ended from here) */ cancel?: () => void;
}
const marks = new Map<BackgroundKind, BackgroundWork>();
const listeners = new Set<() => void>();
let rev = 0;
const emit = () => { rev++; for (const f of [...listeners]) { try { f(); } catch { /* one reader never stops the rest */ } } };
export const subscribeBackground = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const backgroundRevision = () => rev;
export const backgroundMark = (kind: BackgroundKind): BackgroundWork | null => marks.get(kind) ?? null;
/** It runs, or it moved on (the same kind again). Without `since` it keeps the one it had, else now, as first seen. */
export function markBackground(kind: BackgroundKind, w: { line: string; since?: number | null; level?: number; cancel?: () => void }): void {
  const was = marks.get(kind), told = typeof w.since === 'number' && Number.isFinite(w.since) ? w.since : null;
  const next: BackgroundWork = { kind, line: w.line, since: told ?? was?.since ?? Date.now(), ...(told === null ? { sinceSeen: true } : {}), ...(w.level !== undefined ? { level: Math.max(0, Math.min(1, w.level)) } : {}), ...(w.cancel ? { cancel: w.cancel } : {}) };
  if (was && was.line === next.line && was.since === next.since && was.level === next.level && was.cancel === next.cancel) return;
  marks.set(kind, next); emit();
}
export function endBackground(kind: BackgroundKind): void { if (marks.delete(kind)) emit(); }
/** The handover note's job, while it runs (a queued one is waiting, not work): read from her job queue. Pure. */
export function noteJob(jobs: readonly Job[], cancel?: (id: string) => void): BackgroundWork | null {
  const j = jobs.find(x => x.kind === 'handover-note' && x.state === 'running');
  return j ? { kind: 'handover-note', line: j.progress.trim() || 'Starting.', since: j.startedAt ?? j.createdAt, ...(cancel ? { cancel: () => cancel(j.id) } : {}) } : null;
}
/** What runs now, in BACKGROUND_KINDS order: the marks, and the note's job. */
export function backgroundNow(note: BackgroundWork | null = null): BackgroundWork[] {
  return BACKGROUND_KINDS.map(k => (k === 'handover-note' ? note : null) ?? marks.get(k) ?? null).filter((w): w is BackgroundWork => !!w);
}
/** Tests only. */
export function resetBackgroundForTests(): void { marks.clear(); rev++; }
