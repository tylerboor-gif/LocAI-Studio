/**
 * v6.8.6.1 Gate B — the scribe session: "TAI, take minutes" … "TAI, that's a wrap".
 *
 * One meeting at a time. Capture is LocAI Voice's scribe mode (Voice/Scribe.swift), reached through a ScribeTransport:
 *   · while a TAI voice session runs, its adapter attaches itself (appleSpeechAdapter.ts): it hands the microphone over
 *     (its live capture stops first: one capture at a time), forwards LocAI Voice's scribe events here, speaks the short
 *     confirmation, status and recap lines, and resumes live listening afterwards;
 *   · otherwise (a text session, or the Start pill with no session) this module opens LocAI Voice itself.
 * While scribing, TIA does not converse: the responder wrapper below answers every turn deterministically, and only the
 * stop, cancel and status phrases act. Segments go to TAI's own storage (taiLibrary) as they arrive, and to the minutes
 * pipeline. Transcript text is never logged or sent to telemetry.
 */
import { speechText } from '../speakable';
import { dispatchCapability } from '../capabilities/dispatch';
import { beginWork, endWork } from '../hands/events';
import { notesSaveRequest } from '../senses/notes';
import { confirmsRun, declinesRun } from '../shortcutIntents';
import { useSyncExternalStore } from 'react';
import type { TaiResponder, TaiResponderContext } from '../responder';
import { launcherSpeechBridge, type HelperEvent, type SpeechBridge } from '../appleSpeechAdapter';
import { micStartFields, loadMicPrefs } from '../micPrefs';
import { appendSegments, createTranscript, finishTranscript, type ScribeSegment } from '../library/taiLibrary';
import { loadMinutesPrefs } from './scribePrefs';
import { scribeStartRequest, scribeTypedControl, notesSendRequest, defaultMeetingTitle } from './scribeIntent';
import { createMinutesRun, type MinutesBrains, type MinutesRun } from './minutesPipeline';
import type { MeetingMinutes } from './minutes';
import { fmtDuration } from './minutes';
import { sendLatestMinutesToNotes } from './minutesDelivery';

export type ScribePhase = 'idle' | 'starting' | 'scribing' | 'stopping' | 'writing' | 'done' | 'cancelled' | 'error';
export interface ScribeState {
  phase: ScribePhase; meetingId: string | null; title: string | null; startedAt: number | null; endedAt: number | null; capSec: number | null;
  segments: number; words: number; gaps: number; interruptions: number;
  /** The last line heard (finalized or volatile), for the composer strip. At most two updates a second (LocAI Voice). */
  lastLine: string; cancelPending: boolean; warning: string | null; error: string | null; mic: string | null;
  rollingNotes: number; rollingFailures: number; via: 'voice-session' | 'standalone' | null;
  minutes: MeetingMinutes | null; minutesValid: boolean | null;
  /** How many times LocAI Voice reported words (tail or segment): drives the scribing visual's pulse. Never the words. */
  heard: number;
  /** Why the final Qwen pass did not write the minutes (a sanitized reason, never transcript text), or null. */
  finalFailure: string | null;
}
const IDLE: ScribeState = { phase: 'idle', meetingId: null, title: null, startedAt: null, endedAt: null, capSec: null, segments: 0, words: 0, gaps: 0, interruptions: 0, lastLine: '', cancelPending: false,
  warning: null, error: null, mic: null, rollingNotes: 0, rollingFailures: 0, via: null, minutes: null, minutesValid: null, heard: 0, finalFailure: null };

/** How scribe mode reaches LocAI Voice. A voice session's adapter attaches one; otherwise a standalone one is opened. */
export interface ScribeTransport {
  kind: 'voice-session' | 'standalone';
  command(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; body: Record<string, unknown> }>;
  /** Speak one short host line (confirmation, status, recap). Absent = text only. */
  say?(text: string): Promise<void>;
  /** Hand the microphone to scribe mode (a voice session stops its live capture). */
  beforeScribe?(): Promise<void>;
  /** Scribing ended: resume whatever the transport did before. */
  afterScribe?(): Promise<void>;
  /** Resolves when TIA is not speaking (so the confirmation is not transcribed). */
  whenQuiet?(): Promise<void>;
  close?(): void;
}

