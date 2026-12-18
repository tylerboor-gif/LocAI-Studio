/** v6.8.5.1 #65 — "What happened" for one TAI conversation, joined to the EXISTING retained transcript record (no new
 *  store, no second truth). Every section states how it is known:
 *    · OBSERVED — this session's own events or turns (or a reading of something that does not depend on attribution);
 *    · ATTRIBUTION UNKNOWN — launcher-wide facts differenced or filtered over this session's time window. LocAI Voice's
 *      counters and the consent ledger are not tagged with a session, so they never become this session's history;
 *    · NOT RUN / UNSUPPORTED / UNAVAILABLE — said, never filled with zero;
 *    · WITHHELD — kept out on purpose (raw audio, pixels, handles, duplicated text).
 *  The browser reads only loopback launcher endpoints that already exist; nothing is sent anywhere else. */
import { APP_VERSION } from '../../types';
import { hybridModeName, egressWords, type TaiSessionEvent, type TaiSessionMode, type TaiSessionV1 } from './sessionProtocol';
import type { TaiTurnRecord } from './telemetry/types';
import { speechRetainedStats, speechVoiceLog, voiceTuning, nativeConsent, type RetainedVoiceStats, type VoiceLogEvent, type VoiceLogReading } from './nativeClient';
import { telemetryEnvironment } from './telemetry/client';
import { LOOK_MODES } from './senses/look';
import { voiceDiagnostics, type VoiceDiagnostic } from './voiceReadiness';
import { brainOfTurn } from './conversationBrains';
import { settingsAtStart, type SettingsAtStart } from './turn/sessionSettings';

export const SESSION_EVIDENCE_SCHEMA = 'locai-tai-session-evidence/1';
export type EvidenceStatus = 'OBSERVED' | 'NOT RUN' | 'UNSUPPORTED' | 'UNAVAILABLE' | 'WITHHELD' | 'ATTRIBUTION UNKNOWN';
export interface EvidenceSection { status: EvidenceStatus; scope: 'session' | 'window' | 'none'; note: string }
export interface EvidenceTimelineEvent { at: number; type: string; detail?: string }
export interface TaiSessionEvidenceV1 {
  schema: typeof SESSION_EVIDENCE_SCHEMA;
  sessionId: string;
  collectedAt: number;
  /** False for an in-progress checkpoint: launcher readings are taken when the session stops or is exported. */
  complete: boolean;
  window: { from: number; to: number };
  build: EvidenceSection & { appVersion: string; locaiCommit: string | null };
  timeline: EvidenceSection & { events: EvidenceTimelineEvent[]; dropped: number };
  turns: EvidenceSection & { userTurns: Record<string, number>; replies: number; delivery: Record<string, number>; endedBy: Record<string, number> };
  voice: EvidenceSection & { since?: number | null; bargeIn?: Record<string, number>; ambient?: Record<string, number> };
  /** v6.8.7.3 Checkpoint A: why each reply was spoken in the voice it was (a fallback's reason and how long it waited,
   *  a voice still warming, a held sentence). From this page's own voice diagnostics; scalars and short codes. Optional:
   *  records kept before this build have none. */
  speech?: EvidenceSection & { events: Array<{ at: number; kind: string; responseId?: string; reason?: string; detail?: string; ms?: number }> };
  /** v6.8.8.4 A1: LocAI Voice's own turn events in this session's window (results, close timers, closes, settles,
   *  reopens, late results, playback sentences, yields, input level buckets), with their times. Counts and codes only.
   *  Optional: records kept before this build have none. Never posted. */
  voiceLog?: EvidenceSection & { events: VoiceLogEvent[]; dropped: number };
  calibration: EvidenceSection & { activeHash?: string | null; source?: string | null; savedHash?: string | null; changedAt?: number | null; appliedRevision?: number | null };
  consent: EvidenceSection & { actions: Array<Record<string, string | number | null>> };
  looks: EvidenceSection & { count: number; outcomes: Record<string, number>; responseIds: string[] };
  telemetry: EvidenceSection & { turnRefs: Array<{ turnId: string; at: number; answeredBy: string | null; /** v6.8.8.4 B3: the brain's name, as Conversations shows it (absent before). */ brain?: string | null; cancelledByBargeIn: boolean; endedBy: string | null; delivery: string }> };
  withheld: string[];
  /** v6.8.8.8 s9A (E1): the settings when the conversation started (turn/sessionSettings.ts; codes and counts only). Optional:
   *  records kept before this build have none. */
  settings?: EvidenceSection & { atStart: Partial<SettingsAtStart> };
}

