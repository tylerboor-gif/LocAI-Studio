#!/usr/bin/env node
// ── scripts/tai-native/fixture-broker.mjs (v6.8.5 M1) — deterministic twin of LocAI Voice.app / Senses.app ──
//
// Speaks broker protocol v1 exactly as the Swift apps do (hello with the launch token, capabilities, ping/pong,
// invoke → stream/result/error with receipts, cancel, deadlines, shutdown), with no audio, microphone, camera or
// model. Every module answer says fixture:true. The cloud test grid runs against this; the Mac runs the real apps.
//
//   node fixture-broker.mjs --socket <path> --token-file <path> --app voice|senses [--behave a,b]
//
// --behave (tests only): old-protocol · bad-token · no-pong · huge-frame-on-echo · exit-after-hello · slow-hello
import { connect } from 'node:net';
import { readFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(`--${k}`); return i === -1 ? null : argv[i + 1]; };
const socketPath = arg('socket'), tokenFile = arg('token-file'), app = arg('app');
const behave = new Set(String(arg('behave') ?? '').split(',').filter(Boolean));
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
  call.fail = (code, message, cls = 'error') => { if (call.done) return; call.done = true; calls.delete(call.id); send({ t: 'error', id: call.id, code, message, receipt: receipt(call, cls) }); };
  call.cancel = (reason) => { if (call.done) return; call.onCancel?.(); reason === 'deadline' ? call.fail('deadline', 'The call passed its deadline and was cancelled.', 'deadline') : call.fail('cancelled', 'Cancelled by LocAI.', 'cancelled'); };
  return call;
}

