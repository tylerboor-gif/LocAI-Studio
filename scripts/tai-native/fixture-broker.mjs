#!/usr/bin/env node
// ── scripts/tai-native/fixture-broker.mjs (v6.8.5 M1) — deterministic twin of LocAI Voice.app / Senses.app ──
//
// Speaks broker protocol v1 exactly as the Swift apps do (hello with the launch token, capabilities, ping/pong,
// invoke → stream/result/error with receipts, cancel, deadlines, shutdown), with no audio, microphone, camera or
// model. Every module answer says fixture:true. The cloud test grid runs against this; the Mac runs the real apps.
//
//   node fixture-broker.mjs --socket <path> --token-file <path> --app voice|senses [--behave a,b]
//
// --behave (tests only): old-protocol · bad-token · no-pong · huge-frame-on-echo · exit-after-hello · slow-hello ·
//   apple-off (Apple Intelligence turned off) · apple-slow (Apple model streams slowly) · no-camera · calendar-denied ·
//   remote-fast (v6.8.8.13 s1 A5: the phone's 12 s, 1 s and 30 s waits run 100 times faster) ·
//   screen-denied (M6 senses, fixture-senses.mjs) · main-busy-6s · main-stuck (v6.8.8.9 s6: the main thread held after the first
//   invoke; pings are still answered with its lag) · silent-6s (v6.8.8.9 s7 V1: no pong for 6 s from the first ping, then pongs)
import { addressedToTai, recognitionLed, recentlyHers, MAX_YIELD_MS as DEFAULT_MAX_YIELD_MS } from './interruption-words.mjs';
import { connect } from 'node:net';
import { readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createSensesTwins, obeysLedger } from './fixture-senses.mjs';
import { APPLE_TOOL_LIMITS, appleToolDeclsProblem, appleToolCallProblem } from './apple-tool-limits.mjs';
import { decideSchemaProblem } from './apple-decide-kinds.mjs';
import { VOICE_TUNING_DEFAULTS, VOICE_TUNING_PARAMETERS, validateVoiceTuning } from './voice-tuning.mjs';
import { createRemoteEars, remoteReturnAction, REMOTE_AUDIO_CHANNELS, REMOTE_AUDIO_MAX_CHUNK_BYTES, REMOTE_AUDIO_RATE, REMOTE_EARS_TIMEOUT_MS, REMOTE_PROBLEMS, REMOTE_RETURN_GRACE_MS, REMOTE_RETURN_RETRY_MS } from './remote-ears.mjs';   // v6.8.8.13 s1 (A5)
import { MAIN_TICK_MS } from './heartbeat.mjs';   // v6.8.8.9 s6 (0.1, 0.2): the one tick the Swift apps use

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i === -1 ? null : argv[i + 1]; };
const socketPath = arg('socket'), tokenFile = arg('token-file'), app = arg('app');
const behave = new Set(String(arg('behave') ?? '').split(',').filter(Boolean));
const MAX_YIELD_MS = behave.has('yield-fast') ? 900 : DEFAULT_MAX_YIELD_MS;   // tests may shorten the conversational-yield bound
if (!socketPath || !tokenFile || !app) { process.stderr.write('fixture broker needs --socket, --token-file and --app\n'); process.exit(64); }

const PROTOCOL = behave.has('old-protocol') ? 'locai-broker/0' : 'locai-broker/1';
const BUILD_ID = 'fixture-6.8.5-m1';
const OS = { version: 'fixture', build: 'FIXTURE' };
const now = () => Date.now();
const sock = connect(socketPath);
const send = (o) => { if (!sock.destroyed) sock.write(JSON.stringify(o) + '\n'); };
const calls = new Map();

function receipt(call, resultClass, extra = {}) {
  const end = now();
  return { callId: call.id, module: call.module, op: call.op, startedAt: call.startedAt, endedAt: end, ms: end - call.startedAt, osBuild: OS.build,
    resultClass, app, build: BUILD_ID, metering: 'not-metered', consentRef: call.args?.consentRef ?? null, fixture: true, ...extra };
}
function makeCall(f) {
  const call = { id: f.id, module: f.module, op: f.op, args: f.args ?? {}, deadline: Number(f.deadline) || 0, startedAt: now(), done: false, seq: 0, onCancel: null };
  call.chunk = (chunk) => { if (!call.done) send({ t: 'stream', id: call.id, seq: ++call.seq, chunk }); };
  call.finish = (result, cls = 'ok') => { if (call.done) return; call.done = true; calls.delete(call.id); send({ t: 'result', id: call.id, result, receipt: receipt(call, cls) }); };
  // v6.8.8.8 s9 (H2): `details` (fixed codes and numbers only) ride in the receipt as `diagnostics`, as BrokerCore.swift's fail.
  call.fail = (code, message, cls = 'error', details = null) => { if (call.done) return; call.done = true; calls.delete(call.id); send({ t: 'error', id: call.id, code, message, receipt: receipt(call, cls, details && Object.keys(details).length ? { diagnostics: details } : {}) }); };
  call.cancel = (reason) => { if (call.done) return; call.onCancel?.(); reason === 'deadline' ? call.fail('deadline', 'The call passed its deadline and was cancelled.', 'deadline') : call.fail('cancelled', 'Cancelled by LocAI.', 'cancelled'); };
  return call;
}

// ── module: system (every app) ───────────────────────────────────────────────────────────────────
const system = {
  manifest: () => ({ id: 'system', version: '1', operations: ['ping', 'wait', 'echo', 'resources'], readiness: 'ready', permission: 'not-required', osGating: { minimum: '26.0' }, app, fixture: true }),
  invoke(call) {
    if (call.op === 'ping') return call.finish({ pong: true, app, pid: process.pid, osBuild: OS.build, osVersion: OS.version, fixture: true });
    if (call.op === 'resources') return call.finish({ residentBytes: process.memoryUsage().rss, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, physicalMemoryBytes: 16 * 1024 ** 3, hardwareModel: 'FixtureMac', app, osBuild: OS.build, osVersion: OS.version, fixture: true });
    if (call.op === 'echo') {
      if (behave.has('huge-frame-on-echo')) { sock.write(JSON.stringify({ t: 'result', id: call.id, result: { echo: 'x'.repeat((1 << 20) + 16) } }) + '\n'); return; }
      return call.finish({ echo: call.args.value ?? null });
    }
    if (call.op === 'wait') {
      const ms = Math.max(0, Math.min(5000, Number.isInteger(call.args.ms) ? call.args.ms : 100));
      const t = setTimeout(() => call.finish({ waitedMs: ms }), ms); call.onCancel = () => clearTimeout(t); return;
    }
    call.fail('unknown-op', `system has no operation ${call.op}.`, 'invalid');
  },
  shutdown() {},
};

// ── module: voice (Voice.app) — same verbs and event vocabulary as the v6.8.3 speech fixture ────────
const voiceEvent = (type, f = {}) => send({ t: 'event', module: 'voice', event: { type, at: now(), fixture: true, ...f } });
let silentInput = false, captureRoute = 'system-default';
let capturing = false, speaking = null, turn = 0, bargedReply = null;
/* v6.8.5.2 Gate D — twin of VoiceTurnEngine's conversational interruption (BargeIn.swift): same address words, same
   sentence-boundary hold, same bounded yield. `simulate {holdMs}` says how long the scripted aside lasts. */