/** Modes whose microphone and speech run through LocAI Voice (the only source of barge-in and wake counters). */
export const NATIVE_VOICE_MODES: readonly TaiSessionMode[] = ['apple-local', 'qwen-local', 'apple-intelligence', 'qwen-apple', 'macgpt'];
/** Modes that can use LocAI's native senses (looks, Spotlight, calendar), so the consent ledger applies. */
const SENSE_MODES: readonly TaiSessionMode[] = ['apple-local', 'qwen-local', 'qwen-text', 'apple-intelligence', 'qwen-apple', 'macgpt'];
/** Rehearsal and typing-only sessions touch no launcher service, so collecting their evidence reads nothing either. */
const NO_LAUNCHER_MODES: readonly TaiSessionMode[] = ['fixture', 'text'];
/** Turn telemetry skips these modes (telemetry/session.ts). */
const NO_TELEMETRY_MODES: readonly TaiSessionMode[] = ['fixture', 'apple-local', 'text'];
const MAX_EVENTS = 200, MAX_CONSENT = 50, MAX_REFS = 200, MAX_SPEECH = 40, MAX_VOICE_LOG = 2000, READ_TIMEOUT_MS = 3000;
const WITHHELD = [
  'Raw microphone audio (never retained).',
  'Image pixels and capture bytes (a look keeps scalars only).',
  'Ephemeral tokens and resume handles; consent appears only by reference ID.',
  'Prompt and reply text in turn telemetry (already in this transcript; not duplicated).',
];
const WINDOW_NOTE = 'Launcher-wide facts limited to this session\'s time window. Anything else in that window (TIA Tuning, another tab, a second session) is included; they do not show that an event belonged to this session.';

const within = <T,>(p: Promise<T>): Promise<T> => Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timed out')), READ_TIMEOUT_MS))]);
const tally = (values: Array<string | undefined | null>) => values.reduce<Record<string, number>>((n, v) => { if (v) n[v] = (n[v] ?? 0) + 1; return n; }, {});
const diff = (end: Record<string, number> = {}, start: Record<string, number> = {}) => Object.fromEntries(Object.entries(end).filter(([k, v]) => Number.isFinite(v) && v - (start[k] ?? 0) !== 0).map(([k, v]) => [k, v - (start[k] ?? 0)]));

function describe(e: TaiSessionEvent): EvidenceTimelineEvent | null {
  switch (e.type) {
    // v6.8.8.4 A5: the hybrid by its name (it follows the deep seat), never its internal id "qwen-apple".
    case 'session.requested': return { at: e.at, type: e.type, detail: `${e.mode === 'qwen-apple' ? hybridModeName() : e.mode} · egress ${e.egress}${e.egress.startsWith('paid-') ? ` (${egressWords(e.egress)})` : ''}` };
    case 'permission.result': return { at: e.at, type: e.type, detail: `microphone ${e.microphone}` };
    case 'session.connected': return { at: e.at, type: e.type, detail: [e.inputFormat && `in ${e.inputFormat.encoding} ${e.inputFormat.sampleRateHz} Hz`, e.outputFormat && `out ${e.outputFormat.encoding} ${e.outputFormat.sampleRateHz} Hz`, e.model && `model ${e.model.resolved ?? e.model.requested}`].filter(Boolean).join(' · ') || undefined };
    case 'voice.resolved': return { at: e.at, type: e.type, detail: e.label ?? e.resolvedId ?? 'system voice' };
    case 'mic.started': return { at: e.at, type: e.type };
    case 'mic.stopped': return { at: e.at, type: e.type, detail: e.reason };
    case 'interruption.detected': return { at: e.at, type: e.type, detail: e.cause };
    case 'response.cancelled': return { at: e.at, type: e.type, detail: e.remote ? 'cancelled at the provider' : 'cancelled locally' };
    case 'session.recovery': return { at: e.at, type: e.type, detail: `${e.canResume ? 'can resume' : 'cannot resume'} · ${e.reason}` };
    case 'error': return { at: e.at, type: e.type, detail: `${e.reason}${e.retryable ? ' (retryable)' : ''}` };
    case 'recovering': return { at: e.at, type: e.type, detail: `attempt ${e.attempt}` };
    case 'session.stopped': return { at: e.at, type: e.type, detail: e.reason };
    default: return null;   // turn content lives in the transcript turns; per-buffer and spend ticks are not a timeline
  }
}

