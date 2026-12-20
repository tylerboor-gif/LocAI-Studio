// ── telemetry/replayGate.ts (v6.8.8.7 session 5, Gate U3) — the one place that says a conversation replay is running ──
// Ty's 12-08 replay: a real reminder was spoken into the replay's first reply. While a replay runs, everything of his that
// would speak (reminders, Says, timers, the start brief: standing/live.ts speakUp, sayWhenQuiet and runStartBrief;
// standing/timers.ts ring) waits here, and is delivered after it ends, however it ends. No imports.
// v6.8.8.8 s1 (B1): it is also the replay's one mark for sealing its conversations from Ty's own, both ways. A conversation
// started while it runs carries the mark on its record (sessionController.ts: `replay` on the session, kept in its
// transcript), and the readers and writers honour it: no turn is carried in from an earlier conversation and no handover
// note is read (memory/thread.ts resolveThread, memory/handoverNote.ts loadHandoverNote), none is written from a replay
// conversation (memory/observer.ts), and the conversation Ty has next never carries one in (thread.ts lastOwnConversation).
// v6.8.8.9 s3 (0.2): a replay may run silent: the same turns and records, and her answers shown, not spoken. The voice
// adapter asks `replaySilent()` before each sentence of a reply, and the reply ends as text only with reason REPLAY_SILENT.
let running: Promise<void> | null = null, release: (() => void) | null = null, silent = false;
/** A replay began (telemetry/replay.ts runConversationReplay); `silent`: her answers are not spoken. */
export function replayStarted(o: { silent?: boolean } = {}): void { if (running) return; silent = o.silent === true; running = new Promise<void>(r => { release = r; }); }
/** It ended (finished, stopped or failed): what waited is delivered now. */
export function replayEnded(): void { const r = release; running = null; release = null; silent = false; r?.(); }
/** 0.2: a silent replay runs now, so no reply is spoken. */
export const replaySilent = (): boolean => running != null && silent;
/** 0.2: the reason a reply of a silent replay ends as text only (its route's `silent`; the replay's judge reads it). */
export const REPLAY_SILENT = 'replay-silent';
export const replayRunning = (): boolean => running != null;
/** Resolves at once when no replay runs, else when it ends. */
export const afterReplay = (): Promise<void> => running ?? Promise.resolve();