let interruptionPolicy = 'immediate', yielding = null, held = null;
const endedGenerated = new Set();   // v6.8.6.1: generated sentences already stopped (late chunks are dropped)
function dropHeld(cause) { if (!held) return false; const h = held; held = null; voiceEvent('ttsEnded', { utteranceId: h.utteranceId, completed: false, heardText: '', heardMs: 0, basis: h.generated ? 'proportional-estimate' : 'synthesizer-range', cause }); return true; }
function endYield(outcome) {
  if (!yielding) return; const y = yielding; yielding = null; clearTimeout(y.timer);
  bump(`yield.${outcome}`); voiceEvent('yieldEnded', { replyId: y.reply, outcome, heldMs: now() - y.started, heldSegments: y.heldSegments });
  if (outcome === 'resumed') { const h = held; held = null; if (h) { for (const c of [h, ...(h.chunks ?? [])]) voice.invoke({ op: h.generated ? 'playAudio' : 'speak', args: c, finish() {}, fail() {} }); } } else dropHeld(outcome);
}
/* v6.8.5 M9 — twin of AmbientEngine (Ambient.swift): only addressed words leave; everything else is a count. */
let ambient = null;
const ambientTotals = {};   // LocAI Voice keeps these across arms (AmbientTotals)
const TAI_SPELLINGS = new Set(['tai', 'tie', 'thai', 'tye', 'tay']);
const TIA_SPELLINGS = new Set(['tia']);   // v6.8.8 Gate T (item 8): twin of AmbientEngine.tiaSpellings (the persona record's spellings)
const NAME_SPELLINGS = new Set([...TAI_SPELLINGS, ...TIA_SPELLINGS]);
const ambientWords = (t) => String(t).toLowerCase().split(/[^a-z0-9']+/).filter(Boolean).map(w => (TAI_SPELLINGS.has(w) ? 'tai' : TIA_SPELLINGS.has(w) ? 'tia' : w));
function ambientWake(text, phrases) {
  const w = ambientWords(text);
  for (const p of [...phrases].sort((a, b) => b.length - a.length)) {
    if (w.length < p.length || p.some((x, i) => w[i] !== x)) continue;
    if (p.length > 1 || w.length === 1 || /^\s*[a-z]+\s*[,.!?:;]/i.test(text)) return p.length;
  }
  return 0;
}
/** Twin of AmbientEngine.rejectionReason: one category of the wake vocabulary, never the words. */
function ambientRejection(text) {
  const w = String(text).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!w.length) return 'empty';
  const greeted = ['hey', 'hi', 'hay', 'hello', 'okay', 'ok', 'a'].includes(w[0]), head = greeted ? w.slice(1) : w, first = head[0] ?? '';
  if (first === 'ty') return greeted ? 'greeting-then-ty' : 'ty-first';
  if (NAME_SPELLINGS.has(first)) return greeted ? 'greeting-then-tai-unmatched' : 'tai-not-standalone';
  if (head.length >= 3 && head[0] === 't' && head[1] === 'a' && head[2] === 'i') return 'spelled-letters';
  if (['haiti', 'heytai', 'heytie'].includes(w[0])) return 'fused-greeting';
  if (w.slice(1).some(x => NAME_SPELLINGS.has(x) || x === 'ty')) return 'tai-or-ty-later';
  return greeted ? 'greeting-then-other' : 'no-wake-word';
}
const ambientBucket = (n) => (n <= 3 ? '1-3' : n <= 10 ? '4-10' : n <= 30 ? '11-30' : '31+');
/* v6.8.5 Gate B — twin of VoiceTurnEngine's reply-scoped barge-in and its scalar counters. */
const bargeCounters = {};
const bump = (k) => { bargeCounters[k] = (bargeCounters[k] ?? 0) + 1; };
const wordMs = Number(process.env.LOCAI_TAI_FIXTURE_WORD_MS || 40);
const scribeSecondMs = behave.has('scribe-fast') ? 0.05 : 1000;   // tests only: the cap and its warning in milliseconds
/* v6.8.5 voice closure — twin of VoiceTurnEngine's runtime tuning (same allowlist and validation, voice-tuning.mjs).
   The twin has no utterance in progress between invokes, so an accepted proposal is always at a safe boundary. */
const voiceTuning = { values: { ...VOICE_TUNING_DEFAULTS }, revision: 0, appliedRevision: 0, appliedAt: null };
const tuningStateTwin = () => ({ effective: { ...voiceTuning.values }, revision: voiceTuning.revision, appliedRevision: voiceTuning.appliedRevision, defaults: { ...VOICE_TUNING_DEFAULTS },
  spec: VOICE_TUNING_PARAMETERS.map(p => ({ key: p.key, min: p.min, max: p.max, default: p.default, integer: p.integer })), ...(voiceTuning.appliedAt ? { appliedAgoMs: now() - voiceTuning.appliedAt } : {}),
  basis: 'LocAI Voice turn engine values in use; scalars only', fixture: true });
function stopSpeaking(cause) {
  if (!speaking) return false;
  const s = speaking; speaking = null; clearTimeout(s.timer); if (s.generated) endedGenerated.add(s.id);
  voiceEvent('ttsEnded', { utteranceId: s.id, completed: false, heardText: s.words.slice(0, s.i).join(' '), heardMs: now() - s.started, basis: s.generated ? 'proportional-estimate' : 'synthesizer-range', stopLatencyMs: 1, cause });
  return true;
}
function step() {
  const s = speaking; if (!s) return;
  // v6.8.6.1: generated audio cannot outrun the audio LocAI Voice has received; its heard text is a proportional estimate.
  if (s.generated && !s.last && s.i + 1 >= s.words.length) { s.timer = null; return; }
  s.i++;
  const basis = s.generated ? 'proportional-estimate' : 'synthesizer-range';
  voiceEvent('ttsProgress', { utteranceId: s.id, heardText: s.words.slice(0, s.i).join(' '), heardMs: now() - s.started, basis });
  if (s.i >= s.words.length) { speaking = null; voiceEvent('ttsEnded', { utteranceId: s.id, completed: true, heardText: s.words.join(' '), heardMs: now() - s.started, basis }); }
  else s.timer = setTimeout(step, wordMs);
}
/* v6.8.6 Gate E — fixture microphones: a Mac mini has no built-in one. `mic-iphone-gone` removes the iPhone microphone. */
let chosenInput = null, voiceProcessingOn = false, playbackRoute = 'separate';   // v6.8.6.4 Gate 6: the echo experiment's route
/* Round 5: `mic-iphone-default` — the iPhone is macOS's default input. A simulated device loss takes the chosen device
   away until the next `simulate { deviceBack: true }` (twin of the iPhone walking away and coming back). */
const gone = new Set();
const fixtureInputs = () => { const phoneDefault = behave.has('mic-iphone-default'); return [{ uid: 'fixture-usb-interface', name: 'Studio Interface (fixture)', kind: 'usb', transport: 'usb ', isDefault: !phoneDefault, channels: 2 },
  ...(behave.has('mic-iphone-gone') ? [] : [{ uid: 'fixture-iphone-mic', name: 'iPhone Microphone (fixture)', kind: 'iphone', transport: 'ccwl', isDefault: phoneDefault, channels: 1 }])].filter(i => !gone.has(i.uid)); };
/* v6.8.6.1 Gate A — twin of ScribeEngine (Voice/Scribe.swift): the same control phrases at the start of an utterance,
   segments with wall-clock times, a scribeTail of at most two per second, gaps after 20 s of wordless input, cancel with
   "yes, discard" within 8 s. `simulate {text}` is one finalized utterance; `{text, partial:true}` a volatile one;
   `{gapSec}` a wordless stretch of input. Audio time is the fixture's wall time since the start (or the scripted gap). */
/** v6.8.8.9 s8 (A3): the stand-in Voice's clip ring (on or off) and the turn whose clip it keeps (s9, 0.9: kept at a simulated turn's close, as LocAI Voice keeps it; its sound is made-up silence). */
const fixtureClips = { on: false, kept: null };
export const SCRIBE_PHRASES = {
  stop: ['stop taking minutes', 'that s a wrap', 'thats a wrap', 'that is a wrap', 'end minutes', 'end the minutes'],
  cancel: ['cancel minutes', 'cancel the minutes'],
  status: ['are you still taking minutes', 'still taking minutes', 'are you taking minutes'],
  confirm: ['yes discard', 'yes discard them', 'yes discard it'],
};
const scribeWords = (t) => String(t).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
let scribe = null;
const SCRIBE_LEAD = new Set(['all', 'right', 'alright', 'okay', 'ok', 'so', 'um', 'uh', 'well', 'hey']);
function scribeRest(text) {
  let n = ambientWake(text, [['hey', 'tai'], ['tai']]), w = scribeWords(text).map(x => (NAME_SPELLINGS.has(x) ? 'tai' : x));
  if (!n) { while (w.length && SCRIBE_LEAD.has(w[0])) w.shift(); if (w[0] === 'tai' || w[0] === 'ty') n = 1; }   // "All right, Thai that's a wrap"
  w = w.slice(n);
  while (w.length && ['please', 'thanks', 'now', 'tai'].includes(w.at(-1))) w.pop();
  if (w.length >= 2 && w.at(-2) === 'thank' && w.at(-1) === 'you') w.splice(-2);
  return { n, rest: w.join(' ') };
}
function scribeControl(text) {
  const { n, rest } = scribeRest(text), pending = scribe?.cancelUntil != null && now() <= scribe.cancelUntil;
  if (!n) return pending && SCRIBE_PHRASES.confirm.includes(rest) ? 'confirm' : null;
  for (const k of ['stop', 'cancel', 'status']) if (SCRIBE_PHRASES[k].includes(rest)) return k;
  return pending && SCRIBE_PHRASES.confirm.includes(rest) ? 'confirm' : null;
}
const scribeSec = () => (scribe ? scribe.audioSec + (now() - scribe.audioAt) / 1000 : 0);
function scribeTail(text) {
  const s = scribe; if (!s) return;
  s.tailText = String(text).slice(-240);
  const wait = s.lastTail + 500 - now();
  if (wait <= 0) { clearTimeout(s.tailTimer); s.tailTimer = null; s.lastTail = now(); voiceEvent('scribeTail', { text: s.tailText, segments: s.seq, words: s.words }); }
  else if (!s.tailTimer) s.tailTimer = setTimeout(() => { if (scribe === s) { s.tailTimer = null; scribeTail(s.tailText); } }, wait);
}
function scribeStop(reason) {
  const s = scribe; if (!s) return;
  scribe = null; clearTimeout(s.tailTimer); clearTimeout(s.cancelTimer); clearTimeout(s.capTimer); clearTimeout(s.warnTimer);
  voiceEvent('scribeStopped', { segments: s.seq, words: s.words, durationSec: Math.round(scribeSecOf(s)), reason, discarded: reason === 'cancel' });
  capturing = false; voiceEvent('micStopped', { reason, ambient: false, scribe: true });
}
const scribeSecOf = (s) => s.audioSec + (now() - s.audioAt) / 1000;
function scribeUtterance(c) {
  const s = scribe, text = String(c.text ?? '').trim();
  if (c.partial === true) { scribeTail(text); return; }
  if (Number.isFinite(c.gapSec) && c.gapSec > 0) {   // a wordless stretch of input; more than 20 s is a gap segment
    const start = scribeSecOf(s); s.audioSec = start + c.gapSec; s.audioAt = now();
    if (c.gapSec > 20) { s.seq++; voiceEvent('scribeGap', { seq: s.seq, kind: 'gap', audioStartSec: Math.round(start * 100) / 100, audioEndSec: Math.round(s.audioSec * 100) / 100, wallStart: Math.round(s.wallStart + start * 1000), wallEnd: Math.round(s.wallStart + s.audioSec * 1000), note: 'inaudible or unrecognized' }); }
    if (!text) return;
  }
  if (!text) return;
  let control = scribeControl(text);
  const tail = control ? null : /[.!?]\s+([^.!?]+[.!?]*)$/.exec(text);   // a stop phrase can end a longer utterance
  if (tail && (control = scribeControl(tail[1]))) scribeSpeech(text.slice(0, tail.index + 1));
  if (control === 'stop') { voiceEvent('scribeStopRequested', { reason: 'phrase' }); scribeStop('phrase'); return; }
  if (control === 'cancel') { s.cancelUntil = now() + 8000; clearTimeout(s.cancelTimer); s.cancelTimer = setTimeout(() => { if (scribe === s && s.cancelUntil != null) { s.cancelUntil = null; voiceEvent('scribeCancelExpired', {}); } }, 8000); voiceEvent('scribeCancelPending', { confirmMs: 8000 }); return; }
  if (control === 'confirm') { s.cancelUntil = null; clearTimeout(s.cancelTimer); voiceEvent('scribeStopRequested', { reason: 'cancel' }); scribeStop('cancel'); return; }
  if (control === 'status') { voiceEvent('scribeStatus', { segments: s.seq, words: s.words, elapsedSec: Math.round((now() - s.wallStart) / 1000), cancelPending: s.cancelUntil != null }); return; }
  scribeSpeech(text);
}
function scribeSpeech(text) {
  const s = scribe, start = scribeSecOf(s), n = scribeWords(text).length, end = start + Math.max(0.3, n * 0.35);
  s.audioSec = end; s.audioAt = now(); s.seq++; s.words += n;
  voiceEvent('scribeSegment', { seq: s.seq, kind: 'speech', text, audioStartSec: Math.round(start * 100) / 100, audioEndSec: Math.round(end * 100) / 100, wallStart: Math.round(s.wallStart + start * 1000), wallEnd: Math.round(s.wallStart + end * 1000), words: n });
  scribeTail('');
}
/* v6.8.8.13 s1 (A5, D56), as VoiceModule.swift: the phone takes her ears and gives them back. Every rule is remote-ears.mjs's (the twin of
   InputChoice.swift RemoteEars); this only closes and opens the made-up microphone. */
const remoteScale = behave.has('remote-fast') ? 0.01 : 1, ears = createRemoteEars({ timeoutMs: REMOTE_EARS_TIMEOUT_MS * remoteScale });
let localResting = false, remoteOnly = false, remoteReturns = 0, remoteWatch = null, ambientStart = null;
const earsRefuse = (call, code) => call.fail(code, REMOTE_PROBLEMS[code], code === 'recognizer-not-ready' ? 'unavailable' : 'refused');
function restForRemote() {
  if (ambient) { ears.macIs('ambient'); ambient = null; capturing = false; voiceEvent('micStopped', { reason: 'remote-ears', ambient: true }); return; }
  if (!capturing || remoteOnly || localResting) return;
  ears.macIs('conversation'); localResting = true;
}
function watchRemote() {
  clearTimeout(remoteWatch);
  const ms = ears.msUntilRelease(now()); if (ms === null) return;
  remoteWatch = setTimeout(() => { if (ears.msUntilRelease(now()) === 0) releaseFromRemote('timeout'); else watchRemote(); }, Math.max(1, ms));
}
function endCapture(reason) { if (!capturing) return; const was = !!ambient; capturing = false; ambient = null; remoteOnly = false; localResting = false; ears.recognizerStopped(); if (reason !== 'remote-ears') ears.macIs('idle'); voiceEvent('micStopped', { reason, ambient: was }); }
function openAfterRemote(releasedAt, turn, first = true) {
  if (!capturing || !localResting || remoteReturns !== turn) return;
  const opened = !chosenInput || !gone.has(chosenInput), next = remoteReturnAction(now() - releasedAt, opened, REMOTE_RETURN_GRACE_MS * remoteScale);
  if (next === 'listening') { localResting = false; voiceEvent('inputRecovered', { why: 'remote-ears-released', route: captureRoute }); voiceEvent('remoteEarsReturned', { afterMs: now() - releasedAt, route: captureRoute }); return; }
  if (next === 'retry') { if (first) voiceEvent('remoteEarsWaiting', { uid: chosenInput, forMs: REMOTE_RETURN_GRACE_MS }); setTimeout(() => openAfterRemote(releasedAt, turn, false), REMOTE_RETURN_RETRY_MS * remoteScale); return; }
  if (chosenInput) voiceEvent('inputLost', { uid: chosenInput }); voiceEvent('deviceChanged', {}); endCapture('device-lost');
}
function releaseFromRemote(cause) {
  const at = now(), facts = { ...ears.facts(at), held: false }, next = ears.release(capturing);
  if (next === 'not-held') return { ...facts, next };
  clearTimeout(remoteWatch); remoteReturns++;
  voiceEvent('remoteEars', { ...facts, next, cause });
  if (next === 'resume') openAfterRemote(at, remoteReturns);
  if (next === 'stop') endCapture('remote-ears-released');
  if (next === 'restart-ambient') { if (capturing) endCapture('remote-ears-released'); const again = ambientStart; if (again && again.until - now() >= 10_000) voice.invoke({ op: 'start', args: { ...again.args, maxSeconds: Math.floor((again.until - now()) / 1000) }, finish() {}, fail() {} }); }
  return { ...facts, next, cause };
}
const voice = {
  manifest: () => ({ id: 'voice', version: '1', protocol: 'locai-tai-speech/1', operations: ['hello', 'voices', 'inputs', 'start', 'stop', 'speak', 'replyEnd', 'turnBoundary', 'interrupt', 'bargeIn', 'bargeInStats', 'voiceLog', 'turnTrial', 'smartTurn', 'turnScore', /** v6.8.8.9 s8 (A3) */ 'turnClips', 'turnClip', 'turnClipDrop', 'ambientStats', 'interruptionDiagnostics', 'tuning', 'levels', 'interruptionPolicy', 'scribeStart', 'scribeStop', 'scribeCancel', 'scribeStatus', 'holdForRemote', 'releaseFromRemote', 'remoteAudioStart', 'remoteAudioChunk', 'remoteAudioEnd', 'playAudio', 'simulate'], readiness: 'ready', readinessReason: '', permission: { microphone: 'granted' }, osGating: { minimum: '26.0' }, fixture: true }),
  invoke(call) {
    const c = call.args;
    switch (call.op) {
      case 'hello': voiceEvent('ready', { protocol: 'locai-tai-speech/1', transcriberAvailable: true, installedLocales: ['en-US'], os: 'fixture', microphone: 'granted', identity: 'local.locai.voice', turnBoundary: 1 }); break;
      case 'voices': { const voices = [{ id: 'fixture.voice.ava', label: 'Ava (fixture)', locale: 'en-US', quality: 'enhanced' }]; voiceEvent('voices', { voices }); return call.finish({ voices }); }
      case 'inputs': return call.finish({ inputs: fixtureInputs(), systemDefault: fixtureInputs().find(i => i.isDefault)?.uid ?? null, chosen: chosenInput, voiceProcessing: voiceProcessingOn, fixture: true });
      case 'start': {
        if (scribe) { voiceEvent('error', { code: 'already-capturing', message: 'Microphone already captured by this helper' }); break; }   // v6.8.6.1: one capture at a time
        /* v6.8.8.9 s7 (V3): as BargeIn.swift numberFrom, his turns are numbered on from the page's next number (never back). */
        if (Number.isInteger(c.turnFrom) && c.turnFrom - 1 > turn) turn = c.turnFrom - 1;
        // A5: started while the phone has her ears, a conversation listens to the phone: no microphone opens, and none is asked for.
        if (ears.held) {
          if (c.ambient) { voiceEvent('error', { code: 'remote-ears-held', message: REMOTE_PROBLEMS['remote-ears-held'] }); break; }
          if (capturing) { voiceEvent('error', { code: 'already-capturing', message: 'Microphone already captured by this helper' }); break; }
          capturing = true; remoteOnly = true; localResting = false; chosenInput = null; captureRoute = 'remote'; voiceProcessingOn = false;
          voiceEvent('micStarted', { sampleRate: REMOTE_AUDIO_RATE, channels: REMOTE_AUDIO_CHANNELS, analyzerSampleRate: 16000, locale: c.locale || 'en-US', input: { requested: null, uid: null, name: null, reason: 'remote', route: 'remote', error: null, systemDefault: false }, voiceProcessing: { requested: false, enabled: false }, remote: true });
          break;
        }
        ambientStart = c.ambient ? { args: { ...c }, until: now() + (Number.isInteger(c.maxSeconds) ? c.maxSeconds : 300) * 1000 } : null;
        /* v6.8.6 Gate E — twin of Listener.start's input selection and echo-cancellation test (InputChoice.swift rules). */
        const inputs = fixtureInputs(), requested = typeof c.inputUID === 'string' ? c.inputUID : null;
        const found = requested ? inputs.find(i => i.uid === requested) : null;
        if (requested && !found) voiceEvent('inputFallback', { requested, reason: 'not-available' });
        chosenInput = found ? found.uid : null;
        /* Round 5 twin of resolveCaptureRoute: the preferred microphone that IS the system default uses the default path. */
        const sysDefault = inputs.find(i => i.isDefault)?.uid ?? null;
        const route = !requested ? 'system-default' : !found ? 'system-default' : found.uid === sysDefault ? 'preferred-is-default' : 'explicit';
        /* v6.8.8 A2-5 twin of the LocAI Voice contract: echo cancellation listens through the Mac's input, so with a mic
           chosen by name that is not the Mac's input (route "explicit") voice processing is not turned on and the capture
           says why with a code; with the Mac's input or System default it turns on. No `overridesDevice` any more. */
        const vpRequested = c.voiceProcessing === true, notMacInput = vpRequested && route === 'explicit';
        voiceProcessingOn = vpRequested && !notMacInput;
        playbackRoute = c.playbackRoute === 'listening' || c.playbackRoute === 'separate' ? c.playbackRoute : 'follow-voice-processing';   // v6.8.8 close (F12): no route asked → she follows the capture
        const actual = chosenInput ?? sysDefault ?? 'fixture-usb-interface';
        /* Owner-Mac round 3 twin: `mic-iphone-silent` — the iPhone microphone opens but no audio reaches the recognizer;
           LocAI Voice says so (input-silent) instead of a silent session. */
        silentInput = behave.has('mic-iphone-silent') && chosenInput === 'fixture-iphone-mic';
        if (silentInput) setTimeout(() => { if (capturing && silentInput) { voiceEvent('inputRecovered', { why: 'silent', route }); voiceEvent('error', { code: 'input-silent', message: 'The microphone is connected but LocAI received no audio from it. Choose another microphone or System default, then start again.', route, recoveries: 1, formatChanges: 0, settleRestarts: 0 }); } }, 50);
        else setTimeout(() => { if (capturing) voiceEvent('micStreaming', { route }); }, 20);
        captureRoute = route;
        capturing = true; voiceEvent('permission', { microphone: 'granted' }); voiceEvent('micStarted', { sampleRate: 44100, channels: 1, analyzerSampleRate: 16000, locale: c.locale || 'en-US',
          input: { requested, uid: actual, name: inputs.find(i => i.uid === actual)?.name ?? null, reason: requested ? (found ? 'selected' : 'not-available') : 'system-default', route, error: null, systemDefault: route !== 'explicit' },
          voiceProcessing: { requested: vpRequested, enabled: voiceProcessingOn, ...(notMacInput ? { notEnabledReason: 'chosen-mic-not-mac-input' } : {}) } });
        if (c.ambient) { const phrases = (c.ambient.wakePhrases ?? []).map(ambientWords).filter(p => p.length); ambient = { phrases: phrases.length ? phrases : [['hey', 'tai'], ['tai']], until: null, counters: {} }; if (ambient.phrases.some(p => p.join(' ') === 'hey ty')) ambientTotals.armedWithHeyTy = (ambientTotals.armedWithHeyTy ?? 0) + 1; voiceEvent('ambientArmed', { wakePhrases: ambient.phrases.map(p => p.join(' ')), soundGate: true }); }
        break;
      }
      case 'holdForRemote': {
        if (scribe) return earsRefuse(call, 'scribing');
        const newly = !ears.held;
        ears.hold(String(c.reason ?? '').replace(/[^\p{L}\p{N} -]/gu, '').slice(0, 60), ambient ? 'ambient' : capturing ? 'conversation' : 'idle', now());
        if (newly) { remoteReturns++; restForRemote(); watchRemote(); voiceEvent('remoteEars', ears.facts(now())); }
        return call.finish({ ...ears.facts(now()), fixture: true });
      }
      case 'releaseFromRemote': return call.finish({ ...releaseFromRemote('released'), fixture: true });
      case 'remoteAudioStart': {
        const why = ears.startAudio(c.sampleRate, c.channels, now()); if (why) return earsRefuse(call, why);
        if (!capturing) voice.invoke({ op: 'start', args: { locale: c.locale }, finish() {}, fail() {} });
        return call.finish({ started: true, sampleRate: REMOTE_AUDIO_RATE, channels: REMOTE_AUDIO_CHANNELS, maxChunkBytes: REMOTE_AUDIO_MAX_CHUNK_BYTES, timeoutMs: REMOTE_EARS_TIMEOUT_MS, fixture: true });
      }
      case 'remoteAudioChunk': {
        const text = typeof c.pcmBase64 === 'string' ? c.pcmBase64 : '';
        if (text.length > Math.ceil(REMOTE_AUDIO_MAX_CHUNK_BYTES / 3) * 4) return earsRefuse(call, 'chunk-too-large');
        const pcm = /^[A-Za-z0-9+/]*={0,2}$/.test(text) && text.length % 4 === 0 ? Buffer.from(text, 'base64') : Buffer.alloc(0);
        const why = !capturing ? (ears.held ? 'not-started' : 'not-held') : ears.chunk(Number.isInteger(c.seq) ? c.seq : 0, pcm.length, now()); if (why) return earsRefuse(call, why);
        voiceEvent('remoteAudioAck', { kind: 'remoteAudioAck', seq: c.seq });
        return call.finish({ accepted: true, seq: c.seq, fixture: true });
      }
      case 'remoteAudioEnd': { const why = ears.endAudio(now()); return why ? earsRefuse(call, why) : call.finish({ ended: true, fixture: true }); }
      case 'scribeStart': {
        if (ears.held) { voiceEvent('error', { code: 'remote-ears-held', message: REMOTE_PROBLEMS['remote-ears-held'] }); break; }
        if (capturing) { voiceEvent('error', { code: 'already-capturing', message: 'Microphone already captured by this helper' }); break; }
        const inputs = fixtureInputs(), requested = typeof c.inputUID === 'string' ? c.inputUID : null, found = requested ? inputs.find(i => i.uid === requested) : null;
        if (requested && !found) voiceEvent('inputFallback', { requested, reason: 'not-available' });
        const cap = Math.max(60, Math.min(14400, Number.isInteger(c.maxSeconds) ? c.maxSeconds : 10800)), at = now();
        const uid = found?.uid ?? inputs.find(i => i.isDefault)?.uid ?? 'fixture-usb-interface';
        const input = { requested, uid, name: inputs.find(i => i.uid === uid)?.name ?? null, reason: requested ? (found ? 'selected' : 'not-available') : 'system-default', route: !requested || !found ? 'system-default' : found.isDefault ? 'preferred-is-default' : 'explicit', error: null, systemDefault: !found || found.isDefault };
        capturing = true; ambient = null;
        scribe = { wallStart: at, audioSec: 0, audioAt: at, seq: 0, words: 0, lastTail: -1e12, tailTimer: null, tailText: '', cancelUntil: null, cancelTimer: null, capSec: cap,
          /* --behave scribe-fast (tests only) scales the fixture's cap and warning so a "cap reached" can be observed. */
          capTimer: setTimeout(() => scribeStop('cap'), cap * scribeSecondMs), warnTimer: cap > 1200 ? setTimeout(() => voiceEvent('scribeWarning', { kind: 'cap-approaching', remainingSec: 600, capSec: cap }), (cap - 600) * scribeSecondMs) : null };
        voiceEvent('permission', { microphone: 'granted' });
        voiceEvent('micStarted', { sampleRate: 44100, channels: 1, analyzerSampleRate: 16000, locale: c.locale || 'en-US', input, voiceProcessing: { requested: false, enabled: false } });
        setTimeout(() => { if (scribe) voiceEvent('micStreaming', { route: input.route }); }, 20);
        voiceEvent('scribeStarted', { wallStart: at, capSec: cap, locale: c.locale || 'en-US', input });
        break;
      }
      case 'scribeStop': case 'scribeCancel':
        if (!scribe) return call.fail('not-scribing', 'LocAI Voice is not taking minutes.', 'invalid');
        scribeStop(call.op === 'scribeCancel' ? 'cancel' : 'stop'); break;
      case 'scribeStatus': return call.finish(scribe ? { scribing: true, segments: scribe.seq, words: scribe.words, elapsedSec: Math.round((now() - scribe.wallStart) / 1000), audioSec: Math.round(scribeSecOf(scribe)), cancelPending: scribe.cancelUntil != null, fixture: true } : { scribing: false, fixture: true });
      case 'stop': if (scribe) { scribeStop('stop'); break; } ambientStart = null; ears.macIs('idle'); if (yielding) endYield('stopped'); endCapture('stop'); break;   // A5: what he stopped is not started again when the ears come back
      case 'ambientStats': return call.finish({ counters: ambient ? { ...ambient.counters } : {}, sinceVoiceStarted: { ...ambientTotals }, armed: !!ambient, basis: 'scalar counts from LocAI Voice ambient listening; no words or audio', fixture: true });
      case 'speak':
        if (typeof c.utteranceId !== 'string' || typeof c.text !== 'string' || !c.text) return call.fail('bad-speak', 'speak needs utteranceId and 1–4000 characters', 'invalid');
        stopSpeaking('superseded');
        if (yielding && (c.replyId ?? c.utteranceId) === yielding.reply) { dropHeld('superseded'); held = { ...c }; yielding.heldSegments++; bump('yield.heldSegments'); voiceEvent('yieldHolding', { utteranceId: c.utteranceId, replyId: yielding.reply }); break; }
        { const reply = typeof c.replyId === 'string' ? c.replyId : c.utteranceId;
          if (reply === bargedReply) { bump('segmentsRefusedAfterBargeIn'); voiceEvent('ttsEnded', { utteranceId: c.utteranceId, completed: false, heardText: '', heardMs: 0, basis: 'synthesizer-range', cause: 'barge-in' }); break; }
          bump('segments'); speaking = { id: c.utteranceId, reply, words: String(c.text).split(/\s+/), i: 0, started: now(), timer: null }; }
        voiceEvent('ttsStarted', { utteranceId: c.utteranceId, voiceId: c.voiceId ?? '', voiceLabel: 'Apple (fixture)', rate: typeof c.rate === 'number' ? c.rate : 0.5 }); speaking.timer = setTimeout(step, wordMs); break;
      /* v6.8.6.1 Gate F — twin of Speaker's generated playback (Qwen3-TTS audio from the launcher): the same reply rules
         and playback facts as `speak`. A sentence for a reply the owner talked over is refused; while TAI yields, the
         sentence is held as text (twin simplification: it resumes as ordinary speech). */
      case 'playAudio': {
        if (typeof c.utteranceId !== 'string') return call.fail('bad-play', 'playAudio needs an utteranceId', 'invalid');
        if (c.failed) { if (speaking?.id === c.utteranceId) stopSpeaking('synthesis-failed'); if (held?.utteranceId === c.utteranceId) dropHeld('synthesis-failed'); endedGenerated.add(c.utteranceId); break; }
        if (held?.generated && held.utteranceId === c.utteranceId) { held.chunks.push(c); break; }
        if (speaking?.generated && speaking.id === c.utteranceId) { if (c.last) { speaking.last = true; if (!speaking.timer) speaking.timer = setTimeout(step, wordMs); } else { speaking.samples += Buffer.byteLength(String(c.pcm16 ?? ''), 'base64') / 2; } break; }
        if (endedGenerated.has(c.utteranceId)) break;   // chunks for a sentence that was already stopped are dropped
        if (typeof c.text !== 'string' || !c.text) return call.fail('bad-play', 'the first chunk carries the sentence text', 'invalid');
        stopSpeaking('superseded');
        const reply = typeof c.replyId === 'string' ? c.replyId : c.utteranceId;
        if (yielding && reply === yielding.reply) { dropHeld('superseded'); held = { ...c, generated: true, chunks: [] }; yielding.heldSegments++; bump('yield.heldSegments'); voiceEvent('yieldHolding', { utteranceId: c.utteranceId, replyId: yielding.reply }); break; }
        if (reply === bargedReply) { bump('segmentsRefusedAfterBargeIn'); endedGenerated.add(c.utteranceId); voiceEvent('ttsEnded', { utteranceId: c.utteranceId, completed: false, heardText: '', heardMs: 0, basis: 'proportional-estimate', cause: 'barge-in' }); break; }
        bump('segments'); bump('generatedSegments');
        speaking = { id: c.utteranceId, reply, words: String(c.text).split(/\s+/), i: 0, started: now(), timer: null, generated: true, last: c.last === true, samples: Buffer.byteLength(String(c.pcm16 ?? ''), 'base64') / 2 };
        // v6.8.6.4 Gate 6, twin of Speaker: the engine that synthesized the audio, and the route it played through
        // (listening only while voice processing is on, as in VoiceModule.ensureGenEngine).
        voiceEvent('ttsStarted', { utteranceId: c.utteranceId, voiceId: c.engine === 'pocket' ? 'pocket-tts' : 'qwen3-tts', voiceLabel: c.engine === 'pocket' ? 'Kyutai Pocket TTS' : 'Qwen3-TTS', generated: true, speed: typeof c.speed === 'number' ? Math.max(0.75, Math.min(1.5, c.speed)) : 1,
          playbackRoute: playbackRoute !== 'separate' && voiceProcessingOn ? 'listening' : 'separate', routeRequested: playbackRoute,
          routeRefused: playbackRoute === 'listening' && !voiceProcessingOn ? 'voice-processing-off' : null });
        speaking.timer = setTimeout(step, wordMs); break;
      }
      case 'replyEnd': break;
      case 'turnBoundary': bump(`turnBoundary.${c.why === 'closed' ? 'closed' : 'answered'}`); break;   // K1: the twin of VoiceTurnEngine.turnBoundary (no recognizer here)
      case 'bargeInStats': { const stats = { counters: { ...bargeCounters }, noiseFloorMilli: 5, lastThresholdMilli: 20, peakPlaybackRmsMilli: 0, tuningRevision: voiceTuning.appliedRevision, basis: 'scalar counts from LocAI Voice; no words or audio', fixture: true }; voiceEvent('bargeInStats', stats); return call.finish(stats); }
      case 'turnTrial': return call.finish({ enabled: false, fixture: true });   // v6.8.8.4 A4: no microphone here
      // v6.8.8.6 session 3 (Gate C1): no microphone here, so nothing is ever asked; the switch is acknowledged.
      case 'smartTurn': return call.finish({ enabled: call.args?.enabled === true, available: false, fixture: true });
      // v6.8.8.9 s8 (A3): the clip ring, as LocAI Voice keeps it: on or off; a turn's clip once (a made-up silent clip), then gone.
      case 'turnClips': { fixtureClips.on = call.args?.enabled === true; if (!fixtureClips.on) fixtureClips.kept = null; return call.finish({ enabled: !!fixtureClips.on, seconds: 30, fixture: true }); }
      case 'turnClip': { const id = typeof call.args?.turnId === 'string' ? call.args.turnId : ''; if (!id || id.length > 80) return call.fail('invalid', 'turnClip needs turnId', 'invalid');   // s9 (0.9): as VoiceModule.swift
        if (!fixtureClips.on || !fixtureClips.kept || fixtureClips.kept !== id) return call.fail('not-found', 'No clip is kept for that turn.', 'invalid');
        fixtureClips.kept = null; const ms = Math.max(500, Math.min(30000, (Number(call.args?.ms) || 30000) + 500)), n = ms * 16, b = Buffer.alloc(44 + n * 2);
        b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
        return call.finish({ format: 'wav', data: b.toString('base64'), ms, fixture: true }); }
      case 'turnClipDrop': { fixtureClips.kept = null; return call.finish({ dropped: true }); }
      case 'turnScore': return call.finish({ accepted: true, fixture: true });
      case 'voiceLog': return call.finish({ events: [], seq: 0, capacity: 4000, dropped: 0, basis: "LocAI Voice's turn events with times and counts; no words or audio", fixture: true });   // v6.8.8.4 A1: no recognizer here, so no turn events
      case 'interruptionDiagnostics': voiceEvent('interruptionDiagnostics', { enabled: c.enabled === true, maxEvents: 128 }); break;
      case 'tuning': {
        if (c.values !== undefined) {
          const v = validateVoiceTuning(c.values, voiceTuning.values);
          if (!v.ok) { bump('tuning.refused'); return call.fail('bad-tuning', v.errors.join('; '), 'invalid'); }
          voiceTuning.values = v.values; voiceTuning.revision++; voiceTuning.appliedRevision = voiceTuning.revision; voiceTuning.appliedAt = now();
          bump('tuning.accepted'); bump('tuning.applied');
          voiceEvent('tuningApplied', { revision: voiceTuning.appliedRevision, values: { ...v.values } });
        }
        return call.finish(tuningStateTwin());
      }
      case 'levels': return call.finish({ remoteEars: ears.facts(now()), levelMilli: 0, levelPeakMilli: 0, channelsMilli: capturing ? [0] : [], channelPeaksMilli: capturing ? [0] : [], channelDcMilli: capturing ? [0] : [],
        noiseFloorMilli: 5, thresholdMilli: voiceTuning.values.startThresholdMilli, ownerLevelMilli: 0, ownerSamples: 0, ownerLevelKnown: false, holdMs: 0, holdNeededMs: voiceTuning.values.speechHoldMs,
        playback: !!speaking, ownerSpeaking: false, turnHeld: false, energyQualifiedAgoMs: -1, capturing: capturing && !ambient, ambient: !!ambient, yieldedBuffers: capturing && !silentInput ? 50 : 0, formatChanges: 0,
        /* Owner-Mac round 4 twin of Listener's CaptureDiag (scalars only). */
        capture: capturing ? { route: captureRoute, recoveries: silentInput ? 1 : 0, reroutes: 0, streaming: !silentInput, requestedUID: chosenInput, bound: [{ stage: 'selected', uid: chosenInput ?? 'fixture-usb-interface' }, { stage: 'prepared', uid: chosenInput ?? 'fixture-usb-interface' }, { stage: 'started', uid: chosenInput ?? 'fixture-usb-interface' }],
          hwInputFormat: { sampleRate: 48000, channels: 1 }, nodeOutputFormat: { sampleRate: 48000, channels: 1 }, firstBufferFormat: silentInput ? null : { sampleRate: 48000, channels: 1 },
          tapBuffers: silentInput ? 0 : 50, rawPeakMilli: silentInput ? 0 : 12.5, rawRmsMilli: silentInput ? 0 : 3.1, converterBuilds: silentInput ? 0 : 1, converterOutputFrames: silentInput ? 0 : 68250,
          converterErrors: 0, lastConverterError: null, yieldedBuffers: silentInput ? 0 : 50, yieldedFrames: silentInput ? 0 : 68250, recognizerResults: silentInput ? 0 : 3, inputSilentFired: silentInput, configChanges: 0,
          /* v6.8.7.5 Gate A item 1 twin: voice processing, per-channel tap levels, the converter as built, convert statuses, converted level. */
          voiceProcessing: voiceProcessingOn, latestBufferFormat: silentInput ? null : { sampleRate: 48000, channels: 1 },
          channelRmsMilli: silentInput ? [] : [3.1], channelPeakMilli: silentInput ? [] : [12.5],
          converterInput: silentInput ? null : { sampleRate: 48000, channels: 1, interleaved: false, sampleFormat: 'float32' },
          converterOutput: silentInput ? null : { sampleRate: 16000, channels: 1, interleaved: true, sampleFormat: 'int16' },
          converterInputLayoutTag: silentInput ? 0 : 6553601, converterChannelMap: silentInput ? [] : [0], converterDownmix: false,
          lastConvertStatus: silentInput ? null : 0, convertStatusCounts: { haveData: silentInput ? 0 : 50, inputRanDry: 0, endOfStream: 0, error: 0, other: 0 },
          outPeakMilli: silentInput ? 0 : 12.1, outRmsMilli: silentInput ? 0 : 3, zeroFrameOutputs: 0, silentOutputWhileInputMoves: 0, silenceEpsilonMilli: 0.5 } : null,
        ...(capturing ? { device: { sampleRate: 44100, channels: 1, interleaved: false, sampleFormat: 'float32' }, analyzer: { sampleRate: 16000, channels: 1, interleaved: true, sampleFormat: 'int16' } } : {}),
        tuningRevision: voiceTuning.appliedRevision, basis: 'levels LocAI Voice measured in the last second; scalars only, nothing recorded', fixture: true });
      case 'interrupt': { if (yielding) endYield('stopped'); const dropped = dropHeld(c.cause || 'interrupt'); const had = stopSpeaking(c.cause || 'interrupt') || dropped; voiceEvent('interruptAck', { wasSpeaking: had }); return call.finish({ accepted: true, wasSpeaking: had }); }
      case 'interruptionPolicy': if (!['conversational', 'immediate'].includes(c.policy)) return call.fail('invalid', 'policy must be conversational or immediate', 'invalid'); interruptionPolicy = c.policy; return call.finish({ accepted: true, policy: c.policy, maxYieldMs: MAX_YIELD_MS });
      case 'bargeIn': break;
      case 'simulate': {
        // v6.8.6 Gate E: the microphone in use goes away (an iPhone walking out of range).
        if (c.deviceBack === true) { gone.clear(); break; }
        // A5 (D56), as VoiceModule.swift observeConfiguration: while the phone has her ears a microphone that goes away is resting, not lost.
        if (c.deviceLost === true && capturing && (ears.held || localResting)) { if (chosenInput) gone.add(chosenInput); voiceEvent('remoteResting', { action: 'remote-resting', present: !chosenInput }); break; }
        if (c.deviceLost === true && capturing) { if (chosenInput) { gone.add(chosenInput); voiceEvent('inputLost', { uid: chosenInput }); } voiceEvent('deviceChanged', {}); capturing = false; voiceEvent('micStopped', { reason: 'device-lost' }); break; }
        if (!capturing) { voiceEvent('error', { code: 'not-capturing', message: 'start capture first' }); break; }
        if (scribe) { scribeUtterance(c); break; }   // v6.8.6.1: while scribing nothing becomes a turn
        if (ambient) {   // one complete utterance through the ambient rules
          const a = ambient, bump = (k) => { a.counters[k] = (a.counters[k] ?? 0) + 1; ambientTotals[k] = (ambientTotals[k] ?? 0) + 1; }, t = now(), text = String(c.text ?? '');
          const n = ambientWake(text, a.phrases), windowed = !n && a.until != null && t <= a.until;
          if (speaking) { bump('ignoredWhileSpeaking'); break; }
          if (n) { bump('wakes'); const label = ambientWords(text).slice(0, n).join('-'); bump(`wake.${['hey-tai', 'tai', 'hey-ty', 'hey-tia', 'tia'].includes(label) ? label : 'custom'}`); voiceEvent('ambientWake', { turnId: `ambient-u${turn + 1}` }); }
          if (c.music === true) { bump('musicGated'); if (n || windowed) voiceEvent('ambientDiscarded', { reason: 'music' }); break; }
          if (!n && !windowed) { bump('unaddressedDiscarded'); bump(`reject.${ambientRejection(text)}`); bump(`utteranceWords.${ambientBucket(text.split(/\s+/).filter(Boolean).length)}`); break; }
          a.until = null;
          const rest = text.split(/\s+/).filter(Boolean).slice(n).join(' ');
          if (!rest) { a.until = t + 8000; bump('bareWakes'); break; }
          const id = `ambient-u${++turn}`; bump('addressedTurns');
          voiceEvent('partial', { turnId: id, text: rest, cumulative: true, ambient: true }); voiceEvent('final', { turnId: id, text: rest, ambient: true }); break;
        }
        const id = `apple-u${++turn}`, words = String(c.text ?? '').split(/\s+/).filter(Boolean);
        voiceEvent('speechStarted', { turnId: id });
        // Gate D twin: {quiet:true} is speech the energy gate refuses (too quiet); outside playback the owner's level is counted.
        // v6.8.7.3 Checkpoint A twin of VoiceTurnEngine.recognitionLed: when the energy gate ({quiet:true}) or the two-word
        // rule refuses, the recognizer's own words may carry the interruption (a command, or four words that are not TAI's).
        // v6.8.8.13 s1 (A4) twin of ledRefusal: never when the microphone measured nothing ({silent:true}) or the words are hers.
        const refused = c.silent === true ? 'silent-microphone' : speaking && recentlyHers(String(c.text ?? ''), speaking.words.map(w => w.replace(/[^a-z0-9]/gi, ''))) ? 'her-recent-words' : null;
        const allowed = (speaking || yielding) ? recognitionLed(String(c.text ?? ''), speaking ? speaking.words.join(' ') : '') : null, led = refused ? null : allowed;
        if (allowed && refused) bump(`recognitionLed.refused.${refused}`);
        if (led && (c.quiet === true || String(c.text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).length < 2)) { bump(`recognitionLed.${led}`); }
        if (speaking && (c.quiet === true || c.silent === true) && !led) { bump('partialsHeldDuringPlayback'); voiceEvent('partial', { turnId: id, text: words.join(' '), cumulative: true, held: true }); bump('decision.energy-not-qualified'); bump('nq.below-threshold'); bump('nq.peakMilli.15-20'); bump('nq.thresholdMilli.20-30'); bump('playbackTurnsSuppressed'); break; }   // like the engine: no turn
        const stopWord = /^\W*(stop|stop please|please stop)\W*$/i.test(words.join(' '));
        // v6.8.7.3 D9: words are counted as LocAI Voice counts them (words() in VoiceModule.swift: letters and digits, so
        // "mm-hm" is two words and "mhm" one), not by spaces.
        const count = String(c.text ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).length;
        if ((speaking || yielding) && count >= 2 && interruptionPolicy === 'conversational' && !stopWord && !addressedToTai(words.join(' '))) {
          // Speech TAI cannot attribute: finish the sentence, hold the next; the aside lasts `holdMs`, then TAI resumes.
          const reply = speaking?.reply ?? yielding.reply;
          if (!yielding) {
            yielding = { reply, started: now(), heldSegments: 0, timer: null }; bump('yield.started');
            voiceEvent('interruptionCandidate', { replyId: reply, attribution: 'unknown', detectedAt: now() });
            voiceEvent('yield', { replyId: reply, utteranceId: speaking?.id ?? '', betweenSentences: !speaking, maxMs: MAX_YIELD_MS });
          }
          const y = yielding, lasts = Math.max(0, Math.min(Number(c.holdMs ?? 300), 20000));
          bump('partialsHeldDuringPlayback'); voiceEvent('partial', { turnId: id, text: words.join(' '), cumulative: true, held: true });
          clearTimeout(y.timer);
          const remaining = Math.max(0, MAX_YIELD_MS - (now() - y.started)), expires = lasts >= remaining;
          y.timer = setTimeout(() => {
            if (yielding !== y) return;
            if (expires) {   // bounded: the reply stops; the aside never becomes a turn
              bargedReply = y.reply; bump('bargeIn');
              voiceEvent('bargeIn', { cause: 'yield-expired', detectedAt: now(), utteranceId: speaking?.id ?? held?.utteranceId ?? '', replyId: y.reply, betweenSentences: !speaking, afterYield: true });
              endYield('expired'); stopSpeaking('yield-expired');
            } else { bump('playbackTurnsSuppressed'); voiceEvent('echoSuppressed', { turnId: id, chars: words.join(' ').length, reason: 'playback-turn-without-confirmed-interruption' }); endYield('resumed'); }
          }, Math.min(lasts, remaining));
          break;
        }
        // v6.8.7.3 D9, twin of interruptionDecision "too-few-words" + closeTurn: one word over TAI (not Stop) is no
        // interruption under either policy, and a turn heard during playback without a confirmed interruption is dropped.
        if ((speaking || yielding) && count < 2 && !stopWord && led !== 'command') { bump('decision.too-few-words'); bump('partialsHeldDuringPlayback'); voiceEvent('partial', { turnId: id, text: words.join(' '), cumulative: true, held: true }); bump('playbackTurnsSuppressed'); voiceEvent('echoSuppressed', { turnId: id, chars: words.join(' ').length, reason: 'playback-turn-without-confirmed-interruption' }); break; }
        if ((speaking || yielding) && (count >= 2 || stopWord || led === 'command')) {
          const reply = speaking?.reply ?? yielding.reply, u = speaking?.id ?? held?.utteranceId ?? '', afterYield = !!yielding;
          bargedReply = reply; bump('bargeIn'); voiceEvent('bargeIn', { cause: stopWord ? 'keyword' : 'speech', detectedAt: now(), voiceOnsetAt: now() - 200, utteranceId: u, replyId: reply, betweenSentences: !speaking, afterYield });   // twin: the 200 ms energy hold
          if (yielding) endYield('barge-in');
          stopSpeaking('speech');
        }
        if (!speaking) bump('owner.levelMilli.15-20');
        for (let i = 1; i <= words.length; i++) voiceEvent('partial', { turnId: id, text: words.slice(0, i).join(' '), cumulative: true });
        voiceEvent('final', { turnId: id, text: words.join(' ') });
        // v6.8.8.9 s9 (0.9), twin of VoiceModule.swift `t.onClose`: with the clip ring on, the turn's clip is kept at its close (one turn at a time).
        if (fixtureClips.on) fixtureClips.kept = id;
        break;
      }
      default: voiceEvent('error', { code: 'unknown-command', message: 'Unsupported verb' }); return call.fail('unknown-op', `voice has no operation ${call.op}.`, 'invalid');
    }
    call.finish({ accepted: true });
  },
  shutdown() { if (scribe) scribeStop('shutdown'); if (yielding) endYield('stopped'); stopSpeaking('shutdown'); if (capturing) { capturing = false; voiceEvent('micStopped', { reason: 'shutdown' }); } },
};

// ── module: appleModel (Senses.app) — twin of AppleModelModule.swift ─────────────────────────────
// Deterministic: answers are derived from the prompt; markers in the prompt exercise the edge paths:
//   OVERFLOW → first attempt overflows, the session compacts and retries · GUARDRAIL → guardrail refusal ·
//   SCHEMA-INVALID → a decision value outside its choices (the TypeScript side must catch it).
const appleState = () => behave.has('apple-off') ? { state: 'apple-intelligence-off', detail: 'Apple Intelligence is turned off in System Settings.' } : { state: 'available', detail: "Apple's on-device model is ready." };
const appleSessions = new Map();
/** v6.8.8.8 s5 (F8): the instructions a decision session is held prewarmed for (Senses keeps one per instructions). */
const decideWarm = new Set();
const FRESH = /\b(weather|news|today|latest|current|price|score|tonight|tomorrow)\b/i;
const DEEP = /\b(analy[sz]e|compare|plan|design|why|explain|strategy|debug)\b/i;
// A few plain-language hints so everyday phrasings classify without naming the intent (fixture only; the real
// classifier is Apple's model).
const FIXTURE_INTENT_HINTS = {
  math: /\b\d+\s*(times|plus|minus|divided by|[x*+\/-])\s*\d+|\bsquare root\b/,
  definition: /\bwhat does .+ mean\b|\bdefine\b|\bmeaning of\b/,
  'unit-conversion': /\bhow many \w+ in an?\b|\bconvert\b/,
  'small-talk': /^(hi|hello|hey|thanks|thank you|good (morning|evening))\b/,
};
function fixtureDecision(prompt, fields) {
  const p = String(prompt).toLowerCase(), out = {};
  // v6.8.8.6 session 5B (R4): the query writer's typed call (TaiSearchQuery): the twin answers it as it answers
  // needs_fresh_information, from his message now (the line after "Ty's message now:"): a search of his words when they
  // read as fresh, else no search.
  if (fields.some(f => f.name === 'search') && fields.some(f => f.name === 'query')) {
    const said = /ty's message now:\s*([\s\S]*)$/i.exec(String(prompt))?.[1]?.trim() ?? String(prompt);
    const fresh = FRESH.test(said.toLowerCase());
    return { search: fresh, query: fresh ? said.replace(/[?!.\s]+$/, '') : '' };
  }
  for (const f of fields) {
    if (prompt.includes('SCHEMA-INVALID') && f.kind === 'enum') { out[f.name] = 'not-a-choice'; continue; }
    if (f.optional === true && f.name !== 'summary') continue;   // v6.8.8.8 s5 (F3): the stand-in leaves every optional field out (Senses returns it absent when the model does)
    if (f.kind === 'boolean') out[f.name] = f.name === 'needs_fresh_information' ? FRESH.test(p) : f.name === 'fast_lane_ok' ? (p.length < 160 && !DEEP.test(p) && !FRESH.test(p)) : f.name === 'needs_frontier' ? /\bfrontier|proof|legal|medical\b/.test(p) : false;
    else if (f.kind === 'enum') {
      if (f.name === 'reasoning_depth') out[f.name] = DEEP.test(p) ? 'deep' : p.length > 120 ? 'moderate' : 'light';
      else out[f.name] = f.choices.find(c => c !== 'unknown' && new RegExp(`\\b${c.replace(/[-_]/g, '[\\s_-]?')}`, 'i').test(p))
        ?? f.choices.find(c => FIXTURE_INTENT_HINTS[c]?.test(p)) ?? (f.choices.includes('unknown') ? 'unknown' : f.choices[0]);
    } else out[f.name] = f.name === 'summary' ? `Summary: ${String(prompt).replace(/\s+/g, ' ').slice(0, 160)}` : '';
  }
  return out;
}
const APPLE_GUARDRAIL_MODES = ['default', 'permissive-content-transformations'];
// v6.8.6.2 Gate D — tool calls, mirroring AppleToolCalls.swift: ≤ 8 tools, descriptions ≤ 200, ≤ 4 calls per turn,
// results ≤ 1,500 characters, per-call deadline (default 10 s, 500 ms–30 s), typed results, abort cancels pending.
// The fixture "model" calls a tool when its prompt carries TOOLCALL:<name>{json} markers (adversarial and limit tests),
// or, when calendar_read is declared, when the owner asks about the calendar (a YYYY-MM-DD in the prompt is passed).
// v6.8.8.8 s4 (Gate R, rule 22): the limits and the check are apple-tool-limits.mjs's, the file the app reads, held equal to
// AppleToolCalls.swift by test; this stand-in holds no list of its own (it took fields unchecked before).
const TOOL_LIMITS = APPLE_TOOL_LIMITS;
function toolDecls(raw) {
  const problem = appleToolDeclsProblem(raw);
  if (problem) return { problem };
  return { decls: (raw ?? []).map(t => ({ name: t.name, description: t.description, fields: t.fields ?? [] })) };
}
const typed = { unavailable: (r) => JSON.stringify({ status: 'unavailable', reason: r }), refused: (r) => JSON.stringify({ status: 'refused', reason: r }), cancelled: JSON.stringify({ status: 'cancelled' }),
  limit: JSON.stringify({ status: 'unavailable', reason: `This turn already used its ${TOOL_LIMITS.maxCallsPerTurn} tool calls. Answer with what you have.` }) };
const bound = (t) => [...t].length <= TOOL_LIMITS.maxResultChars ? t : [...t].slice(0, TOOL_LIMITS.maxResultChars - 1).join('') + '…';
const pendingTools = new Map();   // callId → { sessionId, resolve, timer }
let toolSeq = 0;
function fixtureToolRequests(prompt, s) {
  const out = [];
  for (const m of prompt.matchAll(/TOOLCALL:([a-z][a-z0-9_]*)(\{[^}]*\})?/g)) { let args = {}; try { args = m[2] ? JSON.parse(m[2]) : {}; } catch { /* the model's own malformed args */ } out.push({ name: m[1], args }); }
  if (!out.length && s.tools.some(t => t.name === 'calendar_read') && /\bcalendar\b|what'?s on\b|anything on\b|\bschedule\b/i.test(prompt)) {
    const day = /\b(\d{4}-\d{2}-\d{2})\b/.exec(prompt)?.[1];
    out.push({ name: 'calendar_read', args: day ? { start: day, end: day } : {} });
  }
  return out;
}
/** v6.8.8 P0: twin of appleImageTrialReadExchange (AppleModelModule.swift): only a file directly in the exchange
 *  directory, read once and deleted at once; over 4 MB is refused before it is read. */
