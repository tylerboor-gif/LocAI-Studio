// ── floor/acknowledgment.ts (v6.8.7.4 D1.2) — one short true line when the answer is not ready in time ──
//
// When no answer sound is ready 1.2 s after Ty's turn ends (end of speech for a spoken turn, the send for a typed one),
// TAI says one short line from the fixed table below, chosen by LocAI from what the turn is doing (floor/turnFloor.ts).
// No model writes it (house rule 4) and every line is true of the turn when it is said. A turn LocAI sent straight to
// Apple for a short answer (path `light`) waits until 3.0 s instead, so a light turn answered in time gets none; if it
// is handed up (path `slow`) after 1.2 s, the line comes at once. Nothing is said once the answer's first sound was
// requested, after Stop, an interruption or a newer turn, or when the line's audio is not ready (never a synthesis on the
// turn). Never the same line twice running, across turns; since v6.8.8.10 s1 (A1), never one of the last four.
//
// This module holds the table, the choice of line and the timing, with an injectable clock; the voice path plays it.
import { subscribeTurnFloor, turnFloor, type TurnDoing, type TurnFloorState } from './turnFloor';

export const ACK_LINES: Readonly<Record<TurnDoing, readonly string[]>> = {
  // v6.8.8 Gate T (item 6, Ty's ask): four more ways to say it. Rotation and voicing ahead are unchanged; every line is
  // voiced again when her voice changes (ackVoice.ts).
  /* v6.8.8.10 s1 (A1, Ty 12-19: "an Alexa device"): the same few lines came back turn after turn. Each row has more of the
     short, casual ways he talks, every one still true of what the turn is doing (house rule 4: none says she has done or
     found anything), and the choice never repeats any of the last ACK_RECENT lines said (across rows and turns). */
  thinking: ['Thinking about that.', 'Let me think.', 'One moment.', 'Give me a second.', 'Hmm, let me think.', 'Okay, one sec.', 'Let me work that out.',
    'Just a sec.', 'Hang on.', 'Let me see.', 'Okay, let me think.', 'Mm, one second.', 'Sure, one sec.', 'Right, give me a moment.'],
  looking: ['Looking at it.', 'Let me take a look.', 'Taking a look.', 'Let me see.', 'One sec, looking.'],
  calendar: ['Checking your calendar.', 'Let me check your calendar.', 'Pulling up your calendar.', 'One sec, checking your calendar.'],
  'looking-up': ['Let me look that up.', 'Looking that up.', 'Let me check on that.', 'One sec, looking it up.', 'Checking on that.'],
  // v6.9 s7 (B2): her browser opens a page for him, or a step of a booking is under way: seconds in which nothing else is to be heard.
  opening: ['One sec, opening that up.', 'On it, boss.', 'Opening it now.', 'Let me open that.', 'Okay, pulling it up.'],
  working: ['On it, boss.', 'Working on it.', 'One sec, doing that now.', 'Okay, on it.'],
  'private-cloud': ["Asking Apple's private cloud.", "Let me ask Apple's private cloud.", "One sec, asking Apple's private cloud."],
};
/** Every line, for preparing the voice once (a line in two rows is prepared once). */
export const ALL_ACK_LINES: readonly string[] = [...new Set(Object.values(ACK_LINES).flat())];
/** After the turn ends: the acknowledgment's deadline, and the later one for a light turn. */
export const ACK_DEADLINE_MS = 1200;
export const ACK_LIGHT_DEADLINE_MS = 3000;
/** A1: how many of the lines said last are never said again next (across rows and turns). */
export const ACK_RECENT = 4;

export interface AckChoice { doing: TurnDoing; line: number; text: string }
let lastSpoken: string | null = null;
/** A1: the lines asked for last, newest last (at most ACK_RECENT). */
let recent: string[] = [];
/** A1: what each recent turn's line said it was doing (the look-up bridge reads it, lookupBridge.ts). */
const firedFor = new Map<string, TurnDoing>();
let pick: (n: number) => number = n => Math.floor(Math.random() * n);
/** A1: tests fix the pick (index of n). */
export function setAckPickForTests(f: ((n: number) => number) | null): void { pick = f ?? (n => Math.floor(Math.random() * n)); }
const noteRecent = (text: string) => { recent = [...recent.filter(x => x !== text), text].slice(-ACK_RECENT); };
/** The line for what the turn is doing: one of the row's lines whose audio is held, never one of the last ACK_RECENT said
 *  (A1), chosen at random among those; when every ready line is recent, the least recent one that is not the line said
 *  last. `last` defaults to the last line actually said. */
export function chooseAckLine(doing: TurnDoing, last?: string | null): AckChoice;
export function chooseAckLine(doing: TurnDoing, last: string | null, ready: (text: string) => boolean): AckChoice | null;
export function chooseAckLine(doing: TurnDoing, last: string | null = lastSpoken, ready?: (text: string) => boolean): AckChoice | null {
  const row = ACK_LINES[doing] ? doing : 'thinking', lines = ACK_LINES[row];
  const usable = lines.map((text, i) => ({ text, i })).filter(x => (!ready || ready(x.text)) && !(x.text === last && lines.length > 1));
  const fresh = usable.filter(x => !recent.includes(x.text));
  // Checkpoint A (C7): a line of the row whose audio is held; one line not ready never means no acknowledgment.
  const at = fresh.length ? fresh[Math.min(fresh.length - 1, Math.max(0, pick(fresh.length)))]!
    : usable.sort((a, b) => recent.indexOf(a.text) - recent.indexOf(b.text))[0];
  if (at) { noteRecent(at.text); return { doing: row, line: at.i, text: at.text }; }
  if (!ready) { noteRecent(lines[0]!); return { doing: row, line: 0, text: lines[0]! }; }
  // No line of this row is ready: "One moment." is true of any turn (it claims nothing about what he is doing).
  const any = ACK_LINES.thinking.indexOf(GENERIC_ACK_LINE);
  if (any >= 0 && GENERIC_ACK_LINE !== last && ready(GENERIC_ACK_LINE)) { noteRecent(GENERIC_ACK_LINE); return { doing: 'thinking', line: any, text: GENERIC_ACK_LINE }; }
  return null;
}
/** A1: what this turn's acknowledgment said it was doing, when one was asked for on it (else null). */
export const ackFiredFor = (turnId: string | undefined | null): TurnDoing | null => (turnId ? firedFor.get(turnId) ?? null : null);
/** The line that is true whatever the turn is doing. */
export const GENERIC_ACK_LINE = 'One moment.';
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
    const choice = chooseAckLine(floor(o.turnId)?.doing ?? 'thinking', lastSpoken, o.ready);
    if (!choice) { settle('not-ready'); return; }   // never a synthesis on the turn: no line at all
    lastSpoken = choice.text;   // asked for: the next turn's line is a different one even if this one's sound is never reported
    firedFor.set(o.turnId, choice.doing); while (firedFor.size > 16) firedFor.delete(firedFor.keys().next().value!);   // A1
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
export function resetAcknowledgmentForTests(): void { lastSpoken = null; recent = []; firedFor.clear(); pick = n => Math.floor(Math.random() * n); }
