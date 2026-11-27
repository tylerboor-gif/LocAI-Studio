// ── telemetry/turnTimings.ts (v6.8.7.4 D0) — what a turn waited for, by name ──
//
// The turn record knew when a reply started and when its first sound played, but not what happened in between. This
// module is where the turn pipeline writes that down: a few moments (marks), every wait before the model is asked (by
// name, with its milliseconds), and why a reply that was not heard was stopped. It measures; it changes nothing: a
// wait is timed around the same promise, never delayed, and a failure here never reaches the turn.
//
// Keyed by the owner's turn id (`TaiResponderContext.currentTurnId`). Code that has no turn id at hand (the Desk Lab's
// look, which the brain calls) writes to the turn in progress. The turn recorder takes a turn's timings when it
// finishes the record; nothing else reads them and nothing is sent anywhere from here.
import type { TurnWait, UnheardReason } from './types';

export type TurnMark = 'routeDecided' | 'ackOut' | 'pictureCaptured' | 'appleRequestStart' | 'qwenRequestStart' | 'voiceRequest';
export interface TurnTimings { marks: Partial<Record<TurnMark, number>>; waits: TurnWait[];
  /** v6.8.7.4 D1.2: the acknowledgment line asked for in this reply (which table row, which line of it). Checkpoint A (C7):
   *  written when the line is asked for; `heard` once LocAI Voice reports its sound; `repeat` when the launcher says it
   *  played the same line as the one before. */
  ack?: { doing: string; line: number; heard?: boolean; repeat?: boolean };
  /** Checkpoint A (C7): how the acknowledgment plan ended when no line was asked for. */
  ackState?: string;
  /** Checkpoint A (C6): the voice's start for this reply, in parts (telemetry/types.ts `voiceStart`). */
  voiceStart?: Record<string, number | boolean | string>;
  /** v6.8.8.2 R3: where this reply's sentences played (LocAI Voice's ttsStarted playbackRoute): the listening engine (the
   *  echo canceller's reference) or the separate engine, a count each, and the last refusal code. */
  playback?: { listening: number; separate: number; refused?: string } }

const MAX_TURNS = 40, MAX_WAITS = 60;
const turns = new Map<string, TurnTimings>();
let current: string | null = null;
let clock: () => number = () => Date.now();
export function setTurnTimingClockForTests(now: (() => number) | null): void { clock = now ?? (() => Date.now()); }

function entry(turnId: string | null | undefined, create = true): TurnTimings | null {
  const id = turnId ?? current;
  if (!id) return null;
  let t = turns.get(id);
  if (!t && create) {
    t = { marks: {}, waits: [] };
    turns.set(id, t);
    if (turns.size > MAX_TURNS) turns.delete(turns.keys().next().value!);
  }
  return t ?? null;
}

