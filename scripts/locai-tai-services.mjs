/**
 * LocAI v6.8.3 Gate B — TAI services mounted on the loopback launcher via createLocalServices().use().
 *
 *   GET  /tai/speech/status       helper binary, ownership, last error
 *   POST /tai/speech/launch       start the Apple speech helper (does NOT open the microphone)
 *   POST /tai/speech/command      relay ONE allowlisted verb with re-built, validated fields
 *   GET  /tai/speech/events       NDJSON stream of helper events (one subscriber; a second connection is REFUSED with 409
 *                                 `subscriber-active` unless it says ?takeover=1: a live session's hearing is never dropped silently)
 *   GET  /tai/speech/voices       installed Apple voices as a plain request/response (never subscribes, never replaces the live stream)
 *   POST /tai/speech/stop         shut down the helper this LocAI session started
 *   POST /tai/xai/client-secret   mint a short-lived xAI Realtime client secret (≤ 300 s)
 *   GET  /tai/speech/tuning       v6.8.5 voice closure: TAI Tuning values (active, previous, saved, LocAI Voice's own)
 *   POST /tai/speech/tuning       {action: apply|revert|defaults|save, values?}: validated, never restarts capture
 *   GET  /tai/speech/levels       live scalar levels from LocAI Voice while it runs (never starts it)
 *   /tai/native/*                 v6.8.5 native broker (scripts/tai-native/services.mjs)
 *
 * v6.8.5 M1 — speech path. By default the /tai/speech/* routes are served by LocAI Voice.app through the native
 * broker (its own macOS permission identity). LOCAI_TAI_VOICE_PATH=legacy keeps the v6.8.3 spawned helper until
 * Mac loop A passes; the browser API is identical on both paths. Tests (LOCAI_TAI_SPEECH_FIXTURE=1) stay on the
 * legacy fixture unless LOCAI_TAI_VOICE_PATH=broker.
 *
 * Every route uses the same guard as /governor/* (loopback Host, loopback Origin, X-LocAI-Client).
 * The long-lived xAI key is never put in a WebSocket URL or logged here. LocAI may already hold it in browser state. It is read from
 * the server-side .env (XAI_API_KEY) when present, otherwise accepted once in this loopback request body,
 * used for one mint, and not retained.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir, constants as osConstants } from 'node:os';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { createStandingService } from './tai-standing/service.mjs';
import { createPocketService, isPocketVoiceId } from './locai-pocket-service.mjs';
import { createPccService } from './locai-pcc-service.mjs';
import { createBrainUseService } from './locai-paid-account.mjs';   // v6.8.8.9 s2 (Gate F)
import { createNativeServices, lookReadyFor } from './tai-native/services.mjs';
import { createDocService } from './locai-doc-service.mjs';   // v6.8.8.9 s3 (Gate D1)
import { endOfToday } from './tai-native/consent.mjs';
import { bundlePath, APPS } from './tai-native/build.mjs';
import { exitCauseOf, jetsamSince } from './tai-native/exit-record.mjs';   // v6.8.8.9 s5 (0.1)
import { ackPrepareProblem, ACK_LINE_MAX_CHARS } from './tai-native/ack-limits.mjs';   // v6.8.8.10 s2 (0.2)
const osSignals = osConstants.signals;
import { createTelemetryStore, telemetryDirFor } from './tai-store/telemetry.mjs';
import { createEvalsService } from './tai-native/evals.mjs';
import { createNativeSupervisor } from './tai-native/supervisor.mjs';
import { startPracticeServer } from './tai-native/practice-site.mjs';
import { createHealthSampler, availableMemory } from './tai-native/health.mjs';
import { createMemoryStore, memoryDirFor } from './tai-store/memory.mjs';
import { createNoticeQueue, keepTold } from './tai-store/noticer.mjs';
import { createSleepService, sleepDirFor, SLEEP_REASON_STEPS } from './tai-store/sleep.mjs';
import { memoryLife, sleepLearning, sleepWatch, cutoffs, noticeLogMetrics, retiredMetrics, recallWeek } from './tai-store/g0Diagnostics.mjs';
import { nightReport, nightMetrics, nightLearnMetrics, NIGHT_WINDOW_MS } from './tai-store/nightReport.mjs';
import { createBrowserStore, browserStoreDirFor } from './tai-store/browser-store.mjs';
import { createObjectStore, objectsDirFor } from './tai-store/objects.mjs';
import { scansDirFor } from './tai-native/sharp-model.mjs';
import { createActivityStore, activityDirFor } from './tai-store/activity.mjs';
import { createBackgroundRetiredRoute, backgroundDirFor } from './tai-native/background-retired.mjs';
import { createCalibrationStore, calibrationDirFor } from './tai-store/calibration.mjs';
import { createAppearanceStore, appearanceDirFor } from './tai-store/appearance.mjs';
import { createVoicePreviews, previewDirFor } from './tai-voice-preview.mjs';   // v6.8.8.11 s2 (Gate B)
import { CLOUD_PREFS_KEY, ZERO_EGRESS_CODE, zeroEgressReader } from './zero-egress.mjs';   // v6.8.8.13 s1 (Gate 0.3)
import { createGalleryPinStore, galleryPinFileFor } from './tai-store/gallery-pin.mjs';
import { createSpeechFallbackLog } from './locai-speech-fallbacks.mjs';
import { createSmartTurn } from './smart-turn.mjs';
import { VOICE_TUNING_DEFAULTS, VOICE_TUNING_PARAMETERS, sameVoiceTuning, validateVoiceTuning, voiceTuningHash } from './tai-native/voice-tuning.mjs';
/** v6.8.8.4 B1: why the voice layer was unsure of a turn of Ty's (memory/observer.ts); such a turn is never noticed. */
const UNSURE_TURNS = new Set(['held-during-playback', 'suppressed-words', 'overlapping-audio', 'closed-while-voiced']);

const VERBS = {
  hello: () => ({}),
  voices: () => ({}),
  start: (c) => ({ locale: typeof c.locale === 'string' && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(c.locale) ? c.locale : 'en-US', maxSeconds: Number.isInteger(c.maxSeconds) ? Math.max(10, Math.min(1800, c.maxSeconds)) : 300,
    /* v6.8.8.6 session 5B R1: a live conversation's quiet limit (no speech from him, no reply from her), 30 s to 1 h. */
    ...(Number.isInteger(c.idleSeconds) ? { idleSeconds: Math.max(30, Math.min(3600, c.idleSeconds)) } : {}),
    /* v6.8.8.6 session 6B (C6): when the page asked for the session (wall-clock ms on this Mac), so LocAI Voice can time its
       start from it. A time within the last ten minutes only; a number, nothing else. */
    ...(Number.isFinite(c.askedAt) && c.askedAt <= Date.now() + 1000 && Date.now() - c.askedAt <= 600000 ? { askedAt: Math.round(c.askedAt) } : {}),
    /* v6.8.8.9 s7 (V3): the number his next turn takes in this conversation, so a restarted LocAI Voice numbers on and never
       reuses a turn id the page holds. A whole number, 1 to 1,000,000. */
    ...(Number.isInteger(c.turnFrom) && c.turnFrom >= 1 && c.turnFrom <= 1_000_000 ? { turnFrom: c.turnFrom } : {}),
    /* v6.8.8.8 s8 (Gate V5): the words the recognizer should expect: his approved shortcuts' names (at most 30 of 60
       characters) and, s9 (Y5) when his pill is on, his Music library's top names as LocAI Senses read them (playlists 20,
       artists 40, albums 20, each at most 60 characters). They stay on this Mac: the start goes to LocAI Voice only. */
    ...(c.vocabulary && typeof c.vocabulary === 'object' ? { vocabulary: Object.fromEntries([['shortcuts', 30], ['playlists', 20], ['artists', 40], ['albums', 20]].map(([k, n]) => [k, (Array.isArray(c.vocabulary[k]) ? c.vocabulary[k] : []).filter(s => typeof s === 'string' && s.trim()).slice(0, n).map(s => s.slice(0, 60))]).concat(typeof c.vocabulary.loaded === 'boolean' ? [['loaded', c.vocabulary.loaded]] : [])
      /* s9A (E4): how many shortcuts each filter left out (whole numbers only). */
      .concat(c.vocabulary.leftOut && typeof c.vocabulary.leftOut === 'object' ? [['leftOut', Object.fromEntries(['listed', 'noApproval', 'missing', 'off', 'reserved', 'takesFile', 'offered'].filter(k => Number.isInteger(c.vocabulary.leftOut[k]) && c.vocabulary.leftOut[k] >= 0).map(k => [k, Math.min(9999, c.vocabulary.leftOut[k])]))]] : [])) } : {}),
    /* v6.8.5 M9: ambient listening (LocAI Voice only; needs the owner's ambient-listening consent). */
    ...(c.ambient && typeof c.ambient === 'object' ? { ambient: { wakePhrases: (Array.isArray(c.ambient.wakePhrases) ? c.ambient.wakePhrases : []).filter(w => typeof w === 'string' && w.trim() && w.length <= 40 && !isOwnerNameAlone(w)).slice(0, 5) } } : {}),
    /* v6.8.6 Gate E: TAI's own microphone (a Core Audio UID; absent = the system default) and the echo-cancellation test. */
    ...(typeof c.inputUID === 'string' && c.inputUID.length >= 1 && c.inputUID.length <= 200 && !/[\u0000-\u001f]/.test(c.inputUID) ? { inputUID: c.inputUID } : {}),
    ...(c.voiceProcessing === true ? { voiceProcessing: true } : {}),
    /* v6.8.6.4 Gate 6 (echo experiment): play generated speech through the listening engine. LocAI Voice uses it only
       while voice processing is really on, and reports the route it used on every ttsStarted. Off unless asked. */
    /* v6.8.8 close (F12): with no route named, LocAI Voice follows the capture (listening while voice processing is on); the
       echo-route probe names either route to compare them. */
    ...(c.playbackRoute === 'listening' || c.playbackRoute === 'separate' ? { playbackRoute: c.playbackRoute } : {}) }),
  stop: () => ({}),
  speak: (c) => {
    if (typeof c.utteranceId !== 'string' || !/^[\w.:-]{1,80}$/.test(c.utteranceId)) throw new Error('speak needs a short utteranceId');
    if (typeof c.text !== 'string' || !c.text.trim() || c.text.length > 4000) throw new Error('speak needs 1–4000 characters');
    return { utteranceId: c.utteranceId, text: c.text, ...(typeof c.voiceId === 'string' && c.voiceId.length <= 200 ? { voiceId: c.voiceId } : {}), ...(typeof c.rate === 'number' && c.rate > 0 && c.rate <= 1 ? { rate: c.rate } : {}),
      /* v6.8.5 Gate B: which reply a sentence belongs to, and whether it is the reply's last (LocAI Voice keys barge-in to the reply). */
      ...(typeof c.replyId === 'string' && /^[\w.:-]{1,80}$/.test(c.replyId) ? { replyId: c.replyId } : {}), ...(c.final === true ? { final: true } : {}), ...(typeof c.ambientTurnId === 'string' && /^[\w.:-]{1,80}$/.test(c.ambientTurnId) ? { ambientTurnId: c.ambientTurnId } : {}) };
  },
  /* v6.8.5 Gate B: no more sentences follow for this reply. The legacy helper has no such verb; it is answered there without forwarding. */
  replyEnd: (c) => { if (typeof c.replyId !== 'string' || !/^[\w.:-]{1,80}$/.test(c.replyId)) throw new Error('replyEnd needs a short replyId'); return { replyId: c.replyId, ...(typeof c.ambientTurnId === 'string' && /^[\w.:-]{1,80}$/.test(c.ambientTurnId) ? { ambientTurnId: c.ambientTurnId } : {}) }; },
  /* v6.8.7.4 round 3 (K1): where a spoken turn ends, as LocAI decided it (its reply began, or LocAI closed it). LocAI Voice
     then never revises that turn with later words. The legacy helper has no such verb; it is answered there without forwarding. */
  turnBoundary: (c) => { if (typeof c.turnId !== 'string' || !/^[\w.:~-]{1,80}$/.test(c.turnId)) throw new Error('turnBoundary needs a short turnId'); return { turnId: c.turnId, why: c.why === 'closed' ? 'closed' : 'answered' }; },
  interrupt: (c) => ({ cause: c.cause === 'stop-control' ? 'stop-control' : 'interrupt' }),
  bargeIn: (c) => ({ enabled: c.enabled !== false }),
  interruptionDiagnostics: (c) => { if (typeof c.enabled !== 'boolean') throw new Error('diagnostics needs an explicit boolean'); return { enabled: c.enabled }; },
  /* v6.8.5.2 Gate D: the owner's local interruption policy. The legacy helper has no such verb; it is answered there without forwarding. */
  interruptionPolicy: (c) => { if (c.policy !== 'conversational' && c.policy !== 'immediate') throw new Error('policy must be conversational or immediate'); return { policy: c.policy }; },
  /* v6.8.6.1 Gate A: scribe mode (listen-only meeting capture, LocAI Voice only). Its own duration cap: default 3 h, at
     most 4 h (the live/ambient 30-minute clamp above is unchanged). One capture at a time: LocAI Voice refuses a second. */
  scribeStart: (c) => ({ locale: typeof c.locale === 'string' && /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(c.locale) ? c.locale : 'en-US',
    maxSeconds: Number.isInteger(c.maxSeconds) ? Math.max(60, Math.min(SCRIBE_MAX_SECONDS, c.maxSeconds)) : SCRIBE_DEFAULT_SECONDS,
    ...(typeof c.inputUID === 'string' && c.inputUID.length >= 1 && c.inputUID.length <= 200 && !/[\u0000-\u001f]/.test(c.inputUID) ? { inputUID: c.inputUID } : {}) }),
  /* v6.8.6.1 Gate F: one sentence in a Qwen3-TTS voice, spoken by LocAI Voice (playAudio). The launcher synthesizes and
     streams the audio to LocAI Voice; on any TTS failure, or no first audio within firstAudioMs, the sentence is spoken
     by the owner's fallback Apple voice instead and a ttsFallback event says why (no silent gap). */
  speakGenerated: (c) => {
    const base = VERBS.speak(c);
    if (typeof c.voiceId !== 'string' || !(/^qwen:(?:preset:[A-Za-z_]{1,40}|voice:v-[0-9a-f]{12})$/.test(c.voiceId) || isPocketVoiceId(c.voiceId))) throw new Error('speakGenerated needs a Qwen3-TTS or Kyutai Pocket TTS voice id');
    if (c.text.length > 400) throw new Error('speakGenerated speaks one sentence (at most 400 characters)');
    return { ...base, voiceId: c.voiceId, ...(typeof c.keepWarm === 'boolean' ? { keepWarm: c.keepWarm } : {}), ...(Number.isInteger(c.idleUnloadMin) && c.idleUnloadMin >= 1 && c.idleUnloadMin <= 120 ? { idleUnloadMin: c.idleUnloadMin } : {}), ...(typeof c.fallbackVoiceId === 'string' && c.fallbackVoiceId.length <= 200 ? { fallbackVoiceId: c.fallbackVoiceId } : {}),
      firstAudioMs: Number.isInteger(c.firstAudioMs) ? Math.max(200, Math.min(10000, c.firstAudioMs)) : 1500,
      /* v6.8.6.3 Gate A (§3.2b): never switch voices inside a reply. 'wait' (TAI's default from this build): when the
         chosen voice is not ready, the reply's first sentence waits up to waitMs, then TAI speaks in the chosen voice or
         the reply stays silent with its text shown. 'apple' (only when the owner chose "Use the Apple voice while warming
         up", and for older callers): a reply that needs the Apple voice keeps it to its end. speed: 0.75–1.5 playback. */
      whenNotReady: c.whenNotReady === 'wait' ? 'wait' : 'apple',
      waitMs: Number.isInteger(c.waitMs) ? Math.max(500, Math.min(10000, c.waitMs)) : 3000,
      ...(typeof c.speed === 'number' && c.speed >= 0.75 && c.speed <= 1.5 && c.speed !== 1 ? { speed: c.speed } : {}) };
  },
  /* v6.8.6.1 Gate F: the next sentence of a reply, synthesized while the current one plays (one-sentence lookahead). */
  ttsPrefetch: (c) => {
    if (typeof c.utteranceId !== 'string' || !/^[\w.:-]{1,80}$/.test(c.utteranceId)) throw new Error('ttsPrefetch needs a short utteranceId');
    if (typeof c.text !== 'string' || !c.text.trim() || c.text.length > 400) throw new Error('ttsPrefetch needs 1–400 characters');
    if (typeof c.voiceId !== 'string' || !(/^qwen:/.test(c.voiceId) || isPocketVoiceId(c.voiceId))) throw new Error('ttsPrefetch needs a Qwen3-TTS or Kyutai Pocket TTS voice id');
    // Stage 2 checkpoint V: the reply it belongs to, so a prefetch follows its reply's lifecycle (Apple took the reply,
    // the reply ended) instead of occupying the serial worker for audio nobody will play.
    return { utteranceId: c.utteranceId, text: c.text, voiceId: c.voiceId, ...(typeof c.replyId === 'string' && /^[\w.:-]{1,80}$/.test(c.replyId) ? { replyId: c.replyId } : {}) };
  },
  /* v6.8.7.4 D1.2: TAI's acknowledgment lines in his Pocket voice, synthesised once in the background (never on a turn's
     path) and kept in memory; `ackSpeak` replays one as a sentence of the reply (same playback, Stop and barge-in). */
  ackPrepare: (c) => {
    if (typeof c.voiceId !== 'string' || !isPocketVoiceId(c.voiceId)) throw new Error('ackPrepare needs a Kyutai Pocket TTS voice id');
    // v6.8.8.10 s2 (0.2): the bound is the one the page's warm-up reads (tai-native/ack-limits.mjs); it was 16 here while
    // the page sent 33 lines, so every warm-up was refused and no line was ever said.
    const problem = ackPrepareProblem(c.lines); if (problem) throw new Error(problem);
    return { voiceId: c.voiceId, lines: [...new Set(c.lines)] };
  },
  ackSpeak: (c) => {
    const base = VERBS.speak(c);
    if (typeof c.voiceId !== 'string' || !isPocketVoiceId(c.voiceId)) throw new Error('ackSpeak needs a Kyutai Pocket TTS voice id');
    if (c.text.length > ACK_LINE_MAX_CHARS) throw new Error('ackSpeak replays one short line');
    return { ...base, voiceId: c.voiceId, ...(typeof c.speed === 'number' && c.speed >= 0.75 && c.speed <= 1.5 && c.speed !== 1 ? { speed: c.speed } : {}) };
  },
  scribeStop: () => ({}),
  scribeCancel: () => ({}),
  scribeStatus: () => ({}),
};
export const SCRIBE_DEFAULT_SECONDS = 3 * 3600;
export const SCRIBE_MAX_SECONDS = 4 * 3600;
const SCRIBE_VERBS = new Set(['scribeStart', 'scribeStop', 'scribeCancel', 'scribeStatus']);