let state: ScribeState = IDLE;
let transport: ScribeTransport | null = null, attached: ScribeTransport | null = null;
let run: MinutesRun | null = null;
let segs: ScribeSegment[] = [];
let pendingWrites: ScribeSegment[] = [], writing: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
let minutesBrains: (opts: { cloud: boolean }) => MinutesBrains = () => ({});
let cloudAvailable: () => boolean = () => false;
let onMinutes: ((m: MeetingMinutes, s: ScribeState) => Promise<void> | void) | null = null;
let standaloneBridge: () => SpeechBridge = () => launcherSpeechBridge();
let clock: () => number = () => Date.now();

/* v6.8.8.6 Gate V (V1): taking minutes is a job she is doing, from the start to the minutes written. While she listens
   the stage keeps its own scribing look (TaiCompanion's `scribing`); writing them shows working. */
const MINUTES_WORK = 'minutes';
const MINUTES_CAPTION: Partial<Record<ScribePhase, string>> = { starting: 'Taking minutes', scribing: 'Taking minutes', stopping: 'Taking minutes', writing: 'Writing the minutes' };
function set(patch: Partial<ScribeState>) {
  state = { ...state, ...patch };
  const caption = MINUTES_CAPTION[state.phase];
  if (caption) beginWork(MINUTES_WORK, caption); else endWork(MINUTES_WORK);
  for (const f of [...listeners]) { try { f(); } catch { /* keep going */ } }
}
export const scribeState = () => state;
export const subscribeScribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const useScribeState = () => useSyncExternalStore(subscribeScribe, scribeState, scribeState);
/** The finalized segments of the current (or last) meeting, in order — for the live preview pane. */
export const scribeSegments = (): readonly ScribeSegment[] => segs;
export const scribing = () => state.phase === 'starting' || state.phase === 'scribing' || state.phase === 'stopping';

/** The host wires production pieces once (TaiAppHost); tests inject fixtures. */
export function configureScribe(opts: { brains?: (o: { cloud: boolean }) => MinutesBrains; cloudAvailable?: () => boolean; onMinutes?: typeof onMinutes; bridge?: () => SpeechBridge; now?: () => number }) {
  if (opts.brains) minutesBrains = opts.brains;
  if (opts.cloudAvailable) cloudAvailable = opts.cloudAvailable;
  if (opts.onMinutes !== undefined) onMinutes = opts.onMinutes;
  if (opts.bridge) standaloneBridge = opts.bridge;
  if (opts.now) clock = opts.now;
}
export function resetScribeForTests() {
  run?.cancel(); run = null; segs = []; pendingWrites = []; writing = Promise.resolve();
  transport?.close?.(); transport = null; attached = null; state = IDLE; typedCancelUntil = 0; discardAtEnd = false; finishing = null; onMinutes = null; minutesBrains = () => ({}); cloudAvailable = () => false; standaloneBridge = () => launcherSpeechBridge(); clock = () => Date.now();
  endWork(MINUTES_WORK);
  for (const f of [...listeners]) f();
}

/** A voice session's adapter offers itself as the scribe transport for as long as it is connected. */
/** v6.8.6.2 Gate E — speak one short host line through the live voice session (the one verification follow-up). Nothing is
 *  spoken while scribing or without a live voice session (a text session shows the line in the turn's row only). */
export async function sayHostLine(text: string): Promise<boolean> {
  const t = attached;
  if (!t?.say || scribing()) return false;
  try { await t.say(text); return true; } catch { return false; }
}
export function attachScribeTransport(t: ScribeTransport): () => void {
  attached = t;
  return () => { if (attached === t) attached = null; if (transport === t && scribing()) set({ error: 'The voice session ended while taking minutes.' }); };
}