/** A reply to this owner turn is starting: its timings start empty (a restarted reply does not inherit the first try's). */
export function beginTurnTimings(turnId: string): void {
  current = turnId;
  const kept = turns.get(turnId)?.waits.filter(w => w.phase === 'before-reply') ?? [];   // waited before the reply began
  turns.delete(turnId);
  entry(turnId)!.waits.push(...kept);
}
/** The first time this moment happened in the turn (later calls keep the first). */
export function markTurn(turnId: string | null | undefined, mark: TurnMark, at: number = clock()): void {
  try { const t = entry(turnId); if (t && t.marks[mark] == null) t.marks[mark] = at; } catch { /* measuring never breaks a turn */ }
}
const phaseOf = (t: TurnTimings, before?: boolean): TurnWait['phase'] => before ? 'before-reply' : t.marks.routeDecided != null || t.marks.qwenRequestStart != null ? 'after-routing' : 'before-routing';
/** Record a wait that was measured elsewhere. */
export function noteTurnWait(turnId: string | null | undefined, name: string, ms: number, opts: { beforeReply?: boolean } = {}): void {
  try {
    const t = entry(turnId);
    if (!t || !Number.isFinite(ms) || ms < 0 || t.waits.length >= MAX_WAITS) return;
    t.waits.push({ name, ms: Math.round(ms), phase: phaseOf(t, opts.beforeReply) });
  } catch { /* measuring never breaks a turn */ }
}
// v6.8.7.4 D1: the waits started and not yet finished, by turn (what the turn is waiting on right now).
const flights = new Map<string, Map<number, string>>();
let flightSeq = 0;
/** Names of the timedWait calls of this turn (default: the turn in progress) that have started and not finished. */
export function waitsInFlight(turnId?: string | null): string[] {
  const id = turnId ?? current;
  return id ? [...(flights.get(id)?.values() ?? [])] : [];
}
/** Time one awaited step of the turn under a name. The promise is returned as it is: same value, same error, no delay. */
export function timedWait<T>(turnId: string | null | undefined, name: string, work: Promise<T> | (() => Promise<T>), opts: { beforeReply?: boolean } = {}): Promise<T> {
  const t0 = clock();
  let p: Promise<T>;
  try { p = typeof work === 'function' ? work() : work; } catch (e) { return Promise.reject(e); }
  const t = entry(turnId), phase = t ? phaseOf(t, opts.beforeReply) : null;   // the phase is where the wait began
  const id = turnId ?? current, token = ++flightSeq;
  try { if (id) { const f = flights.get(id) ?? new Map<number, string>(); f.set(token, name); flights.set(id, f); if (flights.size > MAX_TURNS) flights.delete(flights.keys().next().value!); } } catch { /* measuring never breaks a turn */ }
  const done = () => { try { const f = id ? flights.get(id) : null; if (f) { f.delete(token); if (!f.size) flights.delete(id!); } if (t && phase && t.waits.length < MAX_WAITS) t.waits.push({ name, ms: Math.max(0, Math.round(clock() - t0)), phase }); } catch { /* measuring never breaks a turn */ } };
  p.then(done, done);
  return p;
}
/** The recorder's read: this turn's timings, removed. */
export function takeTurnTimings(turnId: string): TurnTimings | null {
  const t = turns.get(turnId) ?? null;
  turns.delete(turnId);
  if (current === turnId) current = null;
  return t;
}
export const peekTurnTimings = (turnId: string): TurnTimings | null => turns.get(turnId) ?? null;
/** v6.8.7.4 D1.2: the acknowledgment's first sound played for this turn's reply: which line (the mark is `ackOut`). */
export function noteTurnAck(turnId: string | null | undefined, ack: { doing: string; line: number; heard?: boolean; repeat?: boolean }): void {
  try { const t = entry(turnId); if (t && !t.ack) t.ack = { ...ack }; else if (t?.ack && t.ack.doing === ack.doing && t.ack.line === ack.line) Object.assign(t.ack, ack); } catch { /* measuring never breaks a turn */ }
}
/** Checkpoint A (C7): LocAI Voice reported the line's first sound; or the launcher said it repeated the line before. */
export function noteTurnAckFact(turnId: string | null | undefined, fact: { heard?: boolean; repeat?: boolean }): void {
  try { const t = entry(turnId, false); if (t?.ack) Object.assign(t.ack, fact); } catch { /* measuring never breaks a turn */ }
}
/** Checkpoint A (C7): how the reply's acknowledgment plan ended (kept only when no line was asked for). */
export function noteTurnAckState(turnId: string | null | undefined, state: string): void {
  try { const t = entry(turnId, false); if (t && !t.ack) t.ackState = state; } catch { /* measuring never breaks a turn */ }
}
/** v6.8.8.2 R3: one sentence of this reply started playing on `route` (refused: why the listening engine was not used). */
export function noteVoiceRoute(turnId: string | null | undefined, route: string, refused?: string | null): void {
  try {
    const t = entry(turnId, false); if (!t) return;
    const p = (t.playback ??= { listening: 0, separate: 0 });
    if (route === 'listening') p.listening++; else if (route === 'separate') p.separate++;
    if (refused) p.refused = String(refused).slice(0, 40);
  } catch { /* measuring never breaks a turn */ }
}
/** Checkpoint A (C6): parts of the voice's start for this reply; later facts add to earlier ones. */
export function noteVoiceStart(turnId: string | null | undefined, facts: Record<string, number | boolean | string | undefined>): void {
  try {
    const t = entry(turnId, false); if (!t) return;
    const v = (t.voiceStart ??= {});
    for (const [k, x] of Object.entries(facts)) if (x !== undefined && v[k] === undefined && (typeof x !== 'number' || (Number.isFinite(x) && x >= 0))) v[k] = typeof x === 'number' ? Math.round(x) : x;
  } catch { /* measuring never breaks a turn */ }
}