function readExchangePicture(path) {
  const exchangeDir = socketPath ? join(dirname(socketPath), 'x') : '', p = resolve(String(path ?? ''));
  if (!exchangeDir || dirname(p) !== resolve(exchangeDir)) return { code: 'invalid', message: "Pictures are read only from LocAI's exchange directory." };
  try {
    if (statSync(p).size > 4 * 1024 * 1024) return { code: 'too-large', message: 'The picture is over 4 MB.' };
    const bytes = readFileSync(p);
    return bytes.length ? { bytes } : { code: 'decode-failed', message: 'The picture could not be decoded.' };
  } catch { return { code: 'decode-failed', message: 'The picture could not be decoded.' }; }
  finally { rmSync(p, { force: true }); }
}
const appleModel = {
  manifest: () => { const r = appleState(); return { id: 'appleModel', version: '1', operations: ['availability', 'open', 'prewarm', 'respond', 'decide', 'close', 'toolResult', 'discard', 'countTokens', 'respondImage'], tools: { supported: true, ...TOOL_LIMITS }, readiness: r.state === 'available' ? 'ready' : r.state, readinessReason: r.detail, permission: 'not-required', osGating: { minimum: '26.0' }, guardrailModes: APPLE_GUARDRAIL_MODES, model: { identity: 'apple-on-device', version: `macos-${OS.build}`, contextTokens: null, contextBasis: 'verify-on-mac', tokenCount: 'estimate-chars-div-4' }, fixture: true }; },
  async invoke(call) {
    const a = call.args, r = appleState();
    if (call.op === 'availability') return call.finish({ state: r.state, detail: r.detail, osBuild: OS.build, ...(behave.has('apple-no-guardrail-modes') ? {} : { guardrailModes: APPLE_GUARDRAIL_MODES }), fixture: true });
    // v6.8.7.4 D1.10 trial (fixture-apple-picture.mjs): the probe's and the Workbench's picture question; no turn calls it.
    // Behave `apple-no-picture` answers as an SDK without image input does.
    // Loaded on first use: it reads the probe's pictures (scripts/probe), which a broker started from a bare
    // scripts/tai-native copy (runNativeCheck's selfRoot) does not have; a static import stopped that broker starting.
    if (call.op === 'respondImage') {
      const { fixtureRespondImage } = await import('./fixture-apple-picture.mjs');
      const o = fixtureRespondImage(a, { sdkHasImages: !behave.has('apple-no-picture'), modelState: r.state, readExchange: readExchangePicture });
      if (o.result) { const t = setTimeout(() => call.finish(o.result), behave.has('apple-slow') ? 120 : 4); call.onCancel = () => clearTimeout(t); return; }
      return call.fail(o.code, o.message, o.cls);
    }
    if (call.op !== 'close' && r.state !== 'available') return call.fail('unavailable', `${r.state}: ${r.detail}`, 'unavailable');
    if (call.op === 'open') {
      if (typeof a.sessionId !== 'string' || typeof a.instructions !== 'string' || a.instructions.length > 8000) return call.fail('invalid', 'open needs sessionId and instructions (≤ 8,000 characters).', 'invalid');
      if (!appleSessions.has(a.sessionId) && appleSessions.size >= 4) return call.fail('busy', 'Too many open Apple model sessions.', 'refused');
      // v6.8.5.2: mirrors AppleModelModule.swift — the guardrail mode is chosen at open and echoed. A build that predates
      // it (behave apple-no-guardrail-modes) ignores the argument and echoes nothing, exactly like the old Swift module.
      const mode = a.guardrails ?? 'default';
      if (!behave.has('apple-no-guardrail-modes') && !APPLE_GUARDRAIL_MODES.includes(mode)) return call.fail('invalid', `Unknown guardrail mode ${mode}.`, 'invalid');
      const declared = toolDecls(a.tools);
      if (declared.problem) return call.fail('invalid', declared.problem, 'invalid');
      const toolDeadlineMs = Math.max(500, Math.min(Number.isInteger(a.toolDeadlineMs) ? a.toolDeadlineMs : TOOL_LIMITS.defaultDeadlineMs, 30000));
      const permissive = !behave.has('apple-no-guardrail-modes') && mode === 'permissive-content-transformations';
      // v6.8.8 P1b (item 1): mirrors AppleModelModule.swift. `profiles` asks for one session with a light and a tool
      // profile; the answer says what was opened ("native"), or why not. A build that predates it (behave
      // apple-no-turn-profiles-reply) echoes nothing; one whose profiles did not typecheck (apple-profiles-not-compiled) says so.
      let profiles = 'not-asked';
      if (a.profiles === true) profiles = !(typeof a.lightInstructions === 'string' && a.lightInstructions) ? 'no-light-instructions' : behave.has('apple-profiles-not-compiled') ? 'not-compiled' : 'native';
      appleSessions.set(a.sessionId, { instructions: a.instructions, turns: 0, overflowEvents: 0, prewarmed: false, permissive, tools: declared.decls, toolDeadlineMs, profiles: profiles === 'native', lightInstructions: a.lightInstructions ?? '', lastProfile: null });
      return call.finish({ opened: true, sessionId: a.sessionId, ...(behave.has('apple-no-guardrail-modes') ? {} : { guardrails: mode }), tools: declared.decls.map(t => t.name), workingProfile: profiles === 'native' ? 'turn-profiles' : 'prompt-guidance', ...(behave.has('apple-no-turn-profiles-reply') ? {} : { profiles }) });
    }
    if (call.op === 'prewarm') {
      const s = appleSessions.get(a.sessionId); if (s) s.prewarmed = true;
      // v6.8.8.8 s5 (F8): as Senses, a session held for the next decision with these instructions.
      else if (a.forDecide === true && typeof a.instructions === 'string') decideWarm.add(`${a.guardrails === 'permissive-content-transformations' ? 'p' : 'd'}|${a.instructions}`);
      return call.finish({ prewarmed: true });
    }
    if (call.op === 'close') { appleSessions.delete(a.sessionId); for (const [id, p] of pendingTools) if (p.sessionId === a.sessionId) { clearTimeout(p.timer); pendingTools.delete(id); p.resolve(typed.cancelled); } return call.finish({ closed: true }); }
    // v6.8.8 Gate T corrective (item 4): TypeScript did not use a reply; it is left out of what the model sees (twin of
    // AppleModelModule.swift `discard`). The fixture keeps the keys so a test can read which replies were left out.
    if (call.op === 'discard') {
      const s = appleSessions.get(a.sessionId);
      if (!s || typeof a.replyKey !== 'string') return call.fail('invalid', 'discard needs an open sessionId and a replyKey.', 'invalid');
      const known = (s.replyKeys ?? []).includes(a.replyKey);
      if (known) { s.replyKeys = s.replyKeys.filter(k => k !== a.replyKey); (s.leftOut ??= []).push(a.replyKey); }
      return call.finish({ discarded: known, entries: known ? 2 : 0, profiles: !!s.profiles });
    }
    if (call.op === 'toolResult') {
      const p = pendingTools.get(a.callId);
      if (!p || p.sessionId !== a.sessionId) return call.fail('unknown-call', `No tool call ${a.callId} is waiting (it ended, timed out or belongs to another session).`, 'invalid');
      pendingTools.delete(a.callId); clearTimeout(p.timer);
      p.resolve(typeof a.result === 'string' ? bound(a.result) : typed.refused(String(a.error ?? 'The tool could not run.').slice(0, 300)));
      return call.finish({ accepted: true });
    }
    if (call.op === 'respond') {
      const s = appleSessions.get(a.sessionId), prompt = String(a.prompt ?? '');
      if (!s || !prompt || prompt.length > 24000) return call.fail('invalid', 'respond needs an open sessionId and a prompt (≤ 24,000 characters).', 'invalid');
      const t0 = a.temperature, n0 = a.maxTokens;
      if (t0 != null && !(typeof t0 === 'number' && Number.isFinite(t0) && t0 >= 0 && t0 <= 1)) return call.fail('invalid', 'temperature must be a number from 0 to 1.', 'invalid');
      if (n0 != null && !(Number.isInteger(n0) && n0 >= 16 && n0 <= 4096)) return call.fail('invalid', 'maxTokens must be an integer from 16 to 4,096.', 'invalid');
      if (prompt.includes('GUARDRAIL')) return call.fail('guardrail-refusal', "Apple's guardrails declined this request.", 'guardrail-refusal');
      // v6.8.8 P1b (item 1): the profile this reply runs in (a session opened with profiles; ignored otherwise).
      const profile = a.profile ?? 'tool';
      if (!['light', 'tool'].includes(profile)) return call.fail('invalid', 'Unknown profile.', 'invalid');
      if (typeof a.replyKey === 'string' && a.replyKey) { (s.replyKeys ??= []).push(a.replyKey.slice(0, 64)); if (s.replyKeys.length > 16) s.replyKeys.shift(); }
      const profileSwitched = !!s.profiles && s.lastProfile != null && s.lastProfile !== profile;
      // Fixture stand-in for a profile session that never gives a first word (the hang afm-3 saw under Permissive).
      if (s.profiles && behave.has('apple-profile-hang')) { call.onCancel = () => undefined; return; }
      // Fixture stand-in for the documented difference (not Apple's model): with behave apple-profanity-guardrail, harmless
      // profanity trips Default guardrails and passes Permissive content transformations.
      if (behave.has('apple-profanity-guardrail') && !s.permissive && /\b(?:damn\w*|hell|shit\w*|fuck\w*|crap\w*)\b/i.test(prompt)) return call.fail('guardrail-refusal', "Apple's guardrails declined this request.", 'guardrail-refusal');
      const compacted = prompt.includes('OVERFLOW'); if (compacted) s.overflowEvents++;
      // M7: a prompt carrying TAI's memory block is answered "from memory" (the first remembered line), like a model reading it.
      const remembered = /What you remember about (?:Ty|the (?:boss|owner))[^\n]*\n- ([^\n]{1,160})/.exec(prompt)?.[1];
      // v6.8.6.2 Gate S R2: the prompt starts with the owner's date line, then memory, then "The owner says: …".
      const asked = /(?:Ty|The owner) says: /.test(prompt) ? prompt.replace(/^[\s\S]*(?:Ty|The owner) says: /, '') : prompt;
      const started = now(); let i = 0, first = null, sent = '', t = null, words = [], cancelledTools = false;
      // v6.8.6.2: tool calls happen before the reply (as Apple's model calls tools mid-generation), one at a time.
      const requests = s.tools?.length ? fixtureToolRequests(prompt, s) : [];
      // v6.8.8.8 s6 (D6, rule 22): a call Apple's model could not make under these declarations (a required argument left
      // out, an enum value not among its choices) is refused, never streamed.
      const impossible = requests.filter(r => s.tools.some(t => t.name === r.name)).map(r => appleToolCallProblem(s.tools, r.name, r.args)).find(Boolean);
      if (impossible) return call.fail('invalid-call', impossible, 'invalid');
      // P1b: the light profile declares the tools and refuses every call in its hook; the turn ends with that refusal.
      if (s.profiles && profile === 'light' && requests.length) return call.fail('profile-tool-refused', 'The light profile refused a tool call.', 'refused');
      const used = [];
      const callTool = (req) => new Promise(resolve => {
        if (used.length >= TOOL_LIMITS.maxCallsPerTurn) return resolve(typed.limit);
        const callId = `tc-${++toolSeq}`;
        used.push(req.name);
        const timer = setTimeout(() => { pendingTools.delete(callId); resolve(typed.unavailable('The tool did not answer in time.')); }, s.toolDeadlineMs);
        pendingTools.set(callId, { sessionId: a.sessionId, resolve, timer });
        call.chunk({ type: 'toolCall', callId, name: req.name, arguments: req.args });
      });
      call.onCancel = () => { cancelledTools = true; clearTimeout(t); for (const [id, p] of pendingTools) if (p.sessionId === a.sessionId) { clearTimeout(p.timer); pendingTools.delete(id); p.resolve(typed.cancelled); } };
      const results = [];
      /* v6.8.8.8 s7 (O1): as LocAI Senses, a batch's calls arrive in any order while the session's record keeps the model's
         (`toolCallOrder` below). behave apple-tool-calls-reversed delivers a two-call batch second first; apple-no-tool-order
         stands for a build whose AppleToolOrder.swift did not typecheck (no order sent). */
      const delivered = behave.has('apple-tool-calls-reversed') && requests.length === 2 ? [requests[1], requests[0]] : requests;
      /* v6.8.8.8 s7B (F4, rule 22): as Apple's model, the turn's calls are one batch and run at once (no call waits for
         another's answer). (The batch marks on each chunk went with the first-batch forms in Gate L.) */
      const texts = await Promise.all(delivered.map(req => callTool(req)));
      delivered.forEach((req, i) => results.push({ name: req.name, text: texts[i] }));
      if (cancelledTools || call.done) return;
      const toolNote = results.length ? ` (tools: ${results.map(r => `${r.name} → ${r.text.slice(0, 240)}`).join(' | ')})` : '';
      words = `Apple fixture reply${remembered ? ` (remembering: ${remembered})` : ''}${toolNote}: ${asked.replace(/OVERFLOW/g, '').replace(/TOOLCALL:[a-z0-9_]+(\{[^}]*\})?/g, '').trim().slice(0, 80)}`.split(/\s+/);
      const step = behave.has('apple-slow') ? 60 : 3;
      const tick = () => {
        if (call.done) return;
        if (i < words.length) { const delta = (i ? ' ' : '') + words[i++]; sent += delta; if (first == null) first = now(); if (a.stream !== false) call.chunk({ delta, chars: sent.length }); t = setTimeout(tick, step); return; }
        s.turns++; if (s.profiles) s.lastProfile = profile;
        call.finish({ profiles: !!s.profiles, profile: s.profiles ? profile : null, profileSwitched, workingProfile: s.profiles ? 'turn-profiles' : 'prompt-guidance', text: sent, chars: sent.length, estTokens: Math.ceil(sent.length / 4), estimate: 'characters / 4 (no public token count on Tahoe)', ttftMs: first == null ? null : first - started, totalMs: now() - started, prewarmed: s.prewarmed, turn: s.turns, compacted, overflowEvents: s.overflowEvents, ...(s.tools?.length ? { toolCallOrder: behave.has('apple-no-tool-order') ? null : requests.slice(0, TOOL_LIMITS.maxCallsPerTurn).map(r => ({ name: r.name, arguments: r.args })) } : {}), ...(behave.has('apple-no-guardrail-modes') ? {} : { guardrails: s.permissive ? 'permissive-content-transformations' : 'default' }), fixture: true });
      };
      t = setTimeout(tick, step); return;
    }
    // v6.8.7.2 D10: by default the twin answers unsupported, as an SDK without the public count does, so fixture turns
    // stay labelled estimate. Behave `apple-count` makes it count deterministically (words + punctuation), labelled fixture.
    if (call.op === 'countTokens') {
      const texts = a.texts;
      if (!Array.isArray(texts) || !texts.length || texts.length > 64 || texts.some(t => typeof t !== 'string') || texts.reduce((n, t) => n + t.length, 0) > 200_000) return call.fail('invalid', 'countTokens needs 1–64 texts, 200,000 characters in all.', 'invalid');
      if (!behave.has('apple-count')) return call.fail('unsupported', 'This macOS SDK has no public token count; LocAI estimates.', 'unavailable');
      return call.finish({ counts: texts.map(t => (t.match(/[A-Za-z0-9]+|[^\sA-Za-z0-9]/g) ?? []).length), basis: 'fixture', fixture: true });
    }
    if (call.op === 'decide') {
      const schema = a.schema, prompt = String(a.prompt ?? '');
      // v6.8.8.7 s5 (F2): Senses' own rule, from the one shared list.
      const problem = prompt ? decideSchemaProblem(schema) : 'decide needs a prompt and a schema {name, fields[1–16]}.';
      if (problem) return call.fail('invalid', problem, 'invalid');
      if (prompt.includes('GUARDRAIL')) return call.fail('guardrail-refusal', "Apple's guardrails declined this decision.", 'guardrail-refusal');
      // v6.8.8 P1b: the decision runs under the guardrails it is asked with and says so; its time is split as LocAI Senses splits it.
      const decideMode = a.guardrails ?? 'default';
      if (!APPLE_GUARDRAIL_MODES.includes(decideMode)) return call.fail('invalid', `Unknown guardrail mode ${decideMode}.`, 'invalid');
      const started = now();
      // F8: the prewarmed session for these instructions, taken and replaced (as Senses).
      const warmKey = `${decideMode === 'permissive-content-transformations' ? 'p' : 'd'}|${String(a.instructions ?? '')}`, warm = a.useWarm !== false && decideWarm.has(warmKey);   // s6 (D2): useWarm false asks fresh, as Senses
      const t = setTimeout(() => call.finish({ values: fixtureDecision(prompt, schema.fields), ms: now() - started, schemaValid: true, prewarmed: warm, queuedMs: 0, setupMs: 0, modelMs: now() - started, fields: schema.fields.length, instructionChars: String(a.instructions ?? '').length, guardrails: decideMode, fixture: true }), behave.has('apple-slow') ? 120 : 4);
      call.onCancel = () => clearTimeout(t); return;
    }
    call.fail('unknown-op', `appleModel has no operation ${call.op}.`, 'invalid');
  },
  shutdown() { appleSessions.clear(); },
};