/** v6.8.5 Gate D: the owner's name alone ("Ty") is never a wake phrase, so anyone saying it cannot wake TAI. "Hey Ty"
 *  (two words) is allowed only because the owner opts in to it in Test Lab. */
export const isOwnerNameAlone = (phrase) => String(phrase).toLowerCase().split(/[^a-z0-9']+/).filter(Boolean).join(' ') === 'ty';

/** v6.8.7.2 D4: the newest probe receipts saved on this Mac (`.locai/probe/outbox/`), read only. Numbers, codes and the
 *  probes' human titles only: no commit, no log text, no detail strings. Receipts that cannot be read are skipped. */
export function readProbeReceipts({ selfRoot, limit = 5 }) {
  const n = Math.max(1, Math.min(20, Math.floor(Number(limit)) || 5));
  const dir = join(selfRoot, '.locai', 'probe', 'outbox');
  if (!existsSync(dir)) return { receipts: [] };
  let titles = {};
  try { titles = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(selfRoot, 'scripts', 'probe', 'probe-list.json'), 'utf8')).probes ?? {}).map(([id, p]) => [id, typeof p?.title === 'string' ? p.title : id])); } catch { /* titles fall back to the probe's id */ }
  const out = [];
  for (const f of readdirSync(dir).filter(x => x.endsWith('.json'))) {
    try {
      const r = JSON.parse(readFileSync(join(dir, f), 'utf8'))?.receipt;
      const at = Date.parse(r?.finishedAt);
      if (!r || typeof r.stage !== 'string' || !Array.isArray(r.results) || !Number.isFinite(at)) continue;
      const count = s => r.results.filter(x => x?.status === s).length;
      out.push({ stage: r.stage, at, valid: r.validity === 'VALID', pass: count('pass'), fail: count('fail'), notRun: count('not-run'),
        failing: r.results.filter(x => x?.status === 'fail').slice(0, 12).map(x => ({ id: String(x.id), title: titles[x.id] ?? String(x.id), code: typeof x.code === 'string' ? x.code : null })) });
    } catch { /* one unreadable file never hides the rest */ }
  }
  return { receipts: out.sort((a, b) => b.at - a.at).slice(0, n) };
}

/** v6.8.8.9 s10 (Z7): the longest clip the launcher asks LocAI Voice for, so Voice's answer (asked + 0.5 s of 16 kHz mono 16-bit
 *  WAV, as base64) fits the native frame's 1 MiB cap (tai-native/supervisor.mjs MAX_FRAME). See the cause at setClipSource. */