// ── v6.8.7.4 D1.3: how the owner's turn was closed, and whether a late revision reopened it ──
// Kept apart from the reply's timings: a restarted reply starts its timings again, but the turn was closed once.
/** `early` (corrective round 2, R7): when LocAI Voice closed the turn itself, what the short-silence close saw: how many
 *  partial transcripts reached the page (and how many were held back as spoken over TIA), whether the last one already
 *  made a complete request, whether the final words did, and how long before the close the words last changed. */
/** v6.8.8.3 Gate 0 (G0.3, g0-cutoffs): at a cut-off, what the echo judge said of the late words (`drop`: her reply heard
 *  back; `trim`: her words in front of his; `none`: his own), whether her playback was running, whether the reply to this
 *  turn had begun, and the length of her reply then (characters). Numbers and codes only. */
export interface CutOffFacts { echo: 'drop' | 'trim' | 'none'; playing: boolean; replyStarted: boolean; replyChars: number }
export interface TurnClose { finish?: { rule: 'complete-request' | 'default'; silenceMs: number; early?: { partials: number; held: number; qualified: boolean; finalQualified: boolean; sinceChangeMs: number | null; ambient?: true } }; cutOff?: true; cutOffFacts?: CutOffFacts }
const closes = new Map<string, TurnClose>();
const close = (turnId: string): TurnClose => {
  let c = closes.get(turnId);
  if (!c) { c = {}; closes.set(turnId, c); if (closes.size > MAX_TURNS) closes.delete(closes.keys().next().value!); }
  return c;
};
/** Which rule closed the owner's turn, and after how much silence. The first close counts. */
export function noteTurnFinish(turnId: string, finish: NonNullable<TurnClose['finish']>): void {
  try { const c = close(turnId); if (!c.finish && Number.isFinite(finish.silenceMs)) c.finish = { rule: finish.rule, silenceMs: Math.max(0, Math.round(finish.silenceMs)) }; } catch { /* never breaks a turn */ }
}
/** The turn was closed, then its transcript was revised (a cut-off: TIA took the turn before Ty had finished). */
export function noteTurnCutOff(turnId: string, facts?: CutOffFacts): void {
  try {
    const c = close(turnId); c.cutOff = true;
    if (facts && !c.cutOffFacts) c.cutOffFacts = { echo: facts.echo, playing: facts.playing === true, replyStarted: facts.replyStarted === true, replyChars: Math.max(0, Math.round(Number(facts.replyChars) || 0)) };   // the first cut-off counts
  } catch { /* never breaks a turn */ }
}
/** The recorder's read. Not removed: every reply to the turn carries it. */
export const turnClose = (turnId: string): TurnClose | null => { const c = closes.get(turnId); return c ? { ...c } : null; };

// ── why a reply was not heard ──
// The session only knows "interrupted" or "cancelled". The code that causes it knows why (Ty's Stop, a newer turn, the
// Desk Lab handing something over), so it says so just before it acts; the recorder reads the cause when the reply ends.
const CAUSE_WINDOW_MS = 2000;
let cause: { reason: UnheardReason; at: number } | null = null;
/** Say why the reply about to be stopped is being stopped. A Desk Lab cause is not overwritten by the "newer turn" it
 *  then starts; anything else replaces what was noted before. */
export function noteUnheardCause(reason: UnheardReason): void {
  const at = clock();
  if (reason === 'replaced' && cause && cause.reason === 'desk-event' && at - cause.at <= 250) return;
  cause = { reason, at };
}
/** The cause noted within the last two seconds, if any. Not consumed: one cause can end more than one reply. */
export function recentUnheardCause(at: number = clock()): UnheardReason | null {
  return cause && at - cause.at >= 0 && at - cause.at <= CAUSE_WINDOW_MS ? cause.reason : null;
}
/** v6.8.7.4 D1.7: the newer turn or Desk Lab event that noted a cause did not stop anything after all (it waits for the
 *  reply to finish speaking), so the cause it noted is withdrawn; any other cause stays. */
export function withdrawUnheardCause(...reasons: UnheardReason[]): void { if (cause && reasons.includes(cause.reason)) cause = null; }
export function resetTurnTimingsForTests(): void { turns.clear(); current = null; cause = null; flights.clear(); closes.clear(); }