/** Module registry per app. Later milestones add fixture twins beside each Swift module. */
const senses = createSensesTwins({ behave, socketPath, now });
// v6.8.7.1: LocAI Browser's twin (loopback fixture pages only when started with --allow-loopback, as the app is).
// Loaded only for the browser app: voice and senses twins never import linkedom (a copied scripts folder may not have it).
const browser = app === 'browser' ? (await import('./fixture-browser.mjs')).createBrowserTwin({ socketPath, allowLoopback: argv.includes('--allow-loopback'), acceptCommit: argv.includes('--commit-presses'), emit: (event) => send({ t: 'event', module: 'browser', event }), now }) : null;
// v6.8.8.8 s4 (W2): every module here obeys the launcher's ledger and takes its operations from the one list.
obeysLedger(system); obeysLedger(appleModel);
obeysLedger(voice, { seams: ['simulate'] });   // his speech, made up, into the simulated microphone
if (browser) obeysLedger(browser, { seams: ['fixture-owner-input'] });   // his own click on the page
export const FIXTURE_MODULES = { ...(browser ? { browser: [system, browser] } : {}), voice: [voice, system], senses: [system, appleModel, senses.imageSource, senses.vision, senses.language, senses.calendar, senses.spotlight, senses.shortcuts, senses.volume, senses.handPose, senses.objectLift, senses.contacts, senses.privateCloud, senses.notify, senses.reminders, senses.mail, senses.apps, senses.media, senses.hands, senses.handsExecutor]   /* v6.8.8.8 s9 (H1, H2): her hands in his apps */ };   // v6.8.8.8 s4 (W2): mail, apps and media, as LocAI Senses has them   // v6.8.8.6 B3: reminders (its create runs through the real launcher in tests)   // v6.8.6.6: volume (Gate 3a), handPose (Gate 6); v6.8.7.3 D7: objectLift
const modules = FIXTURE_MODULES[app] ?? [system];

