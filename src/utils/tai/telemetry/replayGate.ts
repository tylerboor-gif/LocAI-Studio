// ── telemetry/replayGate.ts (v6.8.8.7 session 5, Gate U3) — the one place that says a conversation replay is running ──
// Ty's 12-08 replay: a real reminder was spoken into the replay's first reply. While a replay runs, everything of his that
// would speak (reminders, Says, timers, the start brief: standing/live.ts speakUp, sayWhenQuiet and runStartBrief;
// standing/timers.ts ring) waits here, and is delivered after it ends, however it ends. Nothing else reads it. No imports.
let running: Promise<void> | null = null, release: (() => void) | null = null;
/** A replay began (telemetry/replay.ts runConversationReplay). */
export function replayStarted(): void { if (running) return; running = new Promise<void>(r => { release = r; }); }
/** It ended (finished, stopped or failed): what waited is delivered now. */
export function replayEnded(): void { const r = release; running = null; release = null; r?.(); }
export const replayRunning = (): boolean => running != null;
/** Resolves at once when no replay runs, else when it ends. */
export const afterReplay = (): Promise<void> => running ?? Promise.resolve();
