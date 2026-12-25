/**
 * v6.8.1 §25.3 — TEST LAB-LOCAL EVENTS.
 *
 * A tiny in-memory notification bus so Test Lab experiments (today: the TAI
 * Companion) can REACT to things that already happened. It is deliberately
 * powerless:
 *   · events are facts after the fact, never commands;
 *   · nothing is persisted, sent to a provider, or routed into production;
 *   · subscribers can only change their own presentation.
 * Emitting with no subscribers is a no-op, so production seams that emit here
 * (Decision Lab auditions) behave identically whether or not TAI is open.
 */
export type TestLabEvent =
  | { type: 'composer.route-resolved'; destination: string; label: string }
  | { type: 'composer.route-cleared' }
  | { type: 'composer.route-opened'; destination: string; label: string }
  | { type: 'experiment.changed'; experimentId: string; name: string }
  | { type: 'radial.provider-highlighted'; provider: string }
  /* v6.8.2.1 — Radial Gallery rehearsal facts (truthful; a rehearsal, never a real send). */
  | { type: 'radial.source-selected'; origin: 'local-file' | 'gallery' }
  | { type: 'radial.route-considered'; provider: string; route: string; available: boolean }
  | { type: 'radial.slot-chosen'; route: string; slot: string }
  | { type: 'radial.selection-blocked'; provider: string; route: string; reason: string }
  | { type: 'radial.simulated-transfer'; provider: string; route: string; slot?: string; prefill: boolean }
  | { type: 'radial.cleared' }
  | { type: 'radial.error'; reason: string }
  | { type: 'governor.audition-started'; cases: number }
  | { type: 'governor.audition-completed'; cases: number; ok: boolean }
  /* v6.8.3 P0 — TAI Live Session facts, forwarded by the Session Controller's host bridge. Observation only:
     `via` is the adapter that produced the fact; `rehearsal` marks the disclosed fixture transport. */
  | { type: 'voice.session-state'; sessionId: string; via: TaiVia; rehearsal: boolean; state: string }
  | { type: 'voice.mic-started'; sessionId: string; via: TaiVia; rehearsal: boolean }
  | { type: 'voice.mic-stopped'; sessionId: string; via: TaiVia; rehearsal: boolean; reason: string }
  | { type: 'voice.partial'; sessionId: string; via: TaiVia; rehearsal: boolean; recognizedOn: 'on-device' | 'remote-provider'; text: string }
  | { type: 'voice.final'; sessionId: string; via: TaiVia; rehearsal: boolean; recognizedOn: 'none' | 'on-device' | 'remote-provider'; text: string }
  | { type: 'voice.playback-started'; sessionId: string; via: TaiVia; rehearsal: boolean; responseId: string }
  | { type: 'voice.playback-stopped'; sessionId: string; via: TaiVia; rehearsal: boolean; responseId: string; completed: boolean }
  | { type: 'voice.interruption-detected'; sessionId: string; via: TaiVia; rehearsal: boolean; cause: string }
  | { type: 'voice.response-cancelled'; sessionId: string; via: TaiVia; rehearsal: boolean; responseId: string; remote: boolean }
  | { type: 'voice.session-error'; sessionId: string; via: TaiVia; rehearsal: boolean; reason: string }
  | { type: 'voice.spend-updated'; sessionId: string; via: TaiVia; rehearsal: boolean; estimateUsd: number | null; confidence: string; elapsedMs: number };

/** Which TAI transport produced a voice fact. */
export type TaiVia = 'text' | 'apple-local' | 'qwen-local' | 'qwen-text' | 'gemini-live-free' | 'gemini-live-paid' | 'xai-realtime' | 'openai-live' | 'fixture' | 'apple-intelligence' | 'qwen-apple' | 'macgpt';

export interface StampedTestLabEvent { id: number; at: number; event: TestLabEvent }

const listeners = new Set<(e: StampedTestLabEvent) => void>();
const RECENT = 8;
let recent: StampedTestLabEvent[] = [];
let seq = 0;

export function emitTestLabEvent(event: TestLabEvent): void {
  const stamped = { id: ++seq, at: Date.now(), event };
  recent = [...recent, stamped].slice(-RECENT);
  for (const l of [...listeners]) { try { l(stamped); } catch { /* a visual subscriber can never break an emitter */ } }
}

export function subscribeTestLabEvents(fn: (e: StampedTestLabEvent) => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

/** Bounded recent history, so a companion that was paused can show what it missed. */
export function recentTestLabEvents(sinceId = 0): StampedTestLabEvent[] {
  return recent.filter(e => e.id > sinceId);
}

/** Tests only. */
export function __resetTestLabEventsForTests(): void { recent = []; seq = 0; listeners.clear(); }