export interface SessionEvidenceDeps {
  telemetryRecords?: () => TaiTurnRecord[];
  readVoiceStats?: () => Promise<RetainedVoiceStats>;
  readCalibration?: typeof voiceTuning;
  readConsent?: typeof nativeConsent;
  readEnvironment?: () => Promise<{ locaiCommit: string }>;
  readVoiceDiagnostics?: (since: number) => VoiceDiagnostic[];
  readVoiceLog?: (from: number, to: number) => Promise<VoiceLogReading>;
  /** s9A (E1): the settings at a conversation's start (default turn/sessionSettings.ts settingsAtStart). */ readSettings?: () => Partial<SettingsAtStart>;
  now?: () => number;
}

export function createSessionEvidence(deps: SessionEvidenceDeps = {}) {
  const now = deps.now ?? Date.now;
  const readVoice = deps.readVoiceStats ?? speechRetainedStats, readCal = deps.readCalibration ?? voiceTuning;
  const readConsent = deps.readConsent ?? nativeConsent, readEnv = deps.readEnvironment ?? telemetryEnvironment;
  const timelines = new Map<string, { events: EvidenceTimelineEvent[]; dropped: number }>();
  const baselines = new Map<string, Promise<RetainedVoiceStats | null>>();
  const collected = new Map<string, TaiSessionEvidenceV1>();
  const startSettings = new Map<string, Partial<SettingsAtStart>>();

  function observe(e: TaiSessionEvent, s: TaiSessionV1) {
    const line = describe(e); if (!line) return;
    const t = timelines.get(s.sessionId) ?? { events: [], dropped: 0 }; timelines.set(s.sessionId, t);
    if (t.events.length < MAX_EVENTS) t.events.push(line); else t.dropped++;
    // The window opens here: one reading of LocAI Voice's launcher-wide counters, to difference at the end.
    // s9A (E1): what was on when he started this conversation, read once at its request.
    if (e.type === 'session.requested' && !startSettings.has(s.sessionId)) { try { startSettings.set(s.sessionId, (deps.readSettings ?? settingsAtStart)()); } catch { /* left out */ } if (startSettings.size > 50) startSettings.delete(startSettings.keys().next().value!); }
    if (e.type === 'session.requested' && NATIVE_VOICE_MODES.includes(e.mode) && !baselines.has(s.sessionId))
      baselines.set(s.sessionId, within(readVoice()).catch(() => null));
  }

  /** What the session itself shows; no launcher reads. */
  function local(s: TaiSessionV1, at: number): TaiSessionEvidenceV1 {
    const t = timelines.get(s.sessionId);
    const replies = s.turns.filter(x => x.role === 'assistant');
    const looks = replies.filter(x => x.generationReceipt?.image);
    const records = deps.telemetryRecords ? deps.telemetryRecords().filter(r => r.sessionId === s.sessionId) : null;
    const pending = (what: string): EvidenceSection => ({ status: 'NOT RUN', scope: 'none', note: `${what} is read when the session stops or is exported.` });
    return {
      schema: SESSION_EVIDENCE_SCHEMA, sessionId: s.sessionId, collectedAt: at, complete: false, window: { from: s.startedAt, to: s.endedAt ?? at },
      build: NO_LAUNCHER_MODES.includes(s.mode) ? { status: 'NOT RUN', scope: 'none', note: 'This session used no launcher service, so the launcher was not asked for its commit; the app version is from this page.', appVersion: APP_VERSION, locaiCommit: null } : { ...pending('The LocAI commit'), appVersion: APP_VERSION, locaiCommit: null },
      timeline: t
        ? { status: 'OBSERVED', scope: 'session', note: `This session's lifecycle events as they happened (first ${MAX_EVENTS} kept).`, events: t.events.slice(), dropped: t.dropped }
        : { status: 'NOT RUN', scope: 'none', note: 'No lifecycle events were observed for this session in this Test Lab mount (for example, it was restored from a retained record).', events: [], dropped: 0 },
      turns: { status: 'OBSERVED', scope: 'session', note: 'Counted from this transcript\'s own turns.', userTurns: tally(s.turns.filter(x => x.role === 'user').map(x => x.source)), replies: replies.length, delivery: tally(replies.map(x => x.delivery)), endedBy: tally(replies.map(x => x.endedBy)) },
      voice: NATIVE_VOICE_MODES.includes(s.mode) ? pending('LocAI Voice\'s barge-in and wake counters') : { status: 'UNSUPPORTED', scope: 'none', note: 'This mode does not listen through LocAI Voice, so it has no barge-in or wake counters.' },
      calibration: NATIVE_VOICE_MODES.includes(s.mode) ? pending('The voice calibration in use') : { status: 'UNSUPPORTED', scope: 'none', note: 'Voice calibration applies only to LocAI Voice.' },
      consent: SENSE_MODES.includes(s.mode) ? { ...pending('The consent ledger'), actions: [] } : { status: 'UNSUPPORTED', scope: 'none', note: 'This mode does not use LocAI\'s native senses, so no consent applies.', actions: [] },
      looks: LOOK_MODES.includes(s.mode as typeof LOOK_MODES[number])
        ? { status: looks.length ? 'OBSERVED' : 'NOT RUN', scope: looks.length ? 'session' : 'none', note: looks.length ? 'Each look\'s own receipt is on its reply (scalars only).' : 'No image was shown to TIA in this session.', count: looks.length, outcomes: tally(looks.map(x => x.generationReceipt!.image!.outcome)), responseIds: looks.map(x => x.responseId) }
        : { status: 'UNSUPPORTED', scope: 'none', note: 'Only the modes with a model on this Mac can be shown an image.', count: 0, outcomes: {}, responseIds: [] },
      telemetry: NO_TELEMETRY_MODES.includes(s.mode)
        ? { status: 'UNSUPPORTED', scope: 'none', note: 'Turn telemetry is not recorded in this mode.', turnRefs: [] }
        : !records ? { status: 'NOT RUN', scope: 'none', note: 'No telemetry recorder was attached to this session.', turnRefs: [] }
        : { status: 'OBSERVED', scope: 'session', note: 'References to this session\'s turn telemetry records (locai-tai-turn/1, kept locally); join on turnId = reply responseId.', turnRefs: records.slice(-MAX_REFS).map(r => ({ turnId: r.turnId, at: r.at, answeredBy: r.answeredBy ?? null, brain: brainOfTurn({ role: 'assistant', source: r.mode, route: { ...(r.route as Record<string, unknown> | null ?? {}), answeredBy: r.answeredBy ?? undefined } }) ?? (r.answeredBy === 'none' ? 'Rules only' : null), cancelledByBargeIn: r.outcome.cancelledByBargeIn, endedBy: r.outcome.endedBy, delivery: r.outcome.delivery })) },
      withheld: WITHHELD.slice(),
      ...(startSettings.has(s.sessionId) ? { settings: { status: 'OBSERVED' as const, scope: 'session' as const, note: 'The settings when this conversation started: each Mac command\'s pill, typing, his Music library\'s names, the never-touch list (counts), the Deep brain and the paid brain\'s switches. Codes and counts only.', atStart: startSettings.get(s.sessionId)! } } : {}),
    };
  }

  /** Synchronous checkpoint: the last complete reading for this session if there is one, otherwise local facts. */
  function snapshot(s: TaiSessionV1, at = now()): TaiSessionEvidenceV1 {
    const done = collected.get(s.sessionId), base = local(s, at);
    return done ? { ...done, timeline: base.timeline, turns: base.turns, looks: base.looks, telemetry: base.telemetry } : base;
  }

  /** Complete evidence: local facts plus the launcher readings, each failing to its own honest status. */
  async function collect(s: TaiSessionV1, at = now()): Promise<TaiSessionEvidenceV1> {
    const ev = local(s, at); ev.complete = true;
    const voiceMode = NATIVE_VOICE_MODES.includes(s.mode), launcher = !NO_LAUNCHER_MODES.includes(s.mode), senses = SENSE_MODES.includes(s.mode);
    const skip = Promise.reject(new Error('not applicable')); skip.catch(() => undefined);
    const [env, end, cal, consent, vlog] = await Promise.allSettled([launcher ? within(readEnv()) : skip, voiceMode ? within(readVoice()) : skip, voiceMode ? within(readCal()) : skip, senses ? within(readConsent()) : skip,
      voiceMode ? within((deps.readVoiceLog ?? speechVoiceLog)(ev.window.from, ev.window.to)) : skip]);
    if (launcher) ev.build = env.status === 'fulfilled'
      ? { status: 'OBSERVED', scope: 'none', note: 'App version from this page; commit reported by the launcher.', appVersion: APP_VERSION, locaiCommit: env.value.locaiCommit || null }
      : { status: 'UNAVAILABLE', scope: 'none', note: 'The launcher did not report its commit; the app version is from this page.', appVersion: APP_VERSION, locaiCommit: null };
    if (NATIVE_VOICE_MODES.includes(s.mode)) {
      const start = await (baselines.get(s.sessionId) ?? Promise.resolve(null));
      ev.voice = end.status !== 'fulfilled' ? { status: 'UNAVAILABLE', scope: 'none', note: 'LocAI Voice\'s counters could not be read from the launcher.' }
        : end.value.path === 'legacy' ? { status: 'UNSUPPORTED', scope: 'none', note: 'The legacy speech helper keeps no barge-in or wake counters.' }
        : !start || start.path === 'legacy' ? { status: 'NOT RUN', scope: 'none', note: 'No counter reading was taken when this session started, so no difference can be computed.' }
        : start.since !== end.value.since ? { status: 'ATTRIBUTION UNKNOWN', scope: 'window', note: 'The launcher restarted during this session\'s window; its counters reset, so no difference is reported.', since: end.value.since }
        : { status: 'ATTRIBUTION UNKNOWN', scope: 'window', note: `Window-scoped diagnostics: LocAI Voice counters at the end minus at the start of this session. ${WINDOW_NOTE} Exact per-session wake, rejection and interruption histories are not recorded.`, since: end.value.since, bargeIn: diff(end.value.bargeIn, start.bargeIn), ambient: diff(end.value.ambient, start.ambient) };
      ev.calibration = cal.status !== 'fulfilled' ? { status: 'UNAVAILABLE', scope: 'none', note: 'The voice calibration could not be read from the launcher.' }
        : cal.value.path === 'legacy' || !cal.value.activeHash ? { status: 'UNSUPPORTED', scope: 'none', note: 'This speech path reports no calibration identity.' }
        : { status: 'OBSERVED', scope: 'window', note: `The calibration active when this record was collected${cal.value.changedAt != null && cal.value.changedAt >= ev.window.from ? '; it was changed during this session\'s window' : ''}.`, activeHash: cal.value.activeHash, source: cal.value.source ?? null, savedHash: cal.value.saved?.hash ?? null, changedAt: cal.value.changedAt ?? null, appliedRevision: cal.value.native?.appliedRevision ?? null };
    }
    if (voiceMode) {
      const v = vlog.status === 'fulfilled' ? vlog.value : null;
      const rows = v && Array.isArray(v.events) ? v.events.filter(e => Number.isFinite(e?.at)) : [];
      ev.voiceLog = !v ? { status: 'UNAVAILABLE', scope: 'none', note: 'LocAI Voice\'s event log could not be read from the launcher.', events: [], dropped: 0 }
        : v.path === 'legacy' ? { status: 'UNSUPPORTED', scope: 'none', note: 'The legacy speech helper keeps no event log.', events: [], dropped: 0 }
        : { status: 'ATTRIBUTION UNKNOWN', scope: 'window', note: `LocAI Voice's own turn events in this session's window, with their times (counts and codes, no words). ${WINDOW_NOTE}`,
            events: rows.slice(-MAX_VOICE_LOG), dropped: Math.max(0, rows.length - MAX_VOICE_LOG) };
    }
    if (senses && consent.status !== 'fulfilled') ev.consent = { status: 'UNAVAILABLE', scope: 'none', note: 'The consent ledger could not be read from the launcher.', actions: [] };
    else if (senses && consent.status === 'fulfilled') {
      const log = consent.value.log, rows = log.filter(r => typeof r.at === 'number' && r.at >= ev.window.from && r.at <= ev.window.to);
      const rolled = log.length >= 50 && log.every(r => typeof r.at === 'number' && r.at > ev.window.from);
      const pick = (r: Record<string, unknown>) => Object.fromEntries(['at', 'action', 'capability', 'purpose', 'consentRef', 'reason', 'module', 'op'].filter(k => typeof r[k] === 'string' || typeof r[k] === 'number').map(k => [k, r[k] as string | number]));
      ev.consent = rows.length
        ? { status: 'ATTRIBUTION UNKNOWN', scope: 'window', note: `Consent ledger rows inside this session's window. ${WINDOW_NOTE}${rolled ? ' The ledger keeps its last 50 rows; earlier rows in this window may have rolled off.' : ''}`, actions: rows.slice(-MAX_CONSENT).map(pick) }
        : { status: 'OBSERVED', scope: 'window', note: `No consent was armed, granted, used or refused inside this session's window.${rolled ? ' The ledger keeps its last 50 rows; earlier rows may have rolled off.' : ''}`, actions: [] };
    }
    if (voiceMode) {
      const rows = (deps.readVoiceDiagnostics ?? voiceDiagnostics)(ev.window.from).filter(d => d.at <= ev.window.to + 2000 && !d.historical && d.kind !== 'readiness');
      ev.speech = { status: 'OBSERVED', scope: 'session', note: rows.length ? 'What this page recorded about the voice of each reply (the last 40 events are kept).' : 'No fallback, warm-up wait or held sentence was recorded for this session.',
        events: rows.slice(-MAX_SPEECH).map(d => ({ at: d.at, kind: d.kind, ...(d.responseId ? { responseId: d.responseId } : {}), ...(d.reason ? { reason: d.reason } : {}), ...(d.detail ? { detail: d.detail } : {}), ...(typeof d.ms === 'number' ? { ms: d.ms } : {}) })) };
    }
    collected.set(s.sessionId, ev);
    return ev;
  }

  return { observe, snapshot, collect };
}
export type SessionEvidence = ReturnType<typeof createSessionEvidence>;