let welcomed = false, pending = '';
/* v6.8.8.9 s6 (0.1, 0.2): as BrokerCore.swift, the ping is answered on its own (here, at once, beside the "main thread"), and
   the pong carries `mainLagMs`: how long since the main thread last ran. The stand-in's main thread is the work its modules
   do: --behave main-busy-6s (tests only) holds it for 6 s after the first invoke, main-stuck holds it until the app is ended.
   A held main thread runs no invoke (each waits, as on the Mac), and its lag grows; pings are still answered. */
let mainLastRan = now(), mainHeldUntil = 0, silentUntil = 0;
const mainHeld = () => now() < mainHeldUntil;
setInterval(() => { if (!mainHeld()) mainLastRan = now(); }, MAIN_TICK_MS).unref();
const holdMain = (ms) => { mainHeldUntil = Math.max(mainHeldUntil, now() + ms); };
function exitSoon(reason) { for (const c of [...calls.values()]) c.cancel('shutdown'); for (const m of modules) m.shutdown(); process.stderr.write(`exiting: ${reason}\n`); setTimeout(() => process.exit(0), 20); }
sock.on('connect', () => {
  const token = behave.has('bad-token') ? 'not-the-token' : readFileSync(tokenFile, 'utf8').trim();
  const hello = () => send({ t: 'hello', protocol: PROTOCOL, app, token, pid: process.pid, build: { id: BUILD_ID, bundle: `local.locai.${app}` }, os: OS });
  behave.has('slow-hello') ? setTimeout(hello, 400) : hello();
});
sock.on('data', (d) => {
  pending += d.toString('utf8');
  let nl;
  while ((nl = pending.indexOf('\n')) !== -1) {
    const line = pending.slice(0, nl); pending = pending.slice(nl + 1);
    let f; try { f = JSON.parse(line); } catch { continue; }
    if (f.t === 'welcome') {
      if (f.protocol !== PROTOCOL) return exitSoon('version-mismatch');
      welcomed = true; send({ t: 'capabilities', app, modules: modules.map(m => m.manifest()) });
      if (behave.has('exit-after-hello')) setTimeout(() => process.exit(1), 30);
    } else if (f.t === 'ping') {
      /* v6.8.8.9 s7 (V1): --behave silent-6s answers no ping for 6 s from the first, then answers again. */
      if (behave.has('silent-6s') && !silentUntil) silentUntil = now() + 6000;
      if (!behave.has('no-pong') && !(silentUntil && now() < silentUntil)) send({ t: 'pong', seq: f.seq ?? 0, inFlight: calls.size, mainLagMs: Math.max(0, now() - mainLastRan) }); }
    else if (f.t === 'capabilities') send({ t: 'capabilities', app, modules: modules.map(m => m.manifest()) });
    else if (f.t === 'invoke' && welcomed) {
      if (behave.has('main-busy-6s') && !mainHeldUntil) holdMain(6000);
      if (behave.has('main-stuck') && !mainHeldUntil) holdMain(24 * 3600_000);
      if (mainHeld()) { const frame = f; const t = setInterval(() => { if (mainHeld()) return; clearInterval(t); sock.emit('data', Buffer.from(JSON.stringify(frame) + '\n')); }, 25); continue; }   // waits for the main thread, as a Swift invoke does
      const call = makeCall(f);
      if (calls.has(call.id)) { call.fail('duplicate-id', 'A call with this id is already running.', 'invalid'); continue; }
      if (calls.size >= 32) { call.fail('busy', 'Too many calls in flight.', 'refused'); continue; }
      const m = modules.find(x => x.manifest().id === f.module);
      if (!m) { call.fail('unknown-module', `No module ${f.module} in ${app}.`, 'unavailable'); continue; }
      calls.set(call.id, call); const ran = m.invoke(call); if (ran && typeof ran.catch === 'function') ran.catch(e => call.fail('error', String(e?.message ?? e).slice(0, 400), 'error'));   // an async module (appleModel tools) fails its call, never the broker
    } else if (f.t === 'cancel') calls.get(f.id)?.cancel(f.reason ?? 'cancel');
    else if (f.t === 'shutdown') exitSoon('shutdown');
    else if (f.t === 'error' && (f.code === 'version-mismatch' || f.code === 'unauthorized')) exitSoon(f.code);
  }
});
setInterval(() => { for (const c of [...calls.values()]) if (c.deadline && now() > c.deadline) c.cancel('deadline'); }, 50).unref();
sock.on('close', () => exitSoon('launcher-closed'));
sock.on('error', () => {});
