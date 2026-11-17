// ── scripts/tai-store/turn-measures.mjs (v6.8.7.4 D1) — the targets' measures, from turn records ──
// One definition of each measure Ty and the planner set a target for (scripts/probe/onit-targets.json), shared by
// Health's "Feels fast" (telemetry.mjs `feelsFast`) and the `onit-a` probes, so the card and the receipt agree.
// Pure: records in, numbers out. A record's text is never read here. Every field read is optional (records made before
// a field existed simply don't count towards that measure; they are never counted as zero).
// Imported, not read from disk: a bundled copy of this file (the tests bundle it) has no folder beside it to read from.
import file from '../probe/onit-targets.json' with { type: 'json' };

/** The targets (milliseconds, a count, or a share), and the rules the measures use. */
export const TARGETS = Object.freeze({ ...file.targets });
export const RULES = Object.freeze({ ...file.rules });

export const median = (xs) => { const a = xs.filter(Number.isFinite).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
export const worstTenth = (xs) => { const a = xs.filter(Number.isFinite).sort((p, q) => p - q); return a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * 0.9) - 1)] : null; };
export const stat = (xs) => { const a = xs.filter(Number.isFinite); return { n: a.length, medianMs: median(a), worstTenthMs: worstTenth(a) }; };

const startOf = (s) => s.speechEnd ?? s.transcriptFinal;
const since = (r, key) => { const s = r?.stages ?? {}, a = startOf(s), b = s[key]; return Number.isFinite(a) && Number.isFinite(b) && b >= a ? b - a : null; };
/** End of speech (a typed turn's send) to the acknowledgment's first sound. */
export const ackMs = (r) => since(r, 'ackOut');
/** End of speech to the ANSWER's first sound (`firstAudioOut` stays the answer's). */
export const answerMs = (r) => since(r, 'firstAudioOut');
/** End of speech to the first sound of any kind: the acknowledgment if it played first. */
export const firstSoundMs = (r) => { const xs = [ackMs(r), answerMs(r)].filter((x) => x != null); return xs.length ? Math.min(...xs) : null; };
export const pictureMs = (r) => since(r, 'pictureCaptured');
export const hadAck = (r) => Number.isFinite(r?.stages?.ackOut);

/** A light turn: LocAI's own rule sent it straight to Apple (`route.path`). With no path recorded, the speed script's
 *  kind decides (probes only pass one). */
export const isLight = (r, scriptKind = null) => (r?.route?.path === 'light' ? true : r?.route?.path === 'slow' ? false : scriptKind === 'light');
/** A light turn that waited on the routing decision (expected never). */
export const waitedOnRouting = (r) => Array.isArray(r?.waits) && r.waits.some((w) => w?.name === 'routing-decision' && Number.isFinite(w.ms) && w.ms > RULES.routingWaitCountsAboveMs);
/** A look at the desk (or any picture) in this turn. */
export const isLook = (r) => Number.isFinite(r?.stages?.pictureCaptured) || r?.route?.intent === 'look';

/** How long LocAI took to be sure Ty had finished, on a turn closed by the complete-request rule (null otherwise):
 *  the end-of-speech wait when recorded, else end of speech to the final transcript, else the rule's own silence. */
export function finishMs(r) {
  if (r?.finish?.rule !== 'complete-request') return null;
  const w = Array.isArray(r.waits) ? r.waits.find((x) => x?.name === 'end-of-speech-delay' && Number.isFinite(x.ms)) : null;
  if (w) return w.ms;
  const s = r.stages ?? {};
  if (Number.isFinite(s.speechEnd) && Number.isFinite(s.transcriptFinal) && s.transcriptFinal > s.speechEnd) return s.transcriptFinal - s.speechEnd;
  return Number.isFinite(r.finish.silenceMs) ? r.finish.silenceMs : null;
}