/** Explicit projection into the retained record: only these fields can ever be persisted or exported. */
export function projectEvidence(e: TaiSessionEvidenceV1): TaiSessionEvidenceV1 {
  const { schema, sessionId, collectedAt, complete, window, build, timeline, turns, voice, speech, voiceLog, calibration, consent, looks, telemetry, withheld, settings } = e;
  return structuredClone({ schema, sessionId, collectedAt, complete, window, build, timeline, turns, voice, ...(speech ? { speech } : {}), ...(voiceLog ? { voiceLog } : {}), calibration, consent, looks, telemetry, withheld, ...(settings ? { settings } : {}) });
}

/** Markdown "What happened / Diagnostics" for a retained record (old records say so instead of showing zeros). */
export function evidenceMarkdown(e: unknown): string[] {
  if (e === undefined) return ['## What happened / Diagnostics', 'Not recorded: this conversation was retained before session evidence existed (v6.8.5.1). Nothing here means zero.'];
  const ev = e as TaiSessionEvidenceV1;
  if (ev?.schema !== SESSION_EVIDENCE_SCHEMA) return ['## What happened / Diagnostics', 'Evidence is present in a format this version does not read; it is kept unchanged in the JSON export.'];
  const when = (at: number) => new Date(at).toISOString();
  const head = (name: string, x: EvidenceSection) => `**${name}** — ${x.status}${x.scope === 'window' ? ' · window-scoped' : x.scope === 'session' ? ' · this session' : ''}. ${x.note}`;
  const map = (m: Record<string, number> = {}) => Object.keys(m).length ? Object.entries(m).map(([k, v]) => `${k} ${v}`).join(' · ') : 'none';
  const out = ['## What happened / Diagnostics',
    `Evidence ${ev.schema} · collected ${when(ev.collectedAt)}${ev.complete ? '' : ' (in-progress checkpoint; launcher readings pending)'} · window ${when(ev.window.from)} → ${when(ev.window.to)} · LocAI ${ev.build.appVersion}${ev.build.locaiCommit ? ` (${ev.build.locaiCommit})` : ''}.`,
    'Statuses: OBSERVED (this session) · ATTRIBUTION UNKNOWN (launcher-wide, limited to this window) · NOT RUN · UNSUPPORTED · UNAVAILABLE · WITHHELD. A missing value is never a zero.',
    head('Lifecycle', ev.timeline), ...ev.timeline.events.map(x => `- ${when(x.at)} · ${x.type}${x.detail ? ` · ${x.detail}` : ''}`), ...(ev.timeline.dropped ? [`- …and ${ev.timeline.dropped} more events not kept`] : []),
    head('Turns', ev.turns), `You: ${map(ev.turns.userTurns)} · replies ${ev.turns.replies} · delivery: ${map(ev.turns.delivery)} · ended by: ${map(ev.turns.endedBy)}`,
    head('LocAI Voice counters', ev.voice), ...(ev.voice.bargeIn ? [`Barge-in: ${map(ev.voice.bargeIn)}`, `Wake: ${map(ev.voice.ambient)}`] : []),
    ...(ev.speech ? [head('Reply voice', ev.speech), ...ev.speech.events.map(x => `- ${when(x.at)} · ${x.kind}${x.reason ? ` · ${x.reason}` : ''}${typeof x.ms === 'number' ? ` · ${x.ms} ms` : ''}${x.detail ? ` · ${x.detail}` : ''}`)] : []),
    ...(ev.voiceLog ? [head('LocAI Voice events', ev.voiceLog), ...(ev.voiceLog.events.length ? [`${ev.voiceLog.events.length} events: ${map(tally(ev.voiceLog.events.map(x => x.kind)))}${ev.voiceLog.dropped ? ` (${ev.voiceLog.dropped} earlier not kept)` : ''}. Each event, with its time, is in the JSON export.`] : [])] : []),
    head('Voice calibration', ev.calibration), ...(ev.calibration.activeHash ? [`Active ${ev.calibration.activeHash} (${ev.calibration.source}) · saved ${ev.calibration.savedHash ?? 'none'} · applied revision ${ev.calibration.appliedRevision ?? 'Unknown'}`] : []),
    head('Consent', ev.consent), ...ev.consent.actions.map(a => `- ${typeof a.at === 'number' ? when(a.at) : '?'} · ${a.action}${a.capability ? ` · ${a.capability}` : ''}${a.purpose ? ` · ${a.purpose}` : ''}${a.reason ? ` · ${a.reason}` : ''}`),
    head('Looks', ev.looks), ...(ev.looks.count ? [`${ev.looks.count} look(s): ${map(ev.looks.outcomes)}`] : []),
    head('Turn telemetry', ev.telemetry), ...(ev.telemetry.turnRefs.length ? [ev.telemetry.turnRefs.map(r => `${r.turnId}${r.brain !== undefined ? (r.brain ? ` (${r.brain})` : '') : r.answeredBy ? ` (${r.answeredBy})` : ''}${r.cancelledByBargeIn ? ' · cut off by barge-in' : ''}`).join(' · ')] : []),
    ...(ev.settings ? [head('Settings at the start', ev.settings), JSON.stringify(ev.settings.atStart)] : []),   // s9A (E1)
    '**Withheld** — ' + ev.withheld.join(' '),
  ];
  return out;
}