export const CLIP_ASK_MAX_MS = 23_000;
/** The length asked for a turn's clip: the page's, bounded; none given asks the longest. Pure. */
export const clipAskMs = (ms) => Math.max(0, Math.min(CLIP_ASK_MAX_MS, Math.round(Number(ms) || CLIP_ASK_MAX_MS)));
export function createTaiServices({ selfRoot, envValue, log = () => {}, spawnImpl = spawn, fetchImpl = fetch, now = () => Date.now(), platform = process.platform, qwen = null }) {
  const fixture = envValue('LOCAI_TAI_SPEECH_FIXTURE') === '1';
  // v6.8.6.6 Gate 5d: Qwen3-TTS is removed (retired since v6.8.6.4 Owner Stop B); no rollback switch remains.
  const pathSetting = envValue('LOCAI_TAI_VOICE_PATH');
  const voicePath = pathSetting === 'legacy' ? 'legacy' : pathSetting === 'broker' ? 'broker' : fixture || platform !== 'darwin' ? 'legacy' : 'broker';
  // Tests only: fixture-twin behaviours (the supervisor passes them to the fixture broker alone, never to a native app).
  const fixtureBehave = String(envValue('LOCAI_TAI_NATIVE_FIXTURE_BEHAVE') ?? '').replace(/[^a-z0-9,-]/g, '');
  /* v6.8.8.2 R1: a look is gated on the brain that receives the picture (lookReadyFor); the slot stays the Qwen
     service's (its worker need not be running to hold, confirm or hand over a picture). `pcc` is read at call time. */
  const lookSink = qwen?.vision ? { ...qwen.vision, ready: (brain) => lookReadyFor(brain, { qwenReady: () => qwen.vision.ready(), pccStatus: () => pcc.status() }) } : null;
  /* v6.8.8.13 s1 (Gate 0.3): why nothing may leave this Mac now, or null: his saved setting, read at each ask by the one rule
     (zero-egress.mjs), closed when it cannot be read. Every route here that sends something out asks it first: Apple's private
     cloud (sleep, check-ups and probes too), web search and pages, his browser, realtime voice sessions, voice previews and a
     booking on a real site. Cause: only the previews did, so the night's sleep pass sent conversations to Apple's private cloud
     with Zero-egress on. */
  const egressWhy = zeroEgressReader(() => taiStore().prefs());
  const native = createNativeServices({ selfRoot, envValue, log, platform, lookSink, egress: egressWhy, onReady: (app) => (app === 'voice' ? voiceSetUp() : undefined), ...(fixtureBehave ? { supervisorOptions: { fixtureArgs: ['--behave', fixtureBehave] } } : {}) });
  /* v6.8.5 M4 — TAI telemetry store, opened on first use (node:sqlite). */
  let telemetry = null;
  const telemetryDir = () => envValue('LOCAI_TAI_TELEMETRY_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-telemetry-')) : telemetryDirFor(selfRoot));
  const telemetryStore = () => (telemetry ??= createTelemetryStore({ dir: telemetryDir(), selfRoot, routerExtras: () => sleep?.routerExtras?.() ?? {} }));   // v6.8.8.2 D4/D7
  // v6.8.7.2 D5: TAI's check-ups. Apple's Evaluations through the LocAIEvals package on a Mac; the twin elsewhere and in
  // tests. A live voice session (not ambient listening) makes a running check-up yield, and none starts during one.
  let voiceLive = false;
  const evalsEngine = envValue('LOCAI_TAI_EVALS_ENGINE') === 'fixture' || native.mode === 'fixture' || platform !== 'darwin' ? 'fixture' : 'swift';
  const health = createHealthSampler({ supervisor: native.supervisor, qwen, telemetry: telemetryStore, platform });
  /* v6.8.8.9 s5 (0.1, 0.1b): the Mac's memory now, the reading the probe's replay-qwen takes (available MB from vm_stat,
     pressure from a running LocAI app; never starts one). Used before a local model loads and when LocAI Voice ends. */
  const memoryNow = async () => {
    const [avail, res] = await Promise.all([availableMemory({ platform }), native.supervisor.invoke('senses', 'system', 'resources', {}, { deadlineMs: 1500, launch: false }).catch(() => null)]);
    return { availableMb: Math.round(avail.bytes / 1048576), pressure: String(res?.result?.memoryPressure ?? 'unknown'), basis: avail.basis };
  };
  if (platform === 'darwin' && native.mode !== 'fixture' && !envValue('LOCAI_QWEN_PYTHON')) qwen?.useRoom?.({ memoryNow, freeIdle: async () => (docs?.releaseIdle?.() ? ['document-worker'] : []) });
  // v6.8.7.3 D2: the memory skills ask Apple's model the same way noticing does (noticeDecide, below; read at run time).
  // v6.8.8.6 session 6B (C2): on the Mac, Apple's identity cases are asked through LocAI Senses as a light turn asks them.
  const evalsAppleInvoke = evalsEngine === 'swift' ? async (verb, args, opts) => { await native.ready('senses'); return native.supervisor.invoke('senses', 'appleModel', verb, args, opts); } : null;
  let checkupHold = null;   // s10 (Z3): the check-up's seat hold, while its local subject runs
  const evals = createEvalsService({ selfRoot, engine: evalsEngine, noticeDecide: (...a) => noticeDecide(...a), appleInvoke: evalsAppleInvoke, log, voiceActive: () => voiceLive, idleHeld: () => standing.governor.heldNow('checkup'), telemetry: telemetryStore, sampleNow: (x) => health.record(x),
    // v6.8.8.3 Gate A: the check-up asks Qwen only while he is loaded (or when Ty switches him in).
    qwenLoaded: async () => Number.isInteger((await qwen?.status?.())?.pid),
    // v6.8.8.9 s5 (0.4): the check-up's local subject runs on the local model it names, loaded here (one at a time)
    localModels: () => qwen?.installed?.() ?? [],
    /* v6.8.8.9 s10 (Z3): the check-up holds the seat while its local subject runs, so nothing else (the page's keep-ready,
       an automatic restart) can swap the model under it; the hold ends with the run (releaseLocalModel) or by itself. */
    useLocalModel: async (key, signal) => {
      if (!checkupHold) { const h = qwen?.seatHold?.open('checkup'); if (h && !h.ok) return false; checkupHold = h?.hold?.id ?? null; }
      const r = await qwen?.useProfile?.(key, checkupHold); if (!r || r.code !== 202) return false;
      for (const end = now() + 180_000; now() < end && !signal?.aborted; await new Promise(res => setTimeout(res, 500))) {
        const st = await qwen.status().catch(() => null);
        if (st?.state === 'failed') return false;
        if (st?.state === 'ready' && st.configured?.profile === key) return true;
      }
      return false;
    },
    releaseLocalModel: () => { const id = checkupHold; checkupHold = null; if (id) qwen?.seatHold?.close(id); },
    localModelNow: async () => { const st = await qwen?.status?.().catch(() => null); return st?.health?.profile ?? st?.configured?.profile ?? null; },
    // v6.8.8.6 session 6C (K5): the private cloud's kept receipts, so a step whose calls failed says what came back (read at run time).
    pccReceipts: () => { try { return pcc.receipts(); } catch { return []; } },
    // v6.8.8.7 s2 (Gate A4): a run that asks the private cloud checks the account first and says what it will spend.
    pccPlan: (planned) => pcc.plan({ purpose: 'checkup', planned }),
    // v6.8.8.7 s3 (F3): Ty's "Run it anyway" for a check-up the budget refused, and its end when the run ends.
    pccOverride: (planned) => pcc.override({ kind: 'checkup', planned }), pccOverrideEnd: () => pcc.endOverride('checkup') });
  /* v6.8.5 M7 — TAI's memory store (node:sqlite). Its apple-nl embeddings go through LocAI Senses under the owner's
     Language consent, like any other governed call; without them, search is by keyword and says so. */
  let memory = null;
  const memoryEmbedder = platform === 'darwin' || native.mode === 'fixture' ? {
    async embed(sentences) {
      const a = native.consent.authorize('language', 'embed', { sentences }, null);
      if (!a.ok) throw Object.assign(new Error(a.error), { code: a.code });
      await native.ready('senses');
      a.consume();
      const out = await native.supervisor.invoke('senses', 'language', 'embed', { sentences, language: 'en' }, { deadlineMs: 20000 });
      return { vectors: out.result.vectors, model: out.result.model };
    },
    /* v6.8.8 M2b: the content words (nouns, names, adjectives; lowercased lemmas) of each text, by Apple's NaturalLanguage
       tagger in LocAI Senses (language module, op contentWords). Recall's shared-word check reads them; a failure here
       leaves recall on its word rule and the turn record says so (memory.mjs search). */
    async contentWords(texts) {
      const a = native.consent.authorize('language', 'contentWords', { texts }, null);
      if (!a.ok) throw Object.assign(new Error(a.error), { code: a.code });
      await native.ready('senses');
      a.consume();
      const out = await native.supervisor.invoke('senses', 'language', 'contentWords', { texts, language: 'en' }, { deadlineMs: 10000 });
      return { words: out.result.words, tagger: out.result.tagger ?? null };
    },
  } : null;
  const memoryDir = () => envValue('LOCAI_TAI_MEMORY_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-memory-')) : memoryDirFor(selfRoot));
  /* v6.8.6.2 Gate F — TAI's Activity Ledger (what TAI did; separate from the Global Ledger, linked, never copying amounts).
     The memory store asks it whether a verified-outcome memory cites a verified entry. */
  let activity = null;
  const activityDir = () => envValue('LOCAI_TAI_ACTIVITY_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-activity-')) : activityDirFor(selfRoot));
  const activityStore = () => (activity ??= createActivityStore({ dir: activityDir() }));
  /* v6.8.6.5 Gate 5: LOCAI_PRIORITY_OFF=1 turns off recall's bounded wait and indexing's yield, so the owner can measure the
     same workload before and after on one commit (knowing-responsiveness probe). Default: on. */
  const priorityOff = envValue('LOCAI_PRIORITY_OFF') === '1';
  const memoryStore = () => (memory ??= (() => {
    const m = createMemoryStore({ dir: memoryDir(), embedder: memoryEmbedder, log, isVerifiedActivity: (id) => { try { return activityStore().isVerified(id); } catch { return false; } },
      ...(priorityOff ? { queryWaitMs: 1e9, indexYieldMaxMs: 0 } : {}) });
    m.setTurnSource(() => telemetryStore().turns({ limit: 1000 }));   // v6.8.8.8 s2 (S2): what a test run taught is marked (testRun.mjs)
    return m;
  })());
  /* v6.8.7.3 D2 — noticing. After a session ends and the Mac is idle, Apple's on-device model (LocAI Senses, typed output)
     reads the owner's own turns and proposes what is worth keeping; the session's summary is saved as an episode.
     Runs here on the Mac, never alongside a live conversation (noticer.mjs). LOCAI_TAI_NOTICE_IDLE_MS shortens the wait
     in tests and the probe. */
  // v6.8.8.6 session 6B (C7): `opts.sampling` 'greedy' (the noticer's read) is passed through; every other caller is as before.
  const noticeDecide = async (prompt, instructions, schema, signal, opts = {}) => {
    await native.ready('senses');
    const out = await native.supervisor.invoke('senses', 'appleModel', 'decide', { prompt, instructions, schema, temperature: 0, ...(opts?.sampling === 'greedy' ? { sampling: 'greedy' } : {}) }, { deadlineMs: 20000, ...(signal ? { signal } : {}) });
    return { values: out.result.values };
  };
  /* v6.8.7.3 D3 — TAI's saved conversations and preferences, kept on the Mac instead of in the browser. */
  let browserStore = null;
  const browserStoreDir = () => envValue('LOCAI_TAI_STORE_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-store-')) : browserStoreDirFor(selfRoot));
  /* v6.8.8.13 s1 (Gate 0.3): turned on, her own browser is closed too: a page it has open goes on asking its site by itself. */
  const prefWatchers = new Set();   // v6.8.8.13 s3 (Gate A2): TIA Home follows a choice made in a window at once
  const taiStore = () => (browserStore ??= createBrowserStore({ dir: browserStoreDir(), now, onPref: (key) => {
    for (const f of prefWatchers) { try { f(key, taiStore().prefs()[key] ?? null); } catch { /* it is saved */ } }
    if (key === CLOUD_PREFS_KEY && egressWhy() && native.supervisor?.status?.()?.apps?.browser?.state === 'ready') void native.supervisor.stop('browser').catch(() => {});
  } }));
  /* v6.8.7.3 D8 — objects Ty keeps from the Desk Lab (cut-out, other side, name, TAI's notes, date), on the Mac only. */
  let objects = null;
  const objectsDir = () => envValue('LOCAI_TAI_OBJECTS_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-objects-')) : objectsDirFor(selfRoot));
  const objectStore = () => (objects ??= createObjectStore({ dir: objectsDir(), now, scansDir: scansDirFor(selfRoot) }));   // v6.8.8.1 C5: Keep moves a scan from here
  let notice = null;
  // v6.8.7.4 (the close, Ty's answer 5): noticing runs on Apple's on-device model, so it waits only under critical pressure.
  const noticeQueue = () => (notice ??= createNoticeQueue({ decide: noticeDecide, store: memoryStore(), now, log, idleMs: Number(envValue('LOCAI_TAI_NOTICE_IDLE_MS')) || 20_000, held: () => standing.governor.heldNow('apple') }));
  async function memoryNoticing(url, req, json) {
    const p = url.pathname.slice('/tai/memory/'.length);
    if (!['session-ended', 'session-active', 'notice-status', 'notice-now', 'keep-told'].includes(p)) return false;
    const isGet = req.method === 'GET';
    const g = guardRequest(req, { mutating: !isGet }); if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (p === 'notice-status') { json(200, noticeQueue().status()); return true; }
    const { body, error } = await readBoundedJson(req, 2 * 1024 * 1024); if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
    if (p === 'session-active') { noticeQueue().setActive(body?.active === true); if (body?.active === true) sleep?.conversationStarted(); else sleep?.conversationActivity(); json(200, noticeQueue().status()); return true; }
    if (p === 'notice-now') { await noticeQueue().runNow(); json(200, noticeQueue().status()); return true; }
    /* v6.8.8.6 session 6B (C3): one turn he told her to keep, kept now with the noticer's read and rules (noticer.mjs
       keepTold), or his correction of what she kept on his turn just before (`kept`). On the Mac; nothing leaves it. */
    if (p === 'keep-told') {
      const t = body?.turn, k = body?.kept;
      if (typeof t?.id !== 'string' || typeof t?.text !== 'string') { json(422, { error: 'A turn is needed.', code: 'invalid' }); return true; }
      const out = await keepTold({ id: t.id.slice(0, 120), text: t.text.slice(0, 600) }, { decide: noticeDecide, store: memoryStore(), now,
        kept: typeof k?.id === 'string' && typeof k?.text === 'string' ? { id: k.id.slice(0, 80), text: k.text.slice(0, 300) } : null,
        sessionId: typeof body?.sessionId === 'string' ? body.sessionId.slice(0, 200) : null, correctOnly: body?.correctOnly === true,
        /* v6.8.8.7 s5 (F9): he asked her to keep it (her remember tool, called from his request) */ explicit: body?.explicit === true });
      json(200, out); return true;
    }
    const s = body?.session, turns = Array.isArray(s?.turns) ? s.turns.slice(-400).map(t => ({ id: String(t?.id ?? '').slice(0, 120), role: t?.role === 'user' ? 'user' : 'assistant', text: String(t?.text ?? '').slice(0, 4000), restricted: t?.restricted === true, ...(UNSURE_TURNS.has(t?.unsure) ? { unsure: t.unsure } : {}), ...(t?.kept === true ? { kept: true } : {}) })) : [];
    if (typeof s?.sessionId !== 'string' || !/^[\w:-]{1,200}$/.test(s.sessionId)) { json(422, { error: 'A session id is needed.', code: 'invalid' }); return true; }
    const startedAt = Number(s.startedAt) || now();
    // v6.8.8 Gate M (item 1): a conversation that started inside a scripted window (the probe kit, the speed check) is
    // accepted, and nothing of it is queued for the noticer: no noticed memory, no summary (memory.mjs scriptedSession).
    if (memoryStore().scriptedSession({ sessionId: s.sessionId, startedAt, replay: s.replay === true })) {   /* v6.8.8.8 s2 (S1): a replay conversation by its mark */ json(200, { queued: noticeQueue().status().queued, skipped: 'scripted-run' }); return true; }
    json(200, noticeQueue().enqueue({ sessionId: s.sessionId, mode: String(s.mode ?? '').slice(0, 40), startedAt, turns, ...(typeof s.summary === 'string' ? { summary: s.summary.slice(0, 2000) } : {}) }));
    return true;
  }
  /* v6.8.6.4 Gate 6 — Kyutai Pocket TTS, TAI's voice (LOCAI_POCKET_FIXTURE=1 in tests). v6.8.6.6 Gate 5d: Qwen3-TTS is
     removed; what remains of its service is the fallback log (locai-speech-fallbacks.mjs). */
  /* v6.8.8.2 Gate A: Apple's private cloud through macOS 27's `fm serve` (supervised; started by the launcher on macOS).
     Apple's quota state is read through LocAI Senses just after each call, for the usage log. */
  const pcc = createPccService({ selfRoot, envValue, platform, log, egress: egressWhy, ...(envValue('LOCAI_TAI_PCC_DIR') ? { dir: envValue('LOCAI_TAI_PCC_DIR') } : {}),
    takeImage: (ref, sha256) => qwen?.vision?.take?.(ref, sha256) ?? { error: 'image-expired' },   // v6.8.8.2 B6
    readQuota: async () => { await native.ready('senses'); return (await native.supervisor.invoke('senses', 'privateCloud', 'quota', {}, { deadlineMs: 4000 })).result; } });
  /* v6.8.8.9 s2 (Gate F): the paid brain's and the model on this Mac's use, kept beside the private cloud's
     (locai-paid-account.mjs); the local worker's finished replies are written there by the launcher itself. */
  const brainUse = createBrainUseService({ dir: envValue('LOCAI_TAI_USE_DIR') || join(selfRoot, '.locai', 'tai'), now, guardRequest, readBoundedJson });
  try { qwen?.setUseSink?.((row) => { try { brainUse.local.append(row); } catch { /* use is kept best effort */ } }); } catch { /* an older qwen service */ }
  /* v6.8.8.9 s3 (Gate D1): the document worker (scripts/locai-doc-service.mjs), governed by the ledger's documents-write. */
  const docs = createDocService({ selfRoot, envValue, consent: native.consent, platform, now });
  const pocket = createPocketService({ selfRoot, envValue, now, concurrency: () => ({ qwenChatActive: typeof qwen?.busy === 'function' ? qwen.busy() : undefined }) });
  const tts = createSpeechFallbackLog({ now });
  /* v6.8.8.11 s2 (Gate B): cloud voice previews, kept on this Mac so each is paid for once. Zero-egress is read from the page's
     saved settings here too (the page also says it with each ask): either one saying so keeps an unsaved clip from being asked for. */
  const voicePreviews = createVoicePreviews({ dir: () => envValue('LOCAI_TAI_VOICE_PREVIEWS_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-voice-previews-')) : previewDirFor(selfRoot)),
    now, fetchImpl, envValue, guardRequest, readBoundedJson, log, zeroEgress: egressWhy });
  /* v6.8.7.4 Gates 5–6: TAI's standing layer (the Mac sense, the memory governor, quitting an app; the heartbeat's state).
     Its preferences sit beside the appearance file; in fixture mode a temporary folder. */
  const standingPids = () => { const out = [process.pid]; try { for (const a of Object.values(native.supervisor?.status?.()?.apps ?? {})) if (Number.isInteger(a?.pid)) out.push(a.pid); } catch { /* none */ }
    try { const q = qwen?.pid?.(); if (Number.isInteger(q)) out.push(q); } catch { /* none */ } return out; };
  const standing = createStandingService({ prefsDir: envValue('LOCAI_TAI_PREFERENCES_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-standing-')) : appearanceDirFor(selfRoot)),
    health, pocket, guardRequest, readBoundedJson, ownPids: standingPids, platform, now, log, ...(envValue('LOCAI_PAGE_URL') ? { pageUrl: envValue('LOCAI_PAGE_URL') } : {}),
    /* v6.8.8.6 session 5B (G1–G4): an errand's booking on the practice site. The launcher serves the made-up site on a
       loopback port of its own for its whole life (bookings are held in its memory), and a LocAI Browser of her own with
       loopback pages allowed (as sleep practice uses; never Ty's browser), started for a booking and shut down when it
       ends. macOS with native apps only. Session 6 (H1–H8): also a real site (ParkRDU), with Apple on device reading the
       terms and picking each step (`decide`), and for a site Ty asked to keep him signed in, her browser's kept data store
       for that site (`keepSignedIn` on open; LocAI Browser, BrowserModule.swift). */
    booking: native.mode === 'fixture' || platform !== 'darwin' ? null : (() => {
      let sitePromise = null;
      return {
        egress: egressWhy,
        site: () => (sitePromise ??= startPracticeServer()),
        decide: (prompt, instructions, schema, signal) => noticeDecide(prompt, instructions, schema, signal),
        browser: async ({ site: siteId = 'practice', origin = '', keepSignedIn = false } = {}) => {
          // Session 6B (E5): the booking service's own LocAI Browser is the only one started able to carry out a commit press.
          const sup = createNativeSupervisor({ selfRoot, mode: 'native', browserLoopback: siteId === 'practice', browserCommit: true, platform, log: () => {} });
          const close = async () => { await sup.shutdown().catch(() => {}); };
          try { await sup.ensure('browser'); } catch (e) { await close(); throw e; }
          const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, op === 'open' && keepSignedIn ? { ...args, keepSignedIn: origin } : args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
          return { call, close };
        },
      };
    })() });
  // v6.8.8.6 session 3 (Gate N): LocAI Senses says when Ty clicks one of TIA's notifications; Today opens.
  native.supervisor?.onEvent?.((e) => { if (e.app === 'senses' && e.module === 'notify' && e.event?.kind === 'clicked') void standing.notifyClicks.clicked(e.event.id).then((how) => { if (how !== 'ignored') standing.state.count('notificationsOpened'); }, () => undefined); });
  /* v6.8.8.2 Gate D: the sleep pass. It yields to any conversation (voice, or a typed session the memory observer reports)
     and waits only under critical memory pressure (the governor holds 'apple' work only then). Idle work off, or Ty's
     Pause in Health, keeps it stopped. AFM screens with the noticer's own typed decide. Not in fixture mode. */
  const sleep = native.mode === 'fixture' && !envValue('LOCAI_TAI_SLEEP_DIR') ? null : createSleepService({ dir: envValue('LOCAI_TAI_SLEEP_DIR') || sleepDirFor(selfRoot), memory: memoryStore, now, log,
    turns: () => telemetryStore().turns({ limit: 1000 }), turnsByIds: (ids) => telemetryStore().turnsWithConversations(ids), decide: (...a) => noticeDecide(...a),   // v6.8.8.8 s2 (S2): older evidence by id
    conversationLive: () => voiceLive || noticeQueue().status().active === true, critical: () => standing.governor.heldNow('apple'),
    idleWork: () => standing.prefs.load().idleWork !== false, autoTick: envValue('LOCAI_TAI_SLEEP_TICK') !== 'off',
    // v6.8.8.2 D5–D7: pins (owner pins win), and the routing set the replay guards with (never a source of lessons).
    rules: () => telemetryStore().rules({ changes: false }), setPin: (intent, pin, reason) => telemetryStore().setPin(intent, pin, reason, 'sleep'),
    routingSet: () => { try { return JSON.parse(readFileSync(join(selfRoot, 'scripts', 'tai-native', 'evals', 'datasets', 'routing-accuracy.json'), 'utf8')); } catch { return null; } },
    /* v6.8.8.2 Gate S (S3): Apple's private cloud writes while she sleeps (fm serve's own client, purpose `sleep`), when it
       is running and Apple's quota is below the limit; the sleep pass counts its calls (PCC_CALLS_PER_NIGHT). */
    pcc: { ready: () => { const st = pcc.status(); return st?.state === 'ready' && st?.pccCheck?.available !== false && !egressWhy(); }, quota: () => pcc.readAppleQuota(),
      // v6.8.8.8 s8 (Gate M): the teacher offers her turn tools; a tool call is only noted (onTool), never run.
      chat: ({ messages, signal, tools, onTool }) => pcc.chat({ messages, signal, purpose: 'sleep', maxTokens: 700, temperature: 0, ...(Array.isArray(tools) && tools.length ? { tools } : {}), ...(onTool ? { onTool } : {}) }),
      // v6.8.8.7 s2 (A4): what sleep may spend now, from the launcher's account (the limit, the budget, the reserve).
      plan: (planned) => pcc.plan({ purpose: 'sleep', planned, upTo: true }) },
    /* v6.8.8.9 s8 (Gate T, T1): the model on this Mac for the local student: loaded for the pass when it was not (and stopped
       after), asked one request at a time, never while a conversation is live (sleep's own gate, and localAsk checks). */
    local: native.mode === 'fixture' || !qwen?.askOnce ? null : {
      key: () => qwen.profileNow?.().key ?? null, label: () => qwen.profileNow?.().label ?? null,
      loaded: () => qwen.loadedNow?.() === true,
      load: async () => { const r = await qwen.launch(); if (!r || r.code >= 400) throw new Error('local-not-loaded');
        for (let i = 0; i < 240; i++) { const st = await qwen.status(); if (st?.state === 'ready') return; if (st?.state === 'failed') throw new Error('local-failed'); await new Promise(x => setTimeout(x, 500)); }
        throw new Error('local-load-timeout'); },
      unload: () => qwen.stop('sleep-done'),
      ask: (o) => qwen.askOnce(o) },
    /* v6.8.8.8 s10 (A6): an option of the sleep service itself. From session 8 to 9A it sat inside `practice`'s object (beside
       sitePlaybooks), so createSleepService never received it: read-score was never planned and `wired` was false on his Mac.
       v6.8.8.8 s8 (Gate R2): his sentences read again on this Mac by the app's own command read (the probe's bundle of
       router/commandRead.ts, scripts/probe/probes/replay-commands-lib.mjs appCode), through LocAI Senses; nothing runs and
       nothing leaves this Mac. Bundled once, on first use. */
    // v6.8.8.8 s10 (A6): the commit this launcher was started from, on each pass's plan row (night-1 says which build planned it).
    launcherSha: (() => { try { const r = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: selfRoot, encoding: 'utf8', timeout: 5000 }); return r.status === 0 ? r.stdout.trim() : null; } catch { return null; } })(),
    commandReader: native.mode === 'fixture' ? null : (() => {
      let app = null;
      const load = async () => (app ??= await (await import('./probe/probes/replay-commands-lib.mjs')).appCode(selfRoot));
      const invoke = (op, a, o = {}) => native.supervisor.invoke('senses', 'appleModel', op, a, { deadlineMs: o.deadlineMs ?? 20000, ...(o.onChunk ? { onChunk: o.onChunk } : {}), ...(o.signal ? { signal: o.signal } : {}) }).then(r => r.result ?? {});
      const reader = {
        kindOf: {},
        async read(text, choices = {}, signal) {
          const m = await load(); reader.kindOf = m.READ_KIND_OF;
          await native.ready('senses');
          let browsers = [];
          try { const b = await native.supervisor.invoke('senses', 'apps', 'browsers', {}, { deadlineMs: 5000 }); browsers = (b.result?.browsers ?? []).map(x => x?.name).filter(x => typeof x === 'string'); } catch { browsers = []; }
          const prompt = m.decisionPrompt(text, null);
          const ask = (instructions, schema) => invoke('decide', { prompt, instructions, schema, temperature: 0 }, { signal });
          const askTools = m.askToolsBy(prompt, (op, a, o) => invoke(op, a, { ...o, signal }), { maxTokens: 256 });
          return m.readCommand(text, { candidate: 'simple', ask, askTools, signal, choices: { shortcuts: choices.shortcuts ?? [], browsers, timersRunning: () => 0, ...(Number.isFinite(choices.at) ? { today: () => new Date(choices.at) } : {}) } });
        } };
      return reader;
    })(),
    /* v6.8.8.3 Gate F: practice while she sleeps, as probe stage practice-0 proved on Ty's Mac (RUNS_UNATTENDED): the
       launcher serves the made-up parking site on a loopback port of its own, and a LocAI Browser instance of its own
       (open -n, never brought forward) is started with loopback pages allowed for it and shut down after. Never Ty's
       browser and never a real site. LocAI Browser not built: the step is skipped and says so in the journal. */
    practice: native.mode === 'fixture' ? null : { dir: join(selfRoot, '.locai', 'tai', 'playbooks'), browser: async () => {
      const site = await startPracticeServer();
      const sup = createNativeSupervisor({ selfRoot, mode: 'native', browserLoopback: true, platform, log: () => {} });
      const close = async () => { await sup.shutdown().catch(() => {}); await site.close().catch(() => {}); };
      try { await sup.ensure('browser'); } catch (e) { await close(); throw e; }
      const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
      return { call, start: site.start, shapeStart: site.shapeStart, close };
    },
    // v6.8.8.6 session 6 (H7): the site playbooks learned from runs Ty watched, practised on the practice site's copy.
    sitePlaybooks: () => standing.bookings?.playbooks.list() ?? [] } });
  /* v6.8.6.5 Gate 1b: Background presence is removed (calendar triggers replace it). One read-only route remains for the
     one-time notice; LOCAI_TAI_BACKGROUND_DIR points tests at a fixture of the old saved state. */
  const backgroundRetired = createBackgroundRetiredRoute({ dir: envValue('LOCAI_TAI_BACKGROUND_DIR') || backgroundDirFor(selfRoot) });
  const binary = fixture ? join(selfRoot, 'scripts', 'tai-speech', 'fixture-helper.mjs') : join(selfRoot, '.locai', 'bin', 'tai-speech-helper');
  const srcDir = join(selfRoot, 'scripts', 'tai-speech');
  const stampFile = `${binary}.source-sha256`;
  let helper = null, lastError = '', subscriber = null, lastMint = 0, building = null;
  const stoppedByLocAI = new WeakSet();   // v6.8.8.9 s6 (0.7): legacy helpers LocAI asked to stop
  const buildLog = [];

  /* v6.8.3 — build once, reuse forever: the cached binary is valid while its source stamp matches. */
  function sourceHash() {
    try { return createHash('sha256').update(Buffer.concat(['TaiSpeechHelper.swift', 'Info.plist', 'build.sh'].map((f) => readFileSync(join(srcDir, f))))).digest('hex'); }
    catch { return null; }
  }
  function freshness() {
    if (fixture) return 'fresh';
    if (!existsSync(binary)) return 'missing';
    let stamp = '';
    try { stamp = readFileSync(stampFile, 'utf8').trim(); } catch { return 'unstamped'; }
    return stamp && stamp === sourceHash() ? 'fresh' : 'stale';
  }
  function startBuild() {
    if (building) return building;
    buildLog.length = 0; lastError = '';
    log('[tai-speech] building the speech helper once (sources changed or binary missing)…');
    building = new Promise((resolve) => {
      let child;
      try { child = spawnImpl('bash', [join(srcDir, 'build.sh'), '--no-smoke'], { cwd: selfRoot, stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME } }); }
      catch (e) { lastError = `Speech helper build could not start: ${e?.message || e}`; building = null; return resolve(false); }
      const keep = (d) => { for (const line of String(d).split('\n').filter(Boolean)) { buildLog.push(line.slice(0, 300)); if (buildLog.length > 60) buildLog.shift(); } };
      child.stdout?.on('data', keep); child.stderr?.on('data', keep);
      child.on('exit', (code) => {
        building = null;
        if (code === 0 && freshness() === 'fresh') { log('[tai-speech] helper built and cached'); resolve(true); }
        else { lastError = `Speech helper build failed (exit ${code}). See buildLog.`; resolve(false); }
      });
    });
    return building;
  }
  const backlog = [];
  const jobsRef = new Map();   // v6.8.6.1 Gate F: generated-speech jobs (see speakGenerated)

  /* v6.8.3.1 INFRA-01 — one lifecycle owner per helper and per subscriber. A closed peer (EPIPE, reset, destroyed
     socket) is an EXPECTED transition recorded as a typed, bounded fault — never an unhandled 'error' that kills the
     shared launcher and every unrelated route with it. Unexpected errors are recorded too, never swallowed silently. */
  const faults = [];
  const fault = (kind, err) => {
    const code = err?.code ?? null;
    faults.push({ at: now(), kind, code, message: String(err?.message ?? err ?? '').slice(0, 200) });
    if (faults.length > 12) faults.shift();
    log(`[tai-speech] ${kind}${code ? ` (${code})` : ''}: handled; launcher unaffected`);
  };
  const writable = (stream) => !!stream && !stream.destroyed && !stream.writableEnded && stream.writable !== false;
  /** Write only to a live stream; asynchronous write errors are captured by the callback and the stream's 'error' owner. */
  const safeWrite = (stream, text, kind) => {
    if (!writable(stream)) return false;
    try { stream.write(text, (err) => { if (err) fault(kind, err); }); return true; }
    catch (err) { fault(kind, err); return false; }
  };
  /* v6.8.6.4 Gate 6 (echo experiment): the last capture start's voice-processing report (requested vs enabled, input) and
     the last route generated speech played through, readable by the probe kit from retained-stats (scalars only). */
  let lastVoiceProcessing = null, lastPlaybackRoute = null;
  /* Owner Stop B (echo experiment fix): the foundations-b receipt said LISTENING_ROUTE_NOT_USED but could not say why
     (no generated sentence played at all, i.e. Apple stood in, vs. LocAI Voice refusing the listening engine). Cumulative
     counts, so the probe diffs them per run: generated sentences started per route, LocAI Voice's last refusal of the
     listening route, and generated sentences Apple spoke instead (by reason code). Counts and codes only. */
  const routeStarts = { separate: 0, listening: 0 }, genFallbacks = {};
  let lastRouteRefusal = null;
  /* v6.8.6.6 corrective: one-shot listeners for the roster, so voice discovery is a request and a response, never a second
     event subscriber (a second subscriber used to replace the live session's stream and TAI stopped hearing). */
  const voiceTaps = new Set();
  const deliver = (event) => {
    if (event?.type === 'ready') event = { ...event, tuning: { ...tuningState().active } };   // v6.9 s6 (B1): the delays LocAI Voice closes his turns at, from the page's first moment
    if (event?.type === 'voices') { for (const tap of [...voiceTaps]) tap(event); if (!subscriber) return; }   // informational; never queued for a later subscriber
    /* v6.8.8.1 B8: the wake test is removed. A result from a LocAI Voice built before that (it carried the first letters of one
       heard word) is dropped here: never written, queued, kept, counted or logged. */
    if (event?.type === 'ambientWakeTest') return;
    if (event?.type === 'micStarted' && event.voiceProcessing && typeof event.voiceProcessing === 'object') lastVoiceProcessing = { requested: event.voiceProcessing.requested === true, enabled: event.voiceProcessing.enabled === true, at: now() };
    if (event?.type === 'ttsStarted' && event.generated === true && typeof event.playbackRoute === 'string') {
      lastPlaybackRoute = event.playbackRoute === 'listening' ? 'listening' : 'separate'; routeStarts[lastPlaybackRoute]++;
      if (typeof event.routeRefused === 'string' && /^[a-z-]{1,40}$/.test(event.routeRefused)) lastRouteRefusal = event.routeRefused;
    }
    if (event?.type === 'ttsFallback' && typeof event.reason === 'string') { const k = /^[a-z:-]{1,40}$/.test(event.reason) ? event.reason : 'other'; genFallbacks[k] = (genFallbacks[k] ?? 0) + 1; }
    // Replacing failed partial synthesis with Apple keeps this sentence's browser waiter alive.
    if (event?.type === 'ttsEnded' && event.cause === 'synthesis-failed' && jobsRef.get(event.utteranceId)?.replacing) return;
    // v6.8.6.1: a generated sentence LocAI Voice stopped (barge-in, Stop) stops being generated too.
    if (event?.type === 'ttsEnded' && event.completed === false && typeof event.utteranceId === 'string') { const j = jobsRef.get(event.utteranceId); if (j) { j.ac.abort(); jobsRef.delete(event.utteranceId); } }
    if (subscriber && safeWrite(subscriber, JSON.stringify(event) + '\n', 'subscriber-write')) return;
    if (subscriber && !writable(subscriber)) subscriber = null;
    backlog.push(event); if (backlog.length > 50) backlog.shift();
  };

  /* v6.8.5 M1 — the same speech verbs served by LocAI Voice.app through the broker. Events arrive as broker
     `event` frames and are delivered to the one subscriber exactly as the helper's stdout lines were. */
  let brokerError = '', brokerStarting = null;
  /* v6.8.8.6 session 3 (Gate C1): Smart Turn in the close. LocAI Voice asks before it closes a turn (`turnScoreAsk`, the
     last 8 s it heard); the launcher scores it and answers with the `turnScore` op. The ask is never delivered to the page
     and its audio is dropped after scoring. LocAI Voice closes as before when no answer comes within its wait. */
  const smartTurn = createSmartTurn({ root: selfRoot, log });
  const answerScore = (ev) => {
    const askId = typeof ev?.askId === 'string' ? ev.askId.slice(0, 80) : '';
    if (!askId) return;
    void smartTurn.scoreAsk(ev).then((r) => native.supervisor.invoke('voice', 'voice', 'turnScore', { askId, ...r }, { deadlineMs: 1000, launch: false, record: false })).catch(() => undefined);
  };
  /* v6.8.8.9 s8 (A3, A7): his switch "listens when the words look unsure" (the page sends it; off by default): LocAI Voice keeps
     the last 30 s of his input in memory only while it is on. The clip of one turn goes to the local model's request only
     (qwen.setClipSource below): never to the page, the private cloud, a paid brain or a realtime brain. */
  /* v6.8.8.9 s10 (Z7, Lane H's finding). Cause: a 30 s clip is a 960,044-byte WAV, 1,280,060 characters as base64, over the
     native frame's 1 MiB cap (tai-native/supervisor.mjs MAX_FRAME), so LocAI Voice's answer was refused and no clip reached her.
     The asked length is bounded so Voice's clip (asked + 0.5 s) and its frame fit: 23 s → about 1.00 million characters, 45 KB under the cap. */
  let turnClipsOn = false;
  const pushTurnClips = async () => { if (voiceReady()) await native.supervisor.invoke('voice', 'voice', 'turnClips', { enabled: turnClipsOn }, { deadlineMs: 2000, launch: false, record: false }).catch(() => null); };
  qwen?.setClipSource?.(async (turnId, ms) => {
    if (!turnClipsOn || !voiceReady()) return null;
    const r = await native.supervisor.invoke('voice', 'voice', 'turnClip', { turnId: String(turnId).slice(0, 80), ms: clipAskMs(ms) }, { deadlineMs: 3000, launch: false, record: false }).catch(() => null);
    const v = r?.result ?? r; return v && v.format === 'wav' && typeof v.data === 'string' ? { format: 'wav', data: v.data, ms: Number(v.ms) || 0 } : null;
  });
  const pushSmartTurn = async () => { if (voiceReady()) await native.supervisor.invoke('voice', 'voice', 'smartTurn', smartTurn.forVoice(), { deadlineMs: 2000, launch: false, record: false }).catch(() => null); };
  /* v6.8.8.14 s1: TIA Link sees each event first. While a phone has her ears, what he says into it is that phone's message
     (remote/link-ears.mjs), so those events are not the window's: it would answer them out loud on the Mac. */
  let voiceFirst = null;
  native.supervisor.onEvent((e) => {
    if (e.app !== 'voice' || e.module !== 'voice') return;
    if (e.event?.type === 'turnScoreAsk') { answerScore(e.event); return; }
    if (voiceFirst?.(e.event)) return;
    deliver(e.event);
  });
  let voiceWasReady = false, lastVoiceExit = null;
  native.supervisor.onState((s) => {
    if (s.app !== 'voice') return;
    if (voiceWasReady && s.state !== 'ready') {
      brokerError = s.lastError ?? 'LocAI Voice stopped.';
      /* v6.8.8.9 s5 (0.1). Cause (12-17: "The speech helper exited", nothing said why): the exit's cause and the Mac's memory
         at that moment go with the event. LaunchServices gives no exit status, so the cause is read from what is known: a
         heartbeat kill, a crash report newer than its launch (its signal), a JetsamEvent report naming it (macOS ended it for
         memory), else low memory by the reading. Codes and numbers only. */
      const exit = s.lastExit ?? null, at = now();
      void (async () => {
        const memory = await memoryNow().catch(() => null);
        const jetsam = platform === 'darwin' && exit?.launchedAt ? jetsamSince(APPS.voice.exe, exit.launchedAt) : null;
        const cause = exitCauseOf({ lastExit: exit, jetsam, memory });
        lastVoiceExit = { at, ...cause };
        const ended = { type: 'helperExited', code: cause.code, signal: cause.signal, reason: brokerError, at, exit: lastVoiceExit };
        voiceFirst?.(ended); deliver(ended);
      })();
    }
    voiceWasReady = s.state === 'ready';
    if (voiceWasReady) void voiceSetUp();   // v6.9 s6 (B1): also when it was restarted by itself
  });
  /* v6.8.8.9 s7 (V2): a silence of LocAI Voice that ended without a kill goes to the page with the Mac's memory then, so the
     conversation's export says which side stalled (its main thread's lag, the launcher's loop lateness, memory). */
  native.supervisor.onSilence?.(({ app, silence }) => {
    void memoryNow().catch(() => null).then((memory) => {
      silence.availableMb = Number.isFinite(memory?.availableMb) ? memory.availableMb : -1; silence.pressure = memory?.pressure ?? 'unknown';
      if (app === 'voice') deliver({ type: 'helperSilence', silence: { ...silence } });
    });
  });
  /* v6.8.5 M9 — ambient listening ends when its consent ends (timeout, end of day, owner disarm, LocAI closing). */
  let ambientActive = false, ambientTimer = null, endReason = null;
  const clearAmbient = () => { ambientActive = false; if (ambientTimer) clearTimeout(ambientTimer); ambientTimer = null; };
  async function stopAmbient(reason) {
    if (!ambientActive) return;
    clearAmbient();
    if (native.supervisor.status().apps.voice.state === 'ready') await native.supervisor.invoke('voice', 'voice', 'stop', {}, { deadlineMs: 5000 }).catch(() => undefined);
    deliver({ type: 'ambientDisarmed', reason, at: now() });
  }
  function armAmbientTimer() {
    ambientActive = true;
    if (ambientTimer) clearTimeout(ambientTimer);
    const until = native.consent.expiresAt('ambient-listening');
    // The reason is decided here, before the ledger's own expire event (which only knows "timeout") reaches stopAmbient.
    // v6.8.6.6 Gate 5c: one order on expiry. A timer that fires a moment early waits for the real time; then the ledger
    // expires first (authorization, status and the raw expiry deny it from here on), its expire event stops the capture
    // with the reason decided here, LocAI Voice stops, and only then does the browser hear ambientDisarmed.
    const fire = () => {
      if (now() < until) { ambientTimer = setTimeout(fire, Math.max(1, until - now())); ambientTimer?.unref?.(); return; }
      endReason = until >= endOfToday(until) ? 'end-of-day' : 'timeout';
      native.consent.expireDue();                       // → the ledger's expire event → stopAmbient(endReason)
      if (ambientActive) void stopAmbient(endReason);   // the ledger had already ended it (disarm raced the timer)
      endReason = null;
    };
    if (until != null) ambientTimer = setTimeout(fire, Math.max(0, until - now()));
    ambientTimer?.unref?.();
  }
  native.consent.onChange((e) => { if (e.capability === 'ambient-listening' && (e.action === 'disarm' || e.action === 'expire')) void stopAmbient(e.action === 'expire' && endReason ? endReason : e.reason ?? 'disarmed'); });
  /* v6.8.5 Gate C — LocAI Voice's scalar counters end with its process (a session's end stops it) and its barge-in
     counters reset at each capture, so loop C's checks read zeros after the fact. The launcher keeps the sums since
     LocAI started: barge-in counts just before each new capture, both sets just before LocAI Voice stops. Counts only. */
  const retained = { since: now(), bargeIn: {}, ambient: {}, bargeInByMode: {} };
  const CAPTURE_MODES = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'apple-local']);
  let captureMode = null;   // which local option held the capture these counts belong to (browser-supplied label only)
  const addInto = (t, c) => { for (const [k, v] of Object.entries(c ?? {})) if (typeof v === 'number' && Number.isFinite(v)) t[k] = (t[k] ?? 0) + v; };
  const liveStats = async () => {
    if (native.supervisor.status().apps.voice.state !== 'ready') return null;
    const [b, a] = await Promise.all(['bargeInStats', 'ambientStats'].map(op => native.supervisor.invoke('voice', 'voice', op, {}, { deadlineMs: 2000, launch: false, record: false }).then(r => r.result).catch(() => null)));   // reads (TAI Tuning polls them)
    return { bargeIn: b?.counters ?? {}, ambient: a?.sinceVoiceStarted ?? {} };
  };
  /* ── v6.8.6.1 Gate F — generated speech: Qwen3-TTS audio handed to LocAI Voice, the one playback owner ─────────────
     A job synthesizes one sentence into a buffer its consumer replays and follows (a prefetched sentence is already
     partly or wholly buffered when its turn comes). LocAI Voice's playAudio receives the chunks in order and reports the
     same playback facts as Apple speech; interrupt/stop abort every job. */
  const jobs = jobsRef;
  const heardReplies = new Set();   // v6.8.6.3: replies that already started playing generated audio
  /* v6.8.6.3 Gate S round 3 (VOICE-01): a held sentence's synthesis is NOT cancelled. It finishes in the background (its
     audio is discarded: the sentence was already shown as text) so the worker's own timings for it are recorded, bounded
     by HELD_BACKGROUND_MS; interrupt and stop still cancel it. */
  const HELD_BACKGROUND_MS = 20_000;
  const heldJobs = new Set();
  /* Stage 2 checkpoint V (TTS-SCHED-01) — the owner's Mac receipts: tts-3 waited 13.8 s and tts-5 4.6 s in the queue behind
     a held first sentence still generating in the background, then missed their own deadlines although their first audio
     took 0.7 s and 2.0 s. A held sentence's background synthesis now YIELDS: it is cancelled as soon as any other sentence
     is waiting for the worker (its timings to that point stay on its receipt); it runs to the end only when nothing waits.
     Prefetches follow their reply: none is started for a reply Apple took or that ended, and the reply's unclaimed
     prefetches are cancelled when Apple takes it, when it ends, and when a newer reply starts speaking. */
  const yieldHeld = (why) => { for (const j of [...heldJobs]) if (!j.done) { noteReceipt(j, { yieldedTo: why }); j.ac.abort('held-yield-to-queue'); } };
  const endedReplies = new Set();
  const markEnded = (rid) => { if (!rid) return; endedReplies.add(rid); while (endedReplies.size > 50) endedReplies.delete(endedReplies.values().next().value); };
  function abortReplyJobs(match, why) { for (const [k, j] of [...jobs]) if (!j.claimed && match(j.info.replyId)) { j.ac.abort(why); j.wake?.(); jobs.delete(k); } }
  function startJob(f, purpose) {
    if (heldJobs.size) yieldHeld(purpose);
    ackYield();   // v6.8.7.4 D1.2: the acknowledgment warm-up never holds up a reply's sentence
    const ac = new AbortController(), info = { purpose, utteranceId: f.utteranceId, ...(f.replyId ? { replyId: f.replyId } : {}) };
    const job = { id: f.utteranceId, text: f.text, voiceId: f.voiceId, chunks: [], done: false, error: null, metrics: null, wake: null, ac, at: now(), info, claimed: false };
    const poke = () => { const w = job.wake; job.wake = null; w?.(); };
    // Kyutai Pocket TTS synthesizes every generated sentence (v6.8.6.6 Gate 5d: a Qwen voice id never reaches here).
    pocket.synthesize({ voiceId: f.voiceId, text: f.text }, c => { job.chunks.push(c); poke(); }, ac.signal, info)
      .then(m => { job.metrics = m; }, e => { job.error = e; }).finally(() => { job.done = true; clearTimeout(job.heldTimer); heldJobs.delete(job); poke(); });
    jobs.set(job.id, job);
    for (const [k, old] of [...jobs]) { if (jobs.size <= 4) break; if (old.claimed) continue; old.ac.abort('evicted'); jobs.delete(k); }   // never a sentence being played
    return job;
  }
  function prefetch(f) {
    if (jobs.has(f.utteranceId)) return;
    if (f.replyId && (replyVoice.get(f.replyId) === 'apple' || endedReplies.has(f.replyId))) return;
    startJob(f, 'prefetch');
  }
  /* v6.8.6.5 Checkpoint B (house rule 3): after Stop or an interrupt nothing of the stopped reply may play. Every reply that was
     being generated, waited for or played is remembered as stopped; a later sentence of it (still arriving from the model, a
     prefetch, an Apple stand-in) is dropped, never started. A NEW reply (a new replyId) speaks normally, even a moment later.
     speakGenerated invocations already in flight re-check this before every hand-off to LocAI Voice. */
  const stoppedReplies = new Set(), activeSpeaks = new Set();
  const noteStopped = (rid) => { if (!rid) return; stoppedReplies.add(rid); while (stoppedReplies.size > 100) stoppedReplies.delete(stoppedReplies.values().next().value); };
  const isStopped = (rid) => !!rid && stoppedReplies.has(rid);
  function abortGenerated(why = 'interrupt') {
    for (const j of [...jobs.values(), ...heldJobs]) { noteStopped(j.info?.replyId); j.ac.abort(why); j.wake?.(); }
    for (const rid of activeSpeaks) noteStopped(rid);
    for (const rid of dueReplies) noteStopped(rid);
    jobs.clear(); heldJobs.clear();
  }
  /** The speech path's facts on this job's receipt (deadline, hold, playback acknowledgement). */
  const noteReceipt = (job, facts) => { const r = job?.info?.receipt; if (r) Object.assign(r, facts); };
  /* v6.8.6.6 Gate 1a: three separate timings per sentence (the ready-a probe reads them):
       waitForWorkerMs  enqueue → synthesis start (time behind other work for the worker)
       synthesisMs      synthesis start → first audio chunk
       playbackStartMs  first chunk (or the moment the sentence was due, if later) → LocAI Voice accepted it for playback
     A phase that has not happened yet is left out, never guessed. */
  const noteTimings = (job, dueAt) => {
    const r = job?.info?.receipt; if (!r) return;
    const t = {};
    if (typeof r.dispatchedAt === 'number') t.waitForWorkerMs = r.dispatchedAt - r.enqueuedAt; else t.waitForWorkerMs = now() - r.enqueuedAt;
    if (typeof r.firstChunkAt === 'number' && typeof r.dispatchedAt === 'number') t.synthesisMs = r.firstChunkAt - r.dispatchedAt;
    if (typeof r.playAckMs === 'number' && typeof r.firstChunkAt === 'number') t.playbackStartMs = Math.max(0, dueAt + r.playAckMs - Math.max(r.firstChunkAt, dueAt));
    r.timings = t;
  };
  /* v6.8.6.3 Gate A (§3.2b): a reply keeps one voice. Apple mode (only when the owner chose it): once a reply was handed
     to the Apple voice its later sentences stay Apple, never back to Qwen mid-reply. Bounded.
     Gate S round 3 (VOICE-01): wait mode is no longer reply-sticky. "Never switch voices inside a reply" means never
     Qwen → Apple; a held sentence shows as text and the reply's later sentences still speak in the chosen Qwen voice once
     its audio is ready (round 2 A4.1: one late first sentence muted the whole reply). */
  const replyVoice = new Map();   // replyId → 'apple'
  /** Owner report: TAI's first spoken reply of a session came out in Apple's voice while the Pocket voice was still loading.
      The first sentence of THAT reply (only) may wait this long for a load already under way; later replies never wait. */
  const FIRST_REPLY_WARM_WAIT_MS = Math.min(10_000, Math.max(0, Number(envValue('LOCAI_TAI_FIRST_REPLY_WARM_WAIT_MS')) || 4000));   // env: tests only
  let sessionFirstReply = null;   // set at a live session start; .rid = the first reply to speak in that session
  const dueReplies = new Set();   // checkpoint V: replies whose first sentence already came due (heard OR held)
  const noteReplyVoice = (replyId, v) => { if (!replyId) return; replyVoice.set(replyId, v); while (replyVoice.size > 50) replyVoice.delete(replyVoice.keys().next().value); };
  /* v6.8.8.9 s8 (0.6). Cause (Ty's 12-18 conversation tai-mxtnhkst-yg6gjc: each recorded silence carries `loopLagMs` 2,613 to
     3,192, the launcher's own loop standing still just before a reply's sound): every speak request asked `native.status()` (a
     fresh build check of all four apps: their sources hashed, and every 30 s `sw_vers`, `xcrun`, `swiftc --version` and
     three `git` commands run synchronously on this loop) and every voice call `native.ready('voice')` (the same check). A
     speech path needs only whether LocAI Voice is running (the supervisor's own state); the build check is the native
     service's (tai-native/services.mjs, now cheap: build.mjs memoises the platform and the hashes, git refreshes off-loop). */
  const voiceInvoke = async (op, args) => { if (native.supervisor.status().apps.voice.state !== 'ready') await native.ready('voice'); return native.supervisor.invoke('voice', 'voice', op, args, { deadlineMs: 5000 }); };
  async function speakGenerated(f) {
    if (isStopped(f.replyId)) return;
    if (f.replyId) activeSpeaks.add(f.replyId);
    try { return await speakGeneratedInner(f); } finally { if (f.replyId) activeSpeaks.delete(f.replyId); }
  }
  async function speakGeneratedInner(f) {
    const isPocket = isPocketVoiceId(f.voiceId), engine = isPocket ? 'pocket' : 'qwen';
    if (isPocket) { pocket.setKeepWarm(f.keepWarm); pocket.setIdleMinutes(f.idleUnloadMin); }
    const meta = { utteranceId: f.utteranceId, text: f.text, engine, ...(f.replyId ? { replyId: f.replyId } : {}), ...(f.final ? { final: true } : {}), ...(f.ambientTurnId ? { ambientTurnId: f.ambientTurnId } : {}) };
    // The sentence is not spoken (wait mode): LocAI Voice never received it, so the sentence is finished here, in the same
    // shape as a spoken one, and the browser shows its text without audio. Its synthesis keeps running in the background.
    const holdSilent = (reason, detail) => {
      deliver({ type: 'ttsHeld', utteranceId: f.utteranceId, voiceId: f.voiceId, replyId: f.replyId ?? null, reason, ...(detail ? { detail: String(detail).slice(0, 200) } : {}), at: now() });
      deliver({ type: 'ttsEnded', utteranceId: f.utteranceId, completed: true, heardText: '', heardMs: 0, basis: 'synthesizer-range', held: true, at: now() });
    };
    /* Qwen3-TTS is removed (v6.8.6.6 Gate 5d; retired at v6.8.6.4 Owner Stop B). A Qwen voice id (an old caller) is never
       synthesized: Apple speaks the whole reply at once, said with reason 'qwen-retired'. The owner's model files are his to
       remove (`bash locai-voice-setup.sh cleanup`), never LocAI's. */
    if (!isPocket) {
      noteReplyVoice(f.replyId, 'apple');
      deliver({ type: 'ttsFallback', utteranceId: f.utteranceId, voiceId: f.voiceId, fallbackVoiceId: f.fallbackVoiceId ?? null, replyId: f.replyId ?? null, atMs: 0, reason: 'qwen-retired', at: now() });
      try { await voiceInvoke('speak', { ...meta, engine: 'apple', ...(f.fallbackVoiceId ? { voiceId: f.fallbackVoiceId } : {}), ...(f.rate ? { rate: f.rate } : {}) }); }
      catch (e) { deliver({ type: 'error', code: 'tts-fallback-failed', message: `The Apple voice could not speak: ${e.message}`, utteranceId: f.utteranceId, at: now() }); }
      return;
    }
    const rid = f.replyId ?? f.utteranceId;
    // Checkpoint V: a newer reply speaking means every older reply's unclaimed prefetch and held synthesis is stale.
    if (f.replyId) { abortReplyJobs(r => !!r && r !== f.replyId, 'stale-reply'); for (const j of [...heldJobs]) if (j.info.replyId && j.info.replyId !== f.replyId && !j.done) j.ac.abort('stale-reply'); }
    // Checkpoint V: "first of the reply" means the first sentence to come DUE, heard or held. Before, a reply whose first
    // sentence was held counted its second sentence as first again (a second warming chip and a wrong receipt).
    const firstOfReply = !dueReplies.has(rid);
    dueReplies.add(rid); while (dueReplies.size > 50) dueReplies.delete(dueReplies.values().next().value);
    if (replyVoice.get(f.replyId ?? '') === 'apple') {
      const j = jobs.get(f.utteranceId); if (j) { j.ac.abort('apple-reply'); jobs.delete(j.id); }
      if (isStopped(f.replyId)) return;
      try { await voiceInvoke('speak', { ...meta, ...(f.fallbackVoiceId ? { voiceId: f.fallbackVoiceId } : {}), ...(f.rate ? { rate: f.rate } : {}) }); }
      catch (e) { deliver({ type: 'error', code: 'tts-fallback-failed', message: `The Apple voice could not speak: ${e.message}`, utteranceId: f.utteranceId, at: now() }); }
      return;
    }
    const reused = jobs.get(f.utteranceId) && jobs.get(f.utteranceId).voiceId === f.voiceId && jobs.get(f.utteranceId).text === f.text;
    const job = reused ? jobs.get(f.utteranceId) : startJob(f, 'live');
    job.claimed = true;
    const dueAt = now();
    // Owner rule: never Qwen → Apple inside a reply. Apple may stand in only while nothing of this reply was heard in Qwen.
    const heardInQwen = heardReplies.has(rid);
    // A Pocket worker that crashed cannot finish the reply: the rest is shown as text (the crash code on the receipt).
    const pocketCrashed = () => isPocket && job.error?.code === 'worker-crash';
    /* v6.8.8.9 s5 (0.1e) [Ty, 12-17: "we don't give her apple's voice"]: no sentence of her reply is spoken in an Apple voice.
       Her voice is loaded at LocAI's start (src/utils/tai/warmWalk.ts); a sentence it cannot say in time (or after its worker
       crashed) is shown as text and held, and she speaks from the next one. */
    const appleAllowed = false;
    const fallback = async (reason, detail) => {
      if (job.ac.signal.aborted || isStopped(f.replyId)) return;
      jobs.delete(job.id);
      noteReceipt(job, { held: reason, heldAtMs: now() - dueAt, ...(detail ? { heldDetail: String(detail).slice(0, 160) } : {}) });
      noteReceipt(job, { spokenBy: 'text-only', ...(pocketCrashed() ? { heldBy: 'worker-crash' } : {}) });
      if (!job.done) {
        // Checkpoint V: the background synthesis yields at once when another sentence already waits for the worker.
        if ([...jobs.values()].some(j => j !== job && !j.done)) { noteReceipt(job, { yieldedTo: 'queued' }); job.ac.abort('held-yield-to-queue'); }
        else { heldJobs.add(job); job.heldTimer = setTimeout(() => { if (!job.done) job.ac.abort('held-background-limit'); }, HELD_BACKGROUND_MS); job.heldTimer.unref?.(); }
      }
      tts.noteFallback({ utteranceId: f.utteranceId, voiceId: f.voiceId, reason: `held:${reason}`, detail: detail ? String(detail).slice(0, 200) : undefined });
      return holdSilent(reason, detail);
    };
    const waitFor = (ms) => new Promise(resolve => { const t = setTimeout(() => { job.wake = null; resolve(false); }, ms); job.wake = () => { clearTimeout(t); resolve(true); }; });
    // First audio within the bound, or the fallback speaks the sentence. Wait mode: the reply's FIRST sentence may wait
    // up to waitMs for a voice that is still loading (the browser shows "TAI's voice is warming up"); later sentences
    // keep the usual bound, measured from when they are due rather than from their prefetch.
    // v6.8.6.4 Gate 6: Pocket not warm at reply time → the Apple voice starts right away and keeps the whole reply.
    if (sessionFirstReply && sessionFirstReply.rid == null) sessionFirstReply.rid = rid;
    if (isPocket && appleAllowed && firstOfReply && sessionFirstReply?.rid === rid && !job.chunks.length && !pocket.isWarm(f.voiceId)) {
      // Bounded wait, only while a load is already under way ('warming'); a cold or unavailable voice falls back at once.
      const end = now() + FIRST_REPLY_WARM_WAIT_MS;
      while (now() < end && !job.ac.signal.aborted && !isStopped(f.replyId) && !pocket.isWarm(f.voiceId)) {
        const w = await pocket.readiness(f.voiceId).catch(() => null);
        if (w?.state !== 'warming') break;
        await new Promise(r => setTimeout(r, 50));
      }
      if (job.ac.signal.aborted || isStopped(f.replyId)) return;
    }
    if (isPocket && appleAllowed && !job.chunks.length && !pocket.isWarm(f.voiceId)) {
      const r = await pocket.readiness(f.voiceId).catch(() => null);
      // Checkpoint B: say the real reason. An unavailable voice or a crashed worker is not "was not loaded yet".
      const why = r?.state === 'unavailable' && ['voice-missing', 'voice-unknown', 'worker-crash'].includes(String(r.code)) ? r.code : 'pocket-not-ready';
      if (r?.state !== 'ready') { void pocket.warm(f.voiceId); return fallback(why, r?.reason ?? 'Kyutai Pocket TTS was not loaded.'); }
    }
    if (!isPocket && f.whenNotReady === 'wait' && firstOfReply && !job.chunks.length && !job.done) deliver({ type: 'ttsWarming', utteranceId: f.utteranceId, voiceId: f.voiceId, replyId: f.replyId ?? null, waitMs: f.waitMs, at: now() });
    // Apple mode keeps the owner's first-audio limit (from when the job started) while Apple may still take the reply;
    // once the reply was heard in Qwen, a later sentence gets the wait-mode bound from when it is due, and a miss is shown
    // as text rather than switching voices.
    const bound = f.whenNotReady === 'wait' ? (firstOfReply ? f.waitMs : Math.max(f.firstAudioMs, f.waitMs)) : appleAllowed ? f.firstAudioMs : Math.max(f.firstAudioMs, f.waitMs);
    const deadline = appleAllowed ? (job.at ?? dueAt) + f.firstAudioMs : dueAt + bound;
    const startReceipt = () => noteReceipt(job, { purpose: 'live', ...(reused ? { prefetched: true } : {}), dueAtMs: job.info?.receipt ? dueAt - job.info.receipt.enqueuedAt : null, deadlineMs: bound, firstOfReply, ...(!firstOfReply ? { replyHeardBefore: heardInQwen } : {}), whenNotReady: f.whenNotReady });
    startReceipt(); setTimeout(startReceipt, 0);   // the receipt exists once the job's plan resolved (one tick for a fresh job)
    /* v6.8.8.2 Gate C (C5). Cause (Ty's 11-24 Pocket receipt: the first reply fell back to the Apple voice, "queued 1.5 s",
       slowPhase waiting-for-worker): the limit is counted from the job's start, and at a session start the Pocket worker is
       busy with the acknowledgment lines' warm-up (ackWarmLoop), which yields to a reply only at its next audio chunk
       (cancelGranularity "chunk"), the slowest chunk being the first after a load. So the first reply's first sentence
       could spend its whole limit queued behind LocAI's own background work. For the session's first reply only, the
       limit now counts from when the worker takes the sentence, while it waits in the queue, never beyond the first
       reply's warm wait (FIRST_REPLY_WARM_WAIT_MS from when it was due). Later sentences keep the limit as it was. */
    const firstOfSession = isPocket && appleAllowed && firstOfReply && sessionFirstReply?.rid === rid;
    const limitAt = () => {
      if (!firstOfSession) return deadline;
      const r = job.info?.receipt, cap = dueAt + FIRST_REPLY_WARM_WAIT_MS;
      if (r?.outcome === 'queued') return Math.max(deadline, Math.min(cap, now() + f.firstAudioMs));
      if (Number.isFinite(r?.dispatchedAt)) return Math.max(deadline, Math.min(cap, r.dispatchedAt + f.firstAudioMs));
      return deadline;
    };
    while (!job.chunks.length && !job.done) {
      const left = limitAt() - now();
      if (left <= 0) break;
      const woke = await waitFor(firstOfSession ? Math.min(left, 100) : left);   // the first reply re-reads the queue every 100 ms
      if (!woke && !firstOfSession) break;
    }
    if (firstOfSession && job.info?.receipt?.queueWaitMs > 0) noteReceipt(job, { firstReplyQueuedMs: job.info.receipt.queueWaitMs, deadlineFrom: 'worker-start' });
    if (job.ac.signal.aborted) return;
    if (!job.chunks.length) {
      if (job.error && job.error.code === 'cancelled') return;
      // v6.8.6.6 Gate 1c: where the time went when the first audio missed its limit: still waiting for the worker (another
      // sentence or job ahead of it), or synthesizing. The limit is counted from when the job started (Apple may still
      // take the reply), which includes any wait for the worker; both are on the receipt for the owner to judge.
      if (!job.done && !job.error) { const r = job.info?.receipt; noteReceipt(job, { slowPhase: !r || r.outcome === 'queued' ? 'waiting-for-worker' : 'synthesizing', deadlineFrom: appleAllowed ? 'job-start' : 'due' }); noteTimings(job, dueAt); }
      return fallback(job.error ? job.error.code ?? 'synthesis-failed' : job.done ? 'no-audio' : 'slow-first-audio', job.error?.message ?? (job.done ? undefined : `no audio within ${bound} ms (${describeJob(job)})`));
    }
    noteReceipt(job, { audioReadyMs: now() - dueAt, spokenBy: engine });
    // Checkpoint A (C6): where this sentence's start went, as numbers, for the turn record (first sentences are kept).
    { const r = job.info?.receipt ?? {}; deliver({ type: 'ttsTiming', utteranceId: f.utteranceId, replyId: f.replyId ?? null, audioReadyMs: now() - dueAt, queueWaitMs: Number.isFinite(r.queueWaitMs) ? r.queueWaitMs : null,
      qwenWriting: r.qwenChatActiveAtStart === true, prefetched: reused === true, at: now() }); }
    let sent = 0;
    if (f.replyId) { heardReplies.add(f.replyId); while (heardReplies.size > 50) heardReplies.delete(heardReplies.values().next().value); }
    const speedField = f.speed ? { speed: f.speed } : {};
    try {
      for (;;) {
        while (sent < job.chunks.length && !job.ac.signal.aborted) { if (isStopped(f.replyId)) { noteReceipt(job, { chunksAfterStop: (job.info?.receipt?.chunksAfterStop ?? 0) + 1 }); break; } const c = job.chunks[sent++]; await voiceInvoke('playAudio', { ...meta, ...speedField, seq: sent, sampleRate: c.sampleRate, pcm16: c.pcm16, last: false }); if (sent === 1) { noteReceipt(job, { playAckMs: now() - dueAt }); noteTimings(job, dueAt); } }
        if (job.done || job.ac.signal.aborted) break;
        await waitFor(60_000);
        if (job.ac.signal.aborted && !job.done) break;
      }
      if (job.ac.signal.aborted) return;
      if (job.error && job.error.code !== 'cancelled') {
        job.replacing = true;
        await voiceInvoke('playAudio', { ...meta, seq: sent + 1, last: true, failed: true });
        job.replacing = false;
        noteReceipt(job, { held: 'failed-mid-sentence' });
        if (!isPocket && f.whenNotReady === 'wait') deliver({ type: 'ttsHeld', utteranceId: f.utteranceId, voiceId: f.voiceId, replyId: f.replyId ?? null, reason: 'failed-mid-sentence', detail: String(job.error.message ?? '').slice(0, 200), at: now() });
        else await fallback('failed-mid-sentence', job.error.message);
      } else {
        await voiceInvoke('playAudio', { ...meta, seq: sent + 1, last: true, ...(job.metrics ? { metrics: { ttfaMs: job.metrics.ttfaMs ?? null, rtf: job.metrics.rtf ?? null } } : {}) });
      }
    } catch (e) { deliver({ type: 'error', code: 'play-audio', message: `LocAI Voice could not play the generated audio: ${e.message}`, utteranceId: f.utteranceId, at: now() }); }
    finally { jobs.delete(job.id); }
  }
  /* ── v6.8.7.4 D1.2 — the acknowledgment lines, kept in TAI's Pocket voice ─────────────────────────────────────────
     Synthesised once per voice through the same Pocket synthesis a reply's sentence uses (same voice; speed is applied at
     playback, as for a reply), one line at a time and only while no reply is being synthesised or played: a reply's job
     starting cancels the line in progress, which is tried again afterwards. Kept in memory for the current voice only;
     another voice, or LocAI Voice stopping, drops it. Nothing is downloaded, deleted or replaced (house rule 5). */
  const ACK_WARM_GIVE_UP_MS = 120_000;
  let ack = null;   // { voiceId, lines: Map<text, chunks>, pending: text[], current: AbortController | null }
  const ackBusy = () => jobs.size > 0 || heldJobs.size > 0 || activeSpeaks.size > 0;
  function ackYield() { const c = ack?.current; if (c && !c.signal.aborted) c.abort('yield-to-reply'); }
  function ackDrop() { ackYield(); ack = null; }
  function ackPrepare(f) {
    if (ack?.voiceId !== f.voiceId) { ackDrop(); ack = { voiceId: f.voiceId, lines: new Map(), pending: [], current: null, failures: 0 }; }
    const state = ack, ready = f.lines.filter(l => state.lines.has(l));
    const fresh = f.lines.filter(l => !state.lines.has(l) && !state.pending.includes(l));
    const idle = !state.pending.length;
    state.pending.push(...fresh);
    if (idle && state.pending.length) void ackWarmLoop(state);
    return { ready, pending: [...state.pending] };
  }
  async function ackWarmLoop(state) {
    const pause = (ms) => new Promise(r => { const t = setTimeout(r, ms); t.unref?.(); });
    const started = now();
    while (ack === state && state.pending.length) {
      // Only when the voice is loaded and nothing of a reply is being synthesised or played.
      if (ackBusy() || !pocket.isWarm(state.voiceId)) { if (now() - started > ACK_WARM_GIVE_UP_MS && !pocket.isWarm(state.voiceId)) { state.pending.length = 0; return; } await pause(150); continue; }
      const text = state.pending[0], ac = new AbortController(), chunks = [];
      state.current = ac;
      let failed = null;
      try { await pocket.synthesize({ voiceId: state.voiceId, text }, c => { chunks.push(c); if (ackBusy()) ac.abort('yield-to-reply'); }, ac.signal, { purpose: 'acknowledgment' }); }
      catch (e) { failed = e; }
      state.current = null;
      if (ack !== state) return;
      if (ac.signal.aborted) { await pause(150); continue; }   // yielded to a reply: tried again once it is done
      if (failed || !chunks.length) { if (++state.failures > 8) { state.pending.length = 0; return; } state.pending.push(state.pending.shift()); await pause(500); continue; }
      state.pending.shift(); state.lines.set(text, chunks);
      deliver({ type: 'ackReady', voiceId: state.voiceId, text, at: now() });
    }
  }
  /** Replay a kept line as one sentence of the reply `replyId`: the same playAudio hand-off as a reply's sentence, so
   *  LocAI Voice reports it (ttsStarted/ttsEnded), treats it as TAI speaking, and Stop or talking over it stops it. */
  /* Checkpoint A (C7): the launcher's own count of what it replayed (numbers only): how many lines, and how many were the
     same line as the one before. The page's record of an acknowledgment is checked against this. */
  const ackStats = { asked: 0, played: 0, notHeld: 0, repeats: 0, lastText: null };
  const ackHeld = (f) => (ack?.voiceId === f.voiceId ? ack.lines.has(f.text) : false);
  async function ackSpeak(f) {
    const chunks = ack?.voiceId === f.voiceId ? ack.lines.get(f.text) : null;
    if (!chunks) return false;
    if (isStopped(f.replyId)) return true;
    const meta = { utteranceId: f.utteranceId, text: f.text, engine: 'pocket', ...(f.replyId ? { replyId: f.replyId } : {}), ...(f.speed ? { speed: f.speed } : {}) };
    if (f.replyId) activeSpeaks.add(f.replyId);
    try {
      let sent = 0;
      for (const c of chunks) { if (isStopped(f.replyId)) return true; await voiceInvoke('playAudio', { ...meta, seq: ++sent, sampleRate: c.sampleRate, pcm16: c.pcm16, last: false }); }
      if (!isStopped(f.replyId)) await voiceInvoke('playAudio', { ...meta, seq: sent + 1, last: true });
    } catch (e) { deliver({ type: 'error', code: 'play-audio', message: `LocAI Voice could not play the acknowledgment: ${e.message}`, utteranceId: f.utteranceId, at: now() }); }
    finally { if (f.replyId) activeSpeaks.delete(f.replyId); }
    return true;
  }
  /** Where a job was when its sentence's deadline passed (queued behind other work, loading, generating). No text. */
  function describeJob(job) {
    const r = job.info?.receipt;
    if (!r) return 'not queued yet';
    if (r.outcome === 'queued') return `queued behind ${r.jobsAhead} job${r.jobsAhead === 1 ? '' : 's'} for ${now() - r.enqueuedAt} ms`;
    return `waited ${r.queueWaitMs ?? 0} ms in the queue, running ${now() - (r.dispatchedAt ?? now())} ms${r.qwenChatActiveAtStart ? ', Qwen chat generating' : ''}`;
  }
  /* v6.8.8.4 A1 — LocAI Voice's turn event log (times and counts, no words or audio). Its ring ends with its process,
     so the launcher pulls it before each capture and before LocAI Voice stops, and keeps its own bounded copy; a session
     export reads its window from here. It is never posted. `seq` restarts at 0 when LocAI Voice restarts. */
  const VOICE_LOG_MAX = 4000;
  const voiceLog = { rows: [], lastSeq: 0, dropped: 0, nativeDropped: 0 };
  async function pullVoiceLog() {
    if (native.supervisor.status().apps.voice.state !== 'ready') return false;
    const r = await native.supervisor.invoke('voice', 'voice', 'voiceLog', { afterSeq: voiceLog.lastSeq }, { deadlineMs: 2000, launch: false, record: false }).then(x => x.result).catch(() => null);
    if (!r || !Array.isArray(r.events)) return false;
    if (Number.isFinite(r.seq) && r.seq < voiceLog.lastSeq) {   // LocAI Voice restarted: its numbering began again
      voiceLog.lastSeq = 0;
      return pullVoiceLog();
    }
    for (const e of r.events) if (e && typeof e === 'object' && Number.isFinite(e.at)) voiceLog.rows.push(e);
    if (Number.isFinite(r.seq)) voiceLog.lastSeq = r.seq;
    if (Number.isFinite(r.dropped)) voiceLog.nativeDropped = r.dropped;
    if (voiceLog.rows.length > VOICE_LOG_MAX) { voiceLog.dropped += voiceLog.rows.length - VOICE_LOG_MAX; voiceLog.rows.splice(0, voiceLog.rows.length - VOICE_LOG_MAX); }
    return true;
  }
  async function readVoiceLog(from, to) {
    const live = await pullVoiceLog();
    const rows = voiceLog.rows.filter(e => e.at >= from && e.at <= to);
    return { voiceRunning: live, events: rows, kept: voiceLog.rows.length, dropped: voiceLog.dropped, keptFrom: voiceLog.rows[0]?.at ?? null,
      basis: "LocAI Voice's turn events with times and counts, kept by the launcher since LocAI started; no words or audio" };
  }
  async function retain({ ambient }) {
    await pullVoiceLog();
    const l = await liveStats(); if (!l) return;
    addInto(retained.bargeIn, l.bargeIn); if (ambient) addInto(retained.ambient, l.ambient);
    addInto(retained.bargeInByMode[captureMode ?? 'unlabelled'] ??= {}, l.bargeIn);
  }
  async function retainedStats() {
    const l = await liveStats(), out = { since: retained.since, voiceRunning: !!l, bargeIn: { ...retained.bargeIn }, ambient: { ...retained.ambient }, voiceProcessing: lastVoiceProcessing, playbackRoute: lastPlaybackRoute, playbackRoutes: { ...routeStarts }, routeRefused: lastRouteRefusal, generatedFallbacks: { ...genFallbacks }, acknowledgments: { asked: ackStats.asked, played: ackStats.played, notHeld: ackStats.notHeld, repeats: ackStats.repeats },
      bargeInByMode: Object.fromEntries(Object.entries(retained.bargeInByMode).map(([m, c]) => [m, { ...c }])), basis: 'scalar counts from LocAI Voice since LocAI started; no words or audio' };
    if (l) { addInto(out.bargeIn, l.bargeIn); addInto(out.ambient, l.ambient); addInto(out.bargeInByMode[captureMode ?? 'unlabelled'] ??= {}, l.bargeIn); }
    return out;
  }
  /* v6.8.5 voice closure — TAI Tuning. The launcher holds the owner's values: ACTIVE (what LocAI Voice should use now),
     PREVIOUS (what Revert returns to) and SAVED (the calibration file, loaded at start and used until the owner applies
     something else). LocAI Voice receives the active set before every capture (so a restarted LocAI Voice gets it back)
     and on each Apply; it applies them at its own safe boundary and reports what it uses. Nothing here starts LocAI
     Voice, opens the microphone, changes the device or touches consent; values outside the allowlist are refused. */
  let calibration = null, tuning = null;
  /* v6.8.5.1 #57 — the owner's saved look for TAI, beside the calibration (same pattern: one versioned file, written only on
     "Save appearance", previous save kept). Presentation only; reading it starts nothing. */
  let appearance = null;
  const appearanceStore = () => (appearance ??= createAppearanceStore({ dir: envValue('LOCAI_TAI_PREFERENCES_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-preferences-')) : appearanceDirFor(selfRoot)) }));
  // v6.8.7.1 D6 — the Gallery PIN record (salted PBKDF2 hash from the app; a privacy screen, not encryption).
  let galleryPin = null;
  const galleryPinStore = () => (galleryPin ??= createGalleryPinStore({ file: envValue('LOCAI_TAI_PREFERENCES_DIR') ? join(envValue('LOCAI_TAI_PREFERENCES_DIR'), 'gallery-pin.json') : native.mode === 'fixture' ? join(mkdtempSync(join(tmpdir(), 'locai-gallery-pin-')), 'gallery-pin.json') : galleryPinFileFor(selfRoot) }));
  function changeGalleryPin(body) {
    // Removing or changing the PIN needs the current one (its derived hash); `npm run gallery:reset-pin` is the way back.
    const current = galleryPinStore().load();
    if ((body?.action === 'clear' || body?.action === 'set') && current.configured && body?.currentHash !== current.hash) return { code: 403, body: { error: 'Enter the current PIN first.', code: 'pin-mismatch' } };
    if (body?.action === 'clear') return { code: 200, body: galleryPinStore().clear() };
    if (body?.action === 'set') { const r = galleryPinStore().save(body.record); return r.ok ? { code: 200, body: r } : { code: 422, body: { error: r.error } }; }
    return { code: 400, body: { error: 'Unknown Gallery PIN action.' } };
  }
  function changeAppearance(body) {
    const store = appearanceStore();
    if (body?.action === 'save') { const r = store.save(body.appearance, { appVersion: typeof body.appVersion === 'string' ? body.appVersion.slice(0, 40) : null }); return r.ok ? { code: 200, body: r } : { code: 422, body: { error: r.error } }; }
    if (body?.action === 'restore-previous') { const r = store.restorePrevious(); return r.ok ? { code: 200, body: r } : { code: 409, body: { error: r.error } }; }
    return { code: 400, body: { error: 'Unknown appearance action.' } };
  }
  const calibrationStore = () => (calibration ??= createCalibrationStore({ dir: envValue('LOCAI_TAI_CALIBRATION_DIR') || (native.mode === 'fixture' ? mkdtempSync(join(tmpdir(), 'locai-tai-calibration-')) : calibrationDirFor(selfRoot)) }));
  const tuningState = () => (tuning ??= (() => { const saved = calibrationStore().load(); return { saved, active: { ...saved.values }, source: saved.source === 'saved' ? 'saved' : 'defaults', previous: null, previousSource: null, changedAt: null }; })());
  const voiceReady = () => voicePath === 'broker' && native.supervisor.status().apps.voice.state === 'ready';
  async function pushTuning() {
    if (!voiceReady()) return { pushed: false, native: null };
    try { return { pushed: true, native: (await native.supervisor.invoke('voice', 'voice', 'tuning', { values: tuningState().active }, { deadlineMs: 3000, launch: false })).result }; }
    catch (e) { return { pushed: false, native: null, nativeError: String(e?.message ?? e).slice(0, 300) }; }
  }
  /* v6.9 session 6 (B1). Cause (Ty's calibration export of 12-30: saved 1,400 / 2,200 ms, in use 900 / 1,600, `appliedRevision` 0): his saved values reached LocAI Voice in one
     place only, as a conversation at the Mac began. Started for his iPhone (remote/link-voice.mjs), for "Hey TIA", for a sentence of hers, or again after a crash, it
     ran on its own defaults, and cut him off at them. They belong to LocAI Voice's start, so they are given there: once for every process of it, before anything is
     asked of it (tai-native/services.mjs `onReady`), and read back: it must say that it uses them. */
  let setUp = { pid: null, ok: false, at: 0, said: null, done: null };
  const usesOurs = (n) => !!n && Number(n.appliedRevision) >= 1 && sameVoiceTuning(n.effective, tuningState().active);
  function voiceSetUp() {
    const v = voicePath === 'broker' ? native.supervisor.status().apps.voice : null;
    if (v?.state !== 'ready') return Promise.resolve(null);
    if (setUp.done && setUp.pid === v.pid && (setUp.ok || !setUp.settled || now() - setUp.at < 2000)) return setUp.done;
    const mine = setUp = { pid: v.pid, ok: false, at: now(), said: null, settled: false, done: null };
    mine.done = (async () => {
      let r = await pushTuning();
      if (!usesOurs(r.native)) r = r.pushed ? { ...r, native: (await readTuning()).native } : await pushTuning();
      mine.ok = usesOurs(r.native); mine.settled = true; mine.said = r.native ? { appliedRevision: r.native.appliedRevision, pending: !!r.native.pending } : null;
      if (!mine.ok) log(`[tai-speech] LocAI Voice did not take his calibration at its start (${r.nativeError ?? r.native?.pendingReason ?? 'no answer'}); it is given again before it next listens`);
      return mine.ok;
    })().catch(() => { mine.settled = true; return false; });
    return mine.done;
  }
  /** Before his iPhone's sound begins: his calibration and his Smart Turn switch, as at the start of a conversation at the Mac. */
  async function voiceForPhone() {
    await voiceSetUp(); await pushSmartTurn();
    if (smartTurn.state().enabled && !smartTurn.state().available) void smartTurn.ensure().then(pushSmartTurn, () => undefined);
  }
  async function readTuning(extra = {}) {
    const t = tuningState();
    let nativeState = extra.native ?? null, nativeError = extra.nativeError ?? null;
    if (!nativeState && !nativeError && voiceReady()) {
      try { nativeState = (await native.supervisor.invoke('voice', 'voice', 'tuning', {}, { deadlineMs: 2000, launch: false, record: false })).result; } catch (e) { nativeError = String(e?.message ?? e).slice(0, 300); }
    }
    return { path: voicePath, voiceRunning: voiceReady(), active: { ...t.active }, activeHash: voiceTuningHash(t.active), source: t.source, changedAt: t.changedAt,
      previous: t.previous ? { ...t.previous } : null, previousSource: t.previousSource,
      saved: { source: t.saved.source, savedAt: t.saved.savedAt ?? null, hash: t.saved.source === 'saved' ? t.saved.hash : null, values: t.saved.source === 'saved' ? { ...t.saved.values } : null, note: t.saved.note ?? null },
      activeIsSaved: t.saved.source === 'saved' && sameVoiceTuning(t.active, t.saved.values), activeIsDefault: sameVoiceTuning(t.active, VOICE_TUNING_DEFAULTS),
      defaults: { ...VOICE_TUNING_DEFAULTS }, parameters: VOICE_TUNING_PARAMETERS, native: nativeState, nativeError, /** v6.9 s6 (B1): did this LocAI Voice take them as it started */ atStart: setUp.pid ? { ok: setUp.ok, at: setUp.at, ...(setUp.said ?? {}) } : null, ...(extra.pushed != null ? { pushed: extra.pushed } : {}),
      basis: 'TIA Tuning values for LocAI Voice; scalars only. Changing them never restarts capture or changes the microphone.' };
  }
  async function changeTuning(body) {
    if (voicePath !== 'broker') return { code: 409, body: { error: 'TIA Tuning needs LocAI Voice; the legacy speech helper (LOCAI_TAI_VOICE_PATH=legacy) keeps its fixed v6.8.3 values for comparison.' } };
    const t = tuningState(), action = String(body?.action ?? '');
    const set = (values, source) => { t.previous = { ...t.active }; t.previousSource = t.source; t.active = { ...values }; t.source = source; t.changedAt = now(); };
    if (action === 'apply') {
      const v = validateVoiceTuning(body?.values ?? null, t.active);
      if (!v.ok) return { code: 422, body: { error: v.errors.join('; '), errors: v.errors } };
      if (!sameVoiceTuning(v.values, t.active)) set(v.values, t.saved.source === 'saved' && sameVoiceTuning(v.values, t.saved.values) ? 'saved' : sameVoiceTuning(v.values, VOICE_TUNING_DEFAULTS) ? 'defaults' : 'applied');
    } else if (action === 'revert') {
      if (!t.previous) return { code: 409, body: { error: 'Nothing to revert: no change was applied in this LocAI session.' } };
      const back = t.previous, backSource = t.previousSource;
      t.previous = null; t.previousSource = null; t.active = { ...back }; t.source = backSource ?? 'applied'; t.changedAt = now();
    } else if (action === 'defaults') {
      if (!sameVoiceTuning(t.active, VOICE_TUNING_DEFAULTS)) set(VOICE_TUNING_DEFAULTS, 'defaults');
    } else if (action === 'save') {
      const r = calibrationStore().save(t.active, { voiceBuild: native.supervisor.status().apps?.voice?.hello?.build ?? null, note: typeof body?.note === 'string' ? body.note : '' });
      if (!r.ok) return { code: 422, body: { error: r.errors.join('; ') } };
      t.saved = r; t.source = 'saved';
      return { code: 200, body: await readTuning() };
    } else return { code: 422, body: { error: 'action must be apply, revert, defaults or save.' } };
    return { code: 200, body: await readTuning(await pushTuning()) };
  }
  async function readLevels() {
    if (voicePath !== 'broker') return { path: 'legacy', voiceRunning: false, capturing: false, note: 'The legacy speech helper reports no levels.' };
    if (!voiceReady()) return { path: 'broker', voiceRunning: false, capturing: false, note: 'LocAI Voice is not running. Start a local voice session to see live levels.' };
    try { return { path: 'broker', voiceRunning: true, ...(await native.supervisor.invoke('voice', 'voice', 'levels', {}, { deadlineMs: 1500, launch: false, record: false })).result }; }
    catch (e) { return { path: 'broker', voiceRunning: true, capturing: false, error: String(e?.message ?? e).slice(0, 300) }; }
  }

  const broker = {
    status() {
      const n = native.status(), v = n.apps.voice, fresh = n.build.voice.freshness;
      return { state: v.state === 'ready' ? 'running' : n.building || brokerStarting ? 'building' : v.state === 'failed' || brokerError ? 'failed' : 'stopped', owned: v.state === 'ready', pid: v.pid,
        runtime: native.mode === 'fixture' ? 'fixture-broker' : 'apple-speech-broker', path: 'broker', binary: bundlePath(selfRoot, 'voice'),
        built: fresh === 'fresh', freshness: fresh, building: n.building, buildLog: n.lastBuild?.apps?.voice?.error ? [n.lastBuild.apps.voice.error] : [], subscribed: !!subscriber,
        lastError: brokerError || v.lastError || null, faults: faults.slice(-5), identity: 'local.locai.voice', lastExit: lastVoiceExit, silences: v.silences ?? [],   // s7 (V2)
        buildHint: fresh === 'fresh' ? null : platform !== 'darwin' ? 'LocAI Voice builds only on macOS.' : 'Starting Local Apple voice builds and caches LocAI Voice once (about a minute).' };
    },
    launch() {
      const n = native.status();
      if (n.apps.voice.state === 'ready') return { code: 200, body: { ok: true, already: true } };
      if (n.building || brokerStarting) return { code: 202, body: { ok: true, building: n.building } };
      if (platform !== 'darwin' && native.mode !== 'fixture') return { code: 424, body: { error: 'LocAI Voice builds only on macOS; nothing was downloaded.' } };
      brokerError = ''; backlog.length = 0;
      const needsBuild = n.build.voice.freshness !== 'fresh';
      brokerStarting = native.ready('voice')
        .then(() => log('[tai-speech] LocAI Voice ready through the native broker'))
        .catch((e) => { brokerError = `LocAI Voice could not start: ${e.message}`; deliver({ type: 'error', code: e.code ?? 'broker-unavailable', message: brokerError, at: now() }); })
        .finally(() => { brokerStarting = null; });
      return { code: 202, body: needsBuild ? { ok: true, building: true, reason: n.build.voice.freshness } : { ok: true, runtime: 'apple-speech-broker', path: 'broker' } };
    },
    async command(body) {
      const verb = String(body?.cmd ?? '');
      if (verb === 'ackPrepare' || verb === 'ackSpeak') {   // v6.8.7.4 D1.2
        let f; try { f = VERBS[verb](body); } catch (e) { return { code: 422, body: { error: e.message } }; }
        if (brokerStarting) await brokerStarting;
        if (native.supervisor.status().apps.voice.state !== 'ready') return { code: 409, body: { error: 'LocAI Voice is not running. Start the session again.' } };
        if (verb === 'ackPrepare') return { code: 200, body: { ok: true, ...ackPrepare(f) } };
        ackStats.asked++;
        if (!ackHeld(f)) { ackStats.notHeld++; return { code: 409, body: { error: 'That line is not ready in this voice.', code: 'not-ready' } }; }
        const repeat = ackStats.lastText === f.text;
        ackStats.played++; if (repeat) ackStats.repeats++; ackStats.lastText = f.text;
        void ackSpeak(f);
        return { code: 202, body: { ok: true, repeat } };
      }
      if (verb === 'speakGenerated' || verb === 'ttsPrefetch') {
        let f; try { f = VERBS[verb](body); } catch (e) { return { code: 422, body: { error: e.message } }; }
        if (brokerStarting) await brokerStarting;
        if (native.supervisor.status().apps.voice.state !== 'ready') return { code: 409, body: { error: 'LocAI Voice is not running. Start the session again.' } };
        if (isStopped(f.replyId)) return { code: 202, body: { ok: true, skipped: 'stopped' } };   // the owner stopped this reply
        if (verb === 'ttsPrefetch') { if (!isPocketVoiceId(f.voiceId)) return { code: 202, body: { ok: true, skipped: 'qwen-retired' } }; prefetch(f); return { code: 202, body: { ok: true } }; }
        void speakGenerated(f);
        return { code: 202, body: { ok: true } };
      }
      if (verb === 'interrupt' || verb === 'stop') abortGenerated(verb);
      // Checkpoint V: a finished reply's prefetched sentences that were never claimed are stale; cancel them.
      if (verb === 'replyEnd' && typeof body?.replyId === 'string') { markEnded(body.replyId); abortReplyJobs(r => r === body.replyId, 'reply-ended'); }
      const buildFields = VERBS[verb] ?? (native.mode === 'fixture' && verb === 'simulate' ? (c) => ({ text: String(c.text ?? '').slice(0, 400), ...(c.music === true ? { music: true } : {}), ...(c.quiet === true ? { quiet: true } : {}), ...(Number.isFinite(c.holdMs) ? { holdMs: Math.max(0, Math.min(20000, Number(c.holdMs))) } : {}), ...(c.deviceLost === true ? { deviceLost: true } : {}),
        /* v6.8.6.1 Gate A (fixture only): scribe partials and a wordless stretch of input (seconds) for the gap rule. */
        ...(c.partial === true ? { partial: true } : {}), ...(Number.isFinite(c.gapSec) ? { gapSec: Math.max(0, Math.min(3600, Number(c.gapSec))) } : {}) }) : null);
      if (!buildFields) return { code: 422, body: { error: `Unsupported speech verb "${verb.slice(0, 40)}".` } };
      let fields;
      try { fields = buildFields(body); } catch (e) { return { code: 422, body: { error: e.message } }; }
      if (brokerStarting) await brokerStarting;
      if (native.supervisor.status().apps.voice.state !== 'ready') return { code: 409, body: { error: 'LocAI Voice is not running. Start the session again.' } };
      // v6.8.5 M9: ambient capture only while the owner's ambient-listening consent is armed; its end stops the capture.
      const ambientStart = verb === 'start' && !!fields.ambient;
      if (verb === 'start' && !ambientStart) { clearAmbient(); voiceLive = true; sessionFirstReply = { rid: null }; evals.yieldToVoice(); sleep?.conversationStarted(); }
      if (verb === 'stop') voiceLive = false;   // a live session's capture is never stopped by an ambient consent ending
      if (verb === 'start') { await retain({ ambient: false }); captureMode = CAPTURE_MODES.has(body?.mode) ? body.mode : null; }
      // v6.8.8.4 A4: the Smart Turn trial (off by default) is on only while Ty's switch file exists (npm run turn:trial -- on).
      if (verb === 'start' && !ambientStart) { const dir = join(selfRoot, '.locai', 'tai', 'turn-trial'); await native.supervisor.invoke('voice', 'voice', 'turnTrial', existsSync(join(dir, 'enabled')) ? { enabled: true, dir } : { enabled: false }, { deadlineMs: 2000, launch: false, record: false }).catch(() => null); }   // LocAI Voice resets its barge-in counters at each capture
      if (verb === 'start') { await voiceSetUp(); if (!usesOurs((await readTuning()).native)) await pushTuning(); }   // TAI Tuning: given at its start (B1); anything else in use than his values is put right here
      // Gate C1: Ty's Smart Turn switch, at each capture start. The model loads in the background the first time (the start
      // never waits on it); LocAI Voice is told again once it is ready, and closes as before until then.
      if (verb === 'start' && !ambientStart) await pushTurnClips();   // s8 (A3): his switch, at each capture start
      if (verb === 'start' && !ambientStart) { await pushSmartTurn(); if (smartTurn.state().enabled && !smartTurn.state().available) void smartTurn.ensure().then(pushSmartTurn, () => undefined); }
      if (ambientStart) {
        const a = native.consent.authorize('voice', 'start', fields, null);
        if (!a.ok) return { code: 403, body: { error: a.error, code: a.code } };
        const until = native.consent.expiresAt('ambient-listening');
        fields.maxSeconds = Math.max(10, Math.min(1800, Math.ceil(((until ?? now() + 1800000) - now()) / 1000)));
        a.consume();
      }
      if (verb === 'scribeStart') { await retain({ ambient: false }); captureMode = null; }   // scribing is never a live capture; an armed ambient capture makes LocAI Voice refuse it (one capture at a time)
      try {
        const out = await native.supervisor.invoke('voice', 'voice', verb, fields, { deadlineMs: 5000 });
        if (ambientStart) armAmbientTimer(); else if (verb === 'stop') clearAmbient();
        // K4 (round 3): the call's own times (numbers only), so the page can say where a LocAI Voice operation spent them.
        const rc = out?.receipt, num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : undefined);
        const receipt = rc ? Object.fromEntries(Object.entries({ ms: num(rc.ms), queuedMs: num(rc.queuedMs), roundTripMs: num(rc.roundTripMs) }).filter(([, v]) => v !== undefined)) : null;
        return { code: 202, body: { ok: true, ...(verb === 'scribeStatus' ? { status: out?.result ?? null } : {}), ...(receipt && Object.keys(receipt).length ? { receipt } : {}) } };
      }
      catch (e) { return { code: e.code === 'invalid' || e.code === 'bad-speak' ? 422 : 409, body: { error: e.message, code: e.code } }; }
    },
    async stop() {
      abortGenerated('stop'); ackDrop();
      if (native.supervisor.status().apps.voice.state !== 'ready') return { code: 200, body: { ok: true, stopped: false, note: 'LocAI Voice is not running.' } };
      await retain({ ambient: true }); captureMode = null;
      voiceWasReady = false;
      await native.supervisor.stop('voice');
      return { code: 200, body: { ok: true, stopped: true, note: 'LocAI Voice stopped; the microphone is released.' } };
    },
  };

  function status() {
    if (voicePath === 'broker') return broker.status();
    const fresh = freshness();
    return { state: helper ? 'running' : building ? 'building' : lastError ? 'failed' : 'stopped', owned: !!helper, pid: helper?.pid ?? null, runtime: fixture ? 'fixture' : 'apple-speech', path: 'legacy', binary,
      built: fresh === 'fresh', freshness: fresh, building: !!building, buildLog: buildLog.slice(-12), subscribed: !!subscriber, lastError: lastError || null, faults: faults.slice(-5),
      buildHint: fresh === 'fresh' ? null : platform !== 'darwin' ? 'The Apple speech helper builds only on macOS.' : 'Starting Local Apple voice builds and caches the helper once (about a minute).' };
  }

  function launch() {
    if (voicePath === 'broker') return broker.launch();
    if (helper) return { code: 200, body: { ok: true, already: true } };
    if (building) return { code: 202, body: { ok: true, building: true } };
    if (!fixture && freshness() !== 'fresh') {
      if (platform !== 'darwin') return { code: 424, body: { error: 'The Apple speech helper builds only on macOS; nothing was downloaded.' } };
      void startBuild();                                    // owner-started session only; reused on every later launch
      return { code: 202, body: { ok: true, building: true, reason: freshness() } };
    }
    lastError = ''; backlog.length = 0;
    const [exe, args] = fixture ? [process.execPath, [binary]] : [binary, []];
    try { helper = spawnImpl(exe, args, { cwd: selfRoot, stdio: ['pipe', 'pipe', 'pipe'], env: { PATH: process.env.PATH, HOME: process.env.HOME } }); }
    catch (e) { lastError = String(e?.message || e); helper = null; return { code: 500, body: { error: lastError } }; }
    const mine = helper;
    /* Error owners attached at creation, before any write can race the child's exit. */
    mine.on('error', (e) => { fault('helper-process', e); if (helper === mine) { helper = null; lastError = `Speech helper failed to run (${e?.code ?? 'error'})`; } });
    mine.stdin?.on('error', (e) => fault('helper-stdin', e));
    mine.stdout?.on('error', (e) => fault('helper-stdout', e));
    mine.stderr?.on('error', (e) => fault('helper-stderr', e));
    createInterface({ input: mine.stdout }).on('line', (line) => { try { deliver(JSON.parse(line)); } catch { /* helper wrote a non-JSON line; ignored */ } });
    mine.stderr?.on('data', (d) => log(`[tai-speech] ${String(d).trim().slice(0, 300)}`));
    mine.on('exit', (code, signal) => {
      if (helper !== mine) return;
      helper = null;
      if (code !== 0) { lastError = `Speech helper exited (${signal ?? code})`; faults.push({ at: now(), kind: 'helper-exit', code: signal ?? code, message: lastError }); if (faults.length > 12) faults.shift(); }
      const at = now();   // v6.8.8.9 s5 (0.1): the legacy helper is the launcher's child, so its code and signal are known
      /* v6.8.8.9 s6 (0.7). Cause (CI runs 50216687923 and 50223756506: three spoken tests never reached "listening" or their
         first answer): session 5 made this event wait for a memory reading, so the exit of a helper LocAI had just stopped
         reached the NEXT conversation's subscriber while that conversation was starting, and its start failed as "LocAI Voice
         exited". An exit LocAI asked for (stop) is LocAI's own (`byLocAI`), and an exit is delivered only while no newer
         helper has been started since: it belongs to the helper that ended, never to the one after it. */
      const byLocAI = stoppedByLocAI.has(mine); stoppedByLocAI.delete(mine);
      void memoryNow().catch(() => null).then((memory) => {
        const c = exitCauseOf({ lastExit: { exitCodeKnown: Number.isInteger(code), exitCode: code ?? -1, exitSignal: signal ? osSignals[signal] ?? 0 : 0, crashReportNewer: byLocAI ? false : signal ? signal !== 'SIGKILL' : code !== 0, uptimeMs: -1, byLocAI }, jetsam: null, memory });
        lastVoiceExit = { at, ...c };
        if (helper && helper !== mine) return;   // a newer helper is running: this exit is not its subscriber's
        deliver({ type: 'helperExited', code, signal, at, exit: lastVoiceExit });
      });
    });
    log(`[tai-speech] started ${fixture ? 'fixture' : 'Apple'} speech helper pid ${mine.pid}`);
    return { code: 202, body: { ok: true, pid: mine.pid, runtime: fixture ? 'fixture' : 'apple-speech' } };
  }

  function command(body) {
    if (voicePath === 'broker') return broker.command(body);
    if (!helper) return { code: 409, body: { error: 'The speech helper is not running.' } };
    const verb = String(body?.cmd ?? '');
    const build = VERBS[verb] ?? (fixture && verb === 'simulate' ? (c) => ({ text: String(c.text ?? '').slice(0, 400) }) : null);
    if (!build) return { code: 422, body: { error: `Unsupported speech verb "${verb.slice(0, 40)}".` } };
    let fields;
    try { fields = build(body); } catch (e) { return { code: 422, body: { error: e.message } }; }
    if (verb === 'replyEnd' || verb === 'interruptionPolicy' || verb === 'turnBoundary') return { code: 202, body: { ok: true, forwarded: false } };
    if (verb === 'speakGenerated' || verb === 'ttsPrefetch' || verb === 'ackPrepare' || verb === 'ackSpeak') return { code: 409, body: { error: 'Qwen3-TTS voices need LocAI Voice; the legacy speech helper does not play generated audio.' } };   // v6.8.3 helper: unchanged comparison path
    if (verb === 'start' && fields.ambient) return { code: 409, body: { error: 'Ambient listening needs LocAI Voice; the legacy speech helper (LOCAI_TAI_VOICE_PATH=legacy) does not have it.' } };
    if (SCRIBE_VERBS.has(verb)) return { code: 409, body: { error: 'Taking minutes needs LocAI Voice; the legacy speech helper (LOCAI_TAI_VOICE_PATH=legacy) does not have it.' } };
    if (!safeWrite(helper.stdin, JSON.stringify({ cmd: verb, ...fields }) + '\n', 'helper-stdin'))
      return { code: 409, body: { error: 'The speech helper is no longer accepting commands (it exited or closed its input). Start the session again.' } };
    return { code: 202, body: { ok: true } };
  }

  /** Installed Apple voices without touching the event stream: start the helper if needed, ask once, wait for the roster. */
  async function listVoices() {
    const l = launch();
    if (l.code >= 400) return { code: l.code, body: l.body };
    for (let waited = 0; status().state === 'building'; waited += 500) {   // first run builds the helper once (about a minute)
      if (waited > 240000) return { code: 504, body: { error: 'Building the speech helper took longer than 4 minutes.' } };
      await new Promise(r => setTimeout(r, 500));
    }
    if (status().state === 'failed') return { code: 503, body: { error: String(status().lastError ?? 'The speech helper is unavailable.') } };
    let tap;
    const got = new Promise((resolve) => { tap = resolve; voiceTaps.add(tap); });
    let timer;
    try {
      const sent = await command({ cmd: 'voices' });
      if (sent.code >= 400) return sent;
      const ev = await Promise.race([got, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timeout')), 8000); })]);
      return { code: 200, body: { ok: true, voices: Array.isArray(ev.voices) ? ev.voices : [] } };
    } catch (e) { return { code: 504, body: { error: e?.message === 'timeout' ? 'The speech helper did not list voices in time.' : String(e?.message ?? e).slice(0, 200) } }; }
    finally { clearTimeout(timer); voiceTaps.delete(tap); }
  }

  async function stop() {
    if (voicePath === 'broker') return broker.stop();
    const mine = helper;
    if (!mine) return { code: 200, body: { ok: true, stopped: false, note: 'No LocAI-started speech helper is running.' } };
    stoppedByLocAI.add(mine);   // s6 (0.7): its exit is LocAI's own stop, never a lost voice
    safeWrite(mine.stdin, JSON.stringify({ cmd: 'shutdown' }) + '\n', 'helper-stdin');
    const exited = await new Promise((r) => { const t = setTimeout(() => r(false), 3000); mine.once('exit', () => { clearTimeout(t); r(true); }); });
    if (!exited) { try { mine.kill('SIGTERM'); } catch { /* gone */ } }
    if (helper === mine) helper = null;
    return { code: 200, body: { ok: true, stopped: true, note: 'Speech helper stopped; the microphone is released.' } };
  }

  /* v6.8.3.1 A-02 — every broker answer names its failure CLASS so the browser never confuses them:
     broker (LocAI refused: purpose/key/rate) · transport (LocAI could not reach xAI) · upstream (xAI answered with an
     error) · malformed (xAI answered with an unrecognized shape). A launcher outage never reaches this code — the
     proxy's own 502 carries no class, and the client reports it as the launcher. The key is never logged or returned. */
  function brokerStatus(hasBrowserKey) {
    const envKey = !!envValue('XAI_API_KEY');
    return { ok: true, kind: 'broker', keySource: envKey ? 'server-env' : hasBrowserKey ? 'loopback-request' : 'none', rateLimitedForMs: Math.max(0, lastMint + 3000 - now()) };
  }
  async function mintSecret(body) {
    const why = egressWhy(); if (why) return { code: 403, body: { kind: 'broker', code: ZERO_EGRESS_CODE, error: `${why} No Grok voice session was started.` } };
    if (now() - lastMint < 3000) return { code: 429, body: { kind: 'broker', error: 'One client secret per 3 s.' } };
    if (body?.purpose !== 'tai-live-session') return { code: 422, body: { kind: 'broker', error: 'Secrets are minted only for an owner-started TIA Live Session.' } };
    const envKey = envValue('XAI_API_KEY');
    const key = envKey || (typeof body.apiKey === 'string' ? body.apiKey.trim() : '');
    if (!key) return { code: 412, body: { kind: 'broker', error: 'No xAI key available. Connect xAI in LocAI or set XAI_API_KEY in .env; nothing was sent.' } };
    const seconds = Number.isInteger(body.expiresSeconds) ? Math.max(30, Math.min(300, body.expiresSeconds)) : 300;
    lastMint = now();
    let r;
    try {
      r = await fetchImpl('https://api.x.ai/v1/realtime/client_secrets', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ expires_after: { seconds } }) });
    } catch (e) {
      return { code: 502, body: { kind: 'transport', error: `LocAI could not reach xAI (${e?.name ?? 'network error'}). Nothing was billed.` } };
    }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return { code: r.status === 401 || r.status === 403 ? r.status : 502, body: { kind: 'upstream', upstreamStatus: r.status, error: `xAI refused the client secret (HTTP ${r.status}).`, providerCode: typeof j?.code === 'string' ? j.code : undefined } };
    const value = typeof j.value === 'string' ? j.value : typeof j.client_secret?.value === 'string' ? j.client_secret.value : null;
    const expiresAt = Number(j.expires_at ?? j.client_secret?.expires_at);
    if (!value || !Number.isFinite(expiresAt)) return { code: 502, body: { kind: 'malformed', error: 'Unrecognized client-secret response shape from xAI; nothing was returned to the browser.' } };
    log(`[tai-xai] minted a ${seconds}s client secret (key source: ${envKey ? 'server .env' : 'loopback request'})`);
    return { code: 200, body: { kind: 'ok', value, expiresAt, requestedSeconds: seconds, keySource: envKey ? 'server-env' : 'loopback-request' } };
  }

  /* v6.8.6.6 Gate 3c — meaning search for the Shelf uses the SAME embedder as TAI's memory: Apple's NaturalLanguage
     sentence vectors through LocAI Senses, under the owner's Language switch (refused when it is off). Nothing is
     downloaded; the text is embedded on this Mac and only numbers come back. At most 32 sentences of 2,000 characters. */
  async function knowingEmbed(req, json) {
    const g = guardRequest(req, { mutating: true }); if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (req.method !== 'POST') { json(405, { error: 'POST required.' }); return true; }
    if (!memoryEmbedder) { json(503, { error: 'Meaning search needs Apple’s language model on macOS.', code: 'embedder-unavailable' }); return true; }
    const { body, error } = await readBoundedJson(req, 96 * 1024); if (error) { json(400, { error }); return true; }
    const sentences = body?.sentences;
    if (!Array.isArray(sentences) || !sentences.length || sentences.length > 32 || !sentences.every(x => typeof x === 'string' && x.length <= 2000)) { json(400, { error: 'Up to 32 texts of at most 2,000 characters.', code: 'invalid' }); return true; }
    try { const out = await memoryEmbedder.embed(sentences); json(200, { vectors: out.vectors, model: out.model }); }
    catch (e) { json(e?.code === 'consent' || e?.code === 'refused' ? 403 : 503, { error: String(e?.message ?? e).slice(0, 200), code: e?.code === 'consent' || e?.code === 'refused' ? 'language-off' : 'embedder-unavailable' }); }
    return true;
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/')) return false;
    if (url.pathname.startsWith('/tai/native/')) return native.handle(url, req, json, res);
    if (url.pathname.startsWith('/tai/retired/')) return backgroundRetired.handle(url, req, json);
    if (url.pathname.startsWith('/tai/activity/')) { try { return await activityStore().handle(url, req, json, res); } catch (e) { json(503, { error: `TIA Activity unavailable: ${e.message}`, code: e.code ?? 'activity-unavailable' }); return true; } }
    if (url.pathname === '/tai/knowing/embed') return knowingEmbed(req, json);
    if (url.pathname.startsWith('/tai/objects/')) { try { return await objectStore().handle(url, req, json, res); } catch (e) { json(503, { error: `Kept objects are unavailable: ${e.message}`, code: 'objects-unavailable' }); return true; } }
    if (url.pathname.startsWith('/tai/store/')) { try { return await taiStore().handle(url, req, json); } catch (e) { json(503, { error: `TIA's store is unavailable: ${e.message}`, code: 'store-unavailable' }); return true; } }
    if (url.pathname.startsWith('/tai/memory/')) { try { if (await memoryNoticing(url, req, json)) return true; return await memoryStore().handle(url, req, json, res); } catch (e) { json(503, { error: `TIA memory unavailable: ${e.message}`, code: e.code ?? 'memory-unavailable' }); return true; } }
    if (url.pathname.startsWith('/tai/tts/')) return tts.handle(url, req, json, readBoundedJson, guardRequest);
    if (url.pathname.startsWith('/tai/voices/')) return voicePreviews.handle(url, req, json);   // v6.8.8.11 s2 (Gate B)
    if (url.pathname.startsWith('/tai/pocket/')) return pocket.handle(url, req, json, readBoundedJson, guardRequest);
    if (url.pathname.startsWith('/tai/pcc/')) return pcc.handle(url, req, json, res);
    if (url.pathname.startsWith('/tai/use/')) return brainUse.handle(url, req, json);   // v6.8.8.9 s2 (Gate F)
    if (url.pathname.startsWith('/tai/docs/')) return docs.handle(url, req, json, res, { guardRequest, readBoundedJson });   // v6.8.8.9 s3 (Gate D1)
    if (url.pathname.startsWith('/tai/evals/')) return evals.handle(url, req, json);
    if (url.pathname.startsWith('/tai/standing/')) return standing.handle(url, req, json);
    /* v6.8.8.3 Gate 0 (G0.3): probe stage g0's dry reads. GET only; numbers and flags, computed from the stores here
       (g0Diagnostics.mjs); nothing is written. */
    if (url.pathname === '/tai/diagnostics/g0') {
      const g = guardRequest(req, { mutating: req.method !== 'GET' });
      if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (req.method !== 'GET') { json(405, { error: 'Read only.' }); return true; }
      const part = url.searchParams.get('part'), t = now();
      try {
        const turns = () => telemetryStore().turns({ limit: 1000 });
        if (part === 'memory-life') {
          const store = memoryStore();
          json(200, { part, metrics: memoryLife({ memories: store.list({ includeDeleted: true, limit: 10_000 }), rows: store.lifeRows(), reports: notice?.reports() ?? [], sleepReasons: SLEEP_REASON_STEPS, now: t }) });
        } else if (part === 'notice-log') {   // v6.8.8.3 Gate E1 (probe stage memory-1)
          json(200, { part, metrics: noticeLogMetrics({ rows: memoryStore().noticeLog({ limit: 200 }), queue: notice?.status() ?? null, now: t }) });
        } else if (part === 'retired') {
          const store = memoryStore();
          json(200, { part, metrics: retiredMetrics({ byReason: store.retiredByReason(), memories: store.list({ includeDeleted: true, limit: 10_000 }) }) });
        } else if (part === 'sleep-learning' || part === 'sleep-watch') {
          if (!sleep) { json(503, { error: 'The sleep pass does not run in fixture mode.', code: 'sleep-off' }); return true; }
          const rows = sleep.diagnosticsRows();
          json(200, { part, metrics: part === 'sleep-learning' ? sleepLearning({ journal: rows.journal, now: t }) : sleepWatch({ changes: rows.changes, turns: turns() }) });
        } else if (part === 'cutoffs') json(200, { part, metrics: cutoffs({ turns: turns(), now: t }) });
        else if (part === 'recall') json(200, { part, metrics: recallWeek({ turns: turns(), now: t }) });   // v6.8.8.6 B6 (stage recall-0)
        else if (part === 'night' || part === 'night-learn') {   // v6.8.8.6 session 4 Gate M (stage night-1, and Check-up › Health › Sleep): the last 24 hours, counts and codes; s9 (Y7, Y8): `night-learn`, the read score and the teacher per pass
          if (!sleep) { json(503, { error: 'The sleep pass does not run in fixture mode.', code: 'sleep-off' }); return true; }
          const store = memoryStore(), since = t - NIGHT_WINDOW_MS;
          const report = nightReport({ passes: sleep.history({ days: 2 }).passes, memories: store.list({ includeDeleted: true, limit: 10_000 }), noticeRows: store.noticeLog({ since, limit: 500 }), scripted: store.scriptedSkips({ since }), readScore: sleep.readWeek?.() ?? null, now: t });
          json(200, { part, metrics: part === 'night-learn' ? nightLearnMetrics({ ...report, readerWired: sleep.readerWired() }, { sha: url.searchParams.get('sha') }) : nightMetrics(report), report });
        }
        else json(404, { error: 'Unknown part.', code: 'unknown-part' });
      } catch (e) { json(503, { error: 'Diagnostics unavailable.', code: String(e?.code ?? 'unavailable').slice(0, 40) }); }
      return true;
    }
    if (url.pathname.startsWith('/tai/sleep/')) { if (!sleep) { json(503, { error: 'The sleep pass does not run in fixture mode.' }); return true; } return sleep.handle(url, req, json); }
    // v6.8.7.2 D4/D10: one live hardware sample for the Health tab while it is visible (read when asked; not stored).
    if (url.pathname === '/tai/insights/health') {
      const g = guardRequest(req); if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (req.method !== 'GET') { json(405, { error: 'GET only.' }); return true; }
      json(200, await health.sample()); return true;
    }
    // v6.8.7.4 D0: while the Desk Lab runs, the page asks for one stored reading every five seconds (memory pressure,
    // processor, and the Desk Lab's own analysis rate). Numbers only; the page decides when (never a background timer).
    if (url.pathname === '/tai/insights/health/desk-lab') {
      const g = guardRequest(req, { mutating: true }); if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (req.method !== 'POST') { json(405, { error: 'POST only.' }); return true; }
      const { body, error } = await readBoundedJson(req, 4096);
      const runId = typeof body?.runId === 'string' && /^[\w-]{1,80}$/.test(body.runId) ? body.runId : null;
      if (error || !runId) { json(422, { error: 'runId required.' }); return true; }
      const n = (v) => (Number.isFinite(v) && v >= 0 ? Number(v) : undefined);
      const extra = { ...(n(body.analysisPerSecond) !== undefined ? { analysisPerSecond: n(body.analysisPerSecond) } : {}), ...(n(body.cpuPercent) !== undefined ? { cpuPercent: n(body.cpuPercent) } : {}) };
      json(200, await health.record({ source: 'desk-lab', refId: runId, each: true, extra })); return true;
    }
    // v6.8.7.2 D4: the latest probe receipts on this Mac for the Health tab (read only; counts, codes and titles).
    if (url.pathname === '/tai/insights/receipts') {
      const g = guardRequest(req); if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (req.method !== 'GET') { json(405, { error: 'GET only.' }); return true; }
      try { json(200, readProbeReceipts({ selfRoot, limit: url.searchParams.get('limit') ?? 5 })); } catch (e) { json(503, { error: `Check-up receipts unavailable: ${String(e.message).slice(0, 120)}`, code: 'receipts-unavailable' }); }
      return true;
    }
    // v6.8.7.2 D10: one read route for the TAI's models lens — raw aggregates; the browser computes verdicts.
    if (url.pathname === '/tai/insights/summary') {
      const g = guardRequest(req); if (!g.ok) { json(g.code, { error: g.error }); return true; }
      if (req.method !== 'GET') { json(405, { error: 'GET only.' }); return true; }
      try { json(200, telemetryStore().insightsSummary({ range: url.searchParams.get('range') ?? '7d' })); } catch (e) { json(503, { error: `Insights unavailable: ${e.message}`, code: e.code ?? 'insights-unavailable' }); }
      return true;
    }
    if (url.pathname.startsWith('/tai/telemetry/')) { try { return await telemetryStore().handle(url, req, json, res); } catch (e) { json(503, { error: `Telemetry store unavailable: ${e.message}`, code: e.code ?? 'telemetry-unavailable' }); return true; } }
    const isGet = url.pathname === '/tai/speech/status' || url.pathname === '/tai/speech/events' || url.pathname === '/tai/speech/voices' || url.pathname === '/tai/speech/retained-stats' || url.pathname === '/tai/speech/voice-log' || url.pathname === '/tai/xai/broker-status'
      || url.pathname === '/tai/speech/levels' || (url.pathname === '/tai/speech/tuning' && req.method === 'GET') || (url.pathname === '/tai/speech/smart-turn' && req.method === 'GET') || (url.pathname === '/tai/preferences/appearance' && req.method === 'GET') || (url.pathname === '/tai/preferences/gallery-pin' && req.method === 'GET');
    const g = guardRequest(req, { mutating: !isGet });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    if (url.pathname === '/tai/speech/status') { json(200, status()); return true; }
    if (url.pathname === '/tai/speech/retained-stats') { json(200, voicePath === 'broker' ? await retainedStats() : { since: null, voiceRunning: false, bargeIn: {}, ambient: {}, path: 'legacy', basis: 'the legacy helper keeps no counters' }); return true; }
    if (url.pathname === '/tai/speech/levels') { json(200, await readLevels()); return true; }
    if (url.pathname === '/tai/speech/voice-log') {
      const num = (k, d) => { const v = Number(url.searchParams.get(k)); return url.searchParams.has(k) && Number.isFinite(v) ? v : d; };
      json(200, voicePath === 'broker' ? await readVoiceLog(num('from', 0), num('to', Number.MAX_SAFE_INTEGER)) : { voiceRunning: false, events: [], path: 'legacy', basis: 'the legacy helper keeps no event log' });
      return true;
    }
    if (url.pathname === '/tai/speech/tuning' && req.method === 'GET') { json(200, voicePath === 'broker' ? await readTuning() : { path: 'legacy', voiceRunning: false, parameters: VOICE_TUNING_PARAMETERS, defaults: { ...VOICE_TUNING_DEFAULTS }, note: 'TIA Tuning needs LocAI Voice; the legacy helper keeps its fixed values.' }); return true; }
    if (url.pathname === '/tai/speech/smart-turn' && req.method === 'GET') { json(200, smartTurn.state()); return true; }
    if (url.pathname === '/tai/xai/broker-status') { json(200, brokerStatus(url.searchParams.get('browserKey') === '1')); return true; }
    if (url.pathname === '/tai/preferences/appearance' && req.method === 'GET') { json(200, appearanceStore().load()); return true; }
    if (url.pathname === '/tai/preferences/gallery-pin' && req.method === 'GET') { json(200, galleryPinStore().load()); return true; }
    if (url.pathname === '/tai/speech/voices') { const r = await listVoices(); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/speech/launch') { const r = launch(); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/speech/stop') { const r = await stop(); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/speech/events') {
      if (!res) { json(500, { error: 'streaming unavailable' }); return true; }
      if (subscriber && writable(subscriber)) {
        // A live session is listening on the open stream. Never drop it silently: refuse the second connection (409)
        // unless the caller states it is taking over (?takeover=1).
        if (url.searchParams.get('takeover') !== '1') { json(409, { error: 'Another LocAI view is already listening to the speech helper.', code: 'subscriber-active' }); return true; }
        try { subscriber.end(); } catch (e) { fault('subscriber-end', e); }
      }
      res.on('error', (e) => { fault('subscriber-socket', e); if (subscriber === res) subscriber = null; });
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      res.flushHeaders?.();   // the stream is live NOW, even before the first event (an empty backlog wrote nothing)
      subscriber = res;
      // v6.8.6.6 final corrective: a buffered event is marked, so a subscriber can tell history from this session's own speech.
      for (const e of backlog.splice(0)) if (!safeWrite(res, JSON.stringify({ ...e, replayed: true }) + '\n', 'subscriber-replay')) break;
      req.on('close', () => { if (subscriber === res) subscriber = null; });
      res.on('close', () => { if (subscriber === res) subscriber = null; });
      return true;
    }
    const { body, error } = await readBoundedJson(req, 32 * 1024);
    if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
    if (url.pathname === '/tai/speech/command') { const r = await command(body); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/speech/tuning') { const r = await changeTuning(body); json(r.code, r.body); return true; }
    // v6.8.8.9 s8 (A7): his switch "listens when the words look unsure"; `drop`: the turn's reply ended, its clip goes.
    if (url.pathname === '/tai/speech/turn-clips') {
      if (body?.drop === true) { if (voiceReady()) await native.supervisor.invoke('voice', 'voice', 'turnClipDrop', {}, { deadlineMs: 2000, launch: false, record: false }).catch(() => null); json(200, { ok: true, enabled: turnClipsOn }); return true; }
      if (typeof body?.enabled !== 'boolean') { json(422, { error: 'enabled must be true or false.' }); return true; }
      turnClipsOn = body.enabled; await pushTurnClips(); json(200, { ok: true, enabled: turnClipsOn }); return true;
    }
    // Gate C1: Ty's Smart Turn switch. Applies at once (LocAI Voice is told now; the model loads in the background).
    if (url.pathname === '/tai/speech/smart-turn') {
      if (typeof body?.enabled !== 'boolean') { json(422, { error: 'enabled must be true or false.' }); return true; }
      smartTurn.setEnabled(body.enabled); await pushSmartTurn();
      if (body.enabled) void smartTurn.ensure().then(pushSmartTurn, () => undefined);
      json(200, smartTurn.state()); return true;
    }
    if (url.pathname === '/tai/preferences/appearance') { const r = changeAppearance(body); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/preferences/gallery-pin') { const r = changeGalleryPin(body); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/xai/client-secret') { const r = await mintSecret(body); json(r.code, r.body); return true; }
    json(404, { error: 'unknown TAI route' }); return true;
  }

  return { egressWhy, prefs: () => taiStore().prefs(), setPref: (key, value) => taiStore().setPref(key, value), onPrefChange: (f) => { prefWatchers.add(f); }, handle, status, launch, command, stop, mintSecret, brokerStatus, native, voicePath, tts, pocket, pcc, /** v6.8.8.14 s1 */ onVoiceEvent: (f) => { voiceFirst = f; }, voiceLevels: readLevels, /** v6.9 s6 (B1) */ voiceForPhone, memory: () => memoryStore(), activity: () => activityStore(), /** v6.9 s5: a booking's step on his iPhone; null where this Mac runs no bookings */ bookings: standing.bookings ? { desk: standing.bookings, onPhone: standing.bookingsOnPhone } : null, shutdown: () => { tts.shutdown(); pocket.shutdown(); pcc.shutdown(); sleep?.shutdown(); if (helper) safeWrite(helper.stdin, '{"cmd":"shutdown"}\n', 'helper-stdin'); void native.shutdown(); telemetry?.close(); memory?.close(); activity?.close(); }, faults: () => faults.slice() };
}