function standaloneTransport(): ScribeTransport {
  const bridge = standaloneBridge(), stream = new AbortController();
  let opened = false;
  return {
    kind: 'standalone',
    command: (body) => bridge.post('/tai/speech/command', body),
    async beforeScribe() {
      if (opened) return;
      const r = await bridge.post('/tai/speech/launch');
      if (!r.ok) throw new Error(String(r.body.error ?? `LocAI Voice could not start (HTTP ${r.status}).`));
      for (let i = 0; i < 2400; i++) { const st = await bridge.get('/tai/speech/status'); if (st.body.owned || st.body.state === 'running') break; if (st.body.state === 'failed') throw new Error(String(st.body.lastError ?? 'LocAI Voice failed to start.')); await new Promise(r2 => setTimeout(r2, 100)); }
      void bridge.events(e => noteScribeEvent(e), stream.signal).catch(() => undefined);
      await new Promise(r2 => setTimeout(r2, 30));
      opened = true;
    },
    async say(text) { await bridge.post('/tai/speech/command', { cmd: 'speak', utteranceId: `scribe-say-${Date.now().toString(36)}`, text: speechText(text) }).catch(() => undefined); },
    close() { stream.abort(); },
  };
}

async function say(text: string) { try { await transport?.say?.(text); } catch { /* a line that cannot be spoken is still shown */ } }