/** Why a reply was not heard (telemetry/types.ts UnheardReason, plus Gate 1's two). */
export const UNHEARD_REASONS = Object.freeze(['owner-stop', 'talked-over', 'replaced', 'replaced-before-sound', 'late-revision', 'new-look', 'desk-event', 'error', 'conversation-ended', 'unknown']);
/** The speed check moved on and ended the reply itself, after its answer's first sound: not a reply Ty never heard. */
export const SCRIPT_ENDED = 'script-ended';
/** Replaced before it made any sound: nothing had been said, so it is counted on its own, never as "never heard". */
export const SILENT_REPLACEMENT = 'replaced-before-sound';
/** null when heard; else the recorded reason, or 'not-recorded' (a record made before reasons were kept, or an unknown word). */
export function unheardReason(r) {
  const d = r?.outcome?.delivery;
  if (d !== 'interrupted' && d !== 'cancelled') return null;
  const why = r.outcome?.unheardReason;
  if (why === SCRIPT_ENDED) return null;   // Checkpoint A (P2): the speed check ended it after its first sound; it was heard
  return typeof why === 'string' && UNHEARD_REASONS.includes(why) ? why : 'not-recorded';
}
/** Replies never heard: the headline leaves out replies replaced before any sound, in the count and in the total. */
export function unheardOf(records) {
  const reasons = {}; let n = 0, interrupted = 0, cancelled = 0, silent = 0;
  for (const r of records) {
    const why = unheardReason(r);
    if (!why) continue;
    if (why === SILENT_REPLACEMENT) { silent++; continue; }
    n++; if (r.outcome.delivery === 'interrupted') interrupted++; else cancelled++;
    reasons[why] = (reasons[why] ?? 0) + 1;
  }
  const of = records.length - silent;
  return { n, of, share: of > 0 ? n / of : null, interrupted, cancelled, reasons, replacedBeforeSound: silent };
}

/** Where a reply began: its turn start, else the final transcript, else the end of speech, else when it was recorded. */
const replyStart = (r) => { const s = r?.stages ?? {}; return [s.turnStart, s.transcriptFinal, s.speechEnd, r?.at].find(Number.isFinite) ?? null; };
/** Replies replaced before any sound, with what each cost. Pure; numbers only.
 *  - cost: from the dropped reply's start to its `turnEnd` (null when either is missing: never counted as zero).
 *  - delay to the eventual answer: for the NEXT reply in the same session that made a first sound (`firstAudioOut`),
 *    (that sound - the dropped reply's start) - (that sound - that reply's own start), i.e. how much later Ty heard an
 *    answer than if the conversation had begun with that reply. Never negative; null when no later reply in the session
 *    made a sound or a stage is missing.
 *  `delayedOver1s` counts delays above RULES.replacedDelayFlagMs. */
export function replacedBeforeSoundOf(records) {
  const bySession = new Map();
  for (const r of records) { if (r && typeof r === 'object') { const k = r.sessionId ?? ''; (bySession.get(k) ?? bySession.set(k, []).get(k)).push(r); } }
  const costs = [], delays = [];
  let count = 0;
  for (const rs of bySession.values()) {
    const ordered = rs.map((r, i) => ({ r, i, start: replyStart(r) })).sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity) || a.i - b.i);
    ordered.forEach((d, idx) => {
      if (d.r.outcome?.unheardReason !== SILENT_REPLACEMENT) return;
      count++;
      const end = d.r.stages?.turnEnd;
      if (Number.isFinite(d.start) && Number.isFinite(end) && end >= d.start) costs.push(end - d.start);
      if (!Number.isFinite(d.start)) return;
      const next = ordered.slice(idx + 1).find((o) => o.r.outcome?.unheardReason !== SILENT_REPLACEMENT && Number.isFinite(o.r.stages?.firstAudioOut));
      if (!next || !Number.isFinite(next.start)) return;
      const sound = next.r.stages.firstAudioOut;
      if (sound < next.start || sound < d.start) return;
      delays.push(Math.max(0, (sound - d.start) - (sound - next.start)));
    });
  }
  return { count, costMedianMs: median(costs), costTotalMs: costs.length ? costs.reduce((a, b) => a + b, 0) : null, costKnown: costs.length,
    delayKnown: delays.length, delayMedianMs: median(delays), delayedOver1s: delays.filter((x) => x > RULES.replacedDelayFlagMs).length };
}