// ── module: system (every app) ───────────────────────────────────────────────────────────────────
const system = {
  manifest: () => ({ id: 'system', version: '1', operations: ['ping', 'wait', 'echo'], readiness: 'ready', permission: 'not-required', osGating: { minimum: '26.0' }, app, fixture: true }),
  invoke(call) {
    if (call.op === 'ping') return call.finish({ pong: true, app, pid: process.pid, osBuild: OS.build, osVersion: OS.version, fixture: true });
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
let capturing = false, speaking = null, turn = 0;
const wordMs = Number(process.env.LOCAI_TAI_FIXTURE_WORD_MS || 40);
function stopSpeaking(cause) {
  if (!speaking) return false;
  const s = speaking; speaking = null; clearTimeout(s.timer);
  voiceEvent('ttsEnded', { utteranceId: s.id, completed: false, heardText: s.words.slice(0, s.i).join(' '), heardMs: now() - s.started, basis: 'synthesizer-range', stopLatencyMs: 1, cause });
  return true;
}
function step() {
  const s = speaking; if (!s) return;
  s.i++;
  voiceEvent('ttsProgress', { utteranceId: s.id, heardText: s.words.slice(0, s.i).join(' '), heardMs: now() - s.started, basis: 'synthesizer-range' });
  if (s.i >= s.words.length) { speaking = null; voiceEvent('ttsEnded', { utteranceId: s.id, completed: true, heardText: s.words.join(' '), heardMs: now() - s.started, basis: 'synthesizer-range' }); }
  else s.timer = setTimeout(step, wordMs);
}
const voice = {
  manifest: () => ({ id: 'voice', version: '1', protocol: 'locai-tai-speech/1', operations: ['hello', 'voices', 'start', 'stop', 'speak', 'interrupt', 'bargeIn', 'interruptionDiagnostics', 'simulate'], readiness: 'ready', readinessReason: '', permission: { microphone: 'granted' }, osGating: { minimum: '26.0' }, fixture: true }),
  invoke(call) {
    const c = call.args;
    switch (call.op) {
      case 'hello': voiceEvent('ready', { protocol: 'locai-tai-speech/1', transcriberAvailable: true, installedLocales: ['en-US'], os: 'fixture', microphone: 'granted', identity: 'local.locai.voice' }); break;
      case 'voices': voiceEvent('voices', { voices: [{ id: 'fixture.voice.ava', label: 'Ava (fixture)', locale: 'en-US', quality: 'enhanced' }] }); break;
      case 'start': capturing = true; voiceEvent('permission', { microphone: 'granted' }); voiceEvent('micStarted', { sampleRate: 44100, channels: 1, analyzerSampleRate: 16000, locale: c.locale || 'en-US' }); break;
      case 'stop': if (capturing) { capturing = false; voiceEvent('micStopped', { reason: 'stop' }); } break;
      case 'speak':
        if (typeof c.utteranceId !== 'string' || typeof c.text !== 'string' || !c.text) return call.fail('bad-speak', 'speak needs utteranceId and 1–4000 characters', 'invalid');
        stopSpeaking('superseded'); speaking = { id: c.utteranceId, words: String(c.text).split(/\s+/), i: 0, started: now(), timer: null }; voiceEvent('ttsStarted', { utteranceId: c.utteranceId }); speaking.timer = setTimeout(step, wordMs); break;
      case 'interruptionDiagnostics': voiceEvent('interruptionDiagnostics', { enabled: c.enabled === true, maxEvents: 128 }); break;
      case 'interrupt': { const had = stopSpeaking(c.cause || 'interrupt'); voiceEvent('interruptAck', { wasSpeaking: had }); return call.finish({ accepted: true, wasSpeaking: had }); }
      case 'bargeIn': break;
      case 'simulate': {
        if (!capturing) { voiceEvent('error', { code: 'not-capturing', message: 'start capture first' }); break; }
        const id = `apple-u${++turn}`, words = String(c.text ?? '').split(/\s+/).filter(Boolean);
        voiceEvent('speechStarted', { turnId: id });
        if (speaking && words.length >= 2) { const u = speaking.id; stopSpeaking('speech'); voiceEvent('bargeIn', { cause: 'speech', detectedAt: now(), utteranceId: u }); }
        for (let i = 1; i <= words.length; i++) voiceEvent('partial', { turnId: id, text: words.slice(0, i).join(' '), cumulative: true });
        voiceEvent('final', { turnId: id, text: words.join(' ') }); break;
      }
      default: voiceEvent('error', { code: 'unknown-command', message: 'Unsupported verb' }); return call.fail('unknown-op', `voice has no operation ${call.op}.`, 'invalid');
    }
    call.finish({ accepted: true });
  },
  shutdown() { stopSpeaking('shutdown'); if (capturing) { capturing = false; voiceEvent('micStopped', { reason: 'shutdown' }); } },
};

/** Module registry per app. Later milestones add fixture twins beside each Swift module. */
export const FIXTURE_MODULES = { voice: [voice, system], senses: [system] };
const modules = FIXTURE_MODULES[app] ?? [system];

let welcomed = false, pending = '';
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
    } else if (f.t === 'ping') { if (!behave.has('no-pong')) send({ t: 'pong', seq: f.seq ?? 0, inFlight: calls.size }); }
    else if (f.t === 'capabilities') send({ t: 'capabilities', app, modules: modules.map(m => m.manifest()) });
    else if (f.t === 'invoke' && welcomed) {
      const call = makeCall(f);
      if (calls.has(call.id)) { call.fail('duplicate-id', 'A call with this id is already running.', 'invalid'); continue; }
      if (calls.size >= 32) { call.fail('busy', 'Too many calls in flight.', 'refused'); continue; }
      const m = modules.find(x => x.manifest().id === f.module);
      if (!m) { call.fail('unknown-module', `No module ${f.module} in ${app}.`, 'unavailable'); continue; }
      calls.set(call.id, call); m.invoke(call);
    } else if (f.t === 'cancel') calls.get(f.id)?.cancel(f.reason ?? 'cancel');
    else if (f.t === 'shutdown') exitSoon('shutdown');
    else if (f.t === 'error' && (f.code === 'version-mismatch' || f.code === 'unauthorized')) exitSoon(f.code);
  }
});
setInterval(() => { for (const c of [...calls.values()]) if (c.deadline && now() > c.deadline) c.cancel('deadline'); }, 50).unref();
sock.on('close', () => exitSoon('launcher-closed'));
sock.on('error', () => {});