/** Start taking minutes. Resolves once LocAI Voice accepted the command (or the start failed, with the reason in state). */
export async function startScribe(opts: { title?: string | null; origin?: 'voice' | 'typed' | 'tap'; discardAtEnd?: boolean } = {}): Promise<boolean> {
  if (scribing() || state.phase === 'writing') return false;
  discardAtEnd = !!opts.discardAtEnd;
  const at = clock(), meetingId = `mtg-${at.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const title = opts.title?.trim() || defaultMeetingTitle(at), prefs = loadMinutesPrefs();
  segs = []; pendingWrites = [];
  set({ ...IDLE, phase: 'starting', meetingId, title, startedAt: at });
  transport = attached ?? standaloneTransport();
  set({ via: transport.kind });
  try {
    await transport.whenQuiet?.();
    await transport.beforeScribe?.();
    const mic = loadMicPrefs();
    await createTranscript({ id: meetingId, title, startedAt: at, mic: mic.inputName ?? null });
    run = createMinutesRun({ meetingId, title, startedAt: at, intervalSec: () => loadMinutesPrefs().rollingIntervalMin * 60, brains: minutesBrains({ cloud: prefs.polishWithAppleCloud && cloudAvailable() }), now: clock,
      onNote: () => set({ rollingNotes: run?.notes.length ?? 0 }), onFailure: (where, reason) => { if (where === 'rolling') set({ rollingFailures: run?.failures ?? 0 }); else if (where === 'final') set({ finalFailure: reason }); } });
    const micFields = micStartFields();   // the owner's microphone (v6.8.6 picker); echo cancellation is a live-session test only
    const r = await transport.command({ cmd: 'scribeStart', locale: 'en-US', maxSeconds: prefs.maxHours * 3600, ...(micFields.inputUID ? { inputUID: micFields.inputUID } : {}) });
    if (!r.ok) throw new Error(String(r.body.error ?? `LocAI Voice refused to take minutes (HTTP ${r.status}).`));
    return true;
  } catch (e) {
    const reason = String((e as Error)?.message ?? e).slice(0, 240);
    run?.cancel(); run = null;
    await finishTranscript(meetingId, { endedAt: clock(), reason: 'error', discard: true }).catch(() => undefined);
    set({ phase: 'error', error: `Couldn’t start taking minutes: ${reason}` });
    await releaseTransport();
    return false;
  }
}
export async function stopScribe(): Promise<void> { if (state.phase === 'scribing' || state.phase === 'starting') { set({ phase: 'stopping' }); await transport?.command({ cmd: 'scribeStop' }).catch(() => undefined); } }
export async function cancelScribe(): Promise<void> { if (scribing()) { set({ phase: 'stopping' }); await transport?.command({ cmd: 'scribeCancel' }).catch(() => undefined); } }
/** Dismiss a finished, cancelled or failed meeting from the strip. */
export function dismissScribe() { if (!scribing() && state.phase !== 'writing') set({ ...IDLE }); }

async function releaseTransport() {
  const t = transport; transport = null;
  try { await t?.afterScribe?.(); } catch { /* the session reports its own capture errors */ }
  if (t && t !== attached) t.close?.();
}

function queueWrite(seg: ScribeSegment) {
  pendingWrites.push(seg);
  const id = state.meetingId!;
  writing = writing.then(async () => {
    const batch = pendingWrites.splice(0);
    if (batch.length) await appendSegments(id, batch).catch(() => { set({ warning: 'Part of the transcript could not be saved to TIA’s storage.' }); });
  });
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
function segmentFrom(e: HelperEvent): ScribeSegment | null {
  const kind = e.type === 'scribeGap' ? 'gap' : e.kind === 'interruption' ? 'interruption' : e.kind === 'speech' ? 'speech' : null;
  if (!kind || !Number.isInteger(e.seq)) return null;
  return { seq: Number(e.seq), kind, ...(kind === 'speech' ? { text: String(e.text ?? '').slice(0, 4000) } : {}), ...(typeof e.reason === 'string' ? { reason: e.reason.slice(0, 40) } : {}), ...(typeof e.note === 'string' ? { note: e.note.slice(0, 80) } : {}),
    audioStartSec: num(e.audioStartSec), audioEndSec: num(e.audioEndSec), wallStart: num(e.wallStart), wallEnd: num(e.wallEnd) };
}

/** LocAI Voice's scribe events (forwarded by a voice session's adapter, or read by the standalone transport). */
export function noteScribeEvent(e: HelperEvent): void {
  if (!String(e.type).startsWith('scribe') && e.type !== 'micStarted' && e.type !== 'error') return;
  if (state.phase === 'idle' || state.phase === 'done' || state.phase === 'cancelled') return;
  switch (e.type) {
    case 'micStarted': { const i = e.input as Record<string, unknown> | undefined; if (i && typeof i.name === 'string') set({ mic: i.name }); return; }
    case 'error': if (state.phase === 'starting') { set({ phase: 'error', error: `Couldn’t start taking minutes: ${String(e.message ?? e.code)}` }); void abandon(); } return;
    case 'scribeStarted': set({ phase: 'scribing', startedAt: num(e.wallStart, state.startedAt ?? clock()), capSec: num(e.capSec, 10800) }); return;
    case 'scribeSegment': case 'scribeGap': {
      const s = segmentFrom(e); if (!s) return;
      segs.push(s); queueWrite(s); run?.add(s);
      set({ segments: segs.length, words: state.words + (s.text ? s.text.split(/\s+/).filter(Boolean).length : 0), gaps: state.gaps + (s.kind === 'gap' ? 1 : 0),
        interruptions: state.interruptions + (s.kind === 'interruption' ? 1 : 0), ...(s.text ? { lastLine: s.text.slice(-160), heard: state.heard + 1 } : {}) });
      return;
    }
    case 'scribeTail': if (typeof e.text === 'string' && e.text) set({ lastLine: e.text.slice(-160), heard: state.heard + 1 }); return;
    case 'scribeWarning': set({ warning: `About ${Math.round(num(e.remainingSec, 600) / 60)} minutes left before the ${fmtDuration(num(e.capSec, 10800))} limit.` }); void say('Heads up: about ten minutes left before I stop taking minutes.'); return;
    case 'scribeStatus': void say(`Yes, I’m still taking minutes. ${fmtDuration(Math.round((clock() - (state.startedAt ?? clock())) / 1000))} so far, ${state.words.toLocaleString('en-US')} words.`); return;
    case 'scribeCancelPending': set({ cancelPending: true }); void say('Say “yes, discard” to delete these minutes.'); return;
    case 'scribeCancelExpired': set({ cancelPending: false }); return;
    case 'scribeInterrupted': set({ warning: e.recovered === true ? 'The microphone dropped; TIA switched to the system default and kept going.' : 'The microphone dropped.' }); if (e.recovered === true) void say('I lost that microphone, so I switched to the default one. Still taking minutes.'); return;
    case 'scribeStopped': if (finishing === state.meetingId) return; finishing = state.meetingId; void finishMeeting(String(e.reason ?? 'stop'), e.discarded === true); return;   // once per meeting
    default: return;
  }
}

async function abandon() {
  run?.cancel(); run = null;
  if (state.meetingId) await finishTranscript(state.meetingId, { endedAt: clock(), reason: 'error', discard: true }).catch(() => undefined);
  await releaseTransport();
}

async function finishMeeting(reason: string, discardedByOwner: boolean) {
  const endedAt = clock(), meetingId = state.meetingId!, via = state.via, quiet = discardAtEnd && !discardedByOwner, discarded = discardedByOwner || discardAtEnd;
  discardAtEnd = false;
  await writing;
  if (discarded) {
    run?.cancel(); run = null; segs = [];
    await finishTranscript(meetingId, { endedAt, reason, discard: true }).catch(() => undefined);
    set({ phase: 'cancelled', endedAt, cancelPending: false, lastLine: '' });
    await releaseTransport();
    if (quiet) set({ ...IDLE }); else await say('Okay, I discarded those minutes.');
    return;
  }
  await finishTranscript(meetingId, { endedAt, reason }).catch(() => undefined);
  set({ phase: 'writing', endedAt, cancelPending: false });
  await releaseTransport();   // a voice session listens again while the minutes are written
  const prefs = loadMinutesPrefs(), r = run; run = null;
  if (!r) { set({ phase: 'error', error: 'The minutes could not be written (no pipeline).' }); return; }
  try {
    const { minutes, valid } = await r.finish({ endedAt, mic: state.mic, retentionDays: prefs.transcriptRetentionDays, polish: !cloudAvailable() ? 'unavailable' : prefs.polishWithAppleCloud ? 'on' : 'off' });
    set({ minutes, minutesValid: valid.passed });
    await onMinutes?.(minutes, state);
    set({ phase: 'done' });
    if (via === 'voice-session') await recap(minutes);   // skipped in text mode
  } catch (e) { set({ phase: 'error', error: `The minutes could not be written: ${String((e as Error)?.message ?? e).slice(0, 200)}` }); }
}

/** The two-sentence spoken recap (voice sessions only; skipped in text mode). */
export function recapLine(m: MeetingMinutes, project: string): string {
  const n = (k: number, one: string, many: string) => `${k === 0 ? 'no' : k} ${k === 1 ? one : many}`;
  return `Done. ${n(m.decisions.length, 'decision', 'decisions')} and ${n(m.actionItems.length, 'action item', 'action items')}; the minutes are in ${project}.`.replace(/^Done\. no/, 'Done. No');
}
async function recap(m: MeetingMinutes) { const t = attached; if (t?.say) { try { await t.say(recapLine(m, loadMinutesPrefs().project)); } catch { /* shown on the card */ } } }

let typedCancelUntil = 0;
/** The meeting whose end is being handled: a repeated scribeStopped (two event paths) never writes minutes twice. */
let finishing: string | null = null;
/** A test capture (the smoke panel's power check): however it ends, nothing is kept and no minutes are written. */
let discardAtEnd = false;
const HOLD = 'I’m taking minutes right now, so I’m only listening. Say “TIA, that’s a wrap” when you’re done.';
/** v6.8.6.2 — a Notes save the duplicate guard stopped, waiting for the owner's "yes" (one session, two minutes). */
const pendingNoteAgain = new Map<string, { body: string; title: string; expiresAt: number }>();
async function saveNote(body: string, title: string, context: TaiResponderContext, again: boolean): Promise<string> {
  const host = (reply: string, reason: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason }); context.onText?.(reply); return reply; };
  const run = await dispatchCapability({ id: 'minutes.notes-send', args: { body, title }, requestedBy: 'owner-intent', turnId: context.currentTurnId, sessionId: context.sessionId, signal: context.signal,
    why: `Save “${title.slice(0, 80)}” to Notes`, ...(again ? { duplicateConfirmed: true } : {}) });
  if (run.status === 'ran') return host('Saved it to Notes.', 'Saved a note to Apple Notes (owner request); verification follows after the reply.');
  if (run.status === 'duplicate') { pendingNoteAgain.set(context.sessionId ?? '', { body, title, expiresAt: clock() + 120000 }); return host(run.reason, 'Duplicate guard: the same note was saved recently; asked before saving again.'); }
  if (run.status === 'failed') return host(`Notes didn’t take it: ${String((run.error as Error)?.message ?? run.reason).slice(0, 160)}`, 'Notes save failed.');
  return host(run.reason, `Notes save not run: ${run.status}.`);
}
/** Wrap a TAI responder: "take minutes" starts scribe mode (a host action), and while scribing nothing reaches a brain. */
export function withScribe<T extends TaiResponder>(responder: T, deps: { start?: typeof startScribe } = {}): T {
  const wrapped = Object.create(responder) as T;
  const host = (context: TaiResponderContext, reply: string, reason: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', reason }); context.onText?.(reply); return reply; };
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    if (scribing()) {
      const c = scribeTypedControl(text);
      if (c === 'stop') { void stopScribe(); return host(context, 'Wrapping up. I’ll have the minutes in a moment.', 'Scribe stop phrase (host rule).'); }
      if (c === 'cancel') { typedCancelUntil = clock() + 8000; return host(context, 'Say “yes, discard” to delete these minutes.', 'Scribe cancel requested (typed); needs confirmation within 8 s.'); }
      if (c === 'confirm' && typedCancelUntil && clock() <= typedCancelUntil) { typedCancelUntil = 0; void cancelScribe(); return host(context, 'Discarding these minutes.', 'Scribe cancel confirmed (typed; host rule).'); }
      if (c === 'status') return host(context, `Yes, I’m still taking minutes. ${state.words.toLocaleString('en-US')} words so far.`, 'Scribe status (host rule; no brain).');
      return host(context, HOLD, 'Scribing: TIA does not converse (host rule; no brain).');
    }
    if (notesSendRequest(text)) {
      const r = await sendLatestMinutesToNotes();
      return host(context, r.text, `Send minutes to Apple Notes (owner request): ${r.outcome}.`);
    }
    // v6.8.6.2 Gate E — "save this to Notes: …": capability `minutes.notes-send` through the dispatcher. The reply says
    // what was DONE ("Saved it to Notes."); "TAI Read Note" verifies it after the reply (the turn's chip). A repeat within
    // ten minutes asks "Do it again?" (the duplicate guard); only the owner's yes saves it again.
    const key = context.sessionId ?? '', again = pendingNoteAgain.get(key);
    if (again) {
      pendingNoteAgain.delete(key);
      if (again.expiresAt > clock() && confirmsRun(text)) return saveNote(again.body, again.title, context, true);
      if (again.expiresAt > clock() && declinesRun(text)) return host(context, 'Okay, I won’t save it again.', 'The owner declined a repeat Notes save.');
    }
    const note = notesSaveRequest(text);
    if (note) return saveNote(note.body, note.title, context, false);
    const req = scribeStartRequest(text);
    if (!req) return responder.respond(text, context);
    const reply = 'Taking minutes. Say “TIA, that’s a wrap” when you’re done.';
    host(context, reply, 'Start taking minutes (host rule).');
    // v6.8.6.2 Gate B — scribe mode starts as capability `scribe.start` through the governed dispatcher (create, Run
    // freely: the v6.8.6.1 behavior). The phrase, the reply and its timing are unchanged.
    void dispatchCapability({ id: 'scribe.start', args: { title: req.title ?? '' }, requestedBy: 'owner-intent', turnId: context.currentTurnId, sessionId: context.sessionId, why: 'Take minutes',
      exec: async () => ({ value: await (deps.start ?? startScribe)({ title: req.title, origin: context.origin === 'typed' ? 'typed' : 'voice' }) }) });
    return reply;
  };
  return wrapped;
}