/** The kind of a real turn for the targets: a look, light, a follow-up, or thinking (slow). null when the record
 *  predates `route.path` and is not a look. */
export function turnKind(r, scriptKind = null) {
  if (isLook(r)) return 'look';
  if (isLight(r, scriptKind)) return 'light';
  // Checkpoint A: Health and the probe disagreed (the probe went by the script's label, Health by what LocAI did). One
  // rule now: a follow-up is a turn LocAI kept with whoever answered the turn before (`route.preScreen`), a harder
  // question is any other turn that was not light. The script's label decides only when the record carries neither.
  if (r?.route?.preScreen === 'follow-up') return 'follow-up';
  if (r?.route?.path === 'slow') return 'thinking';
  if (scriptKind === 'follow-up' || scriptKind === 'thinking') return scriptKind;
  return null;
}

/** Every target's measure over a set of records. `kindOf(record)` may give a script kind (probes). */
export function targetMeasures(records, kindOf = () => null) {
  const by = { look: [], light: [], 'follow-up': [], thinking: [] };
  for (const r of records) { const k = turnKind(r, kindOf(r)); if (k) by[k].push(r); }
  const q = records.filter((r) => r?.qwen && Number.isFinite(r.qwen.promptReadMs));
  const fin = records.filter((r) => r?.finish && typeof r.finish.rule === 'string');
  return {
    lightFirstSound: stat(by.light.map(firstSoundMs)),
    thinkingAck: stat(by.thinking.map(firstSoundMs)),
    thinkingAnswer: stat(by.thinking.map(answerMs)),
    followUpFirstSound: stat(by['follow-up'].map(firstSoundMs)),
    lightRoutingWaits: { n: by.light.length, waited: by.light.filter(waitedOnRouting).length },
    qwenPromptRead: stat(q.map((r) => r.qwen.promptReadMs)),
    finishComplete: { ...stat(fin.map(finishMs)), completeRequest: fin.filter((r) => r.finish.rule === 'complete-request').length, byDefault: fin.filter((r) => r.finish.rule === 'default').length },
    deskAck: stat(by.look.map(firstSoundMs)),
    deskAnswer: stat(by.look.map(answerMs)),
    unheard: unheardOf(records),
  };
}

/** Met, missed, or not measured (null), for each target. Times compare the median. */
export function targetVerdicts(m) {
  const time = (s, t) => (s.n ? s.medianMs <= t : null);
  return {
    lightFirstSound: time(m.lightFirstSound, TARGETS.lightFirstSoundMs),
    thinkingAck: time(m.thinkingAck, TARGETS.thinkingAckMs),
    thinkingAnswer: time(m.thinkingAnswer, TARGETS.thinkingAnswerMs),
    followUpFirstSound: time(m.followUpFirstSound, TARGETS.followUpFirstSoundMs),
    lightRoutingWaits: m.lightRoutingWaits.n ? m.lightRoutingWaits.waited <= TARGETS.lightRoutingWaits : null,
    qwenPromptRead: time(m.qwenPromptRead, TARGETS.qwenPromptReadMs),
    finishComplete: m.finishComplete.n ? m.finishComplete.medianMs < TARGETS.finishCompleteMs : null,
    deskAck: time(m.deskAck, TARGETS.deskAckMs),
    deskAnswer: time(m.deskAnswer, TARGETS.deskAnswerMs),
    unheard: m.unheard.share == null ? null : m.unheard.share < TARGETS.unheardShare,
  };
}
