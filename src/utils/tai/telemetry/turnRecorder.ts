// ── telemetry/turnRecorder.ts (v6.8.5 M4) — every TAI turn, every mode, measured ──
//
// A session observer: it watches the same events the session reducer sees and, when a turn ends, assembles one
// record from the final session state plus the stage times it saw. Records are queued (never written on the render
// path). Outcomes that arrive later — a re-ask within 30 s, an owner correction, a rating — re-queue the same record.
// Notes-only turns (no model) are recorded too, answered by "none".
import { turnLoad } from './pageLoad';
import type { TaiAssistantTurnV1, TaiSessionEvent, TaiSessionV1, TaiUserTurnV1, TaiSessionMode } from '../sessionProtocol';
import type { TaiTurnRecord } from './types';
import { LOCAL_MODEL_PROFILES } from '../localModels';
import { queueDecisionRecord, queueTurnRecord } from './client';
import { conversationStartRecord } from '../floor/conversationStart';
import { appleActivity } from './appleActivity';
import { recentUnheardCause, takeTurnTimings, turnClose } from './turnTimings';
import { continuityFacts } from './continuity';
import type { TurnWait, UnheardReason, TurnBreakdown, TurnBreakdownWait } from './types';

const TERMINAL = new Set(['heard', 'interrupted', 'cancelled', 'text-only']);
const CORRECTION = /^\s*(no[,.!]|nope\b|that'?s (wrong|not (right|it|what))|wrong\b|i meant\b|actually,|not what i (asked|meant))/i;
const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9']+/).filter(w => w.length > 2));
/** Same question again: most of the earlier words recur (Jaccard ≥ 0.6). */
export function isReask(previous: string, next: string): boolean {
  const a = words(previous), b = words(next);
  if (!a.size || !b.size) return previous.trim().toLowerCase() === next.trim().toLowerCase();
  let inter = 0; for (const w of a) if (b.has(w)) inter++;
  return inter / (a.size + b.size - inter) >= 0.6;
}
/** v6.8.8.9 s5 (0.4): which local model answered: the route's key (the local seat in the hybrid), else the profile whose id
 *  is the turn's model (a session on a local model alone). Undefined for every other turn. */
const localModelOf = (t: TaiAssistantTurnV1): string | undefined => {
  const r = t.route as { localModel?: unknown; deepBrain?: unknown } | undefined;
  if (typeof r?.localModel === 'string') return r.localModel;
  if (r?.deepBrain && r.deepBrain !== 'qwen') return undefined;
  return LOCAL_MODEL_PROFILES.find(p => p.id === t.model?.requested)?.key;
};
const answeredByFor = (mode: TaiSessionMode, t: TaiAssistantTurnV1): TaiTurnRecord['answeredBy'] => {
  if (t.route?.answeredBy) return t.route.answeredBy;
  if (mode === 'apple-intelligence') return 'apple';
  if (mode === 'qwen-local' || mode === 'qwen-text' || mode === 'qwen-apple') return 'qwen';
  if (mode === 'xai-realtime' || mode === 'openai-live' || mode.startsWith('gemini-live-') || mode === 'macgpt') return 'cloud';
  return 'none';
};

/** v6.8.7.4 D0: why a reply that ended interrupted or cancelled was not heard. What the session itself knows comes
 *  first (talked over, an error, the conversation ended); otherwise the cause the stopping code noted just before
 *  (turnTimings.noteUnheardCause); the interrupt control alone is Ty's Stop; otherwise `unknown`, never a guess. Ty's Stop also ends as `session-stopped` when he
 *  stops the whole conversation, so a noted owner stop wins over "the conversation ended". */
export function unheardReasonFor(t: Pick<TaiAssistantTurnV1, 'delivery' | 'endedBy'> & Partial<Pick<TaiAssistantTurnV1, 'playbackStartedAt'>>, noted: UnheardReason | null): UnheardReason | undefined {
  if (t.delivery !== 'interrupted' && t.delivery !== 'cancelled') return undefined;
  // v6.8.7.4 D1.7: a reply a newer turn replaced before any of it played is counted apart from one cut off mid-speech.
  if (noted === 'replaced' && t.playbackStartedAt == null && t.endedBy !== 'barge-in' && t.endedBy !== 'error' && t.endedBy !== 'session-stopped') return 'replaced-before-sound';
  if (t.endedBy === 'barge-in') return 'talked-over';
  if (t.endedBy === 'error') return 'error';
  if (t.endedBy === 'session-stopped') return noted === 'owner-stop' ? 'owner-stop' : 'conversation-ended';
  // The interrupt control with nothing else noted is Ty's Stop: that is what the control is. A newer turn or the Desk
  // Lab uses the same control and says so first.
  if (t.endedBy === 'interrupt-control') return noted ?? 'owner-stop';
  return noted ?? 'unknown';
}

/** v6.8.8.8 s8 (Gate V3): where a turn's time went, from its stages (types.ts TurnBreakdown): each wait only when both of its
 *  moments are on record and in order; the read's command counts as the first text when the read ran one and no deep brain
 *  was asked. Pure. */
export const TURN_BREAKDOWN_WAITS: readonly TurnBreakdownWait[] = ['lastWordToCloseMs', 'closeToFirstTextMs', 'firstTextToPieceMs', 'pieceToSoundMs'];
export function turnBreakdown(stages: TaiTurnRecord['stages'], route?: TaiTurnRecord['route'] | null): TurnBreakdown | null {
  const at = [stages.speechEnd, stages.transcriptFinal, stages.brainFirstToken, stages.voiceRequest, stages.firstAudioOut];
  const out: TurnBreakdown = {};
  TURN_BREAKDOWN_WAITS.forEach((name, i) => {
    const a = at[i], b = at[i + 1];
    if (typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b) && b >= a) out[name] = Math.round(b - a);
  });
  const waits = TURN_BREAKDOWN_WAITS.filter(n => out[n] != null);
  if (!waits.length) return null;
  out.largest = waits.reduce((m, n) => (out[n]! > out[m]! ? n : m));
  const cf = (route as { commandFirst?: { deepAsked?: boolean; command?: string; firstEarly?: boolean; earlyInHand?: boolean; earlyWaitMs?: number; firstMs?: number } } | null | undefined)?.commandFirst;
  out.first = cf && cf.deepAsked === false && cf.command && cf.command !== 'none' ? 'command' : 'text';
  if (cf?.firstEarly === true) out.commandEarly = true;
  // s9 (Y6): the read's yes or no against his turn's close.
  if (cf) {
    out.readInHand = cf.firstEarly === true && cf.earlyInHand === true;
    const wait = cf.firstEarly === true ? cf.earlyWaitMs : cf.firstMs;
    if (typeof wait === 'number' && Number.isFinite(wait) && wait >= 0) out.readWaitMs = Math.round(wait);
  }
  return out;
}

