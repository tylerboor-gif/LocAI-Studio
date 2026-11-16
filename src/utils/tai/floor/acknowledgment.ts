// ── floor/acknowledgment.ts (v6.8.7.4 D1.2) — one short true line when the answer is not ready in time ──
//
// When no answer sound is ready 1.2 s after Ty's turn ends (end of speech for a spoken turn, the send for a typed one),
// TAI says one short line from the fixed table below, chosen by LocAI from what the turn is doing (floor/turnFloor.ts).
// No model writes it (house rule 4) and every line is true of the turn when it is said. A turn LocAI sent straight to
// Apple for a short answer (path `light`) waits until 3.0 s instead, so a light turn answered in time gets none; if it
// is handed up (path `slow`) after 1.2 s, the line comes at once. Nothing is said once the answer's first sound was
// requested, after Stop, an interruption or a newer turn, or when the line's audio is not ready (never a synthesis on the
// turn). Never the same line twice running, across turns.
//
// This module holds the table, the choice of line and the timing, with an injectable clock; the voice path plays it.
import { subscribeTurnFloor, turnFloor, type TurnDoing, type TurnFloorState } from './turnFloor';

export const ACK_LINES: Readonly<Record<TurnDoing, readonly string[]>> = {
  thinking: ['Thinking about that.', 'Let me think.', 'One moment.'],
  looking: ['Looking at it.', 'Let me take a look.'],
  calendar: ['Checking your calendar.', 'Let me check your calendar.'],
  'looking-up': ['Let me look that up.', 'Looking that up.'],
  'private-cloud': ["Asking Apple's private cloud.", "Let me ask Apple's private cloud."],
};
/** Every line, for preparing the voice once. */
export const ALL_ACK_LINES: readonly string[] = Object.values(ACK_LINES).flat();
/** After the turn ends: the acknowledgment's deadline, and the later one for a light turn. */
export const ACK_DEADLINE_MS = 1200;
export const ACK_LIGHT_DEADLINE_MS = 3000;

export interface AckChoice { doing: TurnDoing; line: number; text: string }
let lastSpoken: string | null = null;
const rotation: Partial<Record<TurnDoing, number>> = {};
/** The line for what the turn is doing: the next in that row, never the line said last (across turns). Pure apart from
 *  the rotation; `last` defaults to the last line actually said. */
export function chooseAckLine(doing: TurnDoing, last: string | null = lastSpoken): AckChoice {
  const row = ACK_LINES[doing] ? doing : 'thinking', lines = ACK_LINES[row];
  let i = (rotation[row] ?? 0) % lines.length;
  if (lines[i] === last && lines.length > 1) i = (i + 1) % lines.length;
  rotation[row] = i + 1;
  return { doing: row, line: i, text: lines[i] };
}
/** The line was really said (its first sound played). */
export function noteAckSpoken(text: string): void { lastSpoken = text; }
export const lastAckSpoken = (): string | null => lastSpoken;

export interface AckClock { now(): number; set(fn: () => void, ms: number): unknown; clear(id: unknown): void }
const realClock: AckClock = { now: () => Date.now(), set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id as ReturnType<typeof setTimeout>) };
export type AckState = 'waiting' | 'postponed' | 'fired' | 'not-ready' | 'answered' | 'cancelled';
export interface AckHandle {
  /** The answer's first sound was requested (or is ready): no acknowledgment from here on. */
  answerSoundRequested(): void;
  /** Stop, an interruption, a newer turn or the reply ended: no acknowledgment from here on. */
  cancel(): void;
  readonly state: AckState;
}

/** Plans the acknowledgment for one owner turn. `endedAt` is when the turn ended (same clock). `ready(text)`: the line's
 *  audio is prepared in the current voice; `speak(choice)` plays it (called at most once). */
export function scheduleAcknowledgment(o: { turnId: string; endedAt: number; ready: (text: string) => boolean; speak: (choice: AckChoice) => void;
  clock?: AckClock; floor?: (turnId: string) => TurnFloorState | null; subscribe?: (fn: (s: TurnFloorState) => void) => () => void }): AckHandle {
  const clock = o.clock ?? realClock, floor = o.floor ?? turnFloor, subscribe = o.subscribe ?? subscribeTurnFloor;
  let state: AckState = 'waiting', timer: unknown = null, unsubscribe: (() => void) | null = null;
  const settle = (s: AckState) => {
    if (timer != null) { clock.clear(timer); timer = null; }
    try { unsubscribe?.(); } catch { /* never breaks a turn */ }
    unsubscribe = null; state = s;
  };
  const open = () => state === 'waiting' || state === 'postponed';
  const fire = () => {
    if (!open()) return;
    const choice = chooseAckLine(floor(o.turnId)?.doing ?? 'thinking');
    if (!o.ready(choice.text)) { settle('not-ready'); return; }   // never a synthesis on the turn: no line at all
    settle('fired');
    try { o.speak(choice); } catch { /* the acknowledgment never breaks a turn */ }
  };
  const atDeadline = () => {
    timer = null;
    if (!open()) return;
    if (floor(o.turnId)?.path !== 'light') { fire(); return; }
    // A light turn: LocAI sent it straight to Apple for a short answer. It gets its time; handed up, the line comes now.
    state = 'postponed';
    unsubscribe = subscribe(s => { if (s.turnId === o.turnId && s.path === 'slow' && state === 'postponed') fire(); });
    timer = clock.set(() => { timer = null; fire(); }, Math.max(0, o.endedAt + ACK_LIGHT_DEADLINE_MS - clock.now()));
  };
  timer = clock.set(atDeadline, Math.max(0, o.endedAt + ACK_DEADLINE_MS - clock.now()));
  return {
    answerSoundRequested() { if (open()) settle('answered'); },
    cancel() { if (open()) settle('cancelled'); },
    get state() { return state; },
  };
}
export function resetAcknowledgmentForTests(): void { lastSpoken = null; for (const k of Object.keys(rotation)) delete rotation[k as TurnDoing]; }
