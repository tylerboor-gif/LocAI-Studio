// ── telemetry/turnRecorder.ts (v6.8.5 M4) — every TAI turn, every mode, measured ──
//
// A session observer: it watches the same events the session reducer sees and, when a turn ends, assembles one
// record from the final session state plus the stage times it saw. Records are queued (never written on the render
// path). Outcomes that arrive later — a re-ask within 30 s, an owner correction, a rating — re-queue the same record.
// Notes-only turns (no model) are recorded too, answered by "none".
import type { TaiAssistantTurnV1, TaiSessionEvent, TaiSessionV1, TaiUserTurnV1, TaiSessionMode } from '../sessionProtocol';
import type { TaiTurnRecord } from './types';
import { queueTurnRecord } from './client';
import { appleActivity } from './appleActivity';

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
const answeredByFor = (mode: TaiSessionMode, t: TaiAssistantTurnV1): TaiTurnRecord['answeredBy'] => {
  if (t.route?.answeredBy) return t.route.answeredBy;
  if (mode === 'apple-intelligence') return 'apple';
  if (mode === 'qwen-local' || mode === 'qwen-text' || mode === 'qwen-apple') return 'qwen';
  if (mode === 'xai-realtime' || mode.startsWith('gemini-live-') || mode === 'macgpt') return 'cloud';
  return 'none';
};

export interface TurnRecorderOptions {
  fingerprintId?: () => string | null;
  queue?: (r: TaiTurnRecord) => void;
  /** Resource sample for local modes (app footprint, memory pressure, thermal). Optional; absent → null. */
  sampleResources?: (mode: TaiSessionMode) => Promise<TaiTurnRecord['resources']>;
  now?: () => number;
}

export function createTurnRecorder(opts: TurnRecorderOptions = {}) {
  const queue = opts.queue ?? queueTurnRecord, now = opts.now ?? (() => Date.now());
  const firstGen = new Map<string, number>(), firstAudio = new Map<string, number>(), routeStart = new Map<string, number>();
  const done = new Map<string, TaiTurnRecord>();
  let lastUser: { id: string; finalAt?: number; lastPartialAt?: number } | null = null;
  let last: TaiTurnRecord | null = null;
  const ratings = new Map<string, number>();

  function finalize(s: TaiSessionV1, t: TaiAssistantTurnV1, at: number): void {
    if (done.has(t.responseId)) return;
    const user = [...s.turns].reverse().find((u): u is TaiUserTurnV1 => u.role === 'user' && u.startedAt <= t.startedAt);
    const r = t.route, rec = t.generationReceipt;
    const rs = routeStart.get(t.responseId);
    const record: TaiTurnRecord = {
      schema: 'locai-tai-turn/1', turnId: t.responseId, sessionId: s.sessionId, mode: s.mode, at: t.startedAt, fingerprintId: opts.fingerprintId?.() ?? null,
      stages: {
        ...(lastUser?.lastPartialAt ? { speechEnd: lastUser.lastPartialAt } : {}),
        ...(user ? { transcriptFinal: user.transcriptionReceipt?.finalAt ?? user.updatedAt } : {}),
        turnStart: t.startedAt,
        ...(rs ? { routeStart: rs, ...(r?.routeMs != null ? { routeEnd: rs + r.routeMs } : {}) } : {}),
        ...(firstGen.has(t.responseId) ? { brainFirstToken: firstGen.get(t.responseId) } : {}),
        ...(firstAudio.has(t.responseId) || t.playbackStartedAt ? { firstAudioOut: firstAudio.get(t.responseId) ?? t.playbackStartedAt } : {}),
        turnEnd: at,
      },
      route: r ? (({ apple: _a, answeredBy: _b, assists: _c, ...rest }) => rest)(r) : null,
      answeredBy: answeredByFor(s.mode, t),
      assists: r?.assists ?? [],
      apple: r?.apple ? { ...r.apple, estimateBasis: 'Apple reports no token count on Tahoe: estTokens = characters ÷ 4.' } : null,
      qwen: rec ? { ttftMs: rec.firstVisibleTextMs ?? rec.firstGeneratedTokenMs ?? null, tokensPerSecond: rec.outputTokensPerSecond ?? null, promptTokens: rec.promptTokens ?? null, outputTokens: rec.outputTokens ?? null, contextTokens: rec.contextTokens ?? null } : null,
      outcome: { reaskedWithin30s: false, ownerCorrection: false, ownerRating: ratings.get(t.responseId) ?? null, cancelledByBargeIn: t.endedBy === 'barge-in', delivery: t.delivery, endedBy: t.endedBy ?? null },
      resources: null,
      text: { prompt: user?.text ?? '', response: t.generatedText },
    };
    done.set(t.responseId, record); last = record;
    if (done.size > 200) done.delete(done.keys().next().value!);
    queue(record);
    if (opts.sampleResources && ['apple-intelligence', 'qwen-apple', 'qwen-local', 'apple-local'].includes(s.mode)) {
      void opts.sampleResources(s.mode).then(res => { if (res) { record.resources = res; queue({ ...record }); } }).catch(() => undefined);
    }
  }
  function notesTurn(s: TaiSessionV1, u: TaiUserTurnV1): void {
    if (done.has(u.id)) return;
    const record: TaiTurnRecord = { schema: 'locai-tai-turn/1', turnId: u.id, sessionId: s.sessionId, mode: s.mode, at: u.startedAt, fingerprintId: opts.fingerprintId?.() ?? null,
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
      case 'session.stopped': appleActivity.mode(s.mode, false); break;
      case 'user.partial': lastUser = { id: e.turnId, lastPartialAt: at, finalAt: lastUser?.id === e.turnId ? lastUser.finalAt : undefined }; break;
      case 'user.final': case 'user.typed': {
        const text = e.text;
        lastUser = { id: e.turnId, lastPartialAt: lastUser?.id === e.turnId ? lastUser.lastPartialAt : undefined, finalAt: at };
        onUserFinal(text, at);
        if (s.mode === 'text') { const u = s.turns.find((x): x is TaiUserTurnV1 => x.role === 'user' && x.id === e.turnId); if (u) notesTurn(s, u); }
        break;
      }
      case 'response.route':
        if (e.route.tier && !routeStart.has(e.responseId)) routeStart.set(e.responseId, at - (e.route.routeMs ?? 0));
        if (e.route.answeredBy === 'apple' && !e.route.refusal) appleActivity.answering(); else if (e.route.tier) appleActivity.routing();
        break;
      case 'response.generated': if (!firstGen.has(e.responseId)) firstGen.set(e.responseId, at); break;
      case 'playback.started': if (!firstAudio.has(e.responseId)) firstAudio.set(e.responseId, at); break;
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