export interface TurnRecorderOptions {
  fingerprintId?: () => string | null;
  queue?: (r: TaiTurnRecord) => void;
  /** v6.8.7.4 D1.9: where the conversation-start records go (default: the decision records). */
  queueDecision?: (d: Record<string, unknown>) => void;
  /** Resource sample for local modes (app footprint, memory pressure, thermal). Optional; absent → null. */
  sampleResources?: (mode: TaiSessionMode) => Promise<TaiTurnRecord['resources']>;
  now?: () => number;
}

/* v6.8.7.5 Gate 8 (measurement only): a finished turn's record, handed to whoever asked to see it (the Hub's speed row).
   A listener never changes the record and never breaks a turn. */
const recordListeners = new Set<(r: TaiTurnRecord) => void>();
export function onTurnRecorded(f: (r: TaiTurnRecord) => void): () => void { recordListeners.add(f); return () => { recordListeners.delete(f); }; }

export function createTurnRecorder(opts: TurnRecorderOptions = {}) {
  const queue = opts.queue ?? queueTurnRecord, now = opts.now ?? (() => Date.now());
  const firstGen = new Map<string, number>(), firstAudio = new Map<string, number>(), routeStart = new Map<string, number>();
  const done = new Map<string, TaiTurnRecord>();
  /* Corrective round 2 (Q1): when each owner turn ended (its final words, or a typed turn's send), kept as first seen.
     The record used the turn's `updatedAt`, which later events move: on Ty's speed check a follow-up's start was read
     as a moment after Qwen's first words, so its first sound read 0.1 s. A turn never ends after its reply began. */
  const endedAtOf = new Map<string, number>();
  let lastUser: { id: string; finalAt?: number; lastPartialAt?: number } | null = null;
  let last: TaiTurnRecord | null = null;
  const ratings = new Map<string, number>();
  // v6.8.7.4 D1.9 (measurement only): this conversation's first sound, once; and whether its start was already recorded.
  let firstSound: { sessionId: string; at: number } | null = null, startRecorded: string | null = null;
  const recordStart = (d: Record<string, unknown> | null) => { if (d) { try { (opts.queueDecision ?? queueDecisionRecord)(d); } catch { /* measuring never breaks a turn */ } } };

  function finalize(s: TaiSessionV1, t: TaiAssistantTurnV1, at: number): void {
    if (done.has(t.responseId)) return;
    const user = [...s.turns].reverse().find((u): u is TaiUserTurnV1 => u.role === 'user' && u.startedAt <= t.startedAt);
    const r = t.route, rec = t.generationReceipt;
    const rs = routeStart.get(t.responseId);
    // v6.8.7.4 D0: what the pipeline timed for this owner turn (telemetry/turnTimings.ts), and why it was not heard.
    const timed = user ? takeTurnTimings(user.id) : null, m = timed?.marks ?? {};
    const closed = user ? turnClose(user.id) : null;   // v6.8.7.4 D1.3: which rule closed Ty's turn; a cut-off
    const cont = user ? continuityFacts(user.id) : null;   // v6.8.7.4 D3: thread and note (first turn), how memory was searched
    const byQwen = r?.answeredBy === 'qwen' || r?.answeredBy === 'apple-then-qwen' || (!r?.answeredBy && !!rec);
    const brainRequestStart = byQwen ? m.qwenRequestStart : m.appleRequestStart ?? m.qwenRequestStart;
    const unheardReason = unheardReasonFor(t, recentUnheardCause(at));
    // Checkpoint A: where launcher calls spent their time between Ty's last word and the end of this reply.
    const load = turnLoad(lastUser?.lastPartialAt ?? user?.updatedAt ?? t.startedAt, at);
    // The time LocAI Voice waited to be sure Ty had finished (its own delay setting), and any wait for provisional words to settle.
    // v6.8.7.4 D1.3: a turn LocAI closed itself on a complete request waited that rule's silence, not LocAI Voice's delay.
    const vt = user?.transcriptionReceipt?.voiceTiming, closeMs = closed?.finish?.rule === 'complete-request' ? closed.finish.silenceMs : vt ? (vt.closedOn === 'final' ? vt.finalTurnDelayMs : vt.partialTurnDelayMs) : undefined;
    const spoken: TurnWait[] = [...(closeMs != null && closeMs >= 0 ? [{ name: 'end-of-speech-delay', ms: Math.round(closeMs), phase: 'before-reply' as const }] : []),
      ...(vt?.settleWaitMs != null && vt.settleWaitMs >= 0 ? [{ name: 'provisional-settle', ms: Math.round(vt.settleWaitMs), phase: 'before-reply' as const }] : [])];
    const record: TaiTurnRecord = {
      schema: 'locai-tai-turn/1', turnId: t.responseId, sessionId: s.sessionId, mode: s.mode, at: t.startedAt, fingerprintId: opts.fingerprintId?.() ?? null,
      ...(s.replay ? { replay: true as const } : {}),   // v6.8.8.8 s2 (S1)
      // v6.8.8.8 s8 (Gate M): the turn it answered, and its private sources by kind (sleepTeacher.mjs teacherPairs).
      ...(user ? { askedTurnId: user.id } : {}), ...(t.restrictedSources?.length ? { restricted: [...new Set(t.restrictedSources)] } : {}),
      stages: {
        ...(lastUser?.lastPartialAt ? { speechEnd: lastUser.lastPartialAt } : {}),
        ...(user ? { transcriptFinal: Math.min(user.transcriptionReceipt?.finalAt ?? endedAtOf.get(user.id) ?? user.updatedAt, t.startedAt) } : {}),
        turnStart: t.startedAt,
        ...(rs ? { routeStart: rs, ...(r?.routeMs != null ? { routeEnd: rs + r.routeMs } : {}) } : {}),
        ...(firstGen.has(t.responseId) ? { brainFirstToken: firstGen.get(t.responseId) } : {}),
        ...(firstAudio.has(t.responseId) || t.playbackStartedAt ? { firstAudioOut: firstAudio.get(t.responseId) ?? t.playbackStartedAt } : {}),
        turnEnd: at,
        ...(m.ackOut != null ? { ackOut: m.ackOut } : {}), ...(m.pictureCaptured != null ? { pictureCaptured: m.pictureCaptured } : {}),
        ...(brainRequestStart != null ? { brainRequestStart } : {}), ...(m.appleRequestStart != null ? { appleRequestStart: m.appleRequestStart } : {}),
        ...(m.qwenRequestStart != null ? { qwenRequestStart: m.qwenRequestStart } : {}), ...(m.voiceRequest != null ? { voiceRequest: m.voiceRequest } : {}),
      },
      ...(timed || spoken.length ? { waits: [...spoken, ...(timed?.waits ?? [])] } : {}),
      ...(timed?.ack ? { ack: { ...timed.ack } } : timed?.ackState ? { ackState: timed.ackState } : {}), ...(closed?.finish ? { finish: { ...closed.finish } } : {}),
      ...(timed?.voiceStart && Object.keys(timed.voiceStart).length ? { voiceStart: { ...timed.voiceStart } as TaiTurnRecord['voiceStart'] } : {}),
      ...(timed?.playback ? { playback: { ...timed.playback } } : {}),   // v6.8.8.2 R3
      ...(load ? { load } : {}),
      route: r ? (({ apple: _a, answeredBy: _b, assists: _c, ...rest }) => rest)(r) : null,
      answeredBy: answeredByFor(s.mode, t),
      ...(answeredByFor(s.mode, t) === 'qwen' && localModelOf(t) ? { localModel: localModelOf(t) } : {}),
      assists: r?.assists ?? [],
      apple: r?.apple ? { ...r.apple, estimateBasis: 'Apple reports no token count on Tahoe: estTokens = characters ÷ 4.' } : null,
      qwen: rec ? { ttftMs: rec.firstVisibleTextMs ?? rec.firstGeneratedTokenMs ?? null, tokensPerSecond: rec.outputTokensPerSecond ?? null, promptTokens: rec.promptTokens ?? null, outputTokens: rec.outputTokens ?? null, contextTokens: rec.contextTokens ?? null,
        promptReadMs: rec.promptProcessingMs != null ? Math.round(rec.promptProcessingMs) : null, cachedPromptTokens: rec.cachedPromptTokens ?? null, ...(rec.promptLayers ? { promptLayers: { ...rec.promptLayers } } : {}), ...(rec.warmRead ? { warmRead: { ...rec.warmRead } } : {}) } : null,   // v6.8.7.4 D2: layer sizes
      outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: ratings.get(t.responseId) ?? null, cancelledByBargeIn: t.endedBy === 'barge-in', delivery: t.delivery, endedBy: t.endedBy ?? null, ...(unheardReason ? { unheardReason } : {}), ...(closed?.cutOff ? { cutOff: true as const } : {}), ...(closed?.cutOffFacts ? { cutOffFacts: { ...closed.cutOffFacts } } : {}), ...(vt?.lateRevision ? { lateRevision: vt.lateRevision } : {}) },
      resources: null,
      ...(cont?.continuity ? { continuity: { ...cont.continuity } } : {}), ...(cont?.recallQuery ? { recallQuery: { ...cont.recallQuery } } : {}),
      text: { prompt: user?.text ?? '', response: t.generatedText },
    };
    const breakdown = turnBreakdown(record.stages, record.route);   // v6.8.8.8 s8 (Gate V3)
    if (breakdown) record.breakdown = breakdown;
    done.set(t.responseId, record); last = record;
    if (done.size > 200) done.delete(done.keys().next().value!);
    queue(record);
    for (const f of [...recordListeners]) { try { f(record); } catch { /* measuring never breaks a turn */ } }
    if (opts.sampleResources && ['apple-intelligence', 'qwen-apple', 'qwen-local', 'apple-local'].includes(s.mode)) {
      void opts.sampleResources(s.mode).then(res => { if (res) { record.resources = res; queue({ ...record }); } }).catch(() => undefined);
    }
  }
  function notesTurn(s: TaiSessionV1, u: TaiUserTurnV1): void {
    if (done.has(u.id)) return;
    const record: TaiTurnRecord = { schema: 'locai-tai-turn/1', turnId: u.id, sessionId: s.sessionId, mode: s.mode, at: u.startedAt, fingerprintId: opts.fingerprintId?.() ?? null, ...(s.replay ? { replay: true as const } : {}),
      stages: { turnStart: u.startedAt, turnEnd: u.updatedAt }, route: null, answeredBy: 'none', assists: [], apple: null, qwen: null,
      outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: null, cancelledByBargeIn: false, delivery: 'text-only', endedBy: null }, resources: null, text: { prompt: u.text, response: '' } };
    done.set(u.id, record); queue(record);
  }
  function onUserFinal(text: string, at: number): void {
    if (!last || at - (last.stages.turnEnd ?? last.at) > 30000 || last.answeredBy === 'none') return;
    let changed = false;
    if (!last.outcome.reaskedWithin30s && isReask(last.text.prompt, text)) { last.outcome.reaskedWithin30s = true; changed = true; }
    if (!last.outcome.ownerCorrection && CORRECTION.test(text)) { last.outcome.ownerCorrection = true; last.outcome.ownerCorrectionBasis = 'phrase-heuristic'; changed = true; }
    if (changed) queue({ ...last, outcome: { ...last.outcome } });
  }

  const observe = (e: TaiSessionEvent, s: TaiSessionV1): void => {
    const at = e.at ?? now();
    switch (e.type) {
      case 'session.requested': appleActivity.mode(s.mode, true); break;
      case 'session.stopped':
        appleActivity.mode(s.mode, false);
        // v6.8.7.4 D1.9: a conversation that ended within 20 s of starting without any sound from TIA.
        if (startRecorded !== s.sessionId) { startRecorded = s.sessionId; recordStart(conversationStartRecord(s, { endedAt: at, endedBy: e.reason, firstSoundAt: firstSound?.sessionId === s.sessionId ? firstSound.at : null })); }
        break;
      case 'user.partial': lastUser = { id: e.turnId, lastPartialAt: at, finalAt: lastUser?.id === e.turnId ? lastUser.finalAt : undefined }; break;
      case 'user.final': case 'user.typed': {
        const text = e.text;
        lastUser = { id: e.turnId, lastPartialAt: lastUser?.id === e.turnId ? lastUser.lastPartialAt : undefined, finalAt: at };
        if (!endedAtOf.has(e.turnId) || e.type === 'user.final') { endedAtOf.set(e.turnId, at); if (endedAtOf.size > 100) endedAtOf.delete(endedAtOf.keys().next().value!); }
        onUserFinal(text, at);
        if (s.mode === 'text') { const u = s.turns.find((x): x is TaiUserTurnV1 => x.role === 'user' && x.id === e.turnId); if (u) notesTurn(s, u); }
        break;
      }
      case 'response.route':
        if (e.route.tier && !routeStart.has(e.responseId)) routeStart.set(e.responseId, at - (e.route.routeMs ?? 0));
        if (e.route.answeredBy === 'apple' && !e.route.refusal) appleActivity.answering(); else if (e.route.tier) appleActivity.routing();
        break;
      case 'response.generated': if (!firstGen.has(e.responseId)) firstGen.set(e.responseId, at); break;
      case 'playback.started':
        if (!firstAudio.has(e.responseId)) firstAudio.set(e.responseId, at);
        // v6.8.7.4 D1.9: the conversation's first sound (any of TIA's): one `answered` record, the early-drop rate's denominator.
        if (firstSound?.sessionId !== s.sessionId) { firstSound = { sessionId: s.sessionId, at }; recordStart(conversationStartRecord(s, { firstSoundAt: at })); }
        break;
      default: break;
    }
    for (const t of s.turns) if (t.role === 'assistant' && TERMINAL.has(t.delivery) && !done.has(t.responseId)) { finalize(s, t, at); appleActivity.settle(); }
    if (e.type === 'response.completed' && !e.audible) { const t = s.turns.find((x): x is TaiAssistantTurnV1 => x.role === 'assistant' && x.responseId === e.responseId); if (t) { finalize(s, t, at); appleActivity.settle(); } }
  };
  return {
    observe,
    /** Owner rating (1–5) for a turn; re-queues its record. */
    rate(turnId: string, rating: number): boolean {
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return false;
      ratings.set(turnId, rating);
      const r = done.get(turnId); if (r) { r.outcome.ownerRating = rating; queue({ ...r, outcome: { ...r.outcome } }); }
      return true;
    },
    records: () => [...done.values()],
  };
}
